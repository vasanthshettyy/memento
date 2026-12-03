import { z } from 'zod';

export const SCORING_VERSION = 's1.0';

export const PROTOCOL_VERSIONS = {
  number_grid: 'ng-v1.0',
  pair_match: 'pm-v1.0',
  glow_fish: 'gf-v1.1',
};

export const VALID_MODES = {
  number_grid: /^(schulte|recall)_(15|25|40|50)$/,
  pair_match: /^(shapes|numbers|letters)_(4x3|4x4|6x4)$/,
  glow_fish: /^corsi_(forward|reverse)$/,
  stroop_test: /^(classic|incongruent)_(15|25|40)$/,
};

const PAIR_COUNTS = { '4x3': 6, '4x4': 8, '6x4': 12 };

export function buildBoardKey(gameType, mode, inputType, protocolVersion) {
  return `${gameType}|${mode}|${inputType}|${protocolVersion}|${SCORING_VERSION}`;
}

export const startSessionSchema = z
  .object({
    gameType: z.enum(['number_grid', 'pair_match', 'glow_fish']),
    mode: z.string().min(1).max(64),
    seed: z.number().int().optional(),
    deviceContext: z
      .object({
        inputType: z.enum(['mouse', 'touch', 'pen', 'unknown']).default('unknown'),
        refreshRateHz: z.number().min(30).max(360).default(60),
        viewportWidth: z.number().min(0).max(10000).default(0),
        viewportHeight: z.number().min(0).max(10000).default(0),
        userAgent: z.string().max(256).default(''),
      })
      .strict(),
  })
  .strict()
  .refine((data) => VALID_MODES[data.gameType].test(data.mode), {
    message: 'Invalid mode for gameType',
  });

const numberGridEventSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('run_start'), t: z.number().nonnegative() }).strict(),
  z
    .object({
      type: z.literal('tap'),
      t: z.number().nonnegative(),
      target: z.number().int().positive(),
      tapped: z.number().int().positive(),
      correct: z.boolean(),
    })
    .strict(),
]);

const pairMatchEventSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('run_start'), t: z.number().nonnegative() }).strict(),
  z
    .object({
      type: z.literal('move'),
      t: z.number().nonnegative(),
      firstPairId: z.number().int().nonnegative(),
      secondPairId: z.number().int().nonnegative(),
      isMatch: z.boolean(),
    })
    .strict(),
]);

const glowFishEventSchema = z.discriminatedUnion('type', [
  z
    .object({
      type: z.literal('tap'),
      t: z.number().nonnegative(),
      round: z.number().int().positive(),
      length: z.number().int().min(3).max(9),
      expectedFishId: z.number().int().min(0).max(8),
      tappedFishId: z.number().int().min(0).max(8),
      isCorrect: z.boolean(),
      spatialErrorPx: z.number().min(0).max(2000).default(0),
    })
    .strict(),
  z
    .object({
      type: z.literal('round_end'),
      t: z.number().nonnegative(),
      round: z.number().int().positive(),
      length: z.number().int().min(3).max(9),
      passed: z.boolean(),
    })
    .strict(),
]);

export function parseFinishPayload(gameType, body) {
  const eventSchema =
    gameType === 'number_grid'
      ? numberGridEventSchema
      : gameType === 'pair_match'
        ? pairMatchEventSchema
        : glowFishEventSchema;

  return z
    .object({
      paused: z.boolean().default(false),
      tabBlurred: z.boolean().default(false),
      events: z.array(eventSchema).max(600, 'Too many events'),
    })
    .strict()
    .safeParse(body);
}

function hasMonotonicTimestamps(events) {
  let prev = -1;
  for (const ev of events) {
    if (ev.t < prev) return false;
    prev = ev.t;
  }
  return true;
}

export function validateAndScoreFinish({ session, payload, now }) {
  const { paused, tabBlurred, events } = payload;
  const reasons = [];

  if (paused) reasons.push('paused');
  if (tabBlurred) reasons.push('tab_blur');
  if (!hasMonotonicTimestamps(events)) reasons.push('non_monotonic_timestamps');

  const observedMs = Math.max(0, now.getTime() - session.serverStartedAt.getTime());

  if (session.gameType === 'number_grid') {
    const size = Number(session.mode.split('_')[1]) || 25;
    const runStart = events.find((e) => e.type === 'run_start');
    const taps = events.filter((e) => e.type === 'tap');
    const correctTaps = taps.filter((e) => e.correct);
    const errors = taps.length - correctTaps.length;

    if (!runStart) reasons.push('missing_run_start');

    const sequenceOk =
      correctTaps.length === size &&
      correctTaps.every((t, i) => t.target === i + 1 && t.tapped === i + 1);
    if (!sequenceOk && !tabBlurred) reasons.push('incomplete_sequence');

    const lastTap = correctTaps[correctTaps.length - 1];
    const totalTimeMs = runStart && lastTap ? Math.round(lastTap.t - runStart.t) : 0;

    if (sequenceOk && totalTimeMs < size * 120) reasons.push('below_min_floor');
    if (sequenceOk && totalTimeMs > observedMs + 2500) reasons.push('exceeds_wall_time');

    const intervals = [];
    let prevT = runStart ? runStart.t : 0;
    for (const t of correctTaps) {
      intervals.push(t.t - prevT);
      prevT = t.t;
    }
    const meanIntervalMs = intervals.length
      ? Math.round(intervals.reduce((a, b) => a + b, 0) / intervals.length)
      : 0;

    const valid = reasons.length === 0;
    const status = tabBlurred ? 'invalid_tab_blur' : sequenceOk ? 'completed' : 'aborted';
    const noiseFlag = tabBlurred ? 'Tab Blur' : errors === 0 ? 'Clean' : errors <= 2 ? 'Moderate' : 'High';

    return {
      status,
      score: valid ? totalTimeMs : null,
      validity: { valid, reasons },
      metrics: { totalTimeMs, meanIntervalMs, errors, noiseFlag },
    };
  }

  if (session.gameType === 'pair_match') {
    const board = session.mode.split('_')[1] || '4x4';
    const pairs = PAIR_COUNTS[board] || 8;
    const runStart = events.find((e) => e.type === 'run_start');
    const moves = events.filter((e) => e.type === 'move');
    const matches = moves.filter((m) => m.isMatch);
    const errors = moves.length - matches.length;

    if (!runStart) reasons.push('missing_run_start');
    if (matches.length !== pairs && !tabBlurred) reasons.push('incomplete_board');

    const lastMove = moves[moves.length - 1];
    const totalTimeMs = runStart && lastMove ? Math.round(lastMove.t - runStart.t) : 0;

    if (matches.length === pairs && totalTimeMs < pairs * 250) reasons.push('below_min_floor');
    if (matches.length === pairs && totalTimeMs > observedMs + 2500) reasons.push('exceeds_wall_time');

    const valid = reasons.length === 0;
    const status = tabBlurred ? 'invalid_tab_blur' : matches.length === pairs ? 'completed' : 'aborted';
    const noiseFlag = tabBlurred ? 'Tab Blur' : errors <= 2 ? 'Clean' : errors <= 6 ? 'Moderate' : 'High';

    return {
      status,
      score: valid ? moves.length : null,
      validity: { valid, reasons },
      metrics: { totalTimeMs, moves: moves.length, pairs, errors, noiseFlag },
    };
  }

  // glow_fish
  const taps = events.filter((e) => e.type === 'tap');
  const roundEnds = events.filter((e) => e.type === 'round_end');
  const maxReliableSpan = roundEnds.reduce(
    (max, r) => (r.passed && r.length > max ? r.length : max),
    0
  );

  if (maxReliableSpan <= 0 && !tabBlurred) reasons.push('zero_span');

  const intervals = [];
  let prevTapT = null;
  let prevRound = null;
  for (const t of taps) {
    if (prevRound === t.round && prevTapT !== null) {
      intervals.push(t.t - prevTapT);
    }
    prevTapT = t.t;
    prevRound = t.round;
  }

  const meanInterTapMs = intervals.length
    ? Math.round(intervals.reduce((a, b) => a + b, 0) / intervals.length)
    : 0;

  const wrongTaps = taps.filter((t) => !t.isCorrect);
  const meanSpatialErrorPx = wrongTaps.length
    ? Math.round(wrongTaps.reduce((a, b) => a + b.spatialErrorPx, 0) / wrongTaps.length)
    : 0;

  const valid = reasons.length === 0;
  const status = tabBlurred ? 'invalid_tab_blur' : maxReliableSpan > 0 ? 'completed' : 'aborted';
  const noiseFlag = tabBlurred
    ? 'Tab Blur'
    : wrongTaps.length <= 1
      ? 'Clean'
      : wrongTaps.length <= 3
        ? 'Moderate'
        : 'High';

  return {
    status,
    score: valid ? maxReliableSpan : null,
    validity: { valid, reasons },
    metrics: { maxReliableSpan, meanInterTapMs, meanSpatialErrorPx, noiseFlag },
  };
}


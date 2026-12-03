import { Router } from 'express';
import { z } from 'zod';
import { Session } from '../models/Session.js';
import { readAuthUser } from './auth.js';
import { VALID_MODES } from '../utils/sessionValidator.js';

const router = Router();

let cachedBenchmarks = null;
let cacheExpiresAt = 0;

const distCache = new Map();
const DIST_TTL_MS = 60 * 1000;

const distributionQuerySchema = z
  .object({
    gameType: z.enum(['number_grid', 'pair_match', 'glow_fish', 'stroop_test']),
    mode: z.string().min(1).max(64),
    inputType: z.enum(['mouse', 'touch']).default('mouse'),
  })
  .strict()
  .refine((d) => VALID_MODES[d.gameType].test(d.mode), {
    message: 'Invalid mode for gameType',
  });

const METRIC_META = {
  number_grid: { unit: 'ms', direction: 'asc' },
  pair_match: { unit: 'moves', direction: 'asc' },
  glow_fish: { unit: 'span', direction: 'desc' },
  stroop_test: { unit: 'ms', direction: 'asc' },
};

function percentile(sorted, p) {
  if (!sorted.length) return null;
  const idx = Math.floor((sorted.length - 1) * p);
  return sorted[idx];
}

function extractMetric(session, gameType) {
  if (gameType === 'number_grid') return session.score ?? session.metrics?.totalTimeMs;
  if (gameType === 'pair_match') return session.score ?? session.metrics?.moves;
  if (gameType === 'glow_fish') return session.score ?? session.metrics?.maxReliableSpan;
  return session.metrics?.meanIntervalMs;
}

export function buildDistribution(values, gameType) {
  const n = values.length;
  const { unit, direction } = METRIC_META[gameType];
  const communityMean = n > 0 ? Number((values.reduce((a, b) => a + b, 0) / n).toFixed(2)) : null;

  if (gameType === 'glow_fish') {
    const counts = new Map();
    for (let s = 3; s <= 9; s += 1) counts.set(s, 0);
    for (const v of values) {
      const clamped = Math.min(9, Math.max(3, Math.round(v)));
      counts.set(clamped, (counts.get(clamped) || 0) + 1);
    }
    const bins = [];
    for (let s = 3; s <= 9; s += 1) {
      const count = counts.get(s) || 0;
      bins.push({
        binStart: s,
        binEnd: s,
        midpoint: s,
        label: String(s),
        count,
        density: n > 0 ? Number((count / n).toFixed(4)) : 0,
      });
    }
    return { unit, direction, n, readyForCurve: n >= 5, readyForPercentile: n >= 30, communityMean, bins };
  }

  if (n === 0) {
    return { unit, direction, n: 0, readyForCurve: false, readyForPercentile: false, communityMean: null, bins: [] };
  }

  const sorted = [...values].sort((a, b) => a - b);
  const trimmed =
    n >= 20 ? sorted.slice(Math.floor(n * 0.01), Math.max(Math.floor(n * 0.01) + 1, Math.ceil(n * 0.99))) : sorted;

  const min = trimmed[0];
  let max = trimmed[trimmed.length - 1];
  if (max <= min) max = min + 14;

  const binCount = 14;
  const width = (max - min) / binCount;
  const counts = new Array(binCount).fill(0);

  for (const v of trimmed) {
    const idx = Math.min(binCount - 1, Math.max(0, Math.floor((v - min) / width)));
    counts[idx] += 1;
  }

  const bins = counts.map((count, i) => {
    const binStart = Number((min + i * width).toFixed(2));
    const binEnd = Number((min + (i + 1) * width).toFixed(2));
    const midpoint = Number(((binStart + binEnd) / 2).toFixed(2));
    const label = unit === 'ms' ? `${(midpoint / 1000).toFixed(1)}s` : `${Math.round(midpoint)}`;
    return {
      binStart,
      binEnd,
      midpoint,
      label,
      count,
      density: Number((count / trimmed.length).toFixed(4)),
    };
  });

  return { unit, direction, n, readyForCurve: n >= 5, readyForPercentile: n >= 30, communityMean, bins };
}

router.get('/', async (req, res) => {
  try {
    if (cachedBenchmarks && Date.now() < cacheExpiresAt) {
      return res.json({ benchmarks: cachedBenchmarks });
    }

    const sessions = await Session.find({
      status: 'completed',
      $or: [{ gameType: 'stroop_test' }, { 'validity.valid': true }],
    })
      .select('gameType mode deviceContext.inputType metrics.totalTimeMs metrics.maxReliableSpan')
      .limit(5000)
      .lean();

    const groups = {};
    for (const s of sessions) {
      const inputType = s.deviceContext?.inputType || 'unknown';
      const key = `${s.gameType}:${s.mode}:${inputType}`;
      if (!groups[key]) {
        groups[key] = { gameType: s.gameType, mode: s.mode, inputType, values: [] };
      }
      const val =
        s.gameType === 'glow_fish'
          ? s.metrics?.maxReliableSpan
          : s.metrics?.totalTimeMs;
      if (typeof val === 'number' && val > 0) {
        groups[key].values.push(val);
      }
    }

    const benchmarks = Object.values(groups).map((g) => {
      const sorted = [...g.values].sort((a, b) => a - b);
      const n = sorted.length;
      return {
        gameType: g.gameType,
        mode: g.mode,
        inputType: g.inputType,
        n,
        ready: n >= 30,
        percentiles:
          n >= 30
            ? {
                p25: percentile(sorted, 0.25),
                p50: percentile(sorted, 0.5),
                p75: percentile(sorted, 0.75),
              }
            : null,
      };
    });

    cachedBenchmarks = benchmarks;
    cacheExpiresAt = Date.now() + 60 * 1000;

    res.json({ benchmarks });
  } catch (err) {
    console.error('Failed to load benchmarks:', err);
    res.status(500).json({ error: 'Failed to load benchmarks' });
  }
});

router.get('/distribution', async (req, res) => {
  try {
    const parsed = distributionQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid query parameters' });
    }

    const { gameType, mode, inputType } = parsed.data;
    const baseFilter =
      gameType === 'stroop_test'
        ? { status: 'completed', gameType, mode, 'deviceContext.inputType': inputType, 'metrics.accuracy': { $gte: 85 } }
        : { status: 'completed', 'validity.valid': true, gameType, mode, 'deviceContext.inputType': inputType };

    const cacheKey = `${gameType}|${mode}|${inputType}`;
    const cached = distCache.get(cacheKey);
    let dist;
    let sortedCommunity;

    if (cached && Date.now() < cached.expiresAt) {
      dist = cached.dist;
      sortedCommunity = cached.sortedCommunity;
    } else {
      const docs = await Session.find(baseFilter)
        .sort({ createdAt: -1 })
        .limit(5000)
        .select('score metrics.totalTimeMs metrics.moves metrics.maxReliableSpan metrics.meanIntervalMs')
        .lean();

      const values = docs
        .map((d) => extractMetric(d, gameType))
        .filter((v) => typeof v === 'number' && v > 0);

      sortedCommunity = [...values].sort((a, b) => a - b);
      dist = buildDistribution(values, gameType);
      distCache.set(cacheKey, { dist, sortedCommunity, expiresAt: Date.now() + DIST_TTL_MS });
    }

    const auth = readAuthUser(req);
    const userId = auth?.userId || null;
    const signedGuest = req.signedCookies?.memento_guest;
    const guestId =
      typeof signedGuest === 'string' && signedGuest.startsWith('guest_') ? signedGuest : null;

    let userStats = null;
    if (userId || guestId) {
      const ownerFilter = userId ? { userId } : { guestId, userId: null };
      const userDocs = await Session.find({ ...baseFilter, ...ownerFilter })
        .sort({ createdAt: -1 })
        .limit(500)
        .select('score metrics.totalTimeMs metrics.moves metrics.maxReliableSpan metrics.meanIntervalMs')
        .lean();

      const userVals = userDocs
        .map((d) => extractMetric(d, gameType))
        .filter((v) => typeof v === 'number' && v > 0);

      if (userVals.length > 0) {
        const best = dist.direction === 'desc' ? Math.max(...userVals) : Math.min(...userVals);
        const mean = Number((userVals.reduce((a, b) => a + b, 0) / userVals.length).toFixed(2));
        let userPercentile = null;
        if (dist.readyForPercentile && sortedCommunity.length > 0) {
          const worseCount =
            dist.direction === 'desc'
              ? sortedCommunity.filter((v) => v < best).length
              : sortedCommunity.filter((v) => v > best).length;
          userPercentile = Math.round((worseCount / sortedCommunity.length) * 100);
        }
        userStats = { count: userVals.length, best, mean, percentile: userPercentile };
      }
    }

    res.json({
      gameType,
      mode,
      inputType,
      ...dist,
      userStats,
    });
  } catch (err) {
    console.error('Failed to load distribution:', err);
    res.status(500).json({ error: 'Failed to load distribution' });
  }
});

export default router;

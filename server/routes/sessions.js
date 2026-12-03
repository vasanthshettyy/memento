import { Router } from 'express';
import mongoose from 'mongoose';
import { Session } from '../models/Session.js';
import { Record } from '../models/Record.js';
import { User } from '../models/User.js';
import { readAuthUser } from './auth.js';
import {
  buildBoardKey,
  parseFinishPayload,
  PROTOCOL_VERSIONS,
  SCORING_VERSION,
  startSessionSchema,
  validateAndScoreFinish,
} from '../utils/sessionValidator.js';

const router = Router();

const VALID_STATUSES = new Set(['completed', 'aborted', 'invalid_tab_blur']);
const GUEST_TTL_MS = 14 * 24 * 60 * 60 * 1000;

const startAttempts = new Map();
function checkStartRateLimit(ownerKey) {
  const now = Date.now();
  const windowMs = 60 * 1000;
  const entry = startAttempts.get(ownerKey) || { count: 0, resetAt: now + windowMs };
  if (now > entry.resetAt) {
    entry.count = 0;
    entry.resetAt = now + windowMs;
  }
  entry.count += 1;
  startAttempts.set(ownerKey, entry);
  return entry.count <= 25;
}

function isSameUtcDay(a, b) {
  return (
    a.getUTCFullYear() === b.getUTCFullYear() &&
    a.getUTCMonth() === b.getUTCMonth() &&
    a.getUTCDate() === b.getUTCDate()
  );
}

function isYesterdayUtc(prev, now) {
  const yesterday = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - 1));
  return isSameUtcDay(prev, yesterday);
}

async function updateStreak(userId) {
  const user = await User.findById(userId);
  if (!user) return;
  const now = new Date();
  const last = user.streak?.lastPlayedDate ? new Date(user.streak.lastPlayedDate) : null;
  let current = user.streak?.current || 0;

  if (!last) {
    current = 1;
  } else if (!isSameUtcDay(last, now)) {
    current = isYesterdayUtc(last, now) ? current + 1 : 1;
  }

  const longest = Math.max(user.streak?.longest || 0, current);
  user.streak = { current, longest, lastPlayedDate: now };
  await user.save();
}

function getOwner(req) {
  const auth = readAuthUser(req);
  const userId = auth?.userId || null;
  const signedGuest = req.signedCookies?.memento_guest;
  const guestId =
    typeof signedGuest === 'string' && signedGuest.startsWith('guest_') ? signedGuest : null;
  return { userId, guestId };
}

function sanitizeStroopMetrics(raw = {}) {
  const out = {};
  if (typeof raw.totalTimeMs === 'number' && raw.totalTimeMs >= 0 && raw.totalTimeMs <= 3600000) {
    out.totalTimeMs = Math.round(raw.totalTimeMs);
  }
  if (typeof raw.meanIntervalMs === 'number' && raw.meanIntervalMs >= 0 && raw.meanIntervalMs <= 60000) {
    out.meanIntervalMs = Math.round(raw.meanIntervalMs);
  }
  if (typeof raw.errors === 'number' && raw.errors >= 0 && raw.errors <= 1000) {
    out.errors = Math.round(raw.errors);
  }
  if (typeof raw.accuracy === 'number' && raw.accuracy >= 0 && raw.accuracy <= 100) {
    out.accuracy = Math.round(raw.accuracy);
  }
  if (typeof raw.interferenceMs === 'number' && raw.interferenceMs >= -60000 && raw.interferenceMs <= 60000) {
    out.interferenceMs = Math.round(raw.interferenceMs);
  }
  if (typeof raw.noiseFlag === 'string') {
    out.noiseFlag = raw.noiseFlag.slice(0, 32);
  }
  return out;
}

// Ranked games: Step 1 — /start
router.post('/start', async (req, res) => {
  try {
    const { userId, guestId } = getOwner(req);
    if (!userId && !guestId) {
      return res.status(401).json({ error: 'Active session or guest cookie required' });
    }

    const ownerKey = userId || guestId;
    if (!checkStartRateLimit(ownerKey)) {
      return res.status(429).json({ error: 'Too many run starts. Wait a moment.' });
    }

    const parsed = startSessionSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid start payload' });
    }

    const { gameType, mode, seed, deviceContext } = parsed.data;
    const protocolVersion = PROTOCOL_VERSIONS[gameType];
    const boardKey = buildBoardKey(gameType, mode, deviceContext.inputType, protocolVersion);
    const ownerFilter = userId ? { userId } : { guestId, userId: null };

    await Session.updateMany(
      { ...ownerFilter, gameType, status: 'started' },
      { $set: { status: 'aborted' } }
    );

    const serverStartedAt = new Date();
    const session = await Session.create({
      userId,
      guestId,
      gameType,
      mode,
      protocolVersion,
      scoringVersion: SCORING_VERSION,
      boardKey,
      deviceContext,
      status: 'started',
      serverStartedAt,
      validity: { valid: false, reasons: [] },
      metrics: typeof seed === 'number' ? { seed } : {},
      guestExpiresAt: userId ? null : new Date(Date.now() + GUEST_TTL_MS),
    });

    res.status(201).json({
      sessionId: session._id,
      serverStartedAt,
      boardKey,
    });
  } catch (err) {
    console.error('Failed to start session:', err);
    res.status(500).json({ error: 'Failed to start session' });
  }
});

// Ranked games: Step 2 — /finish
router.post('/:id/finish', async (req, res) => {
  try {
    const { userId, guestId } = getOwner(req);
    if (!userId && !guestId) {
      return res.status(401).json({ error: 'Active session or guest cookie required' });
    }

    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ error: 'Invalid session ID' });
    }

    const ownerFilter = userId ? { userId } : { guestId, userId: null };
    const existing = await Session.findOne({ _id: req.params.id, ...ownerFilter }).lean();
    if (!existing) {
      return res.status(404).json({ error: 'Session not found' });
    }
    if (existing.status !== 'started') {
      return res.status(409).json({ error: 'Session already finished' });
    }

    const parsed = parseFinishPayload(existing.gameType, req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid finish payload' });
    }

    const now = new Date();
    const result = validateAndScoreFinish({ session: existing, payload: parsed.data, now });

    const updated = await Session.findOneAndUpdate(
      { _id: existing._id, status: 'started', ...ownerFilter },
      {
        $set: {
          status: result.status,
          serverFinishedAt: now,
          score: result.score,
          validity: result.validity,
          metrics: { ...existing.metrics, ...result.metrics },
          trials: parsed.data.events,
        },
      },
      { new: true }
    );

    if (!updated) {
      return res.status(409).json({ error: 'Session already finished' });
    }

    if (result.validity.valid && userId) {
      await updateStreak(userId);
    }

    if (userId && result.validity.valid && typeof result.score === 'number') {
      const isHigherBetter = existing.gameType === 'glow_fish';
      const betterExpr = isHigherBetter
        ? { $gt: [result.score, '$bestScore'] }
        : { $lt: [result.score, '$bestScore'] };

      const isNewOrBetter = {
        $or: [
          { $eq: [{ $ifNull: ['$bestScore', null] }, null] },
          betterExpr,
        ],
      };

      const pipeline = [
        {
          $set: {
            userId: new mongoose.Types.ObjectId(userId),
            boardKey: existing.boardKey,
            gameType: existing.gameType,
            mode: existing.mode,
            inputType: existing.deviceContext?.inputType || 'unknown',
            scoringVersion: existing.scoringVersion || SCORING_VERSION,
            runs: { $add: [{ $ifNull: ['$runs', 0] }, 1] },
            bestSessionId: {
              $cond: [isNewOrBetter, updated._id, '$bestSessionId'],
            },
            achievedAt: {
              $cond: [isNewOrBetter, '$$NOW', '$achievedAt'],
            },
            bestScore: {
              $cond: [isNewOrBetter, result.score, '$bestScore'],
            },
          },
        },
      ];

      try {
        await Record.updateOne({ userId, boardKey: existing.boardKey }, pipeline, { upsert: true });
      } catch (err) {
        if (err?.code === 11000) {
          await Record.updateOne({ userId, boardKey: existing.boardKey }, pipeline, { upsert: false });
        } else {
          throw err;
        }
      }
    }

    res.json({
      sessionId: updated._id,
      status: updated.status,
      score: updated.score,
      validity: updated.validity,
      metrics: updated.metrics,
    });
  } catch (err) {
    console.error('Failed to finish session:', err);
    res.status(500).json({ error: 'Failed to finish session' });
  }
});

// Unranked personal-stats route (Stroop Test)
router.post('/', async (req, res) => {
  try {
    const { userId, guestId } = getOwner(req);
    if (!userId && !guestId) {
      return res.status(401).json({ error: 'Active session or guest cookie required' });
    }

    const {
      gameType,
      mode,
      protocolVersion = 'st-v1.0',
      seed,
      deviceContext = {},
      status = 'completed',
      metrics = {},
      trials = [],
    } = req.body || {};

    if (gameType !== 'stroop_test' || typeof mode !== 'string' || !mode) {
      return res.status(400).json({ error: 'Use /start and /finish for ranked games' });
    }

    const safeStatus = VALID_STATUSES.has(status) ? status : 'completed';
    const safeTrials = Array.isArray(trials) ? trials.slice(0, 500) : [];
    const safeMetrics = sanitizeStroopMetrics(metrics);
    if (typeof seed === 'number') safeMetrics.seed = seed;

    const session = await Session.create({
      userId,
      guestId,
      gameType,
      mode: mode.slice(0, 64),
      protocolVersion: String(protocolVersion).slice(0, 24),
      deviceContext: {
        inputType: String(deviceContext.inputType || 'unknown').slice(0, 16),
        refreshRateHz: Number(deviceContext.refreshRateHz) || 60,
        viewportWidth: Number(deviceContext.viewportWidth) || 0,
        viewportHeight: Number(deviceContext.viewportHeight) || 0,
        userAgent: String(deviceContext.userAgent || '').slice(0, 256),
      },
      status: safeStatus,
      validity: { valid: false, reasons: ['unranked_stroop'] },
      metrics: safeMetrics,
      trials: safeTrials,
      guestExpiresAt: userId ? null : new Date(Date.now() + GUEST_TTL_MS),
    });

    if (safeStatus === 'completed' && userId) {
      await updateStreak(userId);
    }

    res.status(201).json({ sessionId: session._id });
  } catch (err) {
    console.error('Failed to save session:', err);
    res.status(500).json({ error: 'Failed to save session' });
  }
});

router.get('/summary', async (req, res) => {
  try {
    const { userId, guestId } = getOwner(req);
    if (!userId && !guestId) {
      return res.json({ bests: {} });
    }

    const match = userId
      ? { userId: new mongoose.Types.ObjectId(userId), status: 'completed' }
      : { guestId, userId: null, status: 'completed' };

    const rows = await Session.aggregate([
      { $match: match },
      {
        $group: {
          _id: {
            gameType: '$gameType',
            mode: '$mode',
            inputType: { $ifNull: ['$deviceContext.inputType', 'unknown'] },
          },
          bestTimeMs: {
            $min: {
              $cond: [{ $gt: ['$metrics.totalTimeMs', 0] }, '$metrics.totalTimeMs', null],
            },
          },
          maxReliableSpan: {
            $max: {
              $cond: [{ $gt: ['$metrics.maxReliableSpan', 0] }, '$metrics.maxReliableSpan', null],
            },
          },
          noiseFlag: { $last: '$metrics.noiseFlag' },
        },
      },
    ]);

    const bests = {};
    for (const r of rows) {
      const { gameType, mode, inputType } = r._id;
      const key = `${gameType}:${mode}:${inputType}`;
      if (gameType === 'glow_fish' && typeof r.maxReliableSpan === 'number') {
        bests[key] = {
          maxReliableSpan: r.maxReliableSpan,
          noiseFlag: r.noiseFlag || 'Clean',
        };
      } else if (gameType !== 'glow_fish' && typeof r.bestTimeMs === 'number') {
        bests[key] = {
          bestTimeMs: r.bestTimeMs,
          noiseFlag: r.noiseFlag || 'Clean',
        };
      }
    }

    res.json({ bests });
  } catch (err) {
    console.error('Failed to load session summary:', err);
    res.status(500).json({ error: 'Failed to load summary' });
  }
});

router.get('/history', async (req, res) => {
  try {
    const { userId, guestId } = getOwner(req);
    if (!userId && !guestId) {
      return res.json({ sessions: [] });
    }

    const filter = userId ? { userId } : { guestId, userId: null };
    if (req.query.gameType) filter.gameType = String(req.query.gameType);
    if (req.query.mode) filter.mode = String(req.query.mode);
    if (req.query.inputType) filter['deviceContext.inputType'] = String(req.query.inputType);

    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 30));
    const skip = Math.max(0, Number(req.query.skip) || 0);

    const sessions = await Session.find(filter)
      .select('gameType mode status deviceContext.inputType metrics score validity createdAt')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean();

    res.json({ sessions });
  } catch (err) {
    console.error('Failed to load session history:', err);
    res.status(500).json({ error: 'Failed to load history' });
  }
});

export default router;

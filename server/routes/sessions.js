import { Router } from 'express';
import mongoose from 'mongoose';
import { Session } from '../models/Session.js';
import { User } from '../models/User.js';
import { readAuthUser } from './auth.js';

const router = Router();

const VALID_GAMES = new Set(['number_grid', 'glow_fish', 'pair_match', 'stroop_test']);
const VALID_STATUSES = new Set(['completed', 'aborted', 'invalid_tab_blur']);
const GUEST_TTL_MS = 14 * 24 * 60 * 60 * 1000;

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

function sanitizeMetrics(raw = {}) {
  const out = {};
  if (typeof raw.totalTimeMs === 'number' && raw.totalTimeMs >= 0 && raw.totalTimeMs <= 3600000) {
    out.totalTimeMs = Math.round(raw.totalTimeMs);
  }
  if (typeof raw.meanIntervalMs === 'number' && raw.meanIntervalMs >= 0 && raw.meanIntervalMs <= 60000) {
    out.meanIntervalMs = Math.round(raw.meanIntervalMs);
  }
  if (typeof raw.maxReliableSpan === 'number' && raw.maxReliableSpan >= 0 && raw.maxReliableSpan <= 9) {
    out.maxReliableSpan = Math.round(raw.maxReliableSpan);
  }
  if (typeof raw.meanInterTapMs === 'number' && raw.meanInterTapMs >= 0 && raw.meanInterTapMs <= 60000) {
    out.meanInterTapMs = Math.round(raw.meanInterTapMs);
  }
  if (typeof raw.meanSpatialErrorPx === 'number' && raw.meanSpatialErrorPx >= 0 && raw.meanSpatialErrorPx <= 2000) {
    out.meanSpatialErrorPx = Math.round(raw.meanSpatialErrorPx);
  }
  if (typeof raw.moves === 'number' && raw.moves >= 0 && raw.moves <= 1000) {
    out.moves = Math.round(raw.moves);
  }
  if (typeof raw.pairs === 'number' && raw.pairs >= 0 && raw.pairs <= 50) {
    out.pairs = Math.round(raw.pairs);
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

router.post('/', async (req, res) => {
  try {
    const auth = readAuthUser(req);
    const userId = auth?.userId || null;
    const cookieGuest = req.cookies?.memento_guest;
    const guestId =
      typeof cookieGuest === 'string' && cookieGuest.startsWith('guest_') ? cookieGuest : null;

    if (!userId && !guestId) {
      return res.status(401).json({ error: 'Active session or guest cookie required' });
    }

    const {
      gameType,
      mode,
      protocolVersion = 'v1.0',
      seed,
      deviceContext = {},
      status = 'completed',
      metrics = {},
      trials = [],
    } = req.body || {};

    if (!VALID_GAMES.has(gameType) || typeof mode !== 'string' || !mode) {
      return res.status(400).json({ error: 'Valid gameType and mode are required' });
    }

    const safeStatus = VALID_STATUSES.has(status) ? status : 'completed';
    const safeTrials = Array.isArray(trials) ? trials.slice(0, 500) : [];
    const safeMetrics = sanitizeMetrics(metrics);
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
      metrics: safeMetrics,
      trials: safeTrials,
      guestExpiresAt: userId ? null : new Date(Date.now() + GUEST_TTL_MS),
    });

    if (safeStatus === 'completed' && userId) {
      const user = await User.findById(userId);
      if (user) {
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
    }

    res.status(201).json({ sessionId: session._id });
  } catch (err) {
    console.error('Failed to save session:', err);
    res.status(500).json({ error: 'Failed to save session' });
  }
});

router.get('/summary', async (req, res) => {
  try {
    const auth = readAuthUser(req);
    const userId = auth?.userId || null;
    const guestId = req.cookies?.memento_guest || null;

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
    const auth = readAuthUser(req);
    const userId = auth?.userId || null;
    const guestId = req.cookies?.memento_guest || null;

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
      .select('gameType mode status deviceContext.inputType metrics createdAt')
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

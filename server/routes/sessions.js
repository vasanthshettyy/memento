import { Router } from 'express';
import { Session } from '../models/Session.js';
import { User } from '../models/User.js';
import { readAuthUser } from './auth.js';

const router = Router();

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

router.post('/', async (req, res) => {
  try {
    const auth = readAuthUser(req);
    const userId = auth?.userId || null;
    const guestId = req.cookies?.memento_guest || req.body?.guestId || null;

    const {
      gameType,
      mode,
      protocolVersion = 'ng-v1.0',
      seed,
      deviceContext = {},
      status = 'completed',
      metrics = {},
      trials = [],
    } = req.body || {};

    if (!gameType || !mode) {
      return res.status(400).json({ error: 'gameType and mode are required' });
    }

    const session = await Session.create({
      userId,
      guestId,
      gameType,
      mode,
      protocolVersion,
      deviceContext,
      status,
      metrics: { ...metrics, seed },
      trials,
    });

    if (status === 'completed' && userId) {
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

    res.status(201).json({ session });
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
      return res.json({ bests: {}, recent: [] });
    }

    const filter = userId ? { userId } : { guestId, userId: null };
    const sessions = await Session.find({ ...filter, status: 'completed' })
      .sort({ createdAt: -1 })
      .limit(100)
      .lean();

    const bests = {};
    for (const s of sessions) {
      const input = s.deviceContext?.inputType || 'unknown';
      const key = `${s.gameType}:${s.mode}:${input}`;
      const timeMs = s.metrics?.totalTimeMs;
      if (typeof timeMs === 'number') {
        if (!bests[key] || timeMs < bests[key].bestTimeMs) {
          bests[key] = {
            bestTimeMs: timeMs,
            noiseFlag: s.metrics?.noiseFlag || 'Clean',
          };
        }
      }
    }

    res.json({ bests, recent: sessions.slice(0, 10) });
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
    if (req.query.gameType) filter.gameType = req.query.gameType;
    if (req.query.mode) filter.mode = req.query.mode;
    if (req.query.inputType) filter['deviceContext.inputType'] = req.query.inputType;

    const sessions = await Session.find(filter)
      .sort({ createdAt: -1 })
      .limit(100)
      .lean();

    res.json({ sessions });
  } catch (err) {
    console.error('Failed to load session history:', err);
    res.status(500).json({ error: 'Failed to load history' });
  }
});

export default router;


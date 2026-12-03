import { Router } from 'express';
import { Session } from '../models/Session.js';

const router = Router();

function percentile(sorted, p) {
  if (!sorted.length) return null;
  const idx = Math.floor((sorted.length - 1) * p);
  return sorted[idx];
}

router.get('/', async (req, res) => {
  try {
    const sessions = await Session.find({ status: 'completed' })
      .select('gameType mode metrics.totalTimeMs metrics.maxReliableSpan')
      .lean();

    const groups = {};
    for (const s of sessions) {
      const key = `${s.gameType}:${s.mode}`;
      if (!groups[key]) {
        groups[key] = { gameType: s.gameType, mode: s.mode, values: [] };
      }
      const val =
        s.gameType === 'number_grid'
          ? s.metrics?.totalTimeMs
          : s.metrics?.maxReliableSpan;
      if (typeof val === 'number') {
        groups[key].values.push(val);
      }
    }

    const benchmarks = Object.values(groups).map((g) => {
      const sorted = [...g.values].sort((a, b) => a - b);
      const n = sorted.length;
      return {
        gameType: g.gameType,
        mode: g.mode,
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

    res.json({ benchmarks });
  } catch (err) {
    console.error('Failed to load benchmarks:', err);
    res.status(500).json({ error: 'Failed to load benchmarks' });
  }
});

export default router;


import { Router } from 'express';
import { Session } from '../models/Session.js';

const router = Router();

let cachedBenchmarks = null;
let cacheExpiresAt = 0;

function percentile(sorted, p) {
  if (!sorted.length) return null;
  const idx = Math.floor((sorted.length - 1) * p);
  return sorted[idx];
}

router.get('/', async (req, res) => {
  try {
    if (cachedBenchmarks && Date.now() < cacheExpiresAt) {
      return res.json({ benchmarks: cachedBenchmarks });
    }

    const sessions = await Session.find({ status: 'completed' })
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

export default router;

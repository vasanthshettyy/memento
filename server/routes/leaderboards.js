import { Router } from 'express';
import { z } from 'zod';
import { Record } from '../models/Record.js';
import { Session } from '../models/Session.js';
import { readAuthUser } from './auth.js';
import { buildBoardKey, PROTOCOL_VERSIONS, VALID_MODES } from '../utils/sessionValidator.js';

const router = Router();

const leaderboardQuerySchema = z
  .object({
    gameType: z.enum(['number_grid', 'pair_match', 'glow_fish']),
    mode: z.string().min(1).max(64),
    inputType: z.enum(['mouse', 'touch']).default('mouse'),
    limit: z.coerce.number().int().min(1).max(50).default(25),
    page: z.coerce.number().int().min(1).default(1),
  })
  .strict()
  .refine((d) => VALID_MODES[d.gameType].test(d.mode), {
    message: 'Invalid mode for gameType',
  });

const CACHE_TTL_MS = 30 * 1000;
const cache = new Map();

export function assignTieRanks(rows, startRank = 1) {
  let lastScore = null;
  let currentRank = startRank;
  return rows.map((row, idx) => {
    if (idx > 0 && row.bestScore !== lastScore) {
      currentRank = startRank + idx;
    }
    lastScore = row.bestScore;
    return { ...row, rank: currentRank };
  });
}

router.get('/', async (req, res) => {
  try {
    const parsed = leaderboardQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid query parameters' });
    }

    const { gameType, mode, inputType, limit, page } = parsed.data;
    const protocolVersion = PROTOCOL_VERSIONS[gameType];
    const boardKey = buildBoardKey(gameType, mode, inputType, protocolVersion);
    const direction = gameType === 'glow_fish' ? 'desc' : 'asc';
    const sortDir = direction === 'desc' ? -1 : 1;
    const betterOp = direction === 'desc' ? '$gt' : '$lt';

    const cacheKey = `${boardKey}|${page}|${limit}`;
    const cached = cache.get(cacheKey);
    let baseEntries;
    let totalPlayers;

    if (cached && Date.now() < cached.expiresAt) {
      baseEntries = cached.entries;
      totalPlayers = cached.totalPlayers;
    } else {
      const skip = (page - 1) * limit;
      const [docs, count] = await Promise.all([
        Record.find({ boardKey })
          .sort({ bestScore: sortDir, achievedAt: 1 })
          .skip(skip)
          .limit(limit)
          .populate('userId', 'handle avatar')
          .lean(),
        Record.countDocuments({ boardKey }),
      ]);

      totalPlayers = count;
      let startRank = skip + 1;
      if (docs.length > 0 && skip > 0) {
        const betterCount = await Record.countDocuments({
          boardKey,
          bestScore: { [betterOp]: docs[0].bestScore },
        });
        startRank = betterCount + 1;
      }

      const shaped = docs.map((d) => ({
        userId: d.userId?._id ? String(d.userId._id) : null,
        handle: d.userId?.handle || 'Player',
        avatar: d.userId?.avatar || null,
        bestScore: d.bestScore,
        runs: d.runs,
        achievedAt: d.achievedAt,
      }));

      baseEntries = assignTieRanks(shaped, startRank);
      cache.set(cacheKey, {
        entries: baseEntries,
        totalPlayers,
        expiresAt: Date.now() + CACHE_TTL_MS,
      });
    }

    const auth = readAuthUser(req);
    const userId = auth?.userId || null;
    const signedGuest = req.signedCookies?.memento_guest;
    const guestId =
      typeof signedGuest === 'string' && signedGuest.startsWith('guest_') ? signedGuest : null;

    const entries = baseEntries.map(({ userId: rowUid, ...rest }) => ({
      ...rest,
      isMe: Boolean(userId && rowUid === String(userId)),
    }));

    let myEntry = null;
    let guestPreview = null;

    const foundMe = entries.find((e) => e.isMe);
    if (foundMe) {
      myEntry = foundMe;
    } else if (userId) {
      const mine = await Record.findOne({ userId, boardKey })
        .populate('userId', 'handle avatar')
        .lean();
      if (mine) {
        const betterCount = await Record.countDocuments({
          boardKey,
          bestScore: { [betterOp]: mine.bestScore },
        });
        myEntry = {
          rank: betterCount + 1,
          handle: mine.userId?.handle || 'Player',
          avatar: mine.userId?.avatar || null,
          bestScore: mine.bestScore,
          runs: mine.runs,
          achievedAt: mine.achievedAt,
        };
      }
    } else if (guestId) {
      const bestGuestSession = await Session.findOne({
        guestId,
        userId: null,
        boardKey,
        'validity.valid': true,
        score: { $ne: null },
      })
        .sort({ score: sortDir })
        .select('score')
        .lean();

      if (bestGuestSession && typeof bestGuestSession.score === 'number') {
        const betterCount = await Record.countDocuments({
          boardKey,
          bestScore: { [betterOp]: bestGuestSession.score },
        });
        guestPreview = {
          bestScore: bestGuestSession.score,
          projectedRank: betterCount + 1,
        };
      }
    }

    res.json({
      boardKey,
      gameType,
      mode,
      inputType,
      direction,
      totalPlayers,
      page,
      limit,
      entries,
      myEntry,
      guestPreview,
    });
  } catch (err) {
    console.error('Failed to load leaderboard:', err);
    res.status(500).json({ error: 'Failed to load leaderboard' });
  }
});

export default router;


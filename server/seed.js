import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';
import dotenv from 'dotenv';
import mongoose from 'mongoose';
import { User } from './models/User.js';
import { Session } from './models/Session.js';
import { Record } from './models/Record.js';
import { buildBoardKey, PROTOCOL_VERSIONS, SCORING_VERSION } from './utils/sessionValidator.js';

dotenv.config({ path: path.resolve('server/.env') });

const scryptAsync = promisify(crypto.scrypt);

async function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = await scryptAsync(password, salt, 64);
  return `${salt}:${derived.toString('hex')}`;
}

const DEMO_USERS = [
  { name: 'Aarav Mehta', handle: 'Aarav#A1B2', email: 'aarav.demo@memento.local', password: 'DemoUser!123', streak: 7 },
  { name: 'Maya Lin', handle: 'Maya#C3D4', email: 'maya.demo@memento.local', password: 'DemoUser!123', streak: 5 },
  { name: 'Liam Brooks', handle: 'Liam#E5F6', email: 'liam.demo@memento.local', password: 'DemoUser!123', streak: 4 },
  { name: 'Sana Patel', handle: 'Sana#789A', email: 'sana.demo@memento.local', password: 'DemoUser!123', streak: 9 },
  { name: 'Noah Kim', handle: 'Noah#BC12', email: 'noah.demo@memento.local', password: 'DemoUser!123', streak: 2 },
  { name: 'Elena Rostova', handle: 'Elena#D4E5', email: 'elena.demo@memento.local', password: 'DemoUser!123', streak: 6 },
  { name: 'Marcus Vance', handle: 'Marcus#F6A7', email: 'marcus.demo@memento.local', password: 'DemoUser!123', streak: 3 },
  { name: 'Zara Khan', handle: 'Zara#89BC', email: 'zara.demo@memento.local', password: 'DemoUser!123', streak: 11 },
  { name: 'Theo Laurent', handle: 'Theo#12DE', email: 'theo.demo@memento.local', password: 'DemoUser!123', streak: 4 },
  { name: 'Chloe Park', handle: 'Chloe#34FA', email: 'chloe.demo@memento.local', password: 'DemoUser!123', streak: 8 },
];

const BOARDS = [
  { gameType: 'number_grid', mode: 'schulte_15', base: 10500, spread: 3500 },
  { gameType: 'number_grid', mode: 'schulte_25', base: 21000, spread: 7000 },
  { gameType: 'number_grid', mode: 'schulte_40', base: 38000, spread: 10000 },
  { gameType: 'number_grid', mode: 'schulte_50', base: 51000, spread: 12000 },
  { gameType: 'number_grid', mode: 'recall_15', base: 14500, spread: 4000 },
  { gameType: 'number_grid', mode: 'recall_25', base: 27000, spread: 8000 },
  { gameType: 'number_grid', mode: 'recall_40', base: 45000, spread: 11000 },
  { gameType: 'number_grid', mode: 'recall_50', base: 59000, spread: 14000 },
  { gameType: 'glow_fish', mode: 'corsi_forward', base: 5, spread: 3 },
  { gameType: 'glow_fish', mode: 'corsi_reverse', base: 4, spread: 3 },
  { gameType: 'pair_match', mode: 'shapes_4x3', base: 9, spread: 5 },
  { gameType: 'pair_match', mode: 'shapes_4x4', base: 13, spread: 6 },
  { gameType: 'pair_match', mode: 'shapes_6x4', base: 21, spread: 8 },
  { gameType: 'pair_match', mode: 'numbers_4x3', base: 9, spread: 4 },
  { gameType: 'pair_match', mode: 'numbers_4x4', base: 12, spread: 5 },
  { gameType: 'pair_match', mode: 'numbers_6x4', base: 19, spread: 7 },
  { gameType: 'pair_match', mode: 'letters_4x3', base: 10, spread: 4 },
  { gameType: 'pair_match', mode: 'letters_4x4', base: 14, spread: 6 },
  { gameType: 'pair_match', mode: 'letters_6x4', base: 22, spread: 8 },
  { gameType: 'stroop_test', mode: 'classic_15', base: 680, spread: 210 },
  { gameType: 'stroop_test', mode: 'classic_25', base: 720, spread: 240 },
  { gameType: 'stroop_test', mode: 'classic_40', base: 760, spread: 260 },
  { gameType: 'stroop_test', mode: 'incongruent_15', base: 810, spread: 250 },
  { gameType: 'stroop_test', mode: 'incongruent_25', base: 850, spread: 280 },
  { gameType: 'stroop_test', mode: 'incongruent_40', base: 890, spread: 300 },
];

async function run() {
  if (!process.env.MONGODB_URI) {
    throw new Error('MONGODB_URI is not set in server/.env');
  }

  await mongoose.connect(process.env.MONGODB_URI);
  console.log('Connected to MongoDB');

  const users = [];
  for (const u of DEMO_USERS) {
    let doc = await User.findOne({ email: u.email });
    if (!doc) {
      doc = await User.create({
        name: u.name,
        handle: u.handle,
        email: u.email,
        passwordHash: await hashPassword(u.password),
        streak: { current: u.streak, longest: u.streak + 2, lastPlayedDate: new Date() },
      });
    }
    users.push(doc);
  }

  // Clear previous demo sessions/records for these 5 demo users so re-running is idempotent
  const userIds = users.map((u) => u._id);
  await Session.deleteMany({ userId: { $in: userIds } });
  await Record.deleteMany({ userId: { $in: userIds } });

  const now = Date.now();
  const sessionsToInsert = [];
  const bestByUserBoard = new Map();

  for (const board of BOARDS) {
    for (const inputType of ['mouse', 'touch']) {
      for (let uIdx = 0; uIdx < users.length; uIdx += 1) {
        const user = users[uIdx];
        const runCount = 4 + Math.floor(Math.random() * 5); // 4..8 runs per user => ~55-65 total per board
        for (let r = 0; r < runCount; r += 1) {
          const randomHoursAgo = 1 + Math.floor(Math.random() * (14 * 24));
          const createdAt = new Date(now - randomHoursAgo * 60 * 60 * 1000);
          const jitter = Math.random();
          const isGlow = board.gameType === 'glow_fish';
          const isPair = board.gameType === 'pair_match';
          const isStroop = board.gameType === 'stroop_test';

          let score = null;
          let metrics = {};

          if (board.gameType === 'number_grid') {
            const totalTimeMs = Math.round(board.base + jitter * board.spread - r * 280);
            score = totalTimeMs;
            metrics = {
              totalTimeMs,
              meanIntervalMs: Math.round(totalTimeMs / (board.mode.endsWith('15') ? 15 : 25)),
              errors: r % 3 === 0 ? 1 : 0,
              noiseFlag: r % 3 === 0 ? 'Moderate' : 'Clean',
            };
          } else if (isGlow) {
            const span = Math.min(9, Math.max(3, Math.round(board.base + jitter * board.spread)));
            score = span;
            metrics = {
              maxReliableSpan: span,
              meanInterTapMs: Math.round(420 + jitter * 180),
              meanSpatialErrorPx: Math.round(28 + jitter * 40),
              noiseFlag: 'Clean',
            };
          } else if (isPair) {
            const moves = Math.max(8, Math.round(board.base + jitter * board.spread - (r % 3)));
            const totalTimeMs = Math.round(moves * 1350 + jitter * 2000);
            score = moves;
            metrics = {
              totalTimeMs,
              moves,
              pairs: board.mode.endsWith('4x3') ? 6 : 8,
              errors: Math.max(0, moves - (board.mode.endsWith('4x3') ? 6 : 8)),
              noiseFlag: 'Clean',
            };
          } else if (isStroop) {
            const meanIntervalMs = Math.round(board.base + jitter * board.spread - r * 12);
            metrics = {
              totalTimeMs: meanIntervalMs * 25,
              meanIntervalMs,
              interferenceMs: Math.round(95 + jitter * 110),
              accuracy: 92 + (r % 3) * 4,
              errors: r % 2,
              noiseFlag: 'Clean',
            };
          }

          const protocolVersion = isStroop ? 'st-v1.0' : PROTOCOL_VERSIONS[board.gameType];
          const boardKey = isStroop
            ? null
            : buildBoardKey(board.gameType, board.mode, inputType, protocolVersion);

          const sessionId = new mongoose.Types.ObjectId();
          sessionsToInsert.push({
            _id: sessionId,
            userId: user._id,
            gameType: board.gameType,
            mode: board.mode,
            protocolVersion,
            scoringVersion: isStroop ? undefined : SCORING_VERSION,
            boardKey,
            deviceContext: {
              inputType,
              refreshRateHz: inputType === 'touch' ? 120 : 60,
              viewportWidth: inputType === 'touch' ? 390 : 1440,
              viewportHeight: inputType === 'touch' ? 844 : 900,
            },
            status: 'completed',
            score,
            validity: isStroop
              ? { valid: false, reasons: ['unranked_stroop'] }
              : { valid: true, reasons: [] },
            metrics,
            createdAt,
          });

          if (!isStroop && typeof score === 'number') {
            const key = `${user._id}|${boardKey}`;
            const prev = bestByUserBoard.get(key);
            const isBetter = !prev || (isGlow ? score > prev.bestScore : score < prev.bestScore);
            bestByUserBoard.set(key, {
              userId: user._id,
              boardKey,
              gameType: board.gameType,
              mode: board.mode,
              inputType,
              scoringVersion: SCORING_VERSION,
              bestScore: isBetter ? score : prev.bestScore,
              bestSessionId: isBetter ? sessionId : prev.bestSessionId,
              achievedAt: isBetter ? createdAt : prev.achievedAt,
              runs: (prev?.runs || 0) + 1,
            });
          }
        }
      }
    }
  }

  await Session.insertMany(sessionsToInsert);
  await Record.insertMany(Array.from(bestByUserBoard.values()));

  const mdLines = [
    '# Memento Demo Users (For Judging / Testing)',
    '',
    'All demo accounts share password: `DemoUser!123`',
    '',
    '| Name | Handle | Email | Password |',
    '| --- | --- | --- | --- |',
    ...DEMO_USERS.map((u) => `| ${u.name} | \`${u.handle}\` | \`${u.email}\` | \`${u.password}\` |`),
    '',
    `Seeded **${sessionsToInsert.length}** sessions and **${bestByUserBoard.size}** leaderboard records across all 4 games.`,
  ];

  fs.writeFileSync(path.resolve('users.md'), mdLines.join('\n'), 'utf8');
  console.log(`Seeded ${sessionsToInsert.length} sessions and ${bestByUserBoard.size} records. Wrote users.md.`);
  await mongoose.disconnect();
}

run().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});


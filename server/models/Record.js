import mongoose from 'mongoose';

const recordSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  boardKey: { type: String, required: true },
  gameType: { type: String, required: true },
  mode: { type: String, required: true },
  inputType: { type: String, required: true },
  scoringVersion: { type: String, required: true },
  bestScore: { type: Number, required: true },
  bestSessionId: { type: mongoose.Schema.Types.ObjectId, ref: 'Session', required: true },
  achievedAt: { type: Date, required: true },
  runs: { type: Number, default: 0 },
});

recordSchema.index({ userId: 1, boardKey: 1 }, { unique: true });
recordSchema.index({ boardKey: 1, bestScore: 1, achievedAt: 1 });
recordSchema.index({ boardKey: 1, bestScore: -1, achievedAt: 1 });

export const Record = mongoose.model('Record', recordSchema);


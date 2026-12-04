import mongoose from 'mongoose';

const sessionSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null, index: true },
  guestId: { type: String, index: true },
  gameType: { type: String, enum: ['number_grid', 'glow_fish', 'pair_match', 'stroop_test'], required: true },
  mode: { type: String, required: true },
  protocolVersion: { type: String, default: 'v1.0' },
  deviceContext: {
    inputType: { type: String, default: 'unknown' },
    refreshRateHz: { type: Number, default: 60 },
    viewportWidth: { type: Number },
    viewportHeight: { type: Number },
    userAgent: { type: String },
  },
  status: {
    type: String,
    enum: ['started', 'completed', 'aborted', 'invalid_tab_blur'],
    default: 'completed',
  },
  serverStartedAt: { type: Date },
  serverFinishedAt: { type: Date },
  scoringVersion: { type: String },
  boardKey: { type: String },
  score: { type: Number },
  validity: {
    valid: { type: Boolean, default: false },
    reasons: { type: [String], default: [] },
  },
  metrics: { type: mongoose.Schema.Types.Mixed, default: {} },
  trials: { type: [mongoose.Schema.Types.Mixed], default: [] },
  guestExpiresAt: { type: Date, default: null },
  createdAt: { type: Date, default: Date.now },
});

sessionSchema.index({ status: 1, gameType: 1, mode: 1, 'deviceContext.inputType': 1, createdAt: -1 });
sessionSchema.index({ userId: 1, gameType: 1, mode: 1, createdAt: -1 });
sessionSchema.index(
  { guestExpiresAt: 1 },
  { expireAfterSeconds: 0, partialFilterExpression: { userId: null } }
);

export const Session = mongoose.model('Session', sessionSchema);


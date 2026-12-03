import mongoose from 'mongoose';

const sessionSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null, index: true },
  guestId: { type: String, index: true },
  gameType: { type: String, enum: ['number_grid', 'glow_fish', 'pair_match'], required: true },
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
    enum: ['completed', 'aborted', 'invalid_tab_blur'],
    default: 'completed',
  },
  metrics: { type: mongoose.Schema.Types.Mixed, default: {} },
  trials: { type: [mongoose.Schema.Types.Mixed], default: [] },
  createdAt: { type: Date, default: Date.now },
});

export const Session = mongoose.model('Session', sessionSchema);


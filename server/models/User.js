import mongoose from 'mongoose';

const userSchema = new mongoose.Schema({
  googleId: { type: String, unique: true, sparse: true },
  email: { type: String, trim: true, lowercase: true, unique: true, sparse: true },
  passwordHash: { type: String, select: false },
  name: { type: String, trim: true },
  handle: { type: String, unique: true, sparse: true, trim: true },
  avatar: { type: String },
  guestIds: { type: [String], default: [] },
  streak: {
    current: { type: Number, default: 0 },
    longest: { type: Number, default: 0 },
    lastPlayedDate: { type: Date, default: null },
  },
  createdAt: { type: Date, default: Date.now },
});

export const User = mongoose.model('User', userSchema);


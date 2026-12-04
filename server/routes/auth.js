import { Router } from 'express';
import crypto from 'node:crypto';
import { promisify } from 'node:util';
import jwt from 'jsonwebtoken';
import { User } from '../models/User.js';
import { Session } from '../models/Session.js';

const router = Router();
const scryptAsync = promisify(crypto.scrypt);

const COOKIE_NAME = 'memento_token';
const GUEST_COOKIE = 'memento_guest';
const OAUTH_STATE_COOKIE = 'memento_oauth_state';
const DEV_FALLBACK_SECRET = crypto.randomBytes(32).toString('hex');

const authAttempts = new Map();
function checkRateLimit(ip) {
  const now = Date.now();
  const windowMs = 15 * 60 * 1000;
  const entry = authAttempts.get(ip) || { count: 0, resetAt: now + windowMs };
  if (now > entry.resetAt) {
    entry.count = 0;
    entry.resetAt = now + windowMs;
  }
  entry.count += 1;
  authAttempts.set(ip, entry);
  return entry.count <= 20;
}

function getJwtSecret() {
  if (process.env.JWT_SECRET) return process.env.JWT_SECRET;
  if (process.env.NODE_ENV === 'production') {
    throw new Error('JWT_SECRET must be set in production');
  }
  return DEV_FALLBACK_SECRET;
}

function cookieOptions(maxAge = 30 * 24 * 60 * 60 * 1000) {
  const isProd = process.env.NODE_ENV === 'production';
  const crossSite = process.env.CROSS_SITE_COOKIES === 'true';
  return {
    httpOnly: true,
    secure: isProd,
    sameSite: isProd && crossSite ? 'none' : 'lax',
    maxAge,
  };
}

function getCallbackUrl(req) {
  const base = process.env.SERVER_URL || `${req.protocol}://${req.get('host')}`;
  return `${base}/api/auth/google/callback`;
}

async function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = await scryptAsync(password, salt, 64);
  return `${salt}:${derived.toString('hex')}`;
}

async function verifyPassword(password, stored) {
  if (!stored || !stored.includes(':')) return false;
  const [salt, key] = stored.split(':');
  const derived = await scryptAsync(password, salt, 64);
  const keyBuf = Buffer.from(key, 'hex');
  return keyBuf.length === derived.length && crypto.timingSafeEqual(keyBuf, derived);
}

function generateHandle(name) {
  const first = String(name || '')
    .trim()
    .split(/\s+/)[0]
    .replace(/[^a-zA-Z0-9]/g, '')
    .slice(0, 14);
  const base = first || 'Player';
  const hex = crypto.randomBytes(2).toString('hex').toUpperCase();
  return `${base}#${hex}`;
}

function formatUser(user) {
  return {
    id: user._id,
    email: user.email,
    name: user.name,
    handle: user.handle,
    avatar: user.avatar,
    streak: user.streak,
  };
}

export function readAuthUser(req) {
  const token = req.cookies?.[COOKIE_NAME];
  if (!token) return null;
  try {
    return jwt.verify(token, getJwtSecret());
  } catch {
    return null;
  }
}

router.get('/google', (req, res) => {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  if (!clientId) {
    return res.status(500).json({ error: 'GOOGLE_CLIENT_ID is not configured' });
  }

  const state = crypto.randomBytes(16).toString('hex');
  res.cookie(OAUTH_STATE_COOKIE, state, cookieOptions(10 * 60 * 1000));

  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: getCallbackUrl(req),
    response_type: 'code',
    scope: 'openid email profile',
    access_type: 'online',
    prompt: 'select_account',
    state,
  });

  res.redirect(`https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`);
});

router.get('/google/callback', async (req, res) => {
  const { code, state } = req.query;
  const expectedState = req.cookies?.[OAUTH_STATE_COOKIE];
  res.clearCookie(OAUTH_STATE_COOKIE);
  const clientUrl = process.env.CLIENT_URL || 'http://localhost:5173';

  if (!state || !expectedState || state !== expectedState) {
    return res.redirect(`${clientUrl}?auth_error=invalid_state`);
  }
  if (!code) {
    return res.redirect(`${clientUrl}?auth_error=missing_code`);
  }

  try {
    const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code: String(code),
        client_id: process.env.GOOGLE_CLIENT_ID || '',
        client_secret: process.env.GOOGLE_CLIENT_SECRET || '',
        redirect_uri: getCallbackUrl(req),
        grant_type: 'authorization_code',
      }),
    });

    if (!tokenRes.ok) {
      return res.redirect(`${clientUrl}?auth_error=token_exchange_failed`);
    }

    const tokenData = await tokenRes.json();
    const profileRes = await fetch('https://www.googleapis.com/oauth2/v2/userinfo', {
      headers: { Authorization: `Bearer ${tokenData.access_token}` },
    });

    if (!profileRes.ok) {
      return res.redirect(`${clientUrl}?auth_error=profile_fetch_failed`);
    }

    const profile = await profileRes.json();
    const email = profile.email ? String(profile.email).trim().toLowerCase() : undefined;

    let user = await User.findOne({
      $or: [{ googleId: profile.id }, ...(email ? [{ email }] : [])],
    });

    if (user) {
      user.googleId = user.googleId || profile.id;
      if (email && !user.email) user.email = email;
      if (profile.name && !user.name) user.name = profile.name;
      if (!user.handle) user.handle = generateHandle(user.name || profile.name);
      if (profile.picture) user.avatar = profile.picture;
      await user.save();
    } else {
      user = await User.create({
        googleId: profile.id,
        email,
        name: profile.name,
        handle: generateHandle(profile.name),
        avatar: profile.picture,
      });
    }

    const token = jwt.sign({ userId: user._id.toString() }, getJwtSecret(), {
      expiresIn: '30d',
    });

    res.cookie(COOKIE_NAME, token, cookieOptions());
    res.redirect(clientUrl);
  } catch (err) {
    console.error('Google OAuth callback error:', err);
    res.redirect(`${clientUrl}?auth_error=oauth_failed`);
  }
});

router.post('/signup', async (req, res) => {
  if (!checkRateLimit(req.ip)) {
    return res.status(429).json({ error: 'Too many attempts. Try again later.' });
  }
  try {
    const email = String(req.body?.email || '').trim().toLowerCase();
    const password = String(req.body?.password || '');
    const name = String(req.body?.name || '').trim();

    if (!email || !email.includes('@')) {
      return res.status(400).json({ error: 'Enter a valid email address.' });
    }
    if (password.length < 8) {
      return res.status(400).json({ error: 'Password must be at least 8 characters.' });
    }

    const existing = await User.findOne({ email });
    if (existing) {
      return res.status(409).json({ error: 'An account with this email already exists.' });
    }

    const displayName = name || email.split('@')[0];
    const user = await User.create({
      email,
      name: displayName,
      handle: generateHandle(displayName),
      passwordHash: await hashPassword(password),
    });

    const token = jwt.sign({ userId: user._id.toString() }, getJwtSecret(), { expiresIn: '30d' });
    res.cookie(COOKIE_NAME, token, cookieOptions());
    res.status(201).json({ user: formatUser(user) });
  } catch (err) {
    console.error('Signup error:', err);
    res.status(500).json({ error: 'Could not create account.' });
  }
});

router.post('/login', async (req, res) => {
  if (!checkRateLimit(req.ip)) {
    return res.status(429).json({ error: 'Too many attempts. Try again later.' });
  }
  try {
    const email = String(req.body?.email || '').trim().toLowerCase();
    const password = String(req.body?.password || '');

    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password are required.' });
    }

    const user = await User.findOne({ email }).select('+passwordHash');
    if (!user || !(await verifyPassword(password, user.passwordHash))) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    const token = jwt.sign({ userId: user._id.toString() }, getJwtSecret(), { expiresIn: '30d' });
    res.cookie(COOKIE_NAME, token, cookieOptions());
    res.json({ user: formatUser(user) });
  } catch (err) {
    console.error('Login error:', err);
    res.status(500).json({ error: 'Could not sign in.' });
  }
});

router.post('/guest', (req, res) => {
  const existing = req.signedCookies?.[GUEST_COOKIE];
  const guestId =
    typeof existing === 'string' && existing.startsWith('guest_')
      ? existing
      : `guest_${crypto.randomUUID()}`;

  res.cookie(GUEST_COOKIE, guestId, { ...cookieOptions(), signed: true });
  res.json({ guestId });
});

router.post('/merge-guest', async (req, res) => {
  try {
    const payload = readAuthUser(req);
    if (!payload?.userId) {
      return res.status(401).json({ error: 'Authentication required' });
    }

    const guestId = req.signedCookies?.[GUEST_COOKIE];
    if (!guestId || typeof guestId !== 'string' || !guestId.startsWith('guest_')) {
      return res.json({ mergedCount: 0 });
    }

    await User.findByIdAndUpdate(payload.userId, {
      $addToSet: { guestIds: guestId },
    });

    const result = await Session.updateMany(
      { guestId, userId: null },
      { $set: { userId: payload.userId }, $unset: { guestExpiresAt: '' } }
    );

    res.clearCookie(GUEST_COOKIE);
    res.json({ mergedCount: result.modifiedCount || 0 });
  } catch (err) {
    console.error('Merge guest error:', err);
    res.status(500).json({ error: 'Failed to merge guest sessions' });
  }
});

router.get('/me', async (req, res) => {
  try {
    const payload = readAuthUser(req);
    const guestId = req.signedCookies?.[GUEST_COOKIE] || null;

    if (!payload?.userId) {
      return res.json({ user: null, guestId });
    }

    const user = await User.findById(payload.userId);
    if (!user) {
      return res.json({ user: null, guestId });
    }

    if (!user.handle) {
      user.handle = generateHandle(user.name);
      await user.save();
    }

    res.json({ user: formatUser(user), guestId });
  } catch (err) {
    console.error('Auth me error:', err);
    res.status(500).json({ error: 'Failed to load user' });
  }
});

router.post('/logout', (req, res) => {
  res.clearCookie(COOKIE_NAME);
  res.json({ ok: true });
});

router.patch('/profile', async (req, res) => {
  try {
    const payload = readAuthUser(req);
    if (!payload?.userId) {
      return res.status(401).json({ error: 'Authentication required' });
    }

    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    const handle = typeof req.body?.handle === 'string' ? req.body.handle.trim() : '';

    if (!name || name.length > 40) {
      return res.status(400).json({ error: 'Name must be between 1 and 40 characters.' });
    }
    if (!handle || !/^[a-zA-Z0-9#_-]{3,20}$/.test(handle)) {
      return res.status(400).json({ error: 'Handle must be 3–20 characters (letters, numbers, #, _, -).' });
    }

    const conflict = await User.findOne({ handle, _id: { $ne: payload.userId } }).lean();
    if (conflict) {
      return res.status(409).json({ error: 'That handle is already taken.' });
    }

    const user = await User.findByIdAndUpdate(
      payload.userId,
      { $set: { name, handle } },
      { new: true }
    );
    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    res.json({ user: formatUser(user) });
  } catch (err) {
    console.error('Profile update error:', err);
    res.status(500).json({ error: 'Could not update profile.' });
  }
});

export default router;

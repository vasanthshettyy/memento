import { Router } from 'express';
import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import { User } from '../models/User.js';
import { Session } from '../models/Session.js';

const router = Router();

const COOKIE_NAME = 'memento_token';
const GUEST_COOKIE = 'memento_guest';

function getJwtSecret() {
  return process.env.JWT_SECRET || 'dev-secret-change-in-production';
}

function cookieOptions() {
  const isProd = process.env.NODE_ENV === 'production';
  return {
    httpOnly: true,
    secure: isProd,
    sameSite: isProd ? 'none' : 'lax',
    maxAge: 30 * 24 * 60 * 60 * 1000,
  };
}

function getCallbackUrl(req) {
  const base = process.env.SERVER_URL || `${req.protocol}://${req.get('host')}`;
  return `${base}/api/auth/google/callback`;
}

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPassword(password, stored) {
  if (!stored || !stored.includes(':')) return false;
  const [salt, key] = stored.split(':');
  const derived = crypto.scryptSync(password, salt, 64);
  const keyBuf = Buffer.from(key, 'hex');
  return keyBuf.length === derived.length && crypto.timingSafeEqual(keyBuf, derived);
}

function formatUser(user) {
  return {
    id: user._id,
    email: user.email,
    name: user.name,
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

  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: getCallbackUrl(req),
    response_type: 'code',
    scope: 'openid email profile',
    access_type: 'online',
    prompt: 'select_account',
  });

  res.redirect(`https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`);
});

router.get('/google/callback', async (req, res) => {
  const { code } = req.query;
  const clientUrl = process.env.CLIENT_URL || 'http://localhost:5173';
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
    const user = await User.findOneAndUpdate(
      { googleId: profile.id },
      {
        $set: {
          email: profile.email,
          name: profile.name,
          avatar: profile.picture,
        },
        $setOnInsert: { googleId: profile.id },
      },
      { upsert: true, new: true }
    );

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
  try {
    const email = String(req.body?.email || '').trim().toLowerCase();
    const password = String(req.body?.password || '');
    const name = String(req.body?.name || '').trim();

    if (!email || !email.includes('@')) {
      return res.status(400).json({ error: 'Enter a valid email address.' });
    }
    if (password.length < 6) {
      return res.status(400).json({ error: 'Password must be at least 6 characters.' });
    }

    const existing = await User.findOne({ email });
    if (existing) {
      return res.status(409).json({ error: 'An account with this email already exists.' });
    }

    const user = await User.create({
      email,
      name: name || email.split('@')[0],
      passwordHash: hashPassword(password),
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
  try {
    const email = String(req.body?.email || '').trim().toLowerCase();
    const password = String(req.body?.password || '');

    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password are required.' });
    }

    const user = await User.findOne({ email }).select('+passwordHash');
    if (!user || !verifyPassword(password, user.passwordHash)) {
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
  const existing = req.cookies?.[GUEST_COOKIE] || req.body?.guestId;
  const guestId =
    typeof existing === 'string' && existing.startsWith('guest_')
      ? existing
      : `guest_${crypto.randomUUID()}`;

  res.cookie(GUEST_COOKIE, guestId, cookieOptions());
  res.json({ guestId });
});

router.post('/merge-guest', async (req, res) => {
  const payload = readAuthUser(req);
  if (!payload?.userId) {
    return res.status(401).json({ error: 'Authentication required' });
  }

  const guestId = req.body?.guestId || req.cookies?.[GUEST_COOKIE];
  if (!guestId) {
    return res.json({ mergedCount: 0 });
  }

  await User.findByIdAndUpdate(payload.userId, {
    $addToSet: { guestIds: guestId },
  });

  const result = await Session.updateMany(
    { guestId, userId: null },
    { $set: { userId: payload.userId } }
  );

  res.json({ mergedCount: result.modifiedCount || 0 });
});

router.get('/me', async (req, res) => {
  const payload = readAuthUser(req);
  const guestId = req.cookies?.[GUEST_COOKIE] || null;

  if (!payload?.userId) {
    return res.json({ user: null, guestId });
  }

  const user = await User.findById(payload.userId).lean();
  if (!user) {
    return res.json({ user: null, guestId });
  }

  res.json({
    user: {
      id: user._id,
      email: user.email,
      name: user.name,
      avatar: user.avatar,
      streak: user.streak,
    },
    guestId,
  });
});

router.post('/logout', (req, res) => {
  res.clearCookie(COOKIE_NAME);
  res.json({ ok: true });
});

export default router;


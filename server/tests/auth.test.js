import test from 'node:test';
import assert from 'node:assert/strict';
import jwt from 'jsonwebtoken';

process.env.JWT_SECRET = 'test-secret';

const { readAuthUser } = await import('../routes/auth.js');

test('readAuthUser returns null when the token cookie is missing', () => {
  assert.equal(readAuthUser({ cookies: {} }), null);
});

test('readAuthUser returns null for an invalid token', () => {
  assert.equal(readAuthUser({ cookies: { memento_token: 'not-a-jwt' } }), null);
});

test('readAuthUser verifies a signed token', () => {
  const token = jwt.sign({ userId: 'user-123' }, 'test-secret');
  const payload = readAuthUser({ cookies: { memento_token: token } });

  assert.equal(payload.userId, 'user-123');
});

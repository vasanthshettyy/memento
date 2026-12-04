import test from 'node:test';
import assert from 'node:assert/strict';
import { readAuthUser } from '../routes/auth.js';

test('readAuthUser returns null when the signed cookie is missing', () => {
  assert.equal(readAuthUser({ signedCookies: {} }), null);
});

test('readAuthUser returns null for an invalid signed cookie', () => {
  assert.equal(readAuthUser({ signedCookies: { memento_token: false } }), null);
});

test('readAuthUser returns userId for a valid signed cookie', () => {
  assert.deepEqual(readAuthUser({ signedCookies: { memento_token: 'user-123' } }), {
    userId: 'user-123',
  });
});

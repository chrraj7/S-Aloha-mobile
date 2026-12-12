import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expiryOf, minutesLeft, shouldWarn, WARN_MINUTES } from '../src/sessionExpiry.ts';

const jwt = (payload) => `eyJhbGciOiJIUzI1NiJ9.${Buffer.from(JSON.stringify(payload)).toString('base64url')}.signature`;

test('the expiry of a session token, read from its exp claim', () => {
  assert.equal(expiryOf(jwt({ exp: 1797066000, name: 'demo.user' }))?.toISOString(), new Date(1797066000 * 1000).toISOString());
  // Non-ASCII claims (a display name) do not stop the reading.
  assert.equal(expiryOf(jwt({ exp: 1797066000, displayName: 'Hérilala Rakoto' }))?.getTime(), 1797066000 * 1000);
});

test('no expiry for anything else', () => {
  assert.equal(expiryOf(null), null);
  assert.equal(expiryOf(''), null);
  assert.equal(expiryOf('not-a-jwt'), null);
  assert.equal(expiryOf('a.!!!.c'), null);
  assert.equal(expiryOf(jwt({ name: 'no exp' })), null);
  assert.equal(expiryOf(jwt({ exp: 'soon' })), null);
});

test('minutes left and when to warn', () => {
  const now = new Date('2026-12-12T09:00:00Z');
  assert.equal(minutesLeft(new Date('2026-12-12T10:30:30Z'), now), 90);
  assert.equal(minutesLeft(new Date('2026-12-12T08:00:00Z'), now), 0);
  assert.equal(shouldWarn(new Date('2026-12-12T10:30:00Z'), now), false);
  assert.equal(shouldWarn(new Date(now.getTime() + WARN_MINUTES * 60000), now), true);
  assert.equal(shouldWarn(new Date('2026-12-12T08:59:00Z'), now), true);
  assert.equal(shouldWarn(null, now), false);
});

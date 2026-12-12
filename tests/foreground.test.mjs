import assert from 'node:assert/strict';
import { test } from 'node:test';
import { AWAY_MS, backAfterAway } from '../src/foreground.ts';
import { formatClock } from '../src/time.ts';

test('a screen reads its data again when the app comes back after a while', () => {
  assert.equal(backAfterAway('active', 1000, 1000 + AWAY_MS), true);
  assert.equal(backAfterAway('active', 1000, 1000 + AWAY_MS - 1), false);
  assert.equal(backAfterAway('active', null, 99999999), false);
  assert.equal(backAfterAway('background', 1000, 1000 + AWAY_MS * 10), false);
});

test('the time of an instant in the organisation zone', () => {
  assert.equal(formatClock('2026-12-12T18:04:00Z', 'Indian/Antananarivo'), '21:04');
  assert.equal(formatClock('2026-12-12T23:30:00Z', 'Europe/Paris'), '00:30');
  assert.equal(formatClock(null, 'Europe/Paris'), '—');
});

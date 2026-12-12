import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CONTENT_MAX_WIDTH, readable, tilesPerRow } from '../src/layout.ts';

test('content keeps a readable width, centred', () => {
  assert.deepEqual(readable(), { alignSelf: 'center', maxWidth: CONTENT_MAX_WIDTH, width: '100%' });
  assert.equal(readable(480).maxWidth, 480);
});

test('counters per row: three on a phone, more on a wide screen, five at most', () => {
  assert.equal(tilesPerRow(390), 3);
  assert.equal(tilesPerRow(600), 4);
  assert.equal(tilesPerRow(1024), 5);
  assert.equal(tilesPerRow(1366), 5);
});

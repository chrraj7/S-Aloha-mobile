import assert from 'node:assert/strict';
import { test } from 'node:test';
import { coversScreen } from '../src/privacy.ts';

test('the screen is covered whenever the app is not in front', () => {
  assert.equal(coversScreen('active'), false);
  for (const state of ['inactive', 'background', 'unknown', 'extension', null, undefined]) assert.equal(coversScreen(state), true, String(state));
});

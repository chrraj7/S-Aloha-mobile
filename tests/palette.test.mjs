import assert from 'node:assert/strict';
import { test } from 'node:test';
import { contrast, DARK, LIGHT, preferenceOf, themeOf } from '../src/palette.ts';

test('both palettes have the same tokens', () => {
  assert.deepEqual(Object.keys(LIGHT).sort(), Object.keys(DARK).sort());
  for (const [key, value] of [...Object.entries(LIGHT), ...Object.entries(DARK)]) assert.match(value, /^#[0-9a-f]{6}$/, key);
});

test('text keeps a contrast of 4.5:1 at least on its backgrounds, in both themes (WCAG AA)', () => {
  for (const [name, p] of [['dark', DARK], ['light', LIGHT]]) {
    for (const fg of ['text', 'secondary', 'tertiary', 'accentBlue', 'accentTeal', 'accentAmber', 'accentRed']) {
      for (const bg of ['app', 'surface', 'surfaceRaised']) {
        const ratio = contrast(p[fg], p[bg]);
        assert.ok(ratio >= 4.5, `${name}: ${fg} on ${bg} is ${ratio.toFixed(2)}`);
      }
    }
    // Badges: their text on their soft background.
    for (const [fg, bg] of [['accentBlue', 'accentBlueSoft'], ['accentTeal', 'accentTealSoft'], ['accentAmber', 'accentAmberSoft'], ['accentRed', 'accentRedSoft']]) {
      assert.ok(contrast(p[fg], p[bg]) >= 4.5, `${name}: ${fg} on ${bg} is ${contrast(p[fg], p[bg]).toFixed(2)}`);
    }
    // Primary buttons: their text on the accent.
    assert.ok(contrast(p.onAccent, p.accentBlue) >= 4.5, `${name}: onAccent on accentBlue is ${contrast(p.onAccent, p.accentBlue).toFixed(2)}`);
  }
});

test('the theme: the preference, else the system, dark when the system says nothing', () => {
  assert.equal(themeOf('system', 'light'), 'light');
  assert.equal(themeOf('system', 'dark'), 'dark');
  assert.equal(themeOf('system', null), 'dark');
  assert.equal(themeOf('light', 'dark'), 'light');
  assert.equal(themeOf('dark', 'light'), 'dark');
  assert.deepEqual(['light', 'dark', 'system', 'blue', null].map(preferenceOf), ['light', 'dark', 'system', 'system', 'system']);
  assert.equal(contrast('#000000', '#ffffff').toFixed(0), '21');
});

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { diagnose } from '../src/diagnostics.ts';

const fail = (message, status) => () => Promise.reject(Object.assign(new Error(message), { status }));
const ticks = (...values) => { let i = 0; return () => values[Math.min(i++, values.length - 1)]; };

test('a server that answers, and a valid session', async () => {
  const checks = await diagnose({ organisation: async () => ({}), me: async () => ({ username: 'demo.user', role: 'User' }) }, ticks(1000, 1120));
  assert.deepEqual(checks.map((c) => [c.key, c.ok]), [['server', true], ['session', true]]);
  assert.match(checks[0].detail, /120 ms/);
  assert.match(checks[1].detail, /demo\.user \(User\)/);
});

test('an older Tafarina without the organisation route is still reached', async () => {
  const checks = await diagnose({ organisation: fail('Not found', 404), me: null }, ticks(0, 80));
  assert.equal(checks[0].ok, true);
  assert.match(checks[0].detail, /does not share its organisation/);
  assert.deepEqual(checks[1], { key: 'session', label: 'Session', ok: false, detail: 'Not signed in on this device.' });
});

test('an unreachable server, an expired session', async () => {
  const down = await diagnose({ organisation: fail('Unable to reach the API (https://x). Check the address and network.', 0), me: async () => ({}) });
  assert.equal(down[0].ok, false);
  assert.match(down[0].detail, /Unable to reach/);
  assert.match(down[1].detail, /Not checked/);
  const expired = await diagnose({ organisation: async () => ({}), me: fail('Session expired', 401) });
  assert.equal(expired[1].ok, false);
  assert.match(expired[1].detail, /sign in again/);
});

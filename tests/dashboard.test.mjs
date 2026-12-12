import assert from 'node:assert/strict';
import { test } from 'node:test';
import { countLabel, presetOf, tilesFor } from '../src/dashboard.ts';
import { query } from '../src/http.ts';
import { PRACTICES } from '../src/practices.ts';

const user = { username: 'demo.user', displayName: 'Dora User', role: 'User' };
const manager = { username: 'demo.manager', displayName: 'Marc Manager', role: 'Manager' };

test('counters by role: only managers see the requests to approve', () => {
  assert.deepEqual(tilesFor(user).map((t) => t.key), ['new', 'mine', 'sla', 'requests', 'implement']);
  assert.deepEqual(tilesFor(manager).map((t) => t.key), ['new', 'mine', 'sla', 'approve', 'requests', 'qualify', 'authorise', 'implement']);
  assert.deepEqual(tilesFor({ ...manager, role: 'Admin' }).map((t) => t.key), ['new', 'mine', 'sla', 'approve', 'requests', 'qualify', 'authorise', 'implement']);
  assert.deepEqual(tilesFor(null).map((t) => t.key), ['new', 'mine', 'sla', 'requests', 'implement']);
});

test('a counter and the list it opens use the same filters', () => {
  for (const tile of tilesFor(manager)) {
    const t = tile.target;
    const list = t.register === 'incidents'
      ? { status: t.status || undefined, owner: t.view === 'mine' ? 'me' : undefined, sla: t.view === 'sla' ? 'risque' : undefined }
      : { status: t.status || undefined, owner: t.mine ? 'me' : undefined };
    assert.equal(query(tile.params), query(Object.fromEntries(Object.entries(tile.params).map(([k]) => [k, list[k]]))), tile.key);
    assert.equal(Object.values(list).filter((v) => v !== undefined).length, Object.keys(tile.params).length, tile.key);
    assert.equal(tile.path, t.register === 'incidents' ? '/incidents' : PRACTICES[t.register].path, tile.key);
  }
});

test('the statuses counted are statuses of their register', () => {
  const incidentStatuses = ['Nouveau', 'En cours', 'En attente', 'Résolu', 'Clos'];
  for (const tile of tilesFor(manager)) {
    if (!tile.params.status) continue;
    const practice = Object.values(PRACTICES).find((p) => p.path === tile.path);
    assert.ok((practice ? practice.statuses : incidentStatuses).includes(tile.params.status), tile.key);
  }
});

test('a count is shown as a number, a dash while unknown', () => {
  assert.equal(countLabel(0), '0');
  assert.equal(countLabel(12), '12');
  assert.equal(countLabel(null), '–');
  assert.equal(countLabel(undefined), '–');
  assert.equal(countLabel(Number.NaN), '–');
});

test('filters preset by a route: an unknown status is ignored', () => {
  assert.deepEqual(presetOf({ status: 'Soumise', mine: '1' }, PRACTICES.requests.statuses), { status: 'Soumise', mine: true });
  assert.deepEqual(presetOf({ status: 'Nouveau' }, PRACTICES.requests.statuses), { status: '', mine: false });
  assert.deepEqual(presetOf({}, PRACTICES.requests.statuses), { status: '', mine: false });
  assert.deepEqual(presetOf({ status: ['Soumise'], mine: 'no' }, PRACTICES.requests.statuses), { status: '', mine: false });
});

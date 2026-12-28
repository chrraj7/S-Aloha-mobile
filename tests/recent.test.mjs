import assert from 'node:assert/strict';
import { test } from 'node:test';
import { contains, listOf, MAX_ITEMS, refOf, refreshed, toggled, withFirst } from '../src/recent.ts';

const S = 'https://tafarina.example.org';
const inc = (id, title = `Incident ${id}`) => refOf('incident', { id, reference: `INC-2026-000${id}`, title });

test('a record kept small: its title cut', () => {
  const ref = refOf('problem', { id: 5, reference: 'PRB-2026-0005', title: 'x'.repeat(80), description: 'not kept' });
  assert.equal(ref.title.length, 50);
  assert.deepEqual(Object.keys(ref).sort(), ['id', 'reference', 'title', 'type']);
  // Ten records of the longest kind stay under the 2048 bytes some Android versions accept.
  const full = Array.from({ length: MAX_ITEMS }, (_, i) => refOf('configuration', { id: 100000 + i, reference: 'CHG-2026-00012', title: 'é'.repeat(80) }));
  assert.ok(new TextEncoder().encode(JSON.stringify({ server: S, items: full })).length < 2048);
});

test('recent: the latest first, no duplicate, ten at most', () => {
  let list = listOf(null, S);
  for (let i = 1; i <= 12; i++) list = withFirst(list, inc(i));
  assert.equal(list.items.length, MAX_ITEMS);
  assert.equal(list.items[0].id, 12);
  list = withFirst(list, inc(5));
  assert.deepEqual(list.items.slice(0, 2).map((i) => i.id), [5, 12]);
  assert.equal(list.items.filter((i) => i.id === 5).length, 1);
});

test('pinned: toggled, refreshed, kept per server', () => {
  let list = toggled(listOf(null, S), inc(1));
  assert.equal(contains(list, { type: 'incident', id: 1 }), true);
  assert.equal(contains(list, { type: 'request', id: 1 }), false);
  list = refreshed(list, inc(1, 'Renamed'));
  assert.equal(list.items[0].title, 'Renamed');
  assert.equal(contains(toggled(list, inc(1)), { type: 'incident', id: 1 }), false);
  const text = JSON.stringify(list);
  assert.equal(listOf(text, S).items.length, 1);
  assert.equal(listOf(text, 'https://other.example.org').items.length, 0);
  assert.deepEqual(listOf('{"server":"x"', S).items, []);
});

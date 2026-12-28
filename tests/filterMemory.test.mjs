import assert from 'node:assert/strict';
import { test } from 'node:test';
import { checkedHome, checkedRegister, keptOf, withHome, withRegister } from '../src/filterMemory.ts';

const S = 'https://tafarina.example.org';
const home = { views: { mine: false, major: true, sla: false }, status: 'En cours', sort: 'priority', assignee: { id: 'GRP-SUPPORT', displayName: 'Support', type: 'Group' } };

test('kept filters come back for their server only', () => {
  const text = withRegister(keptOf(withHome(keptOf(null, S), home), S), 'requests', { mine: true, status: 'Soumise', sort: 'dueDate' });
  const kept = keptOf(text, S);
  assert.deepEqual(kept.home, home);
  assert.deepEqual(kept.registers.requests, { mine: true, status: 'Soumise', sort: 'dueDate' });
  // The same server written with another case is the same.
  assert.deepEqual(keptOf(text, S.toUpperCase()).home, home);
  assert.deepEqual(keptOf(text, 'https://other.example.org'), { server: 'https://other.example.org', home: null, registers: {} });
  assert.deepEqual(keptOf('not json', S), { server: S, home: null, registers: {} });
});

test('values are checked against what the register offers today', () => {
  assert.deepEqual(checkedHome({ ...home, status: 'Statut disparu', sort: 'dueDate' }, ['Nouveau', 'En cours'], ['', 'priority', 'status']),
    { ...home, status: '', sort: '' });
  // "Mine" and an assignee exclude each other: "Mine" wins.
  assert.equal(checkedHome({ ...home, views: { ...home.views, mine: true } }, ['En cours'], ['priority']).assignee, null);
  assert.equal(checkedHome(null, [], []), null);
  assert.deepEqual(checkedRegister({ mine: false, status: 'Approuvée', sort: 'priority' }, ['Approuvée'], ['', 'dueDate']), { mine: false, status: 'Approuvée', sort: '' });
  assert.equal(checkedRegister(undefined, [], []), null);
});

test('anything unexpected in the store reads as nothing kept', () => {
  const kept = keptOf(JSON.stringify({ server: S, home: { views: 'x', status: 3, assignee: { id: ' ' } }, registers: { problems: 'x' } }), S);
  assert.deepEqual(kept.home, { views: { mine: false, major: false, sla: false }, status: '', sort: '', assignee: null });
  assert.deepEqual(kept.registers.problems, { mine: false, status: '', sort: '' });
});

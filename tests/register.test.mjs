import assert from 'node:assert/strict';
import { test } from 'node:test';
import { inOrder, isAll, NO_VIEWS, ownerOf, SORTS, toggled, viewsOf } from '../src/register.ts';
import { PRACTICES } from '../src/practices.ts';

const STATUSES = ['Nouveau', 'En cours', 'En attente', 'Résolu', 'Clos'];

test('views combine; "All" is none of them', () => {
  assert.equal(isAll(NO_VIEWS), true);
  const mine = toggled(NO_VIEWS, 'mine');
  assert.deepEqual(mine, { mine: true, major: false, sla: false });
  const mineAndMajor = toggled(mine, 'major');
  assert.deepEqual(mineAndMajor, { mine: true, major: true, sla: false });
  assert.equal(isAll(mineAndMajor), false);
  assert.deepEqual(toggled(mineAndMajor, 'mine'), { mine: false, major: true, sla: false });
  assert.equal(isAll(toggled(mine, 'mine')), true);
  // The views given are not changed.
  assert.deepEqual(NO_VIEWS, { mine: false, major: false, sla: false });
});

test('a counter opens one view', () => {
  assert.deepEqual(viewsOf('all'), NO_VIEWS);
  assert.deepEqual(viewsOf('sla'), { mine: false, major: false, sla: true });
  assert.deepEqual(viewsOf('mine'), { mine: true, major: false, sla: false });
});

test('a page sorted by priority, P1 first, a missing priority last', () => {
  assert.equal(inOrder([{ priority: 'P1' }, { priority: 'P1' }, { priority: 'P2' }, { priority: 'P4' }], 'priority', STATUSES), true);
  assert.equal(inOrder([{ priority: 'P2' }, { priority: 'P1' }], 'priority', STATUSES), false);
  assert.equal(inOrder([{ priority: 'P3' }, { priority: null }], 'priority', STATUSES), true);
  assert.equal(inOrder([{ priority: null }, { priority: 'P3' }], 'priority', STATUSES), false);
});

test('a page sorted by status, in the order of the incident life, an unknown status last', () => {
  assert.equal(inOrder([{ status: 'Nouveau' }, { status: 'En cours' }, { status: 'En cours' }, { status: 'Clos' }], 'status', STATUSES), true);
  assert.equal(inOrder([{ status: 'Résolu' }, { status: 'Nouveau' }], 'status', STATUSES), false);
  assert.equal(inOrder([{ status: 'Clos' }, { status: 'Statut futur' }], 'status', STATUSES), true);
  // Alphabetical order is not the life order: "En attente" comes after "En cours".
  assert.equal(inOrder([{ status: 'En attente' }, { status: 'En cours' }], 'status', STATUSES), false);
});

test('newest first, an empty page or a single incident are always in order', () => {
  assert.equal(inOrder([{ priority: 'P4' }, { priority: 'P1' }], '', STATUSES), true);
  assert.equal(inOrder([], 'priority', STATUSES), true);
  assert.equal(inOrder([{ priority: 'P3' }], 'status', STATUSES), true);
});

test('a page sorted by due date, the nearest first, a record without one last', () => {
  assert.equal(inOrder([{ dueDate: '2026-12-12T08:00:00Z' }, { dueDate: '2026-12-12T09:30:00.1234567Z' }, { dueDate: null }, {}], 'dueDate', STATUSES), true);
  assert.equal(inOrder([{ dueDate: '2026-12-13T08:00:00Z' }, { dueDate: '2026-12-12T08:00:00Z' }], 'dueDate', STATUSES), false);
  assert.equal(inOrder([{ dueDate: null }, { dueDate: '2026-12-12T08:00:00Z' }], 'dueDate', STATUSES), false);
  // Compared as times, not as texts: an offset is read.
  assert.equal(inOrder([{ dueDate: '2026-12-12T10:00:00+03:00' }, { dueDate: '2026-12-12T08:00:00Z' }], 'dueDate', STATUSES), true);
});

test('each register offers the orders its API knows, newest first by default', () => {
  assert.deepEqual(PRACTICES.requests.sorts.map((s) => s.key), ['', 'dueDate', 'status']);
  assert.deepEqual(PRACTICES.problems.sorts.map((s) => s.key), ['', 'priority', 'status']);
  assert.deepEqual(PRACTICES.changes.sorts.map((s) => s.key), ['', 'status']);
  assert.deepEqual(SORTS.map((s) => s.key), ['', 'priority', 'status']);
  // A request register sorted by status, in the order of a request's life.
  assert.equal(inOrder([{ status: 'Soumise' }, { status: 'Approuvée' }, { status: 'Close' }], 'status', PRACTICES.requests.statuses), true);
  assert.equal(inOrder([{ status: 'Close' }, { status: 'Soumise' }], 'status', PRACTICES.requests.statuses), false);
});

test('the owner filter: mine, or a person or a team; mine wins, as the API takes one owner', () => {
  assert.equal(ownerOf(NO_VIEWS, null), undefined);
  assert.equal(ownerOf(NO_VIEWS, { id: 'GRP-SUPPORT' }), 'GRP-SUPPORT');
  assert.equal(ownerOf(NO_VIEWS, { id: ' b.tech ' }), 'b.tech');
  assert.equal(ownerOf({ ...NO_VIEWS, mine: true }, { id: 'GRP-SUPPORT' }), 'me');
  assert.equal(ownerOf({ ...NO_VIEWS, major: true }, { id: 'GRP-SUPPORT' }), 'GRP-SUPPORT');
  assert.equal(ownerOf(NO_VIEWS, { id: '  ' }), undefined);
});

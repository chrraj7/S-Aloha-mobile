import assert from 'node:assert/strict';
import { test } from 'node:test';
import { inOrder, isAll, NO_VIEWS, toggled, viewsOf } from '../src/register.ts';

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

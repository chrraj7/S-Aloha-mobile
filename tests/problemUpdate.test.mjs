import assert from 'node:assert/strict';
import { test } from 'node:test';
import { closureCodesFrom, DEFAULT_PROBLEM_TRANSITIONS as T, missingForProblem, problemActionsFor, problemChangesFor, problemUpdateOf } from '../src/problemUpdate.ts';

const problem = {
  id: 5, reference: 'PRB-2026-0005', title: 'Mail relay saturates', description: 'Since Monday', status: 'En analyse', priority: 'P2',
  impact: 'Élevé', urgency: 'Moyenne', category: 'Messagerie', affectedService: 'Mail', serviceId: 3, perimeterId: 2, source: 'Réactif',
  knownErrorWorkaround: null, rootCause: null, closureCode: null, reopenReason: null,
  ownerType: 'Group', ownerId: 'GRP-MAIL', ownerDisplayName: 'Mail team', createdAt: '2026-12-07T08:00:00Z',
};
const manager = { username: 'm.anager', displayName: 'Marc', role: 'Manager' };
const user = { username: 'a.user', displayName: 'Alice', role: 'User' };
const keys = (p, who = manager) => problemActionsFor(p, who, T).map((a) => a.key);

test('an update carries every field of the problem unchanged, and nothing the API computes', () => {
  assert.deepEqual(problemUpdateOf(problem), {
    title: 'Mail relay saturates', description: 'Since Monday', status: null, impact: 'Élevé', urgency: 'Moyenne', category: 'Messagerie',
    affectedService: 'Mail', knownErrorWorkaround: null, rootCause: null, closureCode: null, perimeterId: 2,
    ownerType: 'Group', ownerId: 'GRP-MAIL', ownerDisplayName: 'Mail team', reopenReason: null, serviceId: 3, source: 'Réactif',
  });
  for (const field of ['id', 'reference', 'priority', 'createdAt']) assert.equal(field in problemUpdateOf(problem), false, field);
  // Category and service are texts for the API, even empty.
  assert.deepEqual([problemUpdateOf({ id: 1 }).category, problemUpdateOf({ id: 1 }).affectedService], ['', '']);
});

test('actions by status, for a manager only', () => {
  assert.deepEqual(keys({ ...problem, status: 'Nouveau' }), ['take', 'analyse', 'close']);
  assert.deepEqual(keys(problem), ['take', 'knownError', 'resolve']);
  assert.deepEqual(keys({ ...problem, status: 'Erreur connue' }), ['take', 'resolve', 'close']);
  assert.deepEqual(keys({ ...problem, status: 'Résolu' }), ['close', 'reopen']);
  assert.deepEqual(keys({ ...problem, status: 'Clos' }), ['reopen']);
  assert.deepEqual(keys({ ...problem, ownerType: 'User', ownerId: 'M.Anager' }), ['knownError', 'resolve']);
  assert.deepEqual(keys(problem, user), []);
  assert.deepEqual(problemActionsFor(problem, null, T), []);
  // The status graph of the API decides.
  assert.deepEqual(problemActionsFor(problem, manager, { 'En analyse': ['Résolu'] }).map((a) => a.key), ['take', 'resolve']);
});

test('closure codes by the status the problem leaves', () => {
  assert.deepEqual(closureCodesFrom('Résolu'), ['Corrigé']);
  assert.deepEqual(closureCodesFrom('Erreur connue'), ['Erreur connue acceptée']);
  assert.deepEqual(closureCodesFrom('Nouveau'), ['Doublon', 'Non retenu']);
});

test('what each action asks, and what it changes', () => {
  const action = (key) => problemActionsFor({ ...problem, status: key === 'close' ? 'Résolu' : key === 'reopen' ? 'Clos' : problem.status }, manager, T).find((a) => a.key === key);
  assert.match(missingForProblem(action('knownError'), {}), /workaround/);
  assert.match(missingForProblem(action('resolve'), { rootCause: ' ' }), /root cause/);
  assert.match(missingForProblem(action('close'), {}), /closure code/);
  assert.match(missingForProblem(action('reopen'), {}), /reopened/);
  assert.equal(missingForProblem(action('resolve'), { rootCause: 'Queue too small' }), null);
  assert.deepEqual(problemChangesFor('take', manager), { ownerType: 'User', ownerId: 'm.anager', ownerDisplayName: 'Marc' });
  assert.deepEqual(problemChangesFor('analyse', manager), { status: 'En analyse' });
  assert.deepEqual(problemChangesFor('knownError', manager, { workaround: ' Restart the relay ' }), { status: 'Erreur connue', knownErrorWorkaround: 'Restart the relay' });
  assert.deepEqual(problemChangesFor('resolve', manager, { rootCause: 'Queue too small' }), { status: 'Résolu', rootCause: 'Queue too small' });
  assert.deepEqual(problemChangesFor('close', manager, { closureCode: 'Corrigé' }), { status: 'Clos', closureCode: 'Corrigé' });
  assert.deepEqual(problemChangesFor('reopen', manager, { reopenReason: 'It came back' }), { status: 'En analyse', reopenReason: 'It came back' });
});

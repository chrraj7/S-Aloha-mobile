import assert from 'node:assert/strict';
import { test } from 'node:test';
import { changeActionsFor, changeChangesFor, changeUpdateOf, DEFAULT_CHANGE_TRANSITIONS as T, missingForChange, needsReview } from '../src/changeUpdate.ts';

const change = {
  id: 9, reference: 'CHG-2026-0009', title: 'Replace the mail relay', description: 'Old hardware', status: 'Demandé',
  changeType: 'Normal', risk: 'Moyen', plannedStart: null, plannedEnd: null, implementationPlan: null, backoutPlan: null,
  outcome: null, rejectionReason: null, perimeterId: 2, actualStart: null, actualEnd: null, pirNotes: null, standardModelId: null,
  conflictComment: null, ownerType: 'User', ownerId: 'b.tech', ownerDisplayName: 'Bruno', requiresCab: false, createdAt: '2026-12-07T08:00:00Z',
};
const manager = { username: 'm.anager', displayName: 'Marc', role: 'Manager' };
const user = { username: 'b.tech', displayName: 'Bruno', role: 'User' };
const keys = (c, who = manager) => changeActionsFor(c, who, T).map((a) => a.key);
const action = (status, key, who = manager) => changeActionsFor({ ...change, status }, who, T).find((a) => a.key === key);

test('an update carries every field of the change, and nothing the API computes', () => {
  const body = changeUpdateOf(change);
  assert.deepEqual(Object.keys(body).sort(), ['actualEnd', 'actualStart', 'backoutPlan', 'changeType', 'conflictComment', 'description', 'implementationPlan', 'outcome', 'ownerDisplayName', 'ownerId', 'ownerType', 'perimeterId', 'pirNotes', 'plannedEnd', 'plannedStart', 'rejectionReason', 'risk', 'standardModelId', 'status', 'title']);
  assert.equal(body.status, null);
  assert.equal(body.perimeterId, 2);
  for (const field of ['id', 'reference', 'requiresCab', 'createdAt']) assert.equal(field in body, false, field);
});

test('actions by status; authorising and rejecting for managers', () => {
  assert.deepEqual(keys(change), ['assess']);
  assert.deepEqual(keys({ ...change, status: 'Évalué' }), ['authorise', 'reject']);
  assert.deepEqual(keys({ ...change, status: 'Évalué' }, user), []);
  assert.deepEqual(keys({ ...change, status: 'Autorisé' }, user), ['schedule']);
  assert.deepEqual(keys({ ...change, status: 'Planifié' }, user), ['implement']);
  assert.deepEqual(keys({ ...change, status: 'Mis en œuvre' }, user), ['close']);
  assert.deepEqual(keys({ ...change, status: 'Clos' }), []);
  assert.deepEqual(changeActionsFor(change, null, T), []);
});

test('what each action asks', () => {
  assert.match(missingForChange(action('Demandé', 'assess'), { implementationPlan: 'Steps' }, change), /back-out/);
  assert.equal(missingForChange(action('Demandé', 'assess'), { implementationPlan: 'Steps', backoutPlan: 'Revert' }, change), null);
  assert.match(missingForChange(action('Évalué', 'reject'), {}, change), /rejected/);
  assert.match(missingForChange(action('Autorisé', 'schedule'), { plannedStart: '2026-12-20T19:00:00.000Z' }, change), /planned start and end/);
  assert.match(missingForChange(action('Autorisé', 'schedule'), { plannedStart: '2026-12-20T19:00:00.000Z', plannedEnd: '2026-12-20T18:00:00.000Z' }, change), /after/);
  assert.equal(missingForChange(action('Autorisé', 'schedule'), { plannedStart: '2026-12-20T19:00:00.000Z', plannedEnd: '2026-12-20T20:30:00.000Z' }, change), null);
  assert.match(missingForChange(action('Mis en œuvre', 'close'), {}, change), /outcome/);
  assert.equal(missingForChange(action('Mis en œuvre', 'close'), { outcome: 'Réussi' }, change), null);
  // A failed or emergency change is closed with its review.
  assert.match(missingForChange(action('Mis en œuvre', 'close'), { outcome: 'Échoué' }, change), /post-implementation review/);
  assert.equal(needsReview({ ...change, changeType: 'Urgent' }, 'Réussi'), true);
  assert.equal(needsReview(change, 'Réussi'), false);
});

test('what each action changes; start and end of the implementation dated once', () => {
  const now = new Date('2026-12-20T19:05:00Z');
  assert.deepEqual(changeChangesFor('assess', change, { implementationPlan: ' Steps ', backoutPlan: ' Revert ' }), { status: 'Évalué', implementationPlan: 'Steps', backoutPlan: 'Revert' });
  assert.deepEqual(changeChangesFor('authorise', change), { status: 'Autorisé' });
  assert.deepEqual(changeChangesFor('schedule', change, { plannedStart: 'a', plannedEnd: 'b' }), { status: 'Planifié', plannedStart: 'a', plannedEnd: 'b' });
  assert.deepEqual(changeChangesFor('implement', change, {}, now), { status: 'Mis en œuvre', actualStart: '2026-12-20T19:05:00.000Z' });
  assert.deepEqual(changeChangesFor('implement', { ...change, actualStart: '2026-12-20T19:00:00Z' }, {}, now).actualStart, '2026-12-20T19:00:00Z');
  assert.deepEqual(changeChangesFor('close', change, { outcome: 'Échoué', pirNotes: ' Disk full ' }, now), { status: 'Clos', outcome: 'Échoué', actualEnd: '2026-12-20T19:05:00.000Z', pirNotes: 'Disk full' });
  assert.equal('pirNotes' in changeChangesFor('close', change, { outcome: 'Réussi' }, now), false);
});

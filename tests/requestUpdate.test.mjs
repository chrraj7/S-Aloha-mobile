import assert from 'node:assert/strict';
import { test } from 'node:test';
import { canAddTask, canRate, canRequalify, missingForRequalify, requalifyOf, taskOwnerOf, catalogHint, EMPTY_REQUEST, missingForNewRequest, newRequestOf, DEFAULT_REQUEST_TRANSITIONS as T, isTaskOpen, missingForRequest, newTaskOf, taskMovesFor, taskUpdateOf, requestActionsFor, requestChangesFor, requestUpdateOf } from '../src/requestUpdate.ts';

const request = {
  id: 3, reference: 'REQ-2026-0003', title: 'ERP access', description: 'Read-only profile', status: 'Soumise',
  requestedItem: 'ERP access', requestedFor: 'a.user', requestedForDisplayName: 'Alice User', dueDate: '2026-10-15T10:36:12.1234567Z',
  rejectionReason: null, contestReason: null, perimeterId: 2, serviceId: 5, affectedService: 'ERP',
  ownerType: null, ownerId: null, ownerDisplayName: null, createdBy: 'demo.user', createdByDisplayName: 'Dora User',
  catalogItemId: 4, approvedAt: null, overdue: true,
};
const user = { username: 'Demo.User', displayName: 'Dora User', role: 'User' };
const tech = { username: 'b.tech', displayName: 'Bob Tech', role: 'User' };
const manager = { username: 'demo.manager', displayName: 'Marc Manager', role: 'Manager' };
const keys = (r, who) => requestActionsFor(r, who, T).map((a) => a.key);

test('an update carries every field of the request unchanged, the due time to the digit', () => {
  assert.deepEqual(requestUpdateOf(request), {
    title: 'ERP access', description: 'Read-only profile', status: null, ownerType: null, ownerId: null, ownerDisplayName: null,
    requestedItem: 'ERP access', requestedFor: 'a.user', requestedForDisplayName: 'Alice User', dueDate: '2026-10-15T10:36:12.1234567Z',
    rejectionReason: null, perimeterId: 2, serviceId: 5, affectedService: 'ERP', contestReason: null,
  });
});

test('fields that only the API sets are never sent', () => {
  const body = requestUpdateOf(request);
  for (const field of ['id', 'reference', 'catalogItemId', 'approvedAt', 'overdue', 'createdBy']) assert.equal(field in body, false, field);
  assert.equal(Object.values(requestUpdateOf({ id: 1 })).includes(undefined), false);
});

test('submitted: a manager approves or rejects; the requester may cancel', () => {
  assert.deepEqual(keys(request, manager), ['approve', 'reject', 'cancel']);
  assert.deepEqual(keys(request, user), ['cancel']);
  assert.deepEqual(keys(request, tech), []);
  assert.deepEqual(keys(request, null), []);
});

test('approved: the owner starts, someone else takes it', () => {
  const approved = { ...request, status: 'Approuvée' };
  assert.deepEqual(keys(approved, tech), ['take']);
  assert.deepEqual(keys({ ...approved, ownerType: 'User', ownerId: 'B.Tech' }, tech), ['start']);
  assert.deepEqual(keys({ ...approved, ownerType: 'Group', ownerId: 'GRP-ERP' }, tech), ['start', 'take']);
  assert.deepEqual(keys({ ...approved, ownerType: 'User', ownerId: 'someone' }, manager), ['take', 'cancel']);
});

test('in progress: the owner or a manager marks it fulfilled', () => {
  const running = { ...request, status: 'En cours', ownerType: 'User', ownerId: 'b.tech' };
  assert.deepEqual(keys(running, tech), ['fulfil']);
  assert.deepEqual(keys(running, manager), ['fulfil']);
  assert.deepEqual(keys(running, user), []);
});

test('fulfilled: requester confirms or contests, beneficiary contests', () => {
  const fulfilled = { ...request, status: 'Satisfaite' };
  assert.deepEqual(keys(fulfilled, user), ['confirm', 'contest']);
  assert.deepEqual(keys(fulfilled, { username: 'a.user', displayName: 'Alice User', role: 'User' }), ['contest']);
  assert.deepEqual(keys(fulfilled, tech), []);
  assert.deepEqual(keys({ ...request, status: 'Close' }, manager), []);
  assert.deepEqual(keys({ ...request, status: 'Rejetée' }, manager), []);
});

test('the status graph of the API decides', () => {
  assert.deepEqual(requestActionsFor(request, manager, { Soumise: ['Approuvée'] }).map((a) => a.key), ['approve']);
  assert.deepEqual(requestActionsFor({ ...request, status: 'Statut futur' }, manager, T), []);
});

test('reasons are required before sending', () => {
  const reject = { key: 'reject', label: 'Reject', input: 'rejectionReason' };
  const contest = { key: 'contest', label: 'Contest', input: 'contestReason' };
  assert.match(missingForRequest(reject, { rejectionReason: '  ' }), /why/);
  assert.equal(missingForRequest(reject, { rejectionReason: 'Out of scope' }), null);
  assert.match(missingForRequest(contest, {}), /match/);
  assert.equal(missingForRequest({ key: 'approve', label: 'Approve' }, {}), null);
});

test('changes of each action', () => {
  assert.deepEqual(requestChangesFor('approve', manager), { status: 'Approuvée' });
  assert.deepEqual(requestChangesFor('reject', manager, { rejectionReason: ' Out of scope ' }), { status: 'Rejetée', rejectionReason: 'Out of scope' });
  assert.deepEqual(requestChangesFor('take', tech), { status: 'En cours', ownerType: 'User', ownerId: 'b.tech', ownerDisplayName: 'Bob Tech' });
  assert.deepEqual(requestChangesFor('start', tech), { status: 'En cours' });
  assert.deepEqual(requestChangesFor('fulfil', tech), { status: 'Satisfaite' });
  assert.deepEqual(requestChangesFor('contest', user, { contestReason: ' Wrong profile ' }), { status: 'En cours', contestReason: 'Wrong profile' });
  assert.deepEqual(requestChangesFor('confirm', user), { status: 'Close' });
  assert.deepEqual(requestChangesFor('cancel', user), { status: 'Annulée' });
  assert.equal(requestUpdateOf(request, requestChangesFor('approve', manager)).dueDate, request.dueDate);
});

const task = { id: 8, title: 'Create the account', status: 'À faire', ownerType: 'Group', ownerId: 'GRP-ERP', ownerDisplayName: 'GRP-ERP', fromCatalog: true };

test('a task keeps its title and owner when it moves', () => {
  assert.deepEqual(taskUpdateOf(task, 'Terminée'), { title: 'Create the account', ownerType: 'Group', ownerId: 'GRP-ERP', ownerDisplayName: 'GRP-ERP', status: 'Terminée' });
  assert.deepEqual(taskUpdateOf({ id: 1, title: 'x', status: 'À faire' }, 'En cours'), { title: 'x', ownerType: null, ownerId: null, ownerDisplayName: null, status: 'En cours' });
  assert.deepEqual(newTaskOf('  Order the laptop '), { title: 'Order the laptop', ownerType: null, ownerId: null, ownerDisplayName: null, status: 'À faire' });
});

test('moves of a task, by its status', () => {
  const moves = (status, request = 'En cours') => taskMovesFor({ ...task, status }, request).map((m) => m.status);
  assert.deepEqual(moves('À faire'), ['En cours', 'Terminée', 'Annulée']);
  assert.deepEqual(moves('En cours'), ['Terminée', 'Annulée']);
  assert.deepEqual(moves('Terminée'), ['À faire']);
  assert.deepEqual(moves('Annulée'), ['À faire']);
  assert.deepEqual(moves('Statut futur'), []);
  // The API refuses any change once the request is finished.
  for (const done of ['Satisfaite', 'Close', 'Rejetée', 'Annulée']) assert.deepEqual(moves('À faire', done), []);
  assert.deepEqual(moves('À faire', 'Approuvée'), ['En cours', 'Terminée', 'Annulée']);
});

test('open tasks, and when a task can be added', () => {
  assert.equal(isTaskOpen(task), true);
  assert.equal(isTaskOpen({ ...task, status: 'En cours' }), true);
  assert.equal(isTaskOpen({ ...task, status: 'Terminée' }), false);
  assert.equal(isTaskOpen({ ...task, status: 'Annulée' }), false);
  assert.equal(canAddTask('Approuvée'), true);
  assert.equal(canAddTask('En cours'), true);
  assert.equal(canAddTask('Soumise'), false);
  assert.equal(canAddTask('Satisfaite'), false);
});

test('rating: a closed request, by its requester or beneficiary, once', () => {
  const closed = { ...request, status: 'Close' };
  assert.equal(canRate(closed, user), true);
  assert.equal(canRate(closed, { username: 'A.User', displayName: 'Alice User', role: 'User' }), true);
  assert.equal(canRate(closed, manager), false);
  assert.equal(canRate(closed, null), false);
  assert.equal(canRate({ ...closed, satisfactionAt: '2026-12-12T08:00:00Z' }, user), false);
  assert.equal(canRate({ ...request, status: 'Satisfaite' }, user), false);
});

const model = { id: 4, name: 'Laptop', description: 'Standard laptop', requiresApproval: true, targetHours: 16 };

test('a new request needs a model, or what is asked and a title', () => {
  assert.match(missingForNewRequest(EMPTY_REQUEST, 1), /what you need/);
  assert.match(missingForNewRequest({ ...EMPTY_REQUEST, requestedItem: 'Mouse' }, 1), /title/);
  assert.equal(missingForNewRequest({ ...EMPTY_REQUEST, requestedItem: 'Mouse', title: 'Wireless mouse' }, 1), null);
  assert.equal(missingForNewRequest({ ...EMPTY_REQUEST, catalogItemId: 4 }, 1), null);
  assert.match(missingForNewRequest({ ...EMPTY_REQUEST, catalogItemId: 4, title: 'x'.repeat(201) }, 1), /200/);
  assert.match(missingForNewRequest({ ...EMPTY_REQUEST, catalogItemId: 4 }, 2), /perimeter/);
  assert.equal(missingForNewRequest({ ...EMPTY_REQUEST, catalogItemId: 4, perimeterId: 3 }, 2), null);
});

test('the body of a new request: the model gives the title when there is none, the API the rest', () => {
  assert.deepEqual(newRequestOf({ ...EMPTY_REQUEST, catalogItemId: 4, description: ' For the new hire ' }, model), {
    title: 'Laptop', description: 'For the new hire', status: null, ownerType: null, ownerId: null, ownerDisplayName: null,
    requestedItem: null, requestedFor: null, requestedForDisplayName: null, dueDate: null, rejectionReason: null,
    perimeterId: null, serviceId: null, affectedService: null, contestReason: null, catalogItemId: 4,
  });
  const free = newRequestOf({ ...EMPTY_REQUEST, title: ' Wireless mouse ', requestedItem: ' Mouse ', perimeterId: 2 }, null);
  assert.deepEqual([free.title, free.requestedItem, free.catalogItemId, free.perimeterId], ['Wireless mouse', 'Mouse', null, 2]);
  assert.equal(newRequestOf({ ...EMPTY_REQUEST, catalogItemId: 4, title: 'Laptop for Alice' }, model).title, 'Laptop for Alice');
});

test('what a model promises', () => {
  assert.equal(catalogHint(model), "Needs a manager's approval · due within 16 service hours once approved");
  assert.equal(catalogHint({ id: 1, name: 'Badge', requiresApproval: false, targetHours: 1 }), 'Approved at once · due within 1 service hour');
  assert.equal(catalogHint({ id: 1, name: 'Badge' }), "Needs a manager's approval");
});

test('a request for someone else names them; for oneself, the API names the user', () => {
  const forAlice = newRequestOf({ ...EMPTY_REQUEST, requestedItem: 'Mouse', title: 'Mouse', requestedFor: ' a.user ', requestedForDisplayName: 'Alice User' }, null);
  assert.deepEqual([forAlice.requestedFor, forAlice.requestedForDisplayName], ['a.user', 'Alice User']);
  const noName = newRequestOf({ ...EMPTY_REQUEST, requestedItem: 'Mouse', title: 'Mouse', requestedFor: 'b.tech', requestedForDisplayName: ' ' }, null);
  assert.equal(noName.requestedForDisplayName, 'b.tech');
  const mine = newRequestOf({ ...EMPTY_REQUEST, requestedItem: 'Mouse', title: 'Mouse', requestedForDisplayName: 'Stale name' }, null);
  assert.deepEqual([mine.requestedFor, mine.requestedForDisplayName], [null, null]);
});

test('a task is given to a person or a group, its title and status unchanged', () => {
  const task = { id: 4, title: 'Prepare the laptop', status: 'En cours', ownerType: null, ownerId: null, ownerDisplayName: null };
  assert.deepEqual(taskOwnerOf(task, { id: 'GRP-SUPPORT', displayName: 'Support', type: 'Group' }),
    { title: 'Prepare the laptop', ownerType: 'Group', ownerId: 'GRP-SUPPORT', ownerDisplayName: 'Support', status: 'En cours' });
  assert.deepEqual(taskOwnerOf(task, { id: ' b.tech ', displayName: '', type: 'User' }).ownerDisplayName, 'b.tech');
});

test('who requalifies a request, and when (REQ-12, as cancelling)', () => {
  const requester = { username: 'a.user', displayName: 'Alice', role: 'User' };
  const other = { username: 'b.user', displayName: 'Bob', role: 'User' };
  const manager = { username: 'm.anager', displayName: 'Marc', role: 'Manager' };
  const req = (status) => ({ id: 1, status, createdBy: 'A.User' });
  for (const status of ['Soumise', 'Approuvée']) {
    assert.equal(canRequalify(req(status), requester), true, status);
    assert.equal(canRequalify(req(status), manager), true, status);
    assert.equal(canRequalify(req(status), other), false, status);
  }
  for (const status of ['En cours', 'Satisfaite', 'Close', 'Annulée']) assert.equal(canRequalify(req(status), manager), false, status);
  assert.equal(canRequalify(req('Soumise'), null), false);
  assert.match(missingForRequalify(null, 'x'), /incident or a change/);
  assert.match(missingForRequalify('change', '  '), /non-standard/);
  assert.equal(missingForRequalify('incident', 'Outage, not a request'), null);
  assert.deepEqual(requalifyOf('change', ' Needs the advisory board '), { target: 'change', reason: 'Needs the advisory board' });
});

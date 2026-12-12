import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DEFAULT_REQUEST_TRANSITIONS as T, missingForRequest, requestActionsFor, requestChangesFor, requestUpdateOf } from '../src/requestUpdate.ts';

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

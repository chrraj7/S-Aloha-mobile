import assert from 'node:assert/strict';
import { test } from 'node:test';
import { actionsFor, changesFor, DEFAULT_TRANSITIONS, isMine, missingFor, updateOf } from '../src/incidentUpdate.ts';

const incident = {
  id: 7, reference: 'INC-2026-0007', title: 'VPN down', description: 'Since 8 am', status: 'En cours', priority: 'P2',
  impact: 'Élevé', urgency: 'Moyenne', category: 'Réseau', affectedService: 'VPN', serviceId: 3, perimeterId: 2,
  isMajor: false, isSecurity: true, channel: 'Téléphone', callerId: 'a.user', callerDisplayName: 'Alice User',
  ownerType: 'Group', ownerId: 'GRP-SUPPORT', ownerDisplayName: 'GRP-SUPPORT', escalationReason: 'Network team',
  occurredAt: '2026-12-07T07:00:00Z', resolution: null, resolutionCode: null, reopenReason: null, onHoldReason: null,
  createdAt: '2026-12-07T08:00:00Z', slaState: 'Dans le SLA',
};
const me = { username: 'Demo.User', displayName: 'Dora User', role: 'User' };
const manager = { username: 'demo.manager', displayName: 'Marc Manager', role: 'Manager' };
const keys = (i, who = me) => actionsFor(i, who, DEFAULT_TRANSITIONS).map((a) => a.key);

test('an update carries every field of the incident unchanged', () => {
  assert.deepEqual(updateOf(incident), {
    title: 'VPN down', description: 'Since 8 am', status: null,
    ownerType: 'Group', ownerId: 'GRP-SUPPORT', ownerDisplayName: 'GRP-SUPPORT',
    impact: 'Élevé', urgency: 'Moyenne', category: 'Réseau', affectedService: 'VPN', isMajor: false,
    resolution: null, resolutionCode: null, reopenReason: null, occurredAt: '2026-12-07T07:00:00Z',
    perimeterId: 2, serviceId: 3, onHoldReason: null, isSecurity: true, channel: 'Téléphone',
    callerId: 'a.user', callerDisplayName: 'Alice User', escalationReason: 'Network team',
  });
});

test('fields that only the API computes are never sent', () => {
  const body = updateOf(incident);
  for (const field of ['id', 'reference', 'priority', 'slaState', 'createdAt']) assert.equal(field in body, false, field);
});

test('a change replaces its fields only', () => {
  const body = updateOf(incident, { status: 'En attente', onHoldReason: 'Attente fournisseur' });
  assert.equal(body.status, 'En attente');
  assert.equal(body.onHoldReason, 'Attente fournisseur');
  assert.equal(body.callerId, 'a.user');
});

test('an incident with missing fields still gives a complete body', () => {
  const body = updateOf({ id: 1 });
  assert.equal(body.title, '');
  assert.equal(body.isMajor, false);
  assert.equal(body.isSecurity, null);
  assert.equal(Object.values(body).includes(undefined), false);
});

test('mine: assigned in person, whatever the case; a group of the same name is not', () => {
  assert.equal(isMine({ id: 1, ownerType: 'User', ownerId: 'demo.user' }, me), true);
  assert.equal(isMine({ id: 1, ownerType: 'Group', ownerId: 'demo.user' }, me), false);
  assert.equal(isMine({ id: 1, ownerType: 'User', ownerId: 'other' }, me), false);
  assert.equal(isMine({ id: 1 }, me), false);
  assert.equal(isMine({ id: 1, ownerType: 'User', ownerId: 'demo.user' }, null), false);
});

test('actions by status', () => {
  assert.deepEqual(keys({ ...incident, status: 'Nouveau' }), ['take', 'resolve']);
  assert.deepEqual(keys({ ...incident, status: 'Nouveau', ownerType: 'User', ownerId: 'demo.user' }), ['start', 'resolve']);
  assert.deepEqual(keys(incident), ['take', 'hold', 'resolve']);
  assert.deepEqual(keys({ ...incident, ownerType: 'User', ownerId: 'demo.user' }), ['hold', 'resolve']);
  assert.deepEqual(keys({ ...incident, status: 'En attente', ownerType: 'User', ownerId: 'demo.user' }), ['resume']);
  assert.deepEqual(keys({ ...incident, status: 'Résolu' }), ['reopen']);
  assert.deepEqual(keys({ ...incident, status: 'Résolu' }, manager), ['reopen', 'close']);
  assert.deepEqual(keys({ ...incident, status: 'Clos' }, manager), []);
});

test('"Take it" on a new incident, "Assign to me" afterwards', () => {
  assert.equal(actionsFor({ ...incident, status: 'Nouveau' }, me, DEFAULT_TRANSITIONS)[0].label, 'Take it');
  assert.equal(actionsFor(incident, me, DEFAULT_TRANSITIONS)[0].label, 'Assign to me');
});

test('the status graph of the API decides: an unknown status offers no move', () => {
  assert.deepEqual(keys({ ...incident, status: 'Statut futur', ownerType: 'User', ownerId: 'demo.user' }), []);
  assert.deepEqual(actionsFor({ ...incident, status: 'Résolu' }, manager, { 'Résolu': ['En cours'] }).map((a) => a.key), ['reopen']);
});

test('taking a new incident assigns it and starts it; taking a started one only assigns it', () => {
  assert.deepEqual(changesFor('take', { ...incident, status: 'Nouveau' }, me),
    { ownerType: 'User', ownerId: 'Demo.User', ownerDisplayName: 'Dora User', status: 'En cours' });
  assert.deepEqual(changesFor('take', incident, me), { ownerType: 'User', ownerId: 'Demo.User', ownerDisplayName: 'Dora User' });
});

test('changes of the other actions', () => {
  assert.deepEqual(changesFor('hold', incident, me, { onHoldReason: 'Attente utilisateur' }), { status: 'En attente', onHoldReason: 'Attente utilisateur' });
  assert.deepEqual(changesFor('resume', incident, me), { status: 'En cours' });
  assert.deepEqual(changesFor('resolve', incident, me, { resolution: ' Restarted ', resolutionCode: 'Correctif appliqué' }),
    { status: 'Résolu', resolution: 'Restarted', resolutionCode: 'Correctif appliqué' });
  assert.deepEqual(changesFor('reopen', incident, me, { reopenReason: ' Still down ' }), { status: 'En cours', reopenReason: 'Still down' });
  assert.deepEqual(changesFor('close', incident, manager), { status: 'Clos' });
});

test('what an action asks before it is sent', () => {
  const [hold, resolve] = actionsFor({ ...incident, ownerType: 'User', ownerId: 'demo.user' }, me, DEFAULT_TRANSITIONS);
  assert.match(missingFor(hold, {}), /waiting/);
  assert.equal(missingFor(hold, { onHoldReason: 'Attente utilisateur' }), null);
  assert.match(missingFor(resolve, { resolution: '  ', resolutionCode: 'Doublon' }), /resolution/);
  assert.match(missingFor(resolve, { resolution: 'Done' }), /code/);
  assert.equal(missingFor(resolve, { resolution: 'Done', resolutionCode: 'Contournement' }), null);
  assert.equal(missingFor({ key: 'resume', label: 'Resume' }, {}), null);
});

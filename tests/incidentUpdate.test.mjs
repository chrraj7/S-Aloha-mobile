import assert from 'node:assert/strict';
import { test } from 'node:test';
import { actionsFor, canEdit, quickActionFor, canRemoveComment, changesFor, createOf, DEFAULT_TRANSITIONS, editChanges, EMPTY_INCIDENT, formOf, isEdited, isMine, majorNotice, missingFor, missingForNew, needsEscalationReason, updateOf } from '../src/incidentUpdate.ts';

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
  assert.deepEqual(keys({ ...incident, status: 'Nouveau' }), ['take', 'assign', 'resolve']);
  assert.deepEqual(keys({ ...incident, status: 'Nouveau', ownerType: 'User', ownerId: 'demo.user' }), ['assign', 'start', 'resolve']);
  assert.deepEqual(keys(incident), ['take', 'assign', 'hold', 'resolve']);
  assert.deepEqual(keys({ ...incident, ownerType: 'User', ownerId: 'demo.user' }), ['assign', 'hold', 'resolve']);
  assert.deepEqual(keys({ ...incident, status: 'En attente', ownerType: 'User', ownerId: 'demo.user' }), ['assign', 'resume']);
  assert.deepEqual(keys({ ...incident, status: 'Résolu' }), ['reopen']);
  assert.deepEqual(keys({ ...incident, status: 'Résolu' }, manager), ['reopen', 'close']);
  assert.deepEqual(keys({ ...incident, status: 'Clos' }, manager), []);
});

test('"Take it" on a new incident, "Assign to me" afterwards', () => {
  assert.equal(actionsFor({ ...incident, status: 'Nouveau' }, me, DEFAULT_TRANSITIONS)[0].label, 'Take it');
  assert.equal(actionsFor(incident, me, DEFAULT_TRANSITIONS)[0].label, 'Assign to me');
});

test('the status graph of the API decides: an unknown status offers no move', () => {
  // Assigning is not a move of the status graph: it stays offered.
  assert.deepEqual(keys({ ...incident, status: 'Statut futur', ownerType: 'User', ownerId: 'demo.user' }), ['assign']);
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
  const [, hold, resolve] = actionsFor({ ...incident, ownerType: 'User', ownerId: 'demo.user' }, me, DEFAULT_TRANSITIONS);
  assert.match(missingFor(hold, {}), /waiting/);
  assert.equal(missingFor(hold, { onHoldReason: 'Attente utilisateur' }), null);
  assert.match(missingFor(resolve, { resolution: '  ', resolutionCode: 'Doublon' }), /resolution/);
  assert.match(missingFor(resolve, { resolution: 'Done' }), /code/);
  assert.equal(missingFor(resolve, { resolution: 'Done', resolutionCode: 'Contournement' }), null);
  assert.equal(missingFor({ key: 'resume', label: 'Resume' }, {}), null);
});

test('assigning to someone else: a person needs no reason, another group does (INC-17)', () => {
  const assign = { key: 'assign', label: 'Assign…', input: 'assignee' };
  const person = { id: 'b.tech', displayName: 'Bob Tech', type: 'User' };
  const group = { id: 'GRP-RESEAU', displayName: 'GRP-RESEAU', type: 'Group' };
  assert.match(missingFor(assign, {}, incident), /person or a group/);
  assert.equal(missingFor(assign, { assignee: person }, incident), null);
  assert.match(missingFor(assign, { assignee: group }, incident), /why/i);
  assert.equal(missingFor(assign, { assignee: group, escalationReason: 'Network fault' }, incident), null);
  // The group that already has the incident: nothing to explain.
  assert.equal(needsEscalationReason(incident, { id: 'grp-support', displayName: 'GRP-SUPPORT', type: 'Group' }), false);
  assert.deepEqual(changesFor('assign', incident, me, { assignee: person }), { ownerType: 'User', ownerId: 'b.tech', ownerDisplayName: 'Bob Tech' });
  assert.deepEqual(changesFor('assign', incident, me, { assignee: group, escalationReason: ' Network fault ' }),
    { ownerType: 'Group', ownerId: 'GRP-RESEAU', ownerDisplayName: 'GRP-RESEAU', escalationReason: 'Network fault' });
  // Without a new reason, the one already on the incident is carried unchanged.
  assert.equal(updateOf(incident, changesFor('assign', incident, me, { assignee: person })).escalationReason, 'Network team');
});

test('a new incident: title required, perimeter when there is a choice', () => {
  assert.match(missingForNew(EMPTY_INCIDENT, 1), /title/);
  assert.match(missingForNew({ ...EMPTY_INCIDENT, title: 'x'.repeat(201) }, 1), /200/);
  assert.equal(missingForNew({ ...EMPTY_INCIDENT, title: 'Printer down' }, 1), null);
  assert.equal(missingForNew({ ...EMPTY_INCIDENT, title: 'Printer down' }, 0), null);
  assert.match(missingForNew({ ...EMPTY_INCIDENT, title: 'Printer down' }, 2), /perimeter/);
  assert.equal(missingForNew({ ...EMPTY_INCIDENT, title: 'Printer down', perimeterId: 4 }, 2), null);
});

test('the body of a new incident leaves status, owner and priority to the API', () => {
  const body = createOf({ ...EMPTY_INCIDENT, title: ' Printer down ', description: ' No paper ', serviceId: 5, category: 'Impression', channel: 'Téléphone', isSecurity: true, perimeterId: 2 });
  assert.deepEqual(body, {
    title: 'Printer down', description: 'No paper', status: null, ownerType: null, ownerId: null, ownerDisplayName: null,
    impact: 'Moyen', urgency: 'Moyenne', category: 'Impression', affectedService: null, serviceId: 5, isMajor: false,
    resolution: null, resolutionCode: null, reopenReason: null, occurredAt: null, perimeterId: 2, onHoldReason: null,
    isSecurity: true, channel: 'Téléphone', callerId: null, callerDisplayName: null, escalationReason: null,
  });
  assert.deepEqual(Object.keys(body).sort(), Object.keys(updateOf(incident)).sort());
});

test('the edit form of an incident', () => {
  assert.deepEqual(formOf(incident), {
    title: 'VPN down', description: 'Since 8 am', impact: 'Élevé', urgency: 'Moyenne', category: 'Réseau',
    serviceId: 3, channel: 'Téléphone', isSecurity: true, isMajor: false, perimeterId: 2, callerId: 'a.user', callerDisplayName: 'Alice User',
  });
  assert.equal(formOf({ id: 1, category: '  ' }).category, null);
  assert.deepEqual([formOf({ id: 1 }).callerId, formOf({ id: 1, callerId: 'b.tech' }).callerDisplayName], [null, 'b.tech']);
});

test('an edit sends only what the user changed', () => {
  const opened = formOf(incident);
  assert.deepEqual(editChanges(opened, opened, incident), {});
  assert.equal(isEdited(opened, opened), false);
  const form = { ...opened, title: ' VPN down at HQ ', urgency: 'Élevée', isSecurity: false };
  assert.deepEqual(editChanges(form, opened, incident), { title: 'VPN down at HQ', urgency: 'Élevée', isSecurity: false });
  assert.equal(isEdited(form, opened), true);
});

test('a field changed meanwhile by someone else is not put back', () => {
  const opened = formOf(incident);
  const now = { ...incident, description: 'Since 8 am, HQ only', category: 'Application' };
  const body = updateOf(now, editChanges({ ...opened, title: 'VPN down at HQ' }, opened, now));
  assert.equal(body.title, 'VPN down at HQ');
  assert.equal(body.description, 'Since 8 am, HQ only');
  assert.equal(body.category, 'Application');
});

test('service: the API copies the name of a catalogue service; a free label is kept', () => {
  const opened = formOf(incident);
  assert.deepEqual(editChanges({ ...opened, serviceId: 9 }, opened, incident), { serviceId: 9, affectedService: null });
  assert.deepEqual(editChanges({ ...opened, serviceId: null }, opened, incident), { serviceId: null, affectedService: '' });
  const free = { ...incident, serviceId: null, affectedService: 'Old intranet' };
  assert.deepEqual(editChanges({ ...formOf(free), title: 'x' }, formOf(free), free), { title: 'x', affectedService: 'Old intranet' });
  assert.equal(isEdited(formOf(free), formOf(free)), false);
});

test('affected user: sent when reporting, changed or removed when editing, untouched otherwise', () => {
  const created = createOf({ ...EMPTY_INCIDENT, title: 'Printer down', callerId: 'a.user', callerDisplayName: 'Alice User' });
  assert.deepEqual([created.callerId, created.callerDisplayName], ['a.user', 'Alice User']);
  assert.deepEqual([createOf({ ...EMPTY_INCIDENT, title: 'x', callerId: 'a.user' }).callerDisplayName, createOf({ ...EMPTY_INCIDENT, title: 'x' }).callerId], ['a.user', null]);
  const opened = formOf(incident);
  assert.deepEqual(editChanges({ ...opened, callerId: 'b.tech', callerDisplayName: 'Bob Tech' }, opened, incident), { callerId: 'b.tech', callerDisplayName: 'Bob Tech' });
  assert.deepEqual(editChanges({ ...opened, callerId: null, callerDisplayName: null }, opened, incident), { callerId: null, callerDisplayName: null });
  // The same account in another case is not a change.
  assert.deepEqual(editChanges({ ...opened, callerId: 'A.User' }, opened, incident), {});
  // Someone else changed the affected user meanwhile: an edit of the title does not put the old one back.
  const now = { ...incident, callerId: 'c.new', callerDisplayName: 'Chloe New' };
  assert.equal(updateOf(now, editChanges({ ...opened, title: 'VPN down at HQ' }, opened, now)).callerId, 'c.new');
});

test('a manager declares a major incident or takes the mark back, after a confirmation; a user does not', () => {
  assert.deepEqual(keys(incident, manager), ['take', 'assign', 'hold', 'resolve', 'major']);
  assert.deepEqual(keys({ ...incident, isMajor: true }, manager), ['take', 'assign', 'hold', 'resolve', 'notMajor']);
  assert.equal(keys(incident).includes('major'), false);
  // Resolved or closed: the mark no longer changes from the app.
  assert.equal(keys({ ...incident, status: 'Résolu' }, manager).includes('major'), false);
  const declare = actionsFor(incident, manager, DEFAULT_TRANSITIONS).find((a) => a.key === 'major');
  assert.deepEqual(declare, { key: 'major', label: 'Declare major', input: 'confirm' });
  assert.equal(missingFor(declare, {}, incident), null);
  // Only the mark is sent: the API sets the priority (P1) and keeps the status.
  assert.deepEqual(changesFor('major', incident, manager), { isMajor: true });
  assert.deepEqual(changesFor('notMajor', { ...incident, isMajor: true }, manager), { isMajor: false });
  assert.equal(updateOf(incident, changesFor('major', incident, manager)).isMajor, true);
  assert.equal(updateOf(incident, changesFor('major', incident, manager)).status, null);
});

test('what declaring a major incident does is said first, with the group owner the API refuses', () => {
  const owned = majorNotice('major', { ...incident, ownerType: 'User', ownerId: 'demo.manager' });
  assert.equal(owned.length, 2);
  assert.match(owned[0], /P1/);
  assert.match(owned[1], /problem/);
  const grouped = majorNotice('major', incident);
  assert.equal(grouped.length, 3);
  assert.match(grouped[2], /group/);
  assert.deepEqual(majorNotice('notMajor', { ...incident, isMajor: true }), ['Its priority goes back to the one its impact and urgency give.']);
});

test('a manager declares a major incident when reporting it; an edit never changes the mark', () => {
  assert.equal(createOf({ ...EMPTY_INCIDENT, title: 'Mail down', isMajor: true }).isMajor, true);
  assert.equal(createOf({ ...EMPTY_INCIDENT, title: 'Mail down' }).isMajor, false);
  const major = { ...incident, isMajor: true };
  const opened = formOf(major);
  assert.equal(opened.isMajor, true);
  // The form keeps the mark, and the changes never carry it: the incident stays major.
  assert.equal('isMajor' in editChanges({ ...opened, isMajor: false, title: 'Mail down' }, opened, major), false);
  assert.equal(isEdited({ ...opened, isMajor: false }, opened), false);
});

test('who edits an incident: open or resolved, anyone; closed, a manager or an admin (SOC-15)', () => {
  for (const status of ['Nouveau', 'En cours', 'En attente', 'Résolu']) assert.equal(canEdit({ ...incident, status }, me), true, status);
  assert.equal(canEdit({ ...incident, status: 'Clos' }, me), false);
  assert.equal(canEdit({ ...incident, status: 'Clos' }, manager), true);
  assert.equal(canEdit({ ...incident, status: 'Clos' }, { ...manager, role: 'Admin' }), true);
  assert.equal(canEdit(incident, null), false);
});

test('who removes a comment: its author, whatever the case of the account, or an admin', () => {
  assert.equal(canRemoveComment({ author: 'demo.user' }, me), true);
  assert.equal(canRemoveComment({ author: 'someone' }, me), false);
  assert.equal(canRemoveComment({ author: 'someone' }, manager), false);
  assert.equal(canRemoveComment({ author: 'someone' }, { ...manager, role: 'Admin' }), true);
  assert.equal(canRemoveComment({ author: '' }, me), false);
  assert.equal(canRemoveComment({ author: 'demo.user' }, null), false);
});

test('the register offers to take an open incident not already the user\'s', () => {
  assert.equal(quickActionFor({ ...incident, status: 'Nouveau' }, me)?.label, 'Take it');
  assert.equal(quickActionFor(incident, me)?.label, 'Assign to me');
  assert.equal(quickActionFor({ ...incident, ownerType: 'User', ownerId: 'demo.user' }, me), null);
  assert.equal(quickActionFor({ ...incident, status: 'Résolu' }, me), null);
  assert.equal(quickActionFor(incident, null), null);
  // Taking a new incident from the register starts it, as on its screen.
  assert.deepEqual(changesFor(quickActionFor({ ...incident, status: 'Nouveau' }, me).key, { ...incident, status: 'Nouveau' }, me).status, 'En cours');
});

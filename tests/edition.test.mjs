import assert from 'node:assert/strict';
import { test } from 'node:test';
import { edition, editionOf, setEdition, v, valueGraph, valueList, values } from '../src/edition.ts';
import { INCIDENT_STATUSES, isOpen, labelOf, SLA, slaTone, STATUS } from '../src/labels.ts';
import { actionsFor, changesFor, CHANNELS, DEFAULT_TRANSITIONS, EMPTY_INCIDENT, IMPACTS, inServiceOf, ON_HOLD_REASONS, RESOLUTION_CODES } from '../src/incidentUpdate.ts';
import { closureCodesFrom, problemActionsFor, problemChangesFor } from '../src/problemUpdate.ts';
import { requestActionsFor, requestChangesFor } from '../src/requestUpdate.ts';
import { changeActionsFor, needsReview, OUTCOMES } from '../src/changeUpdate.ts';
import { tilesFor } from '../src/dashboard.ts';
import { isFinished } from '../src/links.ts';
import { healthTone } from '../src/indicators.ts';
import { PRACTICES } from '../src/practices.ts';

/** Runs `body` against a server of the English edition, then goes back to the French one. */
function english(body) {
  setEdition('en');
  try { body(); } finally { setEdition('fr'); }
}

const manager = { username: 'm.anager', displayName: 'Marc Manager', role: 'Manager' };

test('the edition of a server is read from its incident status graph', () => {
  assert.equal(editionOf({ New: ['In progress'], 'In progress': ['On hold'] }), 'en');
  assert.equal(editionOf({ Nouveau: ['En cours'], 'En cours': ['En attente'] }), 'fr');
  assert.equal(editionOf(null), 'fr');
  assert.equal(edition(), 'fr');
});

test('a value written in French reads as the value of the server edition', () => {
  assert.equal(v('En cours'), 'En cours');
  english(() => {
    assert.equal(v('En cours'), 'In progress');
    // Masculine and feminine French values have one English value.
    assert.deepEqual([v('Clos'), v('Close')], ['Closed', 'Closed']);
    assert.equal(v('Urgent'), 'Emergency');
    assert.equal(v('risque'), 'at-risk');
    // A value the table does not know stays as it is.
    assert.equal(v('P1'), 'P1');
  });
});

test('objects, lists and graphs of values follow the edition when they are read', () => {
  const S = values({ open: 'En cours', done: 'Résolu' });
  const list = valueList(['Faible', 'Moyen', 'Élevé']);
  const graph = valueGraph({ Nouveau: ['En cours', 'Résolu'], 'En cours': ['Résolu'], 'Résolu': [] });
  assert.equal(S.open, 'En cours');
  assert.deepEqual([...list], ['Faible', 'Moyen', 'Élevé']);
  english(() => {
    assert.deepEqual([S.open, S.done], ['In progress', 'Resolved']);
    assert.deepEqual(list.map((x) => x), ['Low', 'Medium', 'High']);
    assert.equal(list.includes('Medium'), true);
    assert.deepEqual(graph.New, ['In progress', 'Resolved']);
    assert.equal('In progress' in graph, true);
    assert.equal(graph['En cours'], undefined);
    assert.deepEqual(Object.keys(graph), ['New', 'In progress', 'Resolved']);
  });
});

test('labels: the English values of the English edition are shown as they are', () => {
  english(() => {
    assert.deepEqual([...INCIDENT_STATUSES], ['New', 'In progress', 'On hold', 'Resolved', 'Closed']);
    for (const value of INCIDENT_STATUSES) assert.equal(labelOf(value), value);
    assert.equal(isOpen('In progress'), true);
    assert.equal(isOpen('Closed'), false);
    assert.equal(slaTone('SLA breached'), 'danger');
    assert.equal(SLA.atRisk, 'SLA at risk');
  });
  // The French values keep the labels of the English edition.
  assert.deepEqual([labelOf('En cours'), labelOf('Attente utilisateur'), labelOf('Non retenu')], ['In progress', 'Awaiting user', 'Not pursued']);
});

test('incidents of the English edition: actions, statuses sent, options and new incident', () => {
  english(() => {
    const incident = { id: 7, status: 'In progress', ownerType: 'User', ownerId: 'm.anager', ownerDisplayName: 'Marc Manager', isMajor: false };
    const graph = { New: ['In progress', 'Resolved'], 'In progress': ['On hold', 'Resolved'], 'On hold': ['In progress'], Resolved: ['In progress', 'Closed'], Closed: [] };
    const keys = actionsFor(incident, manager, graph).map((a) => a.key);
    assert.ok(keys.includes('resolve'), keys.join());
    assert.ok(keys.includes('hold'), keys.join());
    assert.deepEqual(actionsFor(incident, manager, DEFAULT_TRANSITIONS).map((a) => a.key), keys);
    assert.equal(changesFor('hold', incident, manager, { reason: 'Attente fournisseur' }).status, 'On hold');
    // The reason sent is one the English edition stores (Incident.OnHoldReasons), never a French one.
    assert.deepEqual([...ON_HOLD_REASONS], ['Awaiting user', 'Awaiting supplier', 'Awaiting change']);
    assert.equal(changesFor('hold', incident, manager, { onHoldReason: ON_HOLD_REASONS[1] }).onHoldReason, 'Awaiting supplier');
    // The service picker keeps the services the English edition says are in service.
    const services = [{ id: 1, title: 'Mail', status: 'In service' }, { id: 2, title: 'Old', status: 'Retired' }, { id: 3, title: null, status: 'In service' }];
    assert.deepEqual(inServiceOf(services), [{ id: 1, title: 'Mail' }]);
    assert.equal(STATUS.resolved, 'Resolved');
    assert.deepEqual([...IMPACTS], ['Low', 'Medium', 'High']);
    assert.equal(CHANNELS[0], 'Portal');
    assert.equal(RESOLUTION_CODES.at(-1), 'Duplicate');
    assert.deepEqual([EMPTY_INCIDENT.impact, EMPTY_INCIDENT.urgency], ['Medium', 'Medium']);
    assert.deepEqual({ ...EMPTY_INCIDENT }.impact, 'Medium');
  });
});

test('problems, requests and changes of the English edition', () => {
  english(() => {
    const problem = { id: 5, status: 'Under analysis', ownerType: 'User', ownerId: 'm.anager' };
    const graph = { New: ['Under analysis', 'Closed'], 'Under analysis': ['Known error', 'Resolved'], 'Known error': ['Resolved', 'Closed'], Resolved: ['Closed', 'Under analysis'], Closed: ['Under analysis'] };
    assert.ok(problemActionsFor(problem, manager, graph).some((a) => a.key === 'resolve'));
    assert.equal(problemChangesFor('resolve', manager, { rootCause: 'Disk full' }).status, 'Resolved');
    assert.deepEqual(closureCodesFrom('New'), ['Duplicate', 'Not pursued']);

    const request = { id: 3, status: 'Submitted', requesterId: 'a.user' };
    const rgraph = { Submitted: ['Approved', 'Rejected', 'Cancelled'], Approved: ['In progress', 'Cancelled'], 'In progress': ['Fulfilled'], Fulfilled: ['In progress', 'Closed'], Rejected: [], Cancelled: [], Closed: [] };
    assert.ok(requestActionsFor(request, manager, rgraph).some((a) => a.key === 'approve'));
    assert.equal(requestChangesFor('approve', manager).status, 'Approved');

    const change = { id: 9, status: 'Assessed', changeType: 'Emergency' };
    const cgraph = { Requested: ['Assessed'], Assessed: ['Authorised', 'Rejected'], Authorised: ['Scheduled'], Scheduled: ['Implemented'], Implemented: ['Closed'], Rejected: [], Closed: [] };
    assert.ok(changeActionsFor(change, manager, cgraph).length > 0);
    assert.equal(needsReview(change, undefined), true);
    assert.equal(needsReview({ changeType: 'Normal' }, 'Failed'), true);
    assert.deepEqual([...OUTCOMES], ['Successful', 'Failed']);
  });
});

test('counters, links, indicators and registers filter on the English values', () => {
  english(() => {
    const params = tilesFor(manager).map((t) => t.params);
    assert.ok(params.some((p) => p.status === 'New'), JSON.stringify(params));
    assert.ok(params.some((p) => p.sla === 'at-risk'), JSON.stringify(params));
    assert.ok(!JSON.stringify(params).includes('Nouveau'));
    // Every counter filters, and opens its register, on a status the English edition stores.
    const stored = ['New', 'In progress', 'Submitted', 'Assessed', 'Scheduled'];
    for (const tile of tilesFor(manager)) {
      if (tile.params.status !== undefined) assert.ok(stored.includes(tile.params.status), `${tile.key}: ${tile.params.status}`);
      if (tile.target.status) assert.ok(stored.includes(tile.target.status), `${tile.key}: ${tile.target.status}`);
    }
    assert.equal(isFinished('Closed'), true);
    assert.equal(isFinished('In progress'), false);
    assert.equal(healthTone('Good'), 'good');
    assert.equal(healthTone('Degraded'), 'warning');
    assert.deepEqual(PRACTICES.problems.done.map((x) => x), ['Resolved', 'Closed']);
  });
  assert.equal(isFinished('Clos'), true);
});

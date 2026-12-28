import assert from 'node:assert/strict';
import { test } from 'node:test';
import { destinationOf, familyOf, groupedLinks, isFinished, needsProblem, parentActionOf, referenceOf, typeLabel } from '../src/links.ts';

const link = (linkId, type, id, extra = {}) => ({ linkId, type, id, reference: `${type}-${id}`, title: `Record ${id}`, status: 'Nouveau', hidden: false, ...extra });

test('types in English, an unknown one as it is', () => {
  assert.equal(typeLabel('problem'), 'Problem');
  assert.equal(typeLabel('ci'), 'Configuration item');
  assert.equal(typeLabel('request'), 'Service request');
  assert.equal(typeLabel('future'), 'future');
});

test('a record opens in the screen of its practice; other types and hidden records do not open', () => {
  assert.deepEqual(destinationOf({ type: 'incident', id: 7 }), { pathname: '/incident/[id]', params: { id: '7' } });
  assert.deepEqual(destinationOf({ type: 'problem', id: 3 }), { pathname: '/records/[practice]/[id]', params: { practice: 'problems', id: '3' } });
  assert.deepEqual(destinationOf({ type: 'change', id: 4 }), { pathname: '/records/[practice]/[id]', params: { practice: 'changes', id: '4' } });
  assert.deepEqual(destinationOf({ type: 'request', id: 5 }), { pathname: '/records/[practice]/[id]', params: { practice: 'requests', id: '5' } });
  assert.deepEqual(destinationOf({ type: 'ci', id: 9 }), { pathname: '/records/[practice]/[id]', params: { practice: 'cis', id: '9' } });
  assert.deepEqual(destinationOf({ type: 'article', id: 2 }), { pathname: '/records/[practice]/[id]', params: { practice: 'articles', id: '2' } });
  assert.deepEqual(destinationOf({ type: 'service', id: 2 }), { pathname: '/records/[practice]/[id]', params: { practice: 'services', id: '2' } });
  assert.equal(destinationOf({ type: 'agreement', id: 2 }), null);
  // PER-08: the API gives id 0 for a record of another perimeter.
  assert.equal(destinationOf({ type: 'problem', id: 0, hidden: true }), null);
  assert.equal(destinationOf({ type: 'problem', id: 0 }), null);
});

test('links grouped by type: practices first, then the others, an unknown type last; hidden records at the end of their group', () => {
  const groups = groupedLinks([
    link(1, 'ci', 10),
    link(2, 'problem', 0, { hidden: true, reference: '', title: "Enregistrement d'un autre périmètre", status: '' }),
    link(3, 'future', 1),
    link(4, 'change', 20),
    link(5, 'problem', 30),
    link(6, 'incident', 40),
  ]);
  assert.deepEqual(groups.map((g) => g.type), ['incident', 'problem', 'change', 'ci', 'future']);
  assert.deepEqual(groups[1].links.map((l) => l.linkId), [5, 2]);
  assert.equal(groups[1].label, 'Problem');
  assert.deepEqual(groupedLinks([]), []);
});

test('the family of an incident, and nothing when the answer is not one', () => {
  const parent = { id: 1, reference: 'INC-2026-0001', title: 'Mail down', status: 'En cours', priority: 'P1' };
  const child = { id: 2, reference: 'INC-2026-0002', title: 'No mail on floor 2', status: 'Nouveau', priority: 'P3' };
  assert.deepEqual(familyOf({ parent, children: [child] }), { parent, children: [child] });
  assert.deepEqual(familyOf({ parent: null, children: [child, null, { reference: 'no id' }] }), { parent: null, children: [child] });
  assert.deepEqual(familyOf(null), { parent: null, children: [] });
  assert.deepEqual(familyOf('not found'), { parent: null, children: [] });
});

test('finished statuses, whatever the practice', () => {
  for (const status of ['Résolu', 'Clos', 'Close', 'Satisfaite', 'Rejetée', 'Annulée', 'Rejeté']) assert.equal(isFinished(status), true, status);
  for (const status of ['Nouveau', 'En analyse', 'Erreur connue', 'Planifié', 'Soumise', 'En service', '', null]) assert.equal(isFinished(status), false, String(status));
});

test('a reference as typed is sent without spaces, in upper case', () => {
  assert.equal(referenceOf(' prb-2026-0001 '), 'PRB-2026-0001');
  assert.equal(referenceOf('inc - 2026 - 0007'), 'INC-2026-0007');
  assert.equal(referenceOf('   '), '');
});

test('the parent of an open incident: attach without parent nor children, detach from a parent; nothing once resolved', () => {
  const parent = { id: 1, reference: 'INC-2026-0001', title: 'Mail down', status: 'En cours' };
  const child = { id: 2, reference: 'INC-2026-0002', title: 'No mail', status: 'Nouveau' };
  assert.equal(parentActionOf(true, { parent: null, children: [] }), 'attach');
  assert.equal(parentActionOf(true, { parent, children: [] }), 'detach');
  // One level only: a parent is not attached to another (Tafarina rule INC-16).
  assert.equal(parentActionOf(true, { parent: null, children: [child] }), null);
  assert.equal(parentActionOf(false, { parent, children: [] }), null);
  assert.equal(parentActionOf(false, { parent: null, children: [] }), null);
  // Not known yet: nothing offered.
  assert.equal(parentActionOf(true, null), null);
});

test('a major incident without a linked problem is said so (INC-15), once the links are read', () => {
  assert.equal(needsProblem(true, []), true);
  assert.equal(needsProblem(true, [link(1, 'change', 3)]), true);
  assert.equal(needsProblem(true, [link(1, 'problem', 3)]), false);
  // A problem of another perimeter still counts: the link exists.
  assert.equal(needsProblem(true, [link(1, 'problem', 0, { hidden: true })]), false);
  assert.equal(needsProblem(false, []), false);
  assert.equal(needsProblem(true, null), false);
});

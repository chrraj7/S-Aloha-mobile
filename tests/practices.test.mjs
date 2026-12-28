import assert from 'node:assert/strict';
import { test } from 'node:test';
import { labelOf } from '../src/labels.ts';
import { PRACTICES, practiceOf, rawOf, textOf } from '../src/practices.ts';

test('every status of every practice has an English label, and done statuses are statuses', () => {
  for (const practice of Object.values(PRACTICES)) {
    for (const status of practice.statuses) assert.notEqual(labelOf(status), status, `${practice.key}: ${status}`);
    for (const status of practice.done) assert.ok(practice.statuses.includes(status), `${practice.key}: ${status}`);
    assert.equal(new Set(practice.statuses).size, practice.statuses.length);
  }
});

test('the statuses are those of Tafarina', () => {
  assert.deepEqual([...PRACTICES.requests.statuses].sort(), ['Annulée', 'Approuvée', 'Close', 'En cours', 'Rejetée', 'Satisfaite', 'Soumise']);
  assert.deepEqual([...PRACTICES.problems.statuses].sort(), ['Clos', 'En analyse', 'Erreur connue', 'Nouveau', 'Résolu']);
  assert.deepEqual([...PRACTICES.changes.statuses].sort(), ['Autorisé', 'Clos', 'Demandé', 'Mis en œuvre', 'Planifié', 'Rejeté', 'Évalué']);
});

test('closed values of changes and problems have English labels', () => {
  for (const value of ['Urgent', 'Réussi', 'Échoué', 'Réactif', 'Proactif', 'Corrigé', 'Erreur connue acceptée', 'Non retenu']) assert.notEqual(labelOf(value), value, value);
  assert.equal(labelOf('Urgent'), 'Emergency');
  assert.equal(labelOf('Échoué'), 'Failed');
});

test('a route parameter gives its practice, an unknown one nothing', () => {
  assert.equal(practiceOf('changes')?.path, '/changes');
  assert.equal(practiceOf('incidents'), null);
  assert.equal(practiceOf('constructor'), null);
  assert.equal(practiceOf(undefined), null);
});

test('a field shows its first key that holds a value', () => {
  const owner = { label: 'Assigned to', keys: ['ownerDisplayName', 'ownerId'], kind: 'text' };
  assert.equal(rawOf(owner, { id: 1, ownerDisplayName: 'Marc Manager', ownerId: 'demo.manager' }), 'Marc Manager');
  assert.equal(rawOf(owner, { id: 1, ownerDisplayName: '  ', ownerId: 'demo.manager' }), 'demo.manager');
  assert.equal(rawOf(owner, { id: 1 }), null);
});

test('numbers are shown, zero included; "no" is not', () => {
  assert.equal(rawOf({ label: 'Score', keys: ['satisfactionScore'], kind: 'text' }, { id: 1, satisfactionScore: 0 }), 0);
  assert.equal(rawOf({ label: 'CAB', keys: ['requiresCab'], kind: 'yes' }, { id: 1, requiresCab: true }), true);
  assert.equal(rawOf({ label: 'CAB', keys: ['requiresCab'], kind: 'yes' }, { id: 1, requiresCab: false }), null);
});

test('text of a record', () => {
  assert.equal(textOf({ id: 1, title: 'New laptop' }, 'title'), 'New laptop');
  assert.equal(textOf({ id: 1, title: 3 }, 'title'), '');
});

test('each practice describes its record without repeating a field in a section', () => {
  for (const practice of Object.values(PRACTICES)) {
    for (const section of practice.sections) {
      const labels = section.fields.map((field) => field.label);
      assert.equal(new Set(labels).size, labels.length, `${practice.key} / ${section.title}`);
    }
  }
});

test('configuration items and services: read-only practices of their registers', () => {
  assert.equal(practiceOf('cis')?.path, '/configuration-items');
  assert.equal(practiceOf('services')?.path, '/services');
  assert.deepEqual(PRACTICES.cis.statuses, ['Planifié', 'En service', 'Hors service', 'Retiré']);
  assert.deepEqual(PRACTICES.services.statuses, ['En conception', 'En service', 'Retiré']);
  // Dates without a time are shown as entered.
  const dates = PRACTICES.cis.sections.flatMap((s) => s.fields).filter((f) => f.kind === 'date').map((f) => f.keys[0]);
  assert.deepEqual(dates, ['purchaseDate', 'warrantyExpiry', 'endOfSupport']);
});

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { INCIDENT_STATUSES, isOpen, labelOf, priorityTone, roleLabel, SLA, slaTone, STATUS } from '../src/labels.ts';

test('every incident status and SLA state has an English label', () => {
  for (const value of [...INCIDENT_STATUSES, ...Object.values(SLA)]) assert.notEqual(labelOf(value), value, value);
  assert.equal(labelOf('En attente'), 'On hold');
  assert.equal(labelOf('SLA dépassé'), 'SLA breached');
});

test('an unknown value is shown as it is, an empty one as the fallback', () => {
  assert.equal(labelOf('Statut futur'), 'Statut futur');
  assert.equal(labelOf(''), '—');
  assert.equal(labelOf(null, 'Unknown status'), 'Unknown status');
});

test('tones', () => {
  assert.equal(priorityTone('P1'), 'danger');
  assert.equal(priorityTone('P2'), 'warning');
  assert.equal(priorityTone('P4'), 'info');
  assert.equal(slaTone(SLA.breached), 'danger');
  assert.equal(slaTone(SLA.atRisk), 'warning');
  assert.equal(slaTone(SLA.within), 'good');
  assert.equal(slaTone(SLA.none), 'neutral');
});

test('open and done statuses', () => {
  assert.equal(isOpen(STATUS.onHold), true);
  assert.equal(isOpen(STATUS.resolved), false);
  assert.equal(isOpen(STATUS.closed), false);
});

test('statuses of the other records a link can show: configuration items, services, articles', () => {
  for (const value of ['Planifié', 'En service', 'Hors service', 'Retiré', 'En conception', 'Brouillon', 'Publié', 'Archivé']) assert.notEqual(labelOf(value), value, value);
  assert.equal(labelOf('En service'), 'In service');
  assert.equal(labelOf('Publié'), 'Published');
});

test('roles in English, an unknown one as it is', () => {
  assert.equal(roleLabel('Admin'), 'Administrator');
  assert.equal(roleLabel('Manager'), 'Manager');
  assert.equal(roleLabel(' User '), 'User');
  assert.equal(roleLabel('Auditor'), 'Auditor');
  assert.equal(roleLabel(null), '');
});

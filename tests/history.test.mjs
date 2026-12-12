import assert from 'node:assert/strict';
import { test } from 'node:test';
import { actionLabel, fieldLabel, originOf, shortened, valueKind, visibleEntries } from '../src/history.ts';

test('actions of the journal in English, an unknown one as it is', () => {
  assert.equal(actionLabel('Création'), 'Created');
  assert.equal(actionLabel('Transition'), 'Status changed');
  assert.equal(actionLabel('Pièce jointe retirée'), 'Attachment removed');
  assert.equal(actionLabel('Action future'), 'Action future');
  assert.equal(actionLabel(null), '');
});

test('fields: a known key, a key written in words, a French text as it is', () => {
  assert.equal(fieldLabel('affectedService'), 'Service');
  assert.equal(fieldLabel('ownerDisplayName'), 'Assigned to');
  assert.equal(fieldLabel('firstResponseAt'), 'First response at');
  assert.equal(fieldLabel('nis2Important'), 'Nis2 important');
  assert.equal(fieldLabel('analyse ISHIKAWA'), 'analyse ISHIKAWA');
  assert.equal(fieldLabel('action « Restaurer la durée de vie des clés à 8 h »'), 'action « Restaurer la durée de vie des clés à 8 h »');
  assert.equal(fieldLabel('pièce jointe'), 'pièce jointe');
  assert.equal(fieldLabel(null), '');
});

test('values: times, yes and no, texts', () => {
  assert.equal(valueKind('2026-12-10T17:00:00Z'), 'instant');
  assert.equal(valueKind('2026-12-10T17:00:00.1234567+01:00'), 'instant');
  assert.equal(valueKind('oui'), 'yes');
  assert.equal(valueKind('non'), 'no');
  assert.equal(valueKind('False'), 'no');
  assert.equal(valueKind('En cours'), 'text');
  assert.equal(valueKind('2026'), 'text');
  assert.equal(valueKind('  '), 'empty');
  assert.equal(valueKind(null), 'empty');
});

test('entries about fields kept for the API are left out, the order is kept', () => {
  const entries = [
    { id: 4, action: 'Transition', field: 'status', author: 'a', at: '2026-12-01T10:00:00Z' },
    { id: 3, action: 'Modification', field: 'ownerChanged', author: 'a', at: '2026-12-01T10:00:00Z' },
    { id: 2, action: 'Lien ajouté', field: null, author: 'a', at: '2026-12-01T09:00:00Z' },
    { id: 1, action: 'Création', author: 'a', at: '2026-12-01T08:00:00Z' },
  ];
  assert.deepEqual(visibleEntries(entries).map((e) => e.id), [4, 2, 1]);
});

test('origin: nothing for a person, the feature otherwise', () => {
  assert.equal(originOf({ id: 1, action: 'Modification', author: 'a', at: '', origin: 'Saisie' }), null);
  assert.equal(originOf({ id: 1, action: 'Modification', author: 'a', at: '', origin: 'Tri assisté des tickets' }), 'Tri assisté des tickets');
  assert.equal(originOf({ id: 1, action: 'Modification', author: 'a', at: '' }), null);
});

test('long values are cut', () => {
  assert.equal(shortened('  two\n lines  '), 'two lines');
  const long = shortened('x'.repeat(400));
  assert.equal(long.length, 160);
  assert.ok(long.endsWith('…'));
});

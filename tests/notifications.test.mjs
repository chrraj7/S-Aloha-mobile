import assert from 'node:assert/strict';
import { test } from 'node:test';
import { eventLabel, inboxOf, readAll, readOne, unreadLabel } from '../src/notifications.ts';

const n = (id, extra = {}) => ({ id, targetType: 'incident', targetId: id, reference: `INC-2026-000${id}`, title: `Incident ${id}`, event: 'Confié à vous', createdAt: '2026-12-12T09:00:00Z', read: false, ...extra });

test('events in English; one with a variable part or unknown as the server wrote it', () => {
  assert.equal(eventLabel('Confié à votre groupe'), 'Assigned to your group');
  assert.equal(eventLabel('Demande à approuver'), 'Request to approve');
  assert.equal(eventLabel(' SLA dépassé '), 'SLA breached');
  assert.equal(eventLabel('Action en retard : Restaurer (échéance 12/12)'), 'Action en retard : Restaurer (échéance 12/12)');
  assert.equal(eventLabel(null), '');
});

test('the inbox from the answer of the API, and nothing when it is not one', () => {
  assert.deepEqual(inboxOf({ unread: 2, items: [n(1), n(2), null, { title: 'no id' }] }), { unread: 2, items: [n(1), n(2)] });
  assert.deepEqual(inboxOf({ items: [n(1), n(2, { read: true })] }).unread, 1);
  assert.deepEqual(inboxOf(null), { unread: 0, items: [] });
  assert.deepEqual(inboxOf('Not found'), { unread: 0, items: [] });
});

test('reading one reads the same event of the same record with it, as the API does', () => {
  const inbox = { unread: 3, items: [n(1), n(2, { targetId: 1 }), n(3, { targetId: 1, event: 'Incident résolu' })] };
  const after = readOne(inbox, inbox.items[0]);
  assert.deepEqual(after.items.map((x) => x.read), [true, true, false]);
  assert.equal(after.unread, 1);
  // Reading one already read changes nothing.
  assert.deepEqual(readOne(after, after.items[0]), after);
  assert.deepEqual(readAll(inbox).items.every((x) => x.read), true);
  assert.equal(readAll(inbox).unread, 0);
});

test('the unread count shown', () => {
  assert.equal(unreadLabel(0), '');
  assert.equal(unreadLabel(7), '7');
  assert.equal(unreadLabel(140), '99+');
});

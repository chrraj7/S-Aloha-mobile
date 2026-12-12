import assert from 'node:assert/strict';
import { test } from 'node:test';
import { rowOf, workOf } from '../src/work.ts';

const answer = {
  role: 'Manager',
  myAssignments: [{ type: 'change', id: 9, reference: 'CHG-2026-0009', title: 'Relay', status: 'Confié à vous' }],
  myActions: [{ id: 3, title: 'Enlarge the queue', overdue: true, problem: { id: 5, reference: 'PRB-2026-0005', title: 'Relay saturates' } }],
  myProblems: [{ id: 7, reference: 'PRB-2026-0007', title: 'Printer', status: 'Nouveau', priority: 'P3' }],
  mySlaIncidents: [],
  management: {
    toQualify: [{ id: 8, reference: 'PRB-2026-0008', title: 'Disk', priority: 'P2' }],
    decisions: [{ type: 'article', id: 2, reference: 'KB-2026-0002', title: 'VPN', status: 'À publier' }],
    referentialWithoutText: 0,
  },
  totals: { myAssignments: 1, myActions: 1, myProblems: 7, toQualify: 1, decisions: 12 },
};

test('rows name their record, whatever the shape of their list', () => {
  assert.deepEqual(rowOf(answer.myAssignments[0], 'incident'), { type: 'change', id: 9, reference: 'CHG-2026-0009', title: 'Relay', note: 'Assigned to you', late: false });
  assert.deepEqual(rowOf(answer.myActions[0], 'problem'), { type: 'problem', id: 5, reference: 'PRB-2026-0005', title: 'Enlarge the queue', note: 'Relay saturates', late: true });
  assert.equal(rowOf(answer.myProblems[0], 'problem').type, 'problem');
  assert.equal(rowOf({ title: 'no id' }, 'problem'), null);
  // A reason with a date stays as the server wrote it.
  assert.equal(rowOf({ type: 'agreement', id: 1, reference: 'SLA-1', title: 'Mail', status: 'Expire le 31/12/2026' }, 'agreement').note, 'Expire le 31/12/2026');
});

test('lists with something in them, in order, with their totals', () => {
  const work = workOf(answer);
  assert.deepEqual(work.mine.map((l) => [l.key, l.total]), [['myAssignments', 1], ['myActions', 1], ['myProblems', 7]]);
  assert.deepEqual(work.management.map((l) => [l.key, l.label, l.total]), [['decisions', 'Decisions to take', 12], ['toQualify', 'Problems to qualify', 1]]);
  assert.deepEqual(workOf({ role: 'User', myProblems: [] }), { mine: [], management: [] });
  assert.deepEqual(workOf(null), { mine: [], management: [] });
});

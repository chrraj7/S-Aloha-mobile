import assert from 'node:assert/strict';
import { test } from 'node:test';
import { assigneeOfParams, ownerParams } from '../src/ownerLink.ts';

test('a person or a team to route parameters, and back', () => {
  const params = ownerParams({ id: ' GRP-SUPPORT ', displayName: 'Support', type: 'Group' });
  assert.deepEqual(params, { owner: 'GRP-SUPPORT', ownerName: 'Support', ownerType: 'Group' });
  assert.deepEqual(assigneeOfParams(params), { id: 'GRP-SUPPORT', displayName: 'Support', type: 'Group' });
  assert.deepEqual(ownerParams({ id: 'b.tech', displayName: null, type: 'User' }), { owner: 'b.tech', ownerName: 'b.tech', ownerType: 'User' });
  assert.deepEqual(assigneeOfParams({ owner: 'b.tech', ownerType: 'Someone' }), { id: 'b.tech', displayName: 'b.tech', type: 'User' });
  assert.equal(assigneeOfParams({}), null);
  assert.equal(assigneeOfParams({ owner: '  ' }), null);
});

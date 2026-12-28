import assert from 'node:assert/strict';
import { test } from 'node:test';
import { hitsOf, looksLikeReference, snippetOf } from '../src/search.ts';

test('references of Tafarina, case and spaces ignored; other text is searched', () => {
  for (const text of ['INC-2026-0007', 'prb-2026-12', ' CHG-2026-0003 ', 'CI-0040', 'KB-2026-0001', 'REQ - 2026 - 0004']) assert.equal(looksLikeReference(text), true, text);
  for (const text of ['VPN down', 'INC', '2026-0007', 'mail-relay', 'INC-ABC', '']) assert.equal(looksLikeReference(text), false, text);
});

test('results from the answer of the API, and none when it is not a list', () => {
  const hit = { type: 'article', id: 3, reference: 'KB-2026-0003', title: 'Reset a VPN token', status: 'Publié', snippet: 'Steps', score: 0.8 };
  assert.deepEqual(hitsOf([hit, null, { title: 'no id' }, { id: 2 }]), [hit]);
  assert.deepEqual(hitsOf({ message: 'x' }), []);
  assert.deepEqual(hitsOf(null), []);
});

test('a snippet on one line, cut when long', () => {
  assert.equal(snippetOf('Restart\n\nthe   relay'), 'Restart the relay');
  assert.equal(snippetOf('x'.repeat(300)).length, 220);
  assert.equal(snippetOf(null), '');
});

test('similar cases: for indexed types only, without those already linked', async () => {
  const { suggestsSimilar, unlinked } = await import('../src/search.ts');
  assert.deepEqual(['incident', 'problem', 'article', 'request', 'change'].map(suggestsSimilar), [true, true, true, false, false]);
  const hits = [{ type: 'problem', id: 5, reference: 'PRB-2026-0005', title: 'a', status: '', snippet: '' }, { type: 'article', id: 3, reference: 'KB-2026-0003', title: 'b', status: '', snippet: '' }];
  assert.deepEqual(unlinked(hits, [{ type: 'problem', id: 5 }]).map((h) => h.id), [3]);
  assert.deepEqual(unlinked(hits, [{ type: 'incident', id: 5 }]).length, 2);
});

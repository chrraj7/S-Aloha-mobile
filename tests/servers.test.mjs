import assert from 'node:assert/strict';
import { test } from 'node:test';
import { configOf, isClearText, remember, serverOf } from '../src/servers.ts';

test('a server address as typed, written as the app uses it', () => {
  assert.equal(serverOf('tafarina.example.org'), 'https://tafarina.example.org');
  assert.equal(serverOf(' https://Tafarina.example.org:8443/ '), 'https://tafarina.example.org:8443');
  assert.equal(serverOf('http://localhost:8080/api'), 'http://localhost:8080');
  assert.equal(serverOf('https://intranet.example.org/itsm/api/'), 'https://intranet.example.org/itsm');
  for (const bad of ['', 'ftp://host', 'https://user:pass@host', 'https://host?x=1', 'not a host', 'https://']) assert.equal(serverOf(bad), null, bad);
});

test('clear text to another machine is flagged; the device itself is not', () => {
  assert.equal(isClearText('http://192.0.2.10:8080'), true);
  assert.equal(isClearText('http://localhost:8080'), false);
  assert.equal(isClearText('https://tafarina.example.org'), false);
});

test('known servers: the last used first, no duplicate, five at most', () => {
  assert.deepEqual(remember(['https://a.example', 'https://b.example'], 'https://B.example'), ['https://B.example', 'https://a.example']);
  assert.equal(remember(['1', '2', '3', '4', '5'].map((n) => `https://${n}.example`), 'https://6.example').length, 5);
  assert.deepEqual(configOf({ current: 'a.example', known: ['a.example', 'https://a.example', 'bad host', 3] }), { current: 'https://a.example', known: ['https://a.example'] });
  assert.deepEqual(configOf(null), { current: null, known: [] });
});

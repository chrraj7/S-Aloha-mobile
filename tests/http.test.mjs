import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ApiError, fallbackMessage, pageOf, query, send } from '../src/http.ts';

const json = (body, init = {}) => new Response(JSON.stringify(body), { headers: { 'Content-Type': 'application/json', ...init.headers }, status: init.status ?? 200 });
const transport = (fetcher, timeoutMs) => ({ baseUrl: 'https://itsm.example', fetcher, timeoutMs });

test('sends the Tafarina headers and the token, under /api', async () => {
  let seen;
  const answer = await send(transport(async (url, init) => { seen = { url, init }; return json([{ id: 1 }], { headers: { 'X-Total-Count': '57' } }); }), '/incidents?page=1', 'tok');
  assert.equal(seen.url, 'https://itsm.example/api/incidents?page=1');
  assert.equal(seen.init.headers['X-Tafarina'], '1');
  assert.equal(seen.init.headers.Authorization, 'Bearer tok');
  assert.equal(seen.init.headers['Content-Type'], undefined);
  assert.deepEqual(answer, { data: [{ id: 1 }], total: 57 });
});

test('a body is sent as JSON; no token, no Authorization header', async () => {
  let seen;
  await send(transport(async (_url, init) => { seen = init; return json({}); }), '/auth/login', null, { method: 'POST', body: '{}' });
  assert.equal(seen.headers['Content-Type'], 'application/json');
  assert.equal('Authorization' in seen.headers, false);
});

test('an HTTP error carries its status and the message of the API', async () => {
  await assert.rejects(send(transport(async () => json({ message: 'Identifiants invalides.' }, { status: 401 })), '/auth/login'),
    (e) => e instanceof ApiError && e.status === 401 && e.message === 'Identifiants invalides.');
});

test('an HTTP error without a message gets a readable one', async () => {
  // The API answers 404 with a problem document (no "message"), and 403 without a body.
  await assert.rejects(send(transport(async () => json({ title: 'Not Found', status: 404 }, { status: 404 })), '/incidents/9'),
    (e) => e.status === 404 && e.message === fallbackMessage(404));
  await assert.rejects(send(transport(async () => new Response(null, { status: 403 })), '/incidents/9'),
    (e) => e.status === 403 && e.message === fallbackMessage(403));
  await assert.rejects(send(transport(async () => new Response('<html>Bad gateway</html>', { status: 502 })), '/incidents'),
    (e) => e.status === 502 && /502/.test(e.message));
});

test('an unreachable server is status 0', async () => {
  await assert.rejects(send(transport(async () => { throw new TypeError('Network request failed'); }), '/incidents'),
    (e) => e instanceof ApiError && e.status === 0 && /Unable to reach/.test(e.message));
});

test('a server that does not answer in time is status 0, and says so', async () => {
  const never = (_url, init) => new Promise((_resolve, reject) => init.signal.addEventListener('abort', () => reject(new Error('aborted'))));
  await assert.rejects(send(transport(never, 20), '/incidents'),
    (e) => e instanceof ApiError && e.status === 0 && /in time/.test(e.message));
});

test('an answer that is not JSON (wrong address) is status 0, not a syntax error', async () => {
  await assert.rejects(send(transport(async () => new Response('<!doctype html><title>Welcome</title>', { status: 200 })), '/organisation'),
    (e) => e instanceof ApiError && e.status === 0 && /Tafarina API/.test(e.message));
});

test('HTTP 204 has no data', async () => {
  assert.deepEqual(await send(transport(async () => new Response(null, { status: 204 })), '/auth/logout', 'tok', { method: 'POST' }), { data: undefined, total: null });
});

test('query strings leave empty values out and encode the others', () => {
  assert.equal(query({ q: 'messagerie à Lyon', status: 'En cours', owner: undefined, major: null, page: 2, empty: '' }), '?q=messagerie%20%C3%A0%20Lyon&status=En%20cours&page=2');
  assert.equal(query({}), '');
});

test('a paginated answer is used as it is', () => {
  assert.deepEqual(pageOf({ data: [1, 2], total: 57 }, 3, 2), { items: [1, 2], total: 57 });
});

test('a whole register (Tafarina without pagination) is cut here', () => {
  assert.deepEqual(pageOf({ data: [1, 2, 3, 4, 5], total: null }, 2, 2), { items: [3, 4], total: 5 });
  assert.deepEqual(pageOf({ data: [1, 2, 3, 4, 5], total: null }, 4, 2), { items: [], total: 5 });
  assert.deepEqual(pageOf({ data: null, total: null }, 1, 2), { items: [], total: 0 });
});

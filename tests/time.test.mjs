import assert from 'node:assert/strict';
import { test } from 'node:test';
import { formatCalendarDate, formatInstant, fromNow, instantOf, knownZone, offsetLabel, offsetMinutes } from '../src/time.ts';

test('an instant is shown in the organisation zone, whatever the device', () => {
  // 08:12 UTC is 09:12 in Paris in winter; the device is in Paris too: no offset.
  assert.equal(formatInstant('2026-12-07T08:12:00Z', 'Europe/Paris', 60), '7 Dec 2026, 09:12');
});

test('the offset follows the time when the device is elsewhere (ORG-13)', () => {
  assert.equal(formatInstant('2026-12-07T08:12:00Z', 'Europe/Paris', -600), '7 Dec 2026, 09:12 UTC+1');
  assert.equal(formatInstant('2026-07-07T08:12:00Z', 'Europe/Paris', 0), '7 Jul 2026, 10:12 UTC+2');
  assert.equal(formatInstant('2026-12-07T08:12:00Z', 'Pacific/Tahiti', 60), '6 Dec 2026, 22:12 UTC−10');
});

test('the day changes with the zone, and midnight reads 00', () => {
  assert.equal(formatInstant('2026-12-06T23:00:00Z', 'Europe/Paris', 60), '7 Dec 2026, 00:00');
});

test('an unknown or missing zone leaves the device time, without offset', () => {
  const device = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
    .format(new Date('2026-12-07T08:12:00Z'));
  assert.equal(formatInstant('2026-12-07T08:12:00Z', 'Mars/Olympus', 60), device);
  assert.equal(formatInstant('2026-12-07T08:12:00Z', null), device);
  assert.equal(knownZone('Mars/Olympus'), false);
  assert.equal(knownZone(''), false);
  assert.equal(knownZone('Indian/Antananarivo'), true);
});

test('no value, or an unreadable one, gives a dash', () => {
  assert.equal(formatInstant(null, 'Europe/Paris'), '—');
  assert.equal(formatInstant('not a date', 'Europe/Paris'), '—');
});

test('an instant without a zone is read as UTC', () => {
  assert.equal(instantOf('2026-12-07T08:12:00')?.toISOString(), '2026-12-07T08:12:00.000Z');
  assert.equal(instantOf('2026-12-07T08:12:00.5+01:00')?.toISOString(), '2026-12-07T07:12:00.500Z');
});

test('offsets', () => {
  assert.equal(offsetMinutes(new Date('2026-12-07T08:12:00Z'), 'Europe/Paris'), 60);
  assert.equal(offsetMinutes(new Date('2026-12-07T08:12:00Z'), 'Asia/Kolkata'), 330);
  assert.equal(offsetLabel(0), 'UTC');
  assert.equal(offsetLabel(330), 'UTC+5:30');
  assert.equal(offsetLabel(-600), 'UTC−10');
});

test('a calendar date is never converted (ORG-11)', () => {
  assert.equal(formatCalendarDate('2026-12-07T00:00:00Z'), '7 Dec 2026');
  assert.equal(formatCalendarDate('2026-12-07'), '7 Dec 2026');
  assert.equal(formatCalendarDate(null), '—');
});

test('distance from now', () => {
  const now = new Date('2026-12-07T12:00:00Z');
  assert.equal(fromNow('2026-12-07T12:45:00Z', now), 'in 45 min');
  assert.equal(fromNow('2026-12-07T09:00:00Z', now), '3 h ago');
  assert.equal(fromNow('2026-12-10T12:00:00Z', now), 'in 3 d');
  assert.equal(fromNow('2026-12-07T12:00:10Z', now), 'now');
  assert.equal(fromNow(null, now), '');
});

test('a time typed in the organisation zone, and back', async () => {
  const { instantFromLocal, localInputOf } = await import('../src/time.ts');
  assert.equal(instantFromLocal('2026-12-20 22:00', 'Indian/Antananarivo')?.toISOString(), '2026-12-20T19:00:00.000Z');
  assert.equal(instantFromLocal('2026-07-01T09:30', 'Europe/Paris')?.toISOString(), '2026-07-01T07:30:00.000Z');
  assert.equal(instantFromLocal('2026-01-15 09:30', 'Europe/Paris')?.toISOString(), '2026-01-15T08:30:00.000Z');
  assert.equal(localInputOf('2026-12-20T19:00:00Z', 'Indian/Antananarivo'), '2026-12-20 22:00');
  assert.equal(localInputOf('2026-07-01T07:30:00Z', 'Europe/Paris'), '2026-07-01 09:30');
  assert.equal(localInputOf(null, 'Europe/Paris'), '');
  for (const bad of ['', '20/12/2026 22:00', '2026-02-30 10:00', '2026-12-20 24:00', '2026-12-20']) assert.equal(instantFromLocal(bad, 'Europe/Paris'), null, bad);
});

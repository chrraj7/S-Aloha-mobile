/**
 * Times, in the organisation's time zone (S-Aloha rules ORG-11 and ORG-13). An instant (creation,
 * due time, comment) is stored in UTC by the API and shown in the organisation's zone for every
 * user; when the device is elsewhere at that instant, the offset follows the time
 * ("7 Dec 2026, 09:12 UTC+1"). A calendar date (a day without a time) has no zone and is never
 * converted.
 *
 * No React Native or Expo import: Node.js runs this file as it is, for the tests in `tests/`.
 */

const LOCALE = 'en-GB';

/** `true` when the runtime knows this IANA zone name. */
export function knownZone(zone: string | null | undefined): zone is string {
  if (typeof zone !== 'string' || !zone.trim()) return false;
  try {
    new Intl.DateTimeFormat(LOCALE, { timeZone: zone.trim() });
    return true;
  } catch {
    return false;
  }
}

/** An instant of the API; a value without a zone is read as UTC, as the API stores it. */
export function instantOf(value: string | Date | null | undefined): Date | null {
  if (!value) return null;
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value;
  const text = /(?:Z|[+-]\d{2}:?\d{2})$/i.test(value) || !value.includes('T') ? value : `${value}Z`;
  const date = new Date(text);
  return Number.isNaN(date.getTime()) ? null : date;
}

const PARTS = { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' } as const;

/** Offset of the zone from UTC at this instant, in minutes (+60 for Europe/Paris in winter). */
export function offsetMinutes(date: Date, zone: string): number {
  const p: Record<string, number> = {};
  for (const part of new Intl.DateTimeFormat(LOCALE, { ...PARTS, timeZone: zone }).formatToParts(date)) {
    if (part.type !== 'literal') p[part.type] = Number(part.value);
  }
  const wall = Date.UTC(p.year, p.month - 1, p.day, p.hour % 24, p.minute, p.second);
  return Math.round((wall - Math.floor(date.getTime() / 1000) * 1000) / 60000);
}

/** "UTC+1", "UTC−10", "UTC+5:30", "UTC". */
export function offsetLabel(minutes: number): string {
  if (minutes === 0) return 'UTC';
  const abs = Math.abs(minutes);
  const rest = abs % 60 ? `:${String(abs % 60).padStart(2, '0')}` : '';
  return `UTC${minutes > 0 ? '+' : '−'}${Math.floor(abs / 60)}${rest}`;
}

const DATE_TIME = { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' } as const;

/**
 * "7 Dec 2026, 09:12" in the organisation's zone, followed by the offset when the device is not on
 * the organisation's time at that instant. Without a known zone, the device's time, without offset.
 * `deviceOffset` (minutes from UTC) is only given by the tests.
 */
export function formatInstant(value: string | Date | null | undefined, zone: string | null | undefined, deviceOffset?: number): string {
  const date = instantOf(value);
  if (!date) return '—';
  if (!knownZone(zone)) return new Intl.DateTimeFormat(LOCALE, DATE_TIME).format(date);
  const text = new Intl.DateTimeFormat(LOCALE, { ...DATE_TIME, timeZone: zone.trim() }).format(date);
  const offset = offsetMinutes(date, zone.trim());
  return offset === (deviceOffset ?? -date.getTimezoneOffset()) ? text : `${text} ${offsetLabel(offset)}`;
}

/** "7 Dec 2026": a calendar date of the API ("2026-12-07" or "2026-12-07T00:00:00Z"), as entered, never converted. */
export function formatCalendarDate(value: string | null | undefined): string {
  const day = typeof value === 'string' && /^\d{4}-\d{2}-\d{2}/.test(value) ? value.slice(0, 10) : null;
  if (!day) return '—';
  return new Intl.DateTimeFormat(LOCALE, { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${day}T00:00:00Z`));
}

/** "in 3 h", "45 min ago", "in 2 d": how far an instant is from now, for due times. */
export function fromNow(value: string | Date | null | undefined, now: Date = new Date()): string {
  const date = instantOf(value);
  if (!date) return '';
  const minutes = Math.round((date.getTime() - now.getTime()) / 60000);
  const abs = Math.abs(minutes);
  const size = abs < 60 ? `${abs} min` : abs < 48 * 60 ? `${Math.round(abs / 60)} h` : `${Math.round(abs / 1440)} d`;
  if (abs < 1) return 'now';
  return minutes > 0 ? `in ${size}` : `${size} ago`;
}

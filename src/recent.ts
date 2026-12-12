/**
 * Records recently viewed and records pinned by the user, kept on the device for the server they
 * belong to. Lists stay short, and titles are cut, so that each list stays small in the secure store
 * (some Android versions refuse a value above 2048 bytes).
 *
 * No React Native or Expo import: Node.js runs this file as it is, for the tests in `tests/`.
 */

export type RecordRef = { type: string; id: number; reference: string; title: string };
export type KeptList = { server: string; items: RecordRef[] };

/** Most records a list keeps. */
export const MAX_ITEMS = 10;
/** Longest title kept, in characters. */
const MAX_TITLE = 50;

const same = (a: { type: string; id: number }, b: { type: string; id: number }) => a.type === b.type && a.id === b.id;

/** A record as a list keeps it: the title cut, nothing else than what opens and names it. */
export function refOf(type: string, record: { id: number; reference?: unknown; title?: unknown }): RecordRef {
  const title = typeof record.title === 'string' ? record.title.trim() : '';
  return {
    type, id: record.id,
    reference: typeof record.reference === 'string' ? record.reference : '',
    title: title.length > MAX_TITLE ? `${title.slice(0, MAX_TITLE - 1).trimEnd()}…` : title,
  };
}

/** The list kept for this server, from its stored text; an empty one otherwise. */
export function listOf(text: string | null | undefined, server: string): KeptList {
  const empty: KeptList = { server, items: [] };
  if (!text) return empty;
  let value: unknown;
  try { value = JSON.parse(text); } catch { return empty; }
  const v = (value && typeof value === 'object' ? value : {}) as { server?: unknown; items?: unknown };
  if (typeof v.server !== 'string' || v.server.toLowerCase() !== server.toLowerCase() || !Array.isArray(v.items)) return empty;
  const items = v.items.filter((i): i is RecordRef => !!i && typeof i === 'object' && typeof (i as RecordRef).type === 'string' && Number.isInteger((i as RecordRef).id))
    .map((i) => refOf(i.type, i));
  return { server, items: items.slice(0, MAX_ITEMS) };
}

/** The list with this record first (viewed now), without a duplicate, at most `MAX_ITEMS`. */
export const withFirst = (list: KeptList, item: RecordRef): KeptList =>
  ({ ...list, items: [item, ...list.items.filter((i) => !same(i, item))].slice(0, MAX_ITEMS) });

/** `true` when the record is in the list. */
export const contains = (list: KeptList, item: { type: string; id: number }): boolean => list.items.some((i) => same(i, item));

/** The list with the record added (first) or removed. */
export const toggled = (list: KeptList, item: RecordRef): KeptList =>
  (contains(list, item) ? { ...list, items: list.items.filter((i) => !same(i, item)) } : withFirst(list, item));

/** The list with the record's reference and title as they are now (a pinned record renamed since). */
export const refreshed = (list: KeptList, item: RecordRef): KeptList =>
  ({ ...list, items: list.items.map((i) => (same(i, item) ? item : i)) });

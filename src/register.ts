/**
 * Views and order of the registers. The views of the incident register combine (mine and major,
 * for instance): each is a filter of the API (`owner=me`, `major=1`, `sla=risque`), and the API
 * applies them together. The order is the API's too (`sort`); an S-Aloha that does not sort its
 * registers (v1.1.1 and before) answers newest first, which `inOrder` notices so that the app never
 * claims an order the list does not have.
 *
 * No React Native or Expo import: Node.js runs this file as it is, for the tests in `tests/`.
 */

export type ViewKey = 'mine' | 'major' | 'sla';
export type Views = Record<ViewKey, boolean>;

export const NO_VIEWS: Views = { mine: false, major: false, sla: false };

export const VIEWS: { key: ViewKey; label: string }[] = [
  { key: 'mine', label: 'Mine' },
  { key: 'major', label: 'Major' },
  { key: 'sla', label: 'SLA at risk' },
];

/** The views with one of them switched on or off; the others stay. */
export const toggled = (views: Views, key: ViewKey): Views => ({ ...views, [key]: !views[key] });

/** `true` when no view filters the register ("All"). */
export const isAll = (views: Views): boolean => !views.mine && !views.major && !views.sla;

/** Views of a single view name, as a counter of the home screen opens the register. */
export const viewsOf = (view: 'all' | ViewKey): Views => (view === 'all' ? NO_VIEWS : { ...NO_VIEWS, [view]: true });

/**
 * The `owner` filter of the incident register: the user's own ("Mine", their groups included), or a
 * person or a group of the directory (a team). The API takes one owner, so "Mine" and an assignee
 * exclude each other; "Mine" wins.
 */
export function ownerOf(views: Views, assignee: { id: string } | null): string | undefined {
  if (views.mine) return 'me';
  return assignee?.id.trim() || undefined;
}

/** `''`: newest first, the API's default order. */
export type SortKey = '' | 'priority' | 'status' | 'dueDate';

export type Sort = { key: SortKey; label: string };

/** Orders of the incident register (those of the other registers are in `src/practices.ts`). */
export const SORTS: Sort[] = [{ key: '', label: 'Newest' }, { key: 'priority', label: 'Priority' }, { key: 'status', label: 'Status' }];

/** A record of a register: its priority, status and due date are read when present. */
type Sortable = Record<string, unknown>;

/** Ranks after every priority: a record without one comes last. */
const NO_PRIORITY = '\uFFFF';

/**
 * `true` when the records are in the order asked: by priority, P1 first; by status, in the order of
 * the record's life (`statuses`), an unknown status last; by due date, the nearest first, a record
 * without one last. A page that is not means the API did not sort it. Newest first is always taken
 * as kept: it is the API's default order.
 */
export function inOrder(items: Sortable[], sort: SortKey, statuses: readonly string[]): boolean {
  if (!sort) return true;
  const text = (value: unknown) => (typeof value === 'string' ? value.trim() : '');
  const rank = (item: Sortable): number | string => {
    if (sort === 'priority') return text(item.priority) || NO_PRIORITY;
    if (sort === 'dueDate') { const time = Date.parse(text(item.dueDate)); return Number.isFinite(time) ? time : Number.POSITIVE_INFINITY; }
    const index = statuses.indexOf(text(item.status));
    return index < 0 ? statuses.length : index;
  };
  for (let i = 1; i < items.length; i++) if (rank(items[i - 1]) > rank(items[i])) return false;
  return true;
}

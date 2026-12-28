/**
 * The filters and order of the registers, kept from one session to the next: the incident register
 * (views, status, assignee, order) and each other register ("mine", status, order). They belong to
 * the server they were chosen on: a status, a person or a team of another Tafarina means nothing
 * here, so kept filters of another server are left aside. The search text is not kept.
 *
 * No React Native or Expo import: Node.js runs this file as it is, for the tests in `tests/`.
 */
import type { Assignee } from './incidentUpdate';
import type { SortKey, Views } from './register';

export type HomeFilters = { views: Views; status: string; sort: SortKey; assignee: Assignee | null };
export type RegisterFilters = { mine: boolean; status: string; sort: SortKey };
export type KeptFilters = { server: string; home: HomeFilters | null; registers: Record<string, RegisterFilters> };

const obj = (value: unknown): Record<string, unknown> => (value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {});
const bool = (value: unknown): boolean => value === true;

/** What is kept, from its stored text, for this server; nothing when it was kept for another one or cannot be read. */
export function keptOf(text: string | null | undefined, server: string): KeptFilters {
  const empty: KeptFilters = { server, home: null, registers: {} };
  if (!text) return empty;
  let value: unknown;
  try { value = JSON.parse(text); } catch { return empty; }
  const kept = obj(value);
  if (typeof kept.server !== 'string' || kept.server.toLowerCase() !== server.toLowerCase()) return empty;
  const home = obj(kept.home);
  const views = obj(home.views);
  const assignee = obj(home.assignee);
  const registers: Record<string, RegisterFilters> = {};
  for (const [key, raw] of Object.entries(obj(kept.registers))) {
    const r = obj(raw);
    registers[key] = { mine: bool(r.mine), status: typeof r.status === 'string' ? r.status : '', sort: (typeof r.sort === 'string' ? r.sort : '') as SortKey };
  }
  return {
    server,
    home: Object.keys(home).length ? {
      views: { mine: bool(views.mine), major: bool(views.major), sla: bool(views.sla) },
      status: typeof home.status === 'string' ? home.status : '',
      sort: (typeof home.sort === 'string' ? home.sort : '') as SortKey,
      assignee: typeof assignee.id === 'string' && assignee.id.trim()
        ? { id: assignee.id, displayName: typeof assignee.displayName === 'string' ? assignee.displayName : assignee.id, type: assignee.type === 'Group' ? 'Group' : 'User' }
        : null,
    } : null,
    registers,
  };
}

/**
 * Filters read back for a register, each value checked against what the register offers today
 * (a status or an order it no longer knows is dropped); "Mine" and an assignee exclude each other.
 */
export function checkedHome(home: HomeFilters | null, statuses: readonly string[], sorts: readonly string[]): HomeFilters | null {
  if (!home) return null;
  const status = statuses.includes(home.status) ? home.status : '';
  const sort = (sorts.includes(home.sort) ? home.sort : '') as SortKey;
  return { views: home.views, status, sort, assignee: home.views.mine ? null : home.assignee };
}

export function checkedRegister(filters: RegisterFilters | undefined, statuses: readonly string[], sorts: readonly string[]): RegisterFilters | null {
  if (!filters) return null;
  return { mine: filters.mine, status: statuses.includes(filters.status) ? filters.status : '', sort: (sorts.includes(filters.sort) ? filters.sort : '') as SortKey };
}

/** The text to keep, with the filters of the incident register replaced. */
export const withHome = (kept: KeptFilters, home: HomeFilters): string => JSON.stringify({ ...kept, home });

/** The text to keep, with the filters of one register replaced. */
export const withRegister = (kept: KeptFilters, key: string, filters: RegisterFilters): string =>
  JSON.stringify({ ...kept, registers: { ...kept.registers, [key]: filters } });

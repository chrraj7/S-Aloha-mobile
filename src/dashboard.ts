/**
 * The counters at the top of the home screen. Each one is the total of a register filtered by the
 * API (`X-Total-Count`), and opens that same filtered register: the number and the list always
 * agree, and no rule is computed here.
 *
 * No React Native or Expo import: Node.js runs this file as it is, for the tests in `tests/`.
 */
import { v } from './edition.ts';
import type { SessionUser } from './api';

/** Where a counter leads: the incident register of the home screen, or the register of another practice, with these filters. */
export type TileTarget =
  | { register: 'incidents'; view: 'all' | 'mine' | 'sla'; status: string }
  | { register: 'requests' | 'problems' | 'changes'; mine: boolean; status: string };

export type Tile = {
  key: string;
  label: string;
  /** Register counted, under `/api`. */
  path: string;
  /** Filters of the count, as the API names them. */
  params: Record<string, string | number>;
  target: TileTarget;
  /** Colour family when the count is above zero. */
  tone: 'info' | 'warning' | 'danger';
};

/** The counters shown to this user; approving requests is a manager's work, so only they see that counter. */
export function tilesFor(me: SessionUser | null): Tile[] {
  const tiles: Tile[] = [
    { key: 'new', label: 'New incidents', path: '/incidents', params: { status: v('Nouveau') }, target: { register: 'incidents', view: 'all', status: v('Nouveau') }, tone: 'info' },
    { key: 'mine', label: 'Mine, in progress', path: '/incidents', params: { owner: 'me', status: v('En cours') }, target: { register: 'incidents', view: 'mine', status: v('En cours') }, tone: 'info' },
    { key: 'sla', label: 'SLA at risk', path: '/incidents', params: { sla: v('risque') }, target: { register: 'incidents', view: 'sla', status: '' }, tone: 'danger' },
  ];
  if (me && me.role !== 'User') {
    tiles.push({ key: 'approve', label: 'Requests to approve', path: '/requests', params: { status: v('Soumise') }, target: { register: 'requests', mine: false, status: v('Soumise') }, tone: 'warning' });
  }
  tiles.push({ key: 'requests', label: 'My requests to fulfil', path: '/requests', params: { owner: 'me', status: v('En cours') }, target: { register: 'requests', mine: true, status: v('En cours') }, tone: 'info' });
  if (me && me.role !== 'User') {
    // As the web console lists them for managers: problems to qualify, changes to authorise.
    tiles.push({ key: 'qualify', label: 'Problems to qualify', path: '/problems', params: { status: v('Nouveau') }, target: { register: 'problems', mine: false, status: v('Nouveau') }, tone: 'warning' });
    tiles.push({ key: 'authorise', label: 'Changes to authorise', path: '/changes', params: { status: v('Évalué') }, target: { register: 'changes', mine: false, status: v('Évalué') }, tone: 'warning' });
  }
  tiles.push({ key: 'implement', label: 'My changes scheduled', path: '/changes', params: { owner: 'me', status: v('Planifié') }, target: { register: 'changes', mine: true, status: v('Planifié') }, tone: 'info' });
  return tiles;
}

/** What a counter shows: its number, or a dash while it is unknown (not loaded yet, or the count failed). */
export const countLabel = (count: number | null | undefined): string => (typeof count === 'number' && Number.isFinite(count) ? String(count) : '–');

/** The filters of a register read from route parameters: an unknown status is ignored. */
export function presetOf(params: { status?: unknown; mine?: unknown }, statuses: readonly string[]): { status: string; mine: boolean } {
  const status = typeof params.status === 'string' && statuses.includes(params.status) ? params.status : '';
  return { status, mine: params.mine === '1' || params.mine === 'true' };
}

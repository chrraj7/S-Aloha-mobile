/**
 * Links between records, as Tafarina keeps them: an incident with its parent and its children (one
 * outage, `GET /api/incidents/{id}/family`), and any record linked to any other, in either direction
 * (`GET /api/links`): an incident to its problem, a change to the incidents it caused, a request to a
 * configuration item...
 *
 * No React Native or Expo import: Node.js runs this file as it is, for the tests in `tests/`.
 */

import { valueList } from './edition.ts';

/** A record linked to the one on screen, as `GET /api/links` returns it. */
export type LinkedRecord = {
  /** Identifier of the link itself. */
  linkId: number;
  /** `incident`, `request`, `problem`, `change`, `ci`, `service`, `article`... */
  type: string;
  id: number;
  reference: string;
  title: string;
  status: string;
  /** A record of a perimeter the user does not see: the link shows, the record does not (Tafarina rule PER-08). */
  hidden?: boolean;
};

/** A parent or a child incident, as `GET /api/incidents/{id}/family` returns it. */
export type Relative = { id: number; reference: string; title: string; status: string; priority?: string | null };

/** The parent of an incident, if it has one, and its children; only those the user sees. */
export type Family = { parent: Relative | null; children: Relative[] };

/** Types of records, in the order the app lists them: the practices it shows first. */
const TYPES: [string, string][] = [
  ['incident', 'Incident'], ['problem', 'Problem'], ['change', 'Change'], ['request', 'Service request'],
  ['ci', 'Configuration item'], ['service', 'Service'], ['agreement', 'Service level agreement'], ['article', 'Knowledge article'],
  ['improvement', 'Improvement'], ['assessment', 'NIS 2 assessment'], ['notification', 'Regulatory notification'], ['project', 'Project'],
];
const LABELS = new Map(TYPES);
const RANK = new Map(TYPES.map(([type], index) => [type, index]));

/** The English name of a type of record; an unknown type (a newer Tafarina) as it is. */
export const typeLabel = (type: string): string => LABELS.get(type) ?? type;

/** The register of the app that shows a type of record, or `null` when the app does not show it. */
export type Destination = { pathname: '/incident/[id]'; params: { id: string } } | { pathname: '/records/[practice]/[id]'; params: { practice: string; id: string } };

const PRACTICES: Record<string, string> = { request: 'requests', problem: 'problems', change: 'changes', article: 'articles', ci: 'cis', service: 'services' };

/** Where a linked record opens in the app; `null` for a type the app does not show, or a hidden record. */
export function destinationOf(link: Pick<LinkedRecord, 'type' | 'id' | 'hidden'>): Destination | null {
  if (link.hidden || !Number.isInteger(link.id) || link.id <= 0) return null;
  if (link.type === 'incident') return { pathname: '/incident/[id]', params: { id: String(link.id) } };
  const practice = PRACTICES[link.type];
  return practice ? { pathname: '/records/[practice]/[id]', params: { practice, id: String(link.id) } } : null;
}

/**
 * The linked records grouped by type, incidents, problems, changes and requests first, then the
 * other types; within a type, the records the user sees in the API's order, then the hidden ones.
 */
export function groupedLinks(links: LinkedRecord[]): { type: string; label: string; links: LinkedRecord[] }[] {
  const groups = new Map<string, LinkedRecord[]>();
  for (const link of links) {
    if (!link || typeof link.type !== 'string') continue;
    const list = groups.get(link.type) ?? [];
    list.push(link);
    groups.set(link.type, list);
  }
  const rank = (type: string) => RANK.get(type) ?? TYPES.length;
  return [...groups.entries()]
    .sort(([a], [b]) => rank(a) - rank(b) || a.localeCompare(b))
    .map(([type, list]) => ({ type, label: typeLabel(type), links: [...list.filter((l) => !l.hidden), ...list.filter((l) => l.hidden)] }));
}

/** The family of an incident from what the API answers; anything unexpected reads as no family. */
export function familyOf(value: unknown): Family {
  const isRelative = (r: unknown): r is Relative => !!r && typeof r === 'object' && Number.isInteger((r as Relative).id);
  const answer = (value && typeof value === 'object' ? value : {}) as { parent?: unknown; children?: unknown };
  return {
    parent: isRelative(answer.parent) ? answer.parent : null,
    children: Array.isArray(answer.children) ? answer.children.filter(isRelative) : [],
  };
}

/** Statuses after which nothing more is expected, whatever the practice (incident, request, problem, change). */
const DONE: readonly string[] = valueList(['Résolu', 'Clos', 'Close', 'Satisfaite', 'Rejetée', 'Annulée', 'Rejeté']);

/** `true` when a linked record has reached the end of its life. */
export const isFinished = (status: string | null | undefined): boolean => !!status && DONE.includes(status.trim());

/** A reference as typed, ready for the API: no spaces, upper case ("prb-2026-0001 " gives "PRB-2026-0001"). */
export const referenceOf = (text: string): string => text.replace(/\s+/g, '').toUpperCase();

/**
 * What can be done about the parent of an incident (Tafarina rule INC-16): attach an open incident
 * that has neither parent nor children, detach an open one from its parent. A resolved or closed
 * incident keeps its parent. The API checks the rest (same perimeter, one level only...).
 */
export function parentActionOf(open: boolean, family: Family | null): 'attach' | 'detach' | null {
  if (!open || !family) return null;
  if (family.parent) return 'detach';
  return family.children.length === 0 ? 'attach' : null;
}

/** `true` for a major incident that no problem is linked to yet: it cannot be resolved so (Tafarina rule INC-15). */
export const needsProblem = (isMajor: boolean, links: LinkedRecord[] | null): boolean =>
  isMajor && links !== null && !links.some((link) => link.type === 'problem');

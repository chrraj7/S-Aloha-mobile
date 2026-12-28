/**
 * What the app may do to a change, and the body it sends. `PUT /api/changes/{id}` replaces every
 * field, so a change is sent with all the others as they were just read. The API checks the rules of
 * each status (plans to evaluate, a configuration item linked, authorisation by a manager who is not
 * the requester, the advisory board for a normal change at high risk, freeze windows, actual times,
 * outcome, post-implementation review...), and its refusal is shown.
 *
 * No React Native or Expo import: Node.js runs this file as it is, for the tests in `tests/`.
 */
import { v, valueGraph, valueList, values } from './edition.ts';
import type { SessionUser } from './api';
import type { PracticeRecord } from './practices';

const STATUS = values({ requested: 'Demandé', assessed: 'Évalué', authorised: 'Autorisé', scheduled: 'Planifié', implemented: 'Mis en œuvre', closed: 'Clos', rejected: 'Rejeté' } as const);

/** Body of `PUT /api/changes/{id}`. */
export type ChangeUpdate = {
  title: string;
  description: string | null;
  /** `null`: the status does not change. */
  status: string | null;
  ownerType: string | null;
  ownerId: string | null;
  ownerDisplayName: string | null;
  changeType: string | null;
  risk: string | null;
  plannedStart: string | null;
  plannedEnd: string | null;
  implementationPlan: string | null;
  backoutPlan: string | null;
  outcome: string | null;
  rejectionReason: string | null;
  perimeterId: number | null;
  actualStart: string | null;
  actualEnd: string | null;
  pirNotes: string | null;
  standardModelId: number | null;
  conflictComment: string | null;
};

export type ChangeChanges = Partial<ChangeUpdate>;

const text = (record: PracticeRecord, key: string): string | null => (typeof record[key] === 'string' ? (record[key] as string) : null);
const num = (record: PracticeRecord, key: string): number | null => (typeof record[key] === 'number' && Number.isFinite(record[key]) ? (record[key] as number) : null);

/** The full body for a change as it was just read, with the given changes; times are sent as they were read. */
export function changeUpdateOf(record: PracticeRecord, changes: ChangeChanges = {}): ChangeUpdate {
  return {
    title: text(record, 'title') ?? '', description: text(record, 'description'), status: null,
    ownerType: text(record, 'ownerType'), ownerId: text(record, 'ownerId'), ownerDisplayName: text(record, 'ownerDisplayName'),
    changeType: text(record, 'changeType'), risk: text(record, 'risk'),
    plannedStart: text(record, 'plannedStart'), plannedEnd: text(record, 'plannedEnd'),
    implementationPlan: text(record, 'implementationPlan'), backoutPlan: text(record, 'backoutPlan'),
    outcome: text(record, 'outcome'), rejectionReason: text(record, 'rejectionReason'), perimeterId: num(record, 'perimeterId'),
    actualStart: text(record, 'actualStart'), actualEnd: text(record, 'actualEnd'), pirNotes: text(record, 'pirNotes'),
    standardModelId: num(record, 'standardModelId'), conflictComment: text(record, 'conflictComment'),
    ...changes,
  };
}

export type ChangeActionKey = 'assess' | 'authorise' | 'reject' | 'schedule' | 'implement' | 'close';
export type ChangeInput = 'plans' | 'rejectionReason' | 'schedule' | 'outcome';
export type ChangeAction = { key: ChangeActionKey; label: string; input?: ChangeInput; primary?: boolean };

/** Outcomes of an implemented change, as the API names them. */
export const OUTCOMES: readonly string[] = valueList(['Réussi', 'Échoué']);

/**
 * Actions offered on a change, from its status and the status graph of the API
 * (`GET /api/changes/transitions`). Authorising and rejecting are a manager's decision in Tafarina;
 * the rest is offered to anyone, and the API says who may (the owner or a manager implements and closes).
 */
export function changeActionsFor(record: PracticeRecord, me: SessionUser | null, transitions: Record<string, string[]>): ChangeAction[] {
  if (!me) return [];
  const status = text(record, 'status') ?? '';
  const to = (target: string) => (transitions[status] ?? []).includes(target);
  const manager = me.role !== 'User';
  const actions: ChangeAction[] = [];
  if (to(STATUS.assessed)) actions.push({ key: 'assess', label: 'Assess', input: 'plans', primary: true });
  if (to(STATUS.authorised) && manager) actions.push({ key: 'authorise', label: 'Authorise', primary: true });
  if (to(STATUS.rejected) && manager) actions.push({ key: 'reject', label: 'Reject', input: 'rejectionReason' });
  if (to(STATUS.scheduled)) actions.push({ key: 'schedule', label: 'Schedule', input: 'schedule', primary: true });
  if (to(STATUS.implemented)) actions.push({ key: 'implement', label: 'Implementation started', primary: true });
  if (to(STATUS.closed)) actions.push({ key: 'close', label: 'Close', input: 'outcome', primary: true });
  return actions;
}

export type ChangeValues = {
  implementationPlan?: string; backoutPlan?: string; rejectionReason?: string;
  /** Instants, already converted from the organisation's zone. */
  plannedStart?: string | null; plannedEnd?: string | null;
  outcome?: string; pirNotes?: string;
};

/** `true` when closing asks for a post-implementation review: an emergency or failed change. */
export const needsReview = (record: PracticeRecord, outcome: string | undefined): boolean =>
  text(record, 'changeType') === v('Urgent') || outcome === v('Échoué');

/** What is missing before the action can be sent, or `null`. The API checks again. */
export function missingForChange(action: ChangeAction, values: ChangeValues, record: PracticeRecord): string | null {
  if (action.input === 'plans' && (!values.implementationPlan?.trim() || !values.backoutPlan?.trim())) return 'Write the implementation plan and the back-out plan.';
  if (action.input === 'rejectionReason' && !values.rejectionReason?.trim()) return 'Say why the change is rejected: the requester is told.';
  if (action.input === 'schedule') {
    if (!values.plannedStart || !values.plannedEnd) return 'Give the planned start and end, as "2026-12-20 22:00".';
    if (new Date(values.plannedEnd).getTime() <= new Date(values.plannedStart).getTime()) return 'The planned end comes after the planned start.';
  }
  if (action.input === 'outcome') {
    if (!values.outcome) return 'Choose the outcome.';
    if (needsReview(record, values.outcome) && !values.pirNotes?.trim()) return 'Write the post-implementation review: what happened, causes, lessons.';
  }
  return null;
}

/** The changes an action makes to the change as it was just read; `now` dates the start and end of the implementation when they are not set. */
export function changeChangesFor(key: ChangeActionKey, current: PracticeRecord, values: ChangeValues = {}, now: Date = new Date()): ChangeChanges {
  switch (key) {
    case 'assess': return { status: STATUS.assessed, implementationPlan: values.implementationPlan?.trim() ?? null, backoutPlan: values.backoutPlan?.trim() ?? null };
    case 'authorise': return { status: STATUS.authorised };
    case 'reject': return { status: STATUS.rejected, rejectionReason: values.rejectionReason?.trim() ?? null };
    case 'schedule': return { status: STATUS.scheduled, plannedStart: values.plannedStart ?? null, plannedEnd: values.plannedEnd ?? null };
    case 'implement': return { status: STATUS.implemented, actualStart: text(current, 'actualStart') ?? now.toISOString() };
    case 'close': return {
      status: STATUS.closed, outcome: values.outcome ?? null, actualEnd: text(current, 'actualEnd') ?? now.toISOString(),
      ...(values.pirNotes?.trim() ? { pirNotes: values.pirNotes.trim() } : {}),
    };
  }
}

/** The status graph of Tafarina changes, used until the API has given its own. */
export const DEFAULT_CHANGE_TRANSITIONS: Record<string, string[]> = valueGraph({
  'Demandé': ['Évalué'],
  'Évalué': ['Autorisé', 'Rejeté'],
  'Autorisé': ['Planifié'],
  'Planifié': ['Mis en œuvre'],
  'Mis en œuvre': ['Clos'],
  'Rejeté': [],
  Clos: [],
});

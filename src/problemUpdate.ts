/**
 * What the app may do to a problem, and the body it sends. As for incidents and requests, the API
 * has no partial update: `PUT /api/problems/{id}` replaces every field, so a change is sent with all
 * the others as they were just read. Only a manager changes a problem in Tafarina; the API checks the
 * perimeter and the conditions of each status (PRB-10 to PRB-13, PRB-20), and its refusal is shown.
 *
 * No React Native or Expo import: Node.js runs this file as it is, for the tests in `tests/`.
 */
import { v, valueGraph, values } from './edition.ts';
import type { SessionUser } from './api';
import type { PracticeRecord } from './practices';

const STATUS = values({ new: 'Nouveau', analysis: 'En analyse', knownError: 'Erreur connue', resolved: 'Résolu', closed: 'Clos' } as const);

/** Body of `PUT /api/problems/{id}`. */
export type ProblemUpdate = {
  title: string;
  description: string | null;
  /** `null`: the status does not change. */
  status: string | null;
  impact: string | null;
  urgency: string | null;
  category: string | null;
  affectedService: string | null;
  knownErrorWorkaround: string | null;
  rootCause: string | null;
  closureCode: string | null;
  perimeterId: number | null;
  ownerType: string | null;
  ownerId: string | null;
  ownerDisplayName: string | null;
  reopenReason: string | null;
  serviceId: number | null;
  source: string | null;
};

export type ProblemChanges = Partial<ProblemUpdate>;

const text = (record: PracticeRecord, key: string): string | null => {
  const value = record[key];
  return typeof value === 'string' ? value : null;
};
const num = (record: PracticeRecord, key: string): number | null => {
  const value = record[key];
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
};

/** The full body for a problem as it was just read, with the given changes. */
export function problemUpdateOf(record: PracticeRecord, changes: ProblemChanges = {}): ProblemUpdate {
  return {
    title: text(record, 'title') ?? '',
    description: text(record, 'description'),
    status: null,
    impact: text(record, 'impact'),
    urgency: text(record, 'urgency'),
    // The API requires these two as texts.
    category: text(record, 'category') ?? '',
    affectedService: text(record, 'affectedService') ?? '',
    knownErrorWorkaround: text(record, 'knownErrorWorkaround'),
    rootCause: text(record, 'rootCause'),
    closureCode: text(record, 'closureCode'),
    perimeterId: num(record, 'perimeterId'),
    ownerType: text(record, 'ownerType'),
    ownerId: text(record, 'ownerId'),
    ownerDisplayName: text(record, 'ownerDisplayName'),
    reopenReason: text(record, 'reopenReason'),
    serviceId: num(record, 'serviceId'),
    source: text(record, 'source'),
    ...changes,
  };
}

export type ProblemActionKey = 'take' | 'analyse' | 'knownError' | 'resolve' | 'close' | 'reopen';
export type ProblemInput = 'workaround' | 'rootCause' | 'closureCode' | 'reopenReason';
export type ProblemAction = { key: ProblemActionKey; label: string; input?: ProblemInput; primary?: boolean };

/** Closure codes by the status the problem leaves (Tafarina `ProblemRules.ClosureCodesFrom`). */
export function closureCodesFrom(status: string): string[] {
  if (status === STATUS.resolved) return [v('Corrigé')];
  if (status === STATUS.knownError) return [v('Erreur connue acceptée')];
  if (status === STATUS.new) return [v('Doublon'), v('Non retenu')];
  return ['Corrigé', 'Erreur connue acceptée', 'Doublon', 'Non retenu'].map(v);
}

const same = (a: string | null | undefined, b: string | null | undefined) => !!a && !!b && a.trim().toLowerCase() === b.trim().toLowerCase();

/**
 * Actions offered on a problem to manager and admin roles, from its status and the status graph of
 * the API (`GET /api/problems/transitions`). Offering one promises nothing: the API checks the
 * perimeter and the conditions, such as a reactive problem linked to an incident before its analysis.
 */
export function problemActionsFor(record: PracticeRecord, me: SessionUser | null, transitions: Record<string, string[]>): ProblemAction[] {
  if (!me || me.role === 'User') return [];
  const status = text(record, 'status') ?? '';
  const to = (target: string) => (transitions[status] ?? []).includes(target);
  const finished = status === STATUS.resolved || status === STATUS.closed;
  const mine = text(record, 'ownerType') !== 'Group' && same(text(record, 'ownerId'), me.username);
  const actions: ProblemAction[] = [];
  if (!finished && !mine) actions.push({ key: 'take', label: 'Take it' });
  if (to(STATUS.analysis) && !finished) actions.push({ key: 'analyse', label: 'Start the analysis', primary: true });
  if (to(STATUS.knownError)) actions.push({ key: 'knownError', label: 'Known error', input: 'workaround' });
  if (to(STATUS.resolved)) actions.push({ key: 'resolve', label: 'Resolve', input: 'rootCause', primary: status === STATUS.knownError });
  if (to(STATUS.closed)) actions.push({ key: 'close', label: 'Close', input: 'closureCode', primary: status === STATUS.resolved });
  if (finished && to(STATUS.analysis)) actions.push({ key: 'reopen', label: 'Reopen', input: 'reopenReason' });
  return actions;
}

export type ProblemValues = { workaround?: string; rootCause?: string; closureCode?: string; reopenReason?: string };

/** What is missing before the action can be sent, or `null`. The API checks again. */
export function missingForProblem(action: ProblemAction, values: ProblemValues): string | null {
  if (action.input === 'workaround' && !values.workaround?.trim()) return 'Describe the workaround: a known error always has one.';
  if (action.input === 'rootCause' && !values.rootCause?.trim()) return 'Give the validated root cause.';
  if (action.input === 'closureCode' && !values.closureCode) return 'Choose a closure code.';
  if (action.input === 'reopenReason' && !values.reopenReason?.trim()) return 'Say why the problem is reopened.';
  return null;
}

/** The changes an action makes to the problem as it was just read. */
export function problemChangesFor(key: ProblemActionKey, me: SessionUser, values: ProblemValues = {}): ProblemChanges {
  switch (key) {
    case 'take': return { ownerType: 'User', ownerId: me.username, ownerDisplayName: me.displayName || me.username };
    case 'analyse': return { status: STATUS.analysis };
    case 'knownError': return { status: STATUS.knownError, knownErrorWorkaround: values.workaround?.trim() ?? null };
    case 'resolve': return { status: STATUS.resolved, rootCause: values.rootCause?.trim() ?? null };
    case 'close': return { status: STATUS.closed, closureCode: values.closureCode ?? null };
    case 'reopen': return { status: STATUS.analysis, reopenReason: values.reopenReason?.trim() ?? null };
  }
}

/** The status graph of Tafarina problems, used until the API has given its own. */
export const DEFAULT_PROBLEM_TRANSITIONS: Record<string, string[]> = valueGraph({
  Nouveau: ['En analyse', 'Clos'],
  'En analyse': ['Erreur connue', 'Résolu'],
  'Erreur connue': ['Résolu', 'Clos'],
  'Résolu': ['Clos', 'En analyse'],
  Clos: ['En analyse'],
});

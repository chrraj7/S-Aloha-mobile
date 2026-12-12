/**
 * What the app may do to an incident, and the body it sends. The API has no partial update:
 * `PUT /api/incidents/{id}` replaces every field, so a change is sent with all the other fields as
 * they were just read. The API decides whether the change is allowed; nothing here is a rule.
 *
 * No React Native or Expo import: Node.js runs this file as it is, for the tests in `tests/`.
 */
import type { Incident, SessionUser } from './api';

const STATUS = { new: 'Nouveau', inProgress: 'En cours', onHold: 'En attente', resolved: 'Résolu', closed: 'Clos' } as const;

/** Reasons for waiting and resolution codes, as the API names them (S-Aloha rules INC-07 and INC-08). */
export const ON_HOLD_REASONS: readonly string[] = ['Attente utilisateur', 'Attente fournisseur', 'Attente changement'];
export const RESOLUTION_CODES: readonly string[] = ['Correctif appliqué', 'Contournement', 'Résolu sans action', 'Non reproductible', 'Doublon'];

/** Body of `PUT /api/incidents/{id}`. */
export type IncidentUpdate = {
  title: string;
  description: string | null;
  /** `null`: the status does not change. */
  status: string | null;
  ownerType: string | null;
  ownerId: string | null;
  ownerDisplayName: string | null;
  impact: string | null;
  urgency: string | null;
  category: string | null;
  affectedService: string | null;
  isMajor: boolean;
  resolution: string | null;
  resolutionCode: string | null;
  reopenReason: string | null;
  occurredAt: string | null;
  perimeterId: number | null;
  serviceId: number | null;
  onHoldReason: string | null;
  isSecurity: boolean | null;
  channel: string | null;
  callerId: string | null;
  callerDisplayName: string | null;
  escalationReason: string | null;
};

export type IncidentChanges = Partial<Pick<IncidentUpdate,
  'status' | 'ownerType' | 'ownerId' | 'ownerDisplayName' | 'resolution' | 'resolutionCode' | 'reopenReason' | 'onHoldReason'>>;

/** The full body for an incident as it was just read, with the given changes; every other field is carried unchanged. */
export function updateOf(incident: Incident, changes: IncidentChanges = {}): IncidentUpdate {
  return {
    title: incident.title ?? '',
    description: incident.description ?? null,
    status: null,
    ownerType: incident.ownerType ?? null,
    ownerId: incident.ownerId ?? null,
    ownerDisplayName: incident.ownerDisplayName ?? null,
    impact: incident.impact ?? null,
    urgency: incident.urgency ?? null,
    category: incident.category ?? null,
    affectedService: incident.affectedService ?? null,
    isMajor: incident.isMajor === true,
    resolution: incident.resolution ?? null,
    resolutionCode: incident.resolutionCode ?? null,
    reopenReason: incident.reopenReason ?? null,
    occurredAt: incident.occurredAt ?? null,
    perimeterId: incident.perimeterId ?? null,
    serviceId: incident.serviceId ?? null,
    onHoldReason: incident.onHoldReason ?? null,
    isSecurity: incident.isSecurity ?? null,
    channel: incident.channel ?? null,
    callerId: incident.callerId ?? null,
    callerDisplayName: incident.callerDisplayName ?? null,
    escalationReason: incident.escalationReason ?? null,
    ...changes,
  };
}

export type ActionKey = 'take' | 'start' | 'hold' | 'resume' | 'resolve' | 'reopen' | 'close';

/** What an action asks before it is sent. */
export type ActionInput = 'onHoldReason' | 'resolution' | 'reopenReason';

export type IncidentAction = { key: ActionKey; label: string; input?: ActionInput; primary?: boolean };

const same = (a: string | null | undefined, b: string | null | undefined) => !!a && !!b && a.trim().toLowerCase() === b.trim().toLowerCase();

/** `true` when the incident is assigned to this user in person (not through a group). */
export const isMine = (incident: Incident, me: SessionUser | null) =>
  incident.ownerType !== 'Group' && same(incident.ownerId, me?.username);

/**
 * Actions offered for an incident, from its status and the status graph of the API
 * (`GET /api/incidents/transitions`). Offering one promises nothing: the API checks the role, the
 * perimeter and the rules of the practice, and its refusal is shown.
 */
export function actionsFor(incident: Incident, me: SessionUser | null, transitions: Record<string, string[]>): IncidentAction[] {
  const status = incident.status ?? '';
  const to = (target: string) => (transitions[status] ?? []).includes(target);
  const open = status !== STATUS.resolved && status !== STATUS.closed;
  const mine = isMine(incident, me);
  const actions: IncidentAction[] = [];
  if (open && me && !mine) actions.push({ key: 'take', label: status === STATUS.new && to(STATUS.inProgress) ? 'Take it' : 'Assign to me', primary: true });
  if (status === STATUS.new && mine && to(STATUS.inProgress)) actions.push({ key: 'start', label: 'Start work', primary: true });
  if (status === STATUS.onHold && to(STATUS.inProgress)) actions.push({ key: 'resume', label: 'Resume', primary: true });
  if (status !== STATUS.onHold && to(STATUS.onHold)) actions.push({ key: 'hold', label: 'Put on hold', input: 'onHoldReason' });
  if (open && to(STATUS.resolved)) actions.push({ key: 'resolve', label: 'Resolve', input: 'resolution' });
  if (status === STATUS.resolved && to(STATUS.inProgress)) actions.push({ key: 'reopen', label: 'Reopen', input: 'reopenReason' });
  // Closing is a manager's decision (S-Aloha rule INC-10); the role is per perimeter, so the API has the last word.
  if (status === STATUS.resolved && to(STATUS.closed) && me && me.role !== 'User') actions.push({ key: 'close', label: 'Close', primary: true });
  return actions;
}

export type ActionValues = { onHoldReason?: string; resolution?: string; resolutionCode?: string; reopenReason?: string };

/** What is missing before the action can be sent, or `null`. The API checks again. */
export function missingFor(action: IncidentAction, values: ActionValues): string | null {
  if (action.input === 'onHoldReason' && !values.onHoldReason) return 'Choose why the incident is waiting.';
  if (action.input === 'resolution' && !values.resolution?.trim()) return 'Describe the resolution.';
  if (action.input === 'resolution' && !values.resolutionCode) return 'Choose a resolution code.';
  if (action.input === 'reopenReason' && !values.reopenReason?.trim()) return 'Say why the incident is reopened.';
  return null;
}

/** The changes an action makes to the incident as it was just read. */
export function changesFor(key: ActionKey, incident: Incident, me: SessionUser, values: ActionValues = {}): IncidentChanges {
  switch (key) {
    case 'take':
      return {
        ownerType: 'User', ownerId: me.username, ownerDisplayName: me.displayName || me.username,
        // Taking a new incident starts the work on it (S-Aloha rule INC-06).
        ...(incident.status === STATUS.new ? { status: STATUS.inProgress } : {}),
      };
    case 'start':
    case 'resume':
      return { status: STATUS.inProgress };
    case 'hold':
      return { status: STATUS.onHold, onHoldReason: values.onHoldReason ?? null };
    case 'resolve':
      return { status: STATUS.resolved, resolution: values.resolution?.trim() ?? null, resolutionCode: values.resolutionCode ?? null };
    case 'reopen':
      return { status: STATUS.inProgress, reopenReason: values.reopenReason?.trim() ?? null };
    case 'close':
      return { status: STATUS.closed };
  }
}

/** The status graph of S-Aloha incidents, used until the API has given its own. */
export const DEFAULT_TRANSITIONS: Record<string, string[]> = {
  [STATUS.new]: [STATUS.inProgress, STATUS.resolved],
  [STATUS.inProgress]: [STATUS.onHold, STATUS.resolved],
  [STATUS.onHold]: [STATUS.inProgress],
  [STATUS.resolved]: [STATUS.inProgress, STATUS.closed],
  [STATUS.closed]: [],
};

/** Longest comment the API accepts. */
export const COMMENT_MAX = 4000;

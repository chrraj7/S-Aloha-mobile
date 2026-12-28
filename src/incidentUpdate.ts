/**
 * What the app may do to an incident, and the body it sends. The API has no partial update:
 * `PUT /api/incidents/{id}` replaces every field, so a change is sent with all the other fields as
 * they were just read. The API decides whether the change is allowed; nothing here is a rule.
 *
 * No React Native or Expo import: Node.js runs this file as it is, for the tests in `tests/`.
 */
import { v, valueGraph, valueList, values } from './edition.ts';
import type { Incident, SessionUser } from './api';

const STATUS = values({ new: 'Nouveau', inProgress: 'En cours', onHold: 'En attente', resolved: 'Résolu', closed: 'Clos' } as const);

/** Reasons for waiting and resolution codes, as the API names them (Tafarina rules INC-07 and INC-08). */
export const ON_HOLD_REASONS: readonly string[] = valueList(['Attente utilisateur', 'Attente fournisseur', 'Attente changement']);
/** Services of the catalogue that are in service, as the new-incident form offers them. */
export function inServiceOf(services: readonly { id: number; title?: string | null; status?: string | null }[]): { id: number; title: string }[] {
  return services.filter((s) => s.status === v('En service') && s.title).map((s) => ({ id: s.id, title: s.title as string }));
}

export const RESOLUTION_CODES: readonly string[] = valueList(['Correctif appliqué', 'Contournement', 'Résolu sans action', 'Non reproductible', 'Doublon']);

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

export type IncidentChanges = Partial<IncidentUpdate>;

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

export type ActionKey = 'take' | 'assign' | 'start' | 'hold' | 'resume' | 'resolve' | 'reopen' | 'close' | 'major' | 'notMajor';

/** What an action asks before it is sent. */
export type ActionInput = 'assignee' | 'onHoldReason' | 'resolution' | 'reopenReason' | 'confirm';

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
  if (open && me) actions.push({ key: 'assign', label: 'Assign…', input: 'assignee' });
  if (status === STATUS.new && mine && to(STATUS.inProgress)) actions.push({ key: 'start', label: 'Start work', primary: true });
  if (status === STATUS.onHold && to(STATUS.inProgress)) actions.push({ key: 'resume', label: 'Resume', primary: true });
  if (status !== STATUS.onHold && to(STATUS.onHold)) actions.push({ key: 'hold', label: 'Put on hold', input: 'onHoldReason' });
  if (open && to(STATUS.resolved)) actions.push({ key: 'resolve', label: 'Resolve', input: 'resolution' });
  if (status === STATUS.resolved && to(STATUS.inProgress)) actions.push({ key: 'reopen', label: 'Reopen', input: 'reopenReason' });
  // Closing is a manager's decision (Tafarina rule INC-10); the role is per perimeter, so the API has the last word.
  if (status === STATUS.resolved && to(STATUS.closed) && me && me.role !== 'User') actions.push({ key: 'close', label: 'Close', primary: true });
  // Declaring a major incident, or taking the mark back, is a manager's decision too (Tafarina rule INC-13); it is confirmed first.
  if (open && me && me.role !== 'User') actions.push(incident.isMajor ? { key: 'notMajor', label: 'No longer major', input: 'confirm' } : { key: 'major', label: 'Declare major', input: 'confirm' });
  return actions;
}

/**
 * The action the register offers on an incident without opening it: taking it ("Take it" on a new
 * incident, which starts it; "Assign to me" otherwise), or nothing. The API decides, as on the
 * incident screen.
 */
export const quickActionFor = (incident: Incident, me: SessionUser | null): IncidentAction | null =>
  actionsFor(incident, me, DEFAULT_TRANSITIONS).find((action) => action.key === 'take') ?? null;

/** A person or a group of the directory (`GET /api/directory/search`). */
export type Assignee = { id: string; displayName: string; type: string };

export type ActionValues = { assignee?: Assignee; escalationReason?: string; onHoldReason?: string; resolution?: string; resolutionCode?: string; reopenReason?: string };

/** `true` when the incident would go to another group: the API then asks for the reason (Tafarina rule INC-17). */
export const needsEscalationReason = (incident: Incident, assignee: Assignee | undefined) =>
  assignee?.type === 'Group' && !same(incident.ownerId, assignee.id);

/** What is missing before the action can be sent, or `null`. The API checks again. */
export function missingFor(action: IncidentAction, values: ActionValues, incident?: Incident): string | null {
  if (action.input === 'assignee' && !values.assignee) return 'Choose a person or a group.';
  if (action.input === 'assignee' && incident && needsEscalationReason(incident, values.assignee) && !values.escalationReason?.trim()) return 'Say why the incident goes to this group.';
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
        // Taking a new incident starts the work on it (Tafarina rule INC-06).
        ...(incident.status === STATUS.new ? { status: STATUS.inProgress } : {}),
      };
    case 'assign':
      return {
        ownerType: values.assignee?.type ?? null, ownerId: values.assignee?.id ?? null, ownerDisplayName: values.assignee?.displayName ?? null,
        // The reason is kept in the history; without a new one, the previous reason stays as it is.
        ...(values.escalationReason?.trim() ? { escalationReason: values.escalationReason.trim() } : {}),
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
    case 'major':
      return { isMajor: true };
    case 'notMajor':
      return { isMajor: false };
  }
}

/**
 * What a change of the major mark does, said before it is confirmed (Tafarina rules INC-13 and
 * INC-15). The API applies these rules; the app only warns.
 */
export function majorNotice(key: 'major' | 'notMajor', incident: Incident): string[] {
  if (key === 'notMajor') return ['Its priority goes back to the one its impact and urgency give.'];
  const notice = [
    'A major incident is P1. Its owner is a person, a manager of its perimeter, who designates it.',
    'It is resolved only once linked to a problem, where its review takes place.',
  ];
  if (incident.ownerType === 'Group') notice.push('It is assigned to a group: assign it to a manager first, or the API refuses.');
  return notice;
}

/** The status graph of Tafarina incidents, used until the API has given its own. */
export const DEFAULT_TRANSITIONS: Record<string, string[]> = valueGraph({
  Nouveau: ['En cours', 'Résolu'],
  'En cours': ['En attente', 'Résolu'],
  'En attente': ['En cours'],
  'Résolu': ['En cours', 'Clos'],
  Clos: [],
});

export const IMPACTS: readonly string[] = valueList(['Faible', 'Moyen', 'Élevé']);
export const URGENCIES: readonly string[] = valueList(['Faible', 'Moyenne', 'Élevée']);
export const CHANNELS: readonly string[] = valueList(['Portail', 'Téléphone', 'Courriel', 'Supervision', 'Sur place']);

/** What the form of a new incident holds. */
export type NewIncident = {
  title: string;
  description: string;
  impact: string;
  urgency: string;
  category: string | null;
  serviceId: number | null;
  channel: string | null;
  isSecurity: boolean;
  /** Declared major when reported, by a manager (Tafarina rule INC-13); an edit never changes it (the actions of the incident do). */
  isMajor: boolean;
  /** `null`: the API takes the user's perimeter when they have only one. */
  perimeterId: number | null;
  /** The affected user (Tafarina rule INC-05): account name and display name, or `null` for nobody else than the reporter. */
  callerId: string | null;
  callerDisplayName: string | null;
};

export const EMPTY_INCIDENT: NewIncident = values({
  title: '', description: '', impact: 'Moyen', urgency: 'Moyenne', category: null, serviceId: null, channel: null, isSecurity: false, isMajor: false, perimeterId: null, callerId: null, callerDisplayName: null,
});

/** What is missing before a new incident can be sent, or `null`. `perimeters`: how many the user may choose from. */
export function missingForNew(form: NewIncident, perimeters: number): string | null {
  if (!form.title.trim()) return 'Give the incident a title.';
  if (form.title.trim().length > 200) return 'The title is at most 200 characters long.';
  if (perimeters > 1 && form.perimeterId === null) return 'Choose the perimeter of the incident.';
  return null;
}

/** Body of `POST /api/incidents`: status, priority and due times are set by the API. */
export function createOf(form: NewIncident): IncidentUpdate {
  return {
    title: form.title.trim(), description: form.description.trim(), status: null,
    ownerType: null, ownerId: null, ownerDisplayName: null,
    impact: form.impact, urgency: form.urgency, category: form.category,
    // The API copies the name of the catalogue service.
    affectedService: null, serviceId: form.serviceId,
    isMajor: form.isMajor, resolution: null, resolutionCode: null, reopenReason: null, occurredAt: null,
    perimeterId: form.perimeterId, onHoldReason: null, isSecurity: form.isSecurity, channel: form.channel,
    callerId: form.callerId, callerDisplayName: form.callerId ? form.callerDisplayName ?? form.callerId : null, escalationReason: null,
  };
}

/** The form filled with an incident, to edit it. */
export function formOf(incident: Incident): NewIncident {
  return {
    title: incident.title ?? '', description: incident.description ?? '',
    impact: incident.impact ?? EMPTY_INCIDENT.impact, urgency: incident.urgency ?? EMPTY_INCIDENT.urgency,
    category: incident.category?.trim() ? incident.category : null, serviceId: incident.serviceId ?? null,
    channel: incident.channel ?? null, isSecurity: incident.isSecurity === true, isMajor: incident.isMajor === true, perimeterId: incident.perimeterId ?? null,
    callerId: incident.callerId?.trim() ? incident.callerId : null, callerDisplayName: incident.callerId?.trim() ? incident.callerDisplayName ?? incident.callerId : null,
  };
}

/**
 * The changes an edited form makes to the incident as it was just read: only the fields that the
 * user changed since the form was opened (`opened`), so that a field changed meanwhile by someone
 * else is not put back. The perimeter is never changed here.
 */
export function editChanges(form: NewIncident, opened: NewIncident, current: Incident): IncidentChanges {
  const changes: IncidentChanges = {};
  if (form.title.trim() !== opened.title.trim()) changes.title = form.title.trim();
  if (form.description.trim() !== opened.description.trim()) changes.description = form.description.trim();
  if (form.impact !== opened.impact) changes.impact = form.impact;
  if (form.urgency !== opened.urgency) changes.urgency = form.urgency;
  if (form.category !== opened.category) changes.category = form.category;
  if (form.channel !== opened.channel) changes.channel = form.channel;
  if (form.isSecurity !== opened.isSecurity) changes.isSecurity = form.isSecurity;
  if ((form.callerId ?? '').toLowerCase() !== (opened.callerId ?? '').toLowerCase()) {
    changes.callerId = form.callerId;
    changes.callerDisplayName = form.callerId ? form.callerDisplayName ?? form.callerId : null;
  }
  if (form.serviceId !== opened.serviceId) {
    changes.serviceId = form.serviceId;
    // A catalogue service: the API copies its name. No service: the name goes with it.
    changes.affectedService = form.serviceId === null ? '' : null;
  } else if (current.serviceId == null) {
    // No catalogue service before or after: the free label of the incident is kept.
    changes.affectedService = current.affectedService ?? null;
  }
  return changes;
}

/** `true` when the edited form differs from the one that was opened. */
export const isEdited = (form: NewIncident, opened: NewIncident) =>
  Object.keys(editChanges(form, opened, { id: 0, serviceId: 1 })).length > 0;

/**
 * `true` when the user may edit the incident (Tafarina rule SOC-15): an open or resolved one, as anyone
 * who handles it; a closed one only as a manager, which the API checks again on its perimeter.
 */
export const canEdit = (incident: Incident, me: SessionUser | null): boolean =>
  !!me && (incident.status !== STATUS.closed || me.role !== 'User');

/** `true` when the user may remove this comment: its author, or an admin (as the API decides). */
export const canRemoveComment = (comment: { author?: string | null }, me: SessionUser | null): boolean =>
  !!me && (me.role === 'Admin' || same(comment.author, me.username));

/** Longest comment the API accepts. */
export const COMMENT_MAX = 4000;

/**
 * What the app may do to a service request, and the body it sends. As for incidents, the API has no
 * partial update: `PUT /api/requests/{id}` replaces every field, so a change is sent with all the
 * other fields as they were just read. The API decides whether the change is allowed.
 *
 * No React Native or Expo import: Node.js runs this file as it is, for the tests in `tests/`.
 */
import type { SessionUser } from './api';
import type { PracticeRecord } from './practices';

const STATUS = { submitted: 'Soumise', approved: 'Approuvée', rejected: 'Rejetée', cancelled: 'Annulée', inProgress: 'En cours', fulfilled: 'Satisfaite', closed: 'Close' } as const;

/** Body of `PUT /api/requests/{id}`. */
export type RequestUpdate = {
  title: string;
  description: string | null;
  /** `null`: the status does not change. */
  status: string | null;
  ownerType: string | null;
  ownerId: string | null;
  ownerDisplayName: string | null;
  requestedItem: string | null;
  requestedFor: string | null;
  requestedForDisplayName: string | null;
  /** Sent exactly as it was read: the API compares it to the stored time. */
  dueDate: string | null;
  rejectionReason: string | null;
  perimeterId: number | null;
  serviceId: number | null;
  affectedService: string | null;
  contestReason: string | null;
};

export type RequestChanges = Partial<RequestUpdate>;

const text = (record: PracticeRecord, key: string): string | null => {
  const value = record[key];
  return typeof value === 'string' ? value : null;
};
const number = (record: PracticeRecord, key: string): number | null => {
  const value = record[key];
  return typeof value === 'number' ? value : null;
};

/** The full body for a request as it was just read, with the given changes; every other field is carried unchanged. */
export function requestUpdateOf(record: PracticeRecord, changes: RequestChanges = {}): RequestUpdate {
  return {
    title: text(record, 'title') ?? '',
    description: text(record, 'description'),
    status: null,
    ownerType: text(record, 'ownerType'),
    ownerId: text(record, 'ownerId'),
    ownerDisplayName: text(record, 'ownerDisplayName'),
    requestedItem: text(record, 'requestedItem'),
    requestedFor: text(record, 'requestedFor'),
    requestedForDisplayName: text(record, 'requestedForDisplayName'),
    dueDate: text(record, 'dueDate'),
    rejectionReason: text(record, 'rejectionReason'),
    perimeterId: number(record, 'perimeterId'),
    serviceId: number(record, 'serviceId'),
    affectedService: text(record, 'affectedService'),
    contestReason: text(record, 'contestReason'),
    ...changes,
  };
}

export type RequestActionKey = 'approve' | 'reject' | 'take' | 'start' | 'fulfil' | 'contest' | 'confirm' | 'cancel';

/** The reason an action asks before it is sent. */
export type RequestInput = 'rejectionReason' | 'contestReason';

export type RequestAction = { key: RequestActionKey; label: string; input?: RequestInput; primary?: boolean; confirm?: string };

const same = (a: string | null | undefined, b: string | null | undefined) => !!a && !!b && a.trim().toLowerCase() === b.trim().toLowerCase();

/**
 * Actions offered for a request, from its status and the status graph of the API
 * (`GET /api/requests/transitions`). Approving and rejecting are offered to manager and admin
 * roles only; for everything else the API has the last word (owner, requester, perimeter), and its
 * refusal is shown.
 */
export function requestActionsFor(record: PracticeRecord, me: SessionUser | null, transitions: Record<string, string[]>): RequestAction[] {
  if (!me) return [];
  const status = text(record, 'status') ?? '';
  const to = (target: string) => (transitions[status] ?? []).includes(target);
  const manager = me.role !== 'User';
  const mine = text(record, 'ownerType') !== 'Group' && same(text(record, 'ownerId'), me.username);
  const requester = same(text(record, 'createdBy'), me.username);
  const beneficiary = same(text(record, 'requestedFor'), me.username);
  const hasOwner = !!text(record, 'ownerId')?.trim();
  const actions: RequestAction[] = [];
  if (status === STATUS.submitted && manager && to(STATUS.approved)) actions.push({ key: 'approve', label: 'Approve', primary: true });
  if (status === STATUS.submitted && manager && to(STATUS.rejected)) actions.push({ key: 'reject', label: 'Reject', input: 'rejectionReason' });
  if (status === STATUS.approved && to(STATUS.inProgress)) {
    // Work starts with someone to do it (S-Aloha rule REQ-13): the owner starts, anyone else takes the request.
    if (mine || (hasOwner && text(record, 'ownerType') === 'Group')) actions.push({ key: 'start', label: 'Start work', primary: true });
    if (!mine) actions.push({ key: 'take', label: 'Take it', primary: !hasOwner });
  }
  if (status === STATUS.inProgress && to(STATUS.fulfilled) && (mine || manager || text(record, 'ownerType') === 'Group')) actions.push({ key: 'fulfil', label: 'Mark as fulfilled', primary: true });
  if (status === STATUS.fulfilled && to(STATUS.closed) && (requester || manager)) actions.push({ key: 'confirm', label: 'Confirm closure', primary: true });
  if (status === STATUS.fulfilled && to(STATUS.inProgress) && (requester || beneficiary || manager)) actions.push({ key: 'contest', label: 'Contest', input: 'contestReason' });
  if (to(STATUS.cancelled) && (requester || manager)) actions.push({ key: 'cancel', label: 'Cancel the request', confirm: 'Cancel this request? It cannot be reopened.' });
  return actions;
}

export type RequestValues = { rejectionReason?: string; contestReason?: string };

/** What is missing before the action can be sent, or `null`. The API checks again. */
export function missingForRequest(action: RequestAction, values: RequestValues): string | null {
  if (action.input === 'rejectionReason' && !values.rejectionReason?.trim()) return 'Say why the request is rejected: the requester is told.';
  if (action.input === 'contestReason' && !values.contestReason?.trim()) return 'Say what does not match the request.';
  return null;
}

/** The changes an action makes to the request as it was just read. */
export function requestChangesFor(key: RequestActionKey, me: SessionUser, values: RequestValues = {}): RequestChanges {
  switch (key) {
    case 'approve': return { status: STATUS.approved };
    case 'reject': return { status: STATUS.rejected, rejectionReason: values.rejectionReason?.trim() ?? null };
    case 'take': return { status: STATUS.inProgress, ownerType: 'User', ownerId: me.username, ownerDisplayName: me.displayName || me.username };
    case 'start': return { status: STATUS.inProgress };
    case 'fulfil': return { status: STATUS.fulfilled };
    case 'contest': return { status: STATUS.inProgress, contestReason: values.contestReason?.trim() ?? null };
    case 'confirm': return { status: STATUS.closed };
    case 'cancel': return { status: STATUS.cancelled };
  }
}

/** The status graph of S-Aloha service requests, used until the API has given its own. */
export const DEFAULT_REQUEST_TRANSITIONS: Record<string, string[]> = {
  [STATUS.submitted]: [STATUS.approved, STATUS.rejected, STATUS.cancelled],
  [STATUS.approved]: [STATUS.inProgress, STATUS.cancelled],
  [STATUS.inProgress]: [STATUS.fulfilled],
  [STATUS.fulfilled]: [STATUS.inProgress, STATUS.closed],
  [STATUS.rejected]: [], [STATUS.cancelled]: [], [STATUS.closed]: [],
};

/** A task of a service request (`GET /api/requests/{id}/tasks`). */
export type RequestTask = {
  id: number;
  title: string;
  status: string;
  ownerType?: string | null;
  ownerId?: string | null;
  ownerDisplayName?: string | null;
  /** `true` for a task that came with the catalogue model of the request. */
  fromCatalog?: boolean;
  completedAt?: string | null;
};

const TASK = { toDo: 'À faire', inProgress: 'En cours', done: 'Terminée', cancelled: 'Annulée' } as const;

/** `true` while the task is neither done nor cancelled: the API refuses to fulfil a request with such a task. */
export const isTaskOpen = (task: RequestTask) => task.status !== TASK.done && task.status !== TASK.cancelled;

/** Body of `PUT /api/requests/{id}/tasks/{taskId}`: the task as it is, with its new status. */
export function taskUpdateOf(task: RequestTask, status: string) {
  return { title: task.title, ownerType: task.ownerType ?? null, ownerId: task.ownerId ?? null, ownerDisplayName: task.ownerDisplayName ?? null, status };
}

/** Body of `PUT /api/requests/{id}/tasks/{taskId}` that gives the task to a person or a group, its title and status unchanged. */
export function taskOwnerOf(task: RequestTask, owner: { id: string; displayName: string; type: string }) {
  return { title: task.title, ownerType: owner.type === 'Group' ? 'Group' : 'User', ownerId: owner.id.trim(), ownerDisplayName: owner.displayName?.trim() || owner.id.trim(), status: task.status };
}

/** What a request may be requalified as (S-Aloha rule REQ-12). */
export type RequalifyTarget = 'incident' | 'change';

/**
 * `true` when the request may be requalified: submitted or approved, by its requester or a manager
 * (as cancelling, REQ-09). The API checks the perimeter again.
 */
export function canRequalify(record: PracticeRecord, me: SessionUser | null): boolean {
  if (!me) return false;
  const status = text(record, 'status');
  return (status === STATUS.submitted || status === STATUS.approved) && (me.role !== 'User' || same(text(record, 'createdBy'), me.username));
}

/** What is missing before a requalification can be sent, or `null`. */
export function missingForRequalify(target: RequalifyTarget | null, reason: string): string | null {
  if (!target) return 'Choose what the request becomes: an incident or a change.';
  if (!reason.trim()) return 'Say what makes the need non-standard: it is kept in the request and the new record.';
  return null;
}

/** Body of `POST /api/requests/{id}/requalify`. */
export const requalifyOf = (target: RequalifyTarget, reason: string) => ({ target, reason: reason.trim() });

/** Body of `POST /api/requests/{id}/tasks`: a task to do, without an owner. */
export const newTaskOf = (title: string) => ({ title: title.trim(), ownerType: null, ownerId: null, ownerDisplayName: null, status: TASK.toDo });

/** The moves offered on a task; none once the request itself is finished, as the API then refuses any change. */
export function taskMovesFor(task: RequestTask, requestStatus: string): { label: string; status: string; primary?: boolean }[] {
  if ([STATUS.rejected, STATUS.cancelled, STATUS.fulfilled, STATUS.closed].includes(requestStatus as never)) return [];
  if (task.status === TASK.toDo) return [{ label: 'Start', status: TASK.inProgress }, { label: 'Done', status: TASK.done, primary: true }, { label: 'Cancel', status: TASK.cancelled }];
  if (task.status === TASK.inProgress) return [{ label: 'Done', status: TASK.done, primary: true }, { label: 'Cancel', status: TASK.cancelled }];
  if (task.status === TASK.done || task.status === TASK.cancelled) return [{ label: 'Reopen', status: TASK.toDo }];
  return [];
}

/** `true` when a task can be added: the API takes them on an approved or running request. */
export const canAddTask = (requestStatus: string) => requestStatus === STATUS.approved || requestStatus === STATUS.inProgress;

/** `true` when this user may rate the request: closed, theirs (requester or beneficiary), and not rated yet. */
export function canRate(record: PracticeRecord, me: SessionUser | null): boolean {
  if (!me || text(record, 'status') !== STATUS.closed || record.satisfactionAt) return false;
  return same(text(record, 'createdBy'), me.username) || same(text(record, 'requestedFor'), me.username);
}

/** A model of the request catalogue (`GET /api/request-catalog`). */
export type CatalogItem = {
  id: number;
  name: string;
  description?: string | null;
  /** `false`: a request from this model is approved as soon as it is submitted. */
  requiresApproval?: boolean;
  /** Target time to fulfil, in service hours, when the model has one. */
  targetHours?: number | null;
};

/** What the form of a new request holds. */
export type NewRequest = {
  /** The chosen model, or `null` for a need the catalogue does not list. */
  catalogItemId: number | null;
  title: string;
  description: string;
  /** What is asked for; a model gives it when this is empty. */
  requestedItem: string;
  /** `null`: the API takes the user's perimeter when they have only one. */
  perimeterId: number | null;
  /** The person the request is for, found in the directory; `null`: the user who submits it. */
  requestedFor: string | null;
  requestedForDisplayName: string | null;
};

export const EMPTY_REQUEST: NewRequest = { catalogItemId: null, title: '', description: '', requestedItem: '', perimeterId: null, requestedFor: null, requestedForDisplayName: null };

/** What is missing before a new request can be sent, or `null`. `perimeters`: how many the user may choose from. */
export function missingForNewRequest(form: NewRequest, perimeters: number): string | null {
  if (form.catalogItemId === null && !form.requestedItem.trim()) return 'Say what you need, or choose a model of the catalogue.';
  if (form.catalogItemId === null && !form.title.trim()) return 'Give the request a title.';
  if (form.title.trim().length > 200) return 'The title is at most 200 characters long.';
  if (perimeters > 1 && form.perimeterId === null) return 'Choose the perimeter of the request.';
  return null;
}

/**
 * Body of `POST /api/requests`. With a model, an empty title takes the model's name, and the API
 * takes the requested item, the service, the due time and the tasks from the model. The request is
 * for the person chosen, or for the user who submits it (the API then names them); status, approval
 * and owner are set by the API.
 */
export function newRequestOf(form: NewRequest, item: CatalogItem | null): RequestUpdate & { catalogItemId: number | null } {
  return {
    ...requestUpdateOf({ id: 0 }),
    title: form.title.trim() || item?.name || '',
    description: form.description.trim(),
    requestedItem: form.requestedItem.trim() || null,
    perimeterId: form.perimeterId,
    requestedFor: form.requestedFor?.trim() || null,
    requestedForDisplayName: form.requestedFor?.trim() ? form.requestedForDisplayName?.trim() || form.requestedFor.trim() : null,
    catalogItemId: form.catalogItemId,
  };
}

/** What a model promises, in a few words: "Approved at once · due within 8 service hours". */
export function catalogHint(item: CatalogItem): string {
  const direct = item.requiresApproval === false;
  const parts = [direct ? 'Approved at once' : 'Needs a manager\'s approval'];
  if (typeof item.targetHours === 'number' && item.targetHours > 0) parts.push(`due within ${item.targetHours} service hour${item.targetHours === 1 ? '' : 's'}${direct ? '' : ' once approved'}`);
  return parts.join(' · ');
}

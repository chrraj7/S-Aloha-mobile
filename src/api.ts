import { getToken } from './session';
import { editionOf, setEdition, v, type Edition } from './edition';
import { ApiError, pageOf, query, send, type Page } from './http';
import type { HistoryEntry } from './history';
import { familyOf, type LinkedRecord } from './links';
import { inboxOf } from './notifications';
import { overviewOf } from './indicators';
import { workOf } from './work';
import { hitsOf, type Resolved } from './search';
import type { Practice, PracticeRecord } from './practices';
import type { SortKey } from './register';
import { newRequestOf, newTaskOf, requalifyOf, requestUpdateOf, taskOwnerOf, taskUpdateOf, type CatalogItem, type RequalifyTarget, type NewRequest, type RequestChanges, type RequestTask } from './requestUpdate';
import { problemUpdateOf, type ProblemChanges } from './problemUpdate';
import { changeUpdateOf, type ChangeChanges } from './changeUpdate';
import { createOf, updateOf, type Assignee, type IncidentChanges, type NewIncident } from './incidentUpdate';

export { ApiError, type Page };

export type SessionUser = { username: string; displayName: string; role: string };

/** An incident, as `GET /api/incidents` and `GET /api/incidents/{id}` return it (fields the app reads). */
export type Incident = {
  id: number;
  reference?: string | null;
  title?: string | null;
  description?: string | null;
  status?: string | null;
  priority?: string | null;
  impact?: string | null;
  urgency?: string | null;
  category?: string | null;
  affectedService?: string | null;
  channel?: string | null;
  isMajor?: boolean;
  isSecurity?: boolean;
  slaState?: string | null;
  ownerType?: string | null;
  ownerId?: string | null;
  ownerDisplayName?: string | null;
  callerId?: string | null;
  callerDisplayName?: string | null;
  createdBy?: string | null;
  createdByDisplayName?: string | null;
  createdAt?: string | null;
  updatedAt?: string | null;
  occurredAt?: string | null;
  responseDueAt?: string | null;
  resolutionDueAt?: string | null;
  firstResponseAt?: string | null;
  resolvedAt?: string | null;
  closedAt?: string | null;
  onHoldReason?: string | null;
  resolution?: string | null;
  resolutionCode?: string | null;
  reopenReason?: string | null;
  escalationReason?: string | null;
  reopenCount?: number;
  perimeterId?: number | null;
  serviceId?: number | null;
};

/** Filters of the incident register; every one is applied by the API. */
export type IncidentFilter = {
  /** Text found in the reference or the title. */
  q?: string;
  /** Status, as the API names it. */
  status?: string;
  /** Assigned to the user or to one of their groups. */
  mine?: boolean;
  /** Assigned to this person or group (account or group name); `mine` wins over it. */
  owner?: string;
  major?: boolean;
  /** SLA at risk or breached. */
  slaAtRisk?: boolean;
  /** Order of the register; none: newest first. An S-Aloha without `sort` (v1.1.1) keeps newest first. */
  sort?: SortKey;
};

export type Perimeter = { id: number; name: string; role?: string };

export type Comment = {
  id: number;
  /** `Public`, or `Note` for a work note. */
  visibility: string;
  body: string;
  author: string;
  authorDisplayName?: string | null;
  createdAt: string;
};

/**
 * Organisation identity (`GET /api/organisation`, readable without a session). Unset text fields are
 * empty strings; a logo is the hash of its version, or `null` when there is none.
 */
export type Organisation = {
  timeZone: string;
  name: string;
  shortName: string;
  loginMessage: string;
  support: { email: string; phone: string; url: string };
  logos: { clair: string | null; sombre: string | null };
};

const configuredUrl = process.env.EXPO_PUBLIC_API_URL?.trim();
/** The server the app is built for (`EXPO_PUBLIC_API_URL`). */
export const BUILT_API_URL = (configuredUrl || 'http://localhost:8080').replace(/\/+$/, '');

let server = BUILT_API_URL;

/** The server the app talks to: the one built in, or the one chosen on the sign-in screen. */
export const currentServer = (): string => server;

/** Talks to another server from now on (chosen when signed out: a session belongs to its server). */
export function switchServer(address: string) { server = address.replace(/\/+$/, ''); }

/** Edition of each server met (French or English values), learnt from its incident status graph. */
const editions = new Map<string, Promise<Edition>>();

/**
 * Sets the edition of the server in use before an authorised call: read once per server from
 * `GET /api/incidents/transitions`, a route every S-Aloha version has. A failure leaves the French
 * edition, as before, and is asked again at the next call.
 */
async function useEdition(token: string): Promise<void> {
  const address = server;
  let known = editions.get(address);
  if (!known) {
    known = send<Record<string, string[]>>({ baseUrl: address }, '/incidents/transitions', token).then((answer) => editionOf(answer.data));
    editions.set(address, known);
    known.catch(() => editions.delete(address));
  }
  setEdition(await known.catch((): Edition => 'fr'));
}

async function request<T>(path: string, token?: string | null, init?: RequestInit): Promise<T> {
  return (await send<T>({ baseUrl: server }, path, token, init)).data;
}

/** The stored session token; none is treated as an expired session. */
async function sessionToken(): Promise<string> {
  const token = await getToken();
  if (!token) throw new ApiError('Session expired. Sign in again.', 401);
  await useEdition(token);
  return token;
}

async function authorized<T>(path: string, init?: RequestInit): Promise<T> {
  return request<T>(path, await sessionToken(), init);
}

/** Incidents shown per page of the register. */
export const PAGE_SIZE = 20;

export const api = {
  login: async (username: string, password: string) => {
    const result = await request<SessionUser & { token?: string }>('/auth/login', null, {
      method: 'POST',
      body: JSON.stringify({ username, password, returnToken: true }),
    });
    if (!result.token) throw new ApiError('The API did not return a session token.', 0);
    return { ...result, token: result.token };
  },

  me: () => authorized<SessionUser>('/auth/me'),

  /** One page of the incident register, most recent first unless sorted, and the total of the filtered register. */
  incidents: async (filter: IncidentFilter = {}, page = 1, size = PAGE_SIZE): Promise<Page<Incident>> => {
    const path = `/incidents${query({
      q: filter.q?.trim(),
      status: filter.status,
      owner: filter.mine ? 'me' : filter.owner?.trim() || undefined,
      major: filter.major ? 1 : undefined,
      sla: filter.slaAtRisk ? v('risque') : undefined,
      sort: filter.sort,
      page,
      size,
    })}`;
    return pageOf(await send<Incident[]>({ baseUrl: server }, path, await sessionToken()), page, size);
  },

  /** How many records a filtered register holds: one row is asked, the total is read. */
  count: async (path: string, params: Record<string, string | number>) =>
    pageOf(await send<unknown[]>({ baseUrl: server }, `${path}${query({ ...params, page: 1, size: 1 })}`, await sessionToken()), 1, 1).total,

  /** One incident; HTTP 404 when it does not exist or is outside the user's perimeters. */
  incident: (id: number) => authorized<Incident>(`/incidents/${id}`),

  /** One page of the register of a practice, most recent first unless sorted; same filters as the incident register. */
  records: async (practice: Practice, filter: Pick<IncidentFilter, 'q' | 'status' | 'mine'> & { sort?: SortKey } = {}, page = 1, size = PAGE_SIZE): Promise<Page<PracticeRecord>> => {
    const path = `${practice.path}${query({ q: filter.q?.trim(), status: filter.status, owner: filter.mine ? 'me' : undefined, sort: filter.sort || undefined, page, size })}`;
    return pageOf(await send<PracticeRecord[]>({ baseUrl: server }, path, await sessionToken()), page, size);
  },

  /** One record of a practice; HTTP 404 when it does not exist or is outside the user's perimeters. */
  record: (practice: Practice, id: number) => authorized<PracticeRecord>(`${practice.path}/${id}`),

  /** The status graph of changes: for each status, those it can move to. */
  changeTransitions: () => authorized<Record<string, string[]>>('/changes/transitions'),

  /** Changes a change: read again just before the write, as for an incident. Returns the change as the API saved it. */
  updateChange: async (id: number, changes: (current: PracticeRecord) => ChangeChanges) => {
    const current = await authorized<PracticeRecord>(`/changes/${id}`);
    return authorized<PracticeRecord>(`/changes/${id}`, { method: 'PUT', body: JSON.stringify(changeUpdateOf(current, changes(current))) });
  },

  /** The status graph of problems: for each status, those it can move to. */
  problemTransitions: () => authorized<Record<string, string[]>>('/problems/transitions'),

  /** Changes a problem (a manager's right): read again just before the write, as for an incident. Returns the problem as the API saved it. */
  updateProblem: async (id: number, changes: (current: PracticeRecord) => ProblemChanges) => {
    const current = await authorized<PracticeRecord>(`/problems/${id}`);
    return authorized<PracticeRecord>(`/problems/${id}`, { method: 'PUT', body: JSON.stringify(problemUpdateOf(current, changes(current))) });
  },

  /** The status graph of service requests: for each status, those it can move to. */
  requestTransitions: () => authorized<Record<string, string[]>>('/requests/transitions'),

  /** Changes a service request: read again just before the write, as for an incident. Returns the request as the API saved it. */
  updateRequest: async (id: number, changes: (current: PracticeRecord) => RequestChanges) => {
    const current = await authorized<PracticeRecord>(`/requests/${id}`);
    return authorized<PracticeRecord>(`/requests/${id}`, { method: 'PUT', body: JSON.stringify(requestUpdateOf(current, changes(current))) });
  },

  /** The models of the request catalogue that are offered. */
  requestCatalog: async () => (await authorized<(CatalogItem & { active?: boolean })[]>('/request-catalog')).filter((item) => item.active !== false && item.name),

  /** Submits a service request, from a model of the catalogue or not. */
  createRequest: (form: NewRequest, item: CatalogItem | null) =>
    authorized<PracticeRecord>('/requests', { method: 'POST', body: JSON.stringify(newRequestOf(form, item)) }),

  /** Tasks of a service request, in their order. */
  requestTasks: (id: number) => authorized<RequestTask[]>(`/requests/${id}/tasks`),

  /** Moves a task to a status; its title and owner are sent as they are. */
  moveRequestTask: (id: number, task: RequestTask, status: string) =>
    authorized<RequestTask>(`/requests/${id}/tasks/${task.id}`, { method: 'PUT', body: JSON.stringify(taskUpdateOf(task, status)) }),

  /** Gives a task to a person or a group of the directory; its title and status are sent as they are. */
  assignRequestTask: (id: number, task: RequestTask, owner: Assignee) =>
    authorized<RequestTask>(`/requests/${id}/tasks/${task.id}`, { method: 'PUT', body: JSON.stringify(taskOwnerOf(task, owner)) }),

  /** Requalifies a request as an incident or a change (REQ-12): the API creates it, links it and cancels the request with the reason. */
  requalifyRequest: (id: number, target: RequalifyTarget, reason: string) =>
    authorized<{ request: PracticeRecord; target: { type: string; id: number; reference: string } }>(`/requests/${id}/requalify`, { method: 'POST', body: JSON.stringify(requalifyOf(target, reason)) }),

  /** Adds a task to do to an approved or running request. */
  addRequestTask: (id: number, title: string) => authorized<RequestTask>(`/requests/${id}/tasks`, { method: 'POST', body: JSON.stringify(newTaskOf(title)) }),

  /** Rates a closed request, from 1 to 5, with an optional comment; for its requester or beneficiary. */
  rateRequest: (id: number, score: number, comment: string) =>
    authorized<PracticeRecord>(`/requests/${id}/satisfaction`, { method: 'POST', body: JSON.stringify({ score, comment: comment.trim() || null }) }),

  /** The history of a record, newest first: the lines of the audit journal about it. */
  history: (type: string, id: number) => authorized<HistoryEntry[]>(`/audit${query({ type, id })}`),

  /** The record with this reference, if the user sees it; HTTP 404 otherwise. */
  resolve: (reference: string) => authorized<Resolved>(`/links/resolve${query({ reference: reference.replace(/\s+/g, '').toUpperCase() })}`),

  /** What S-Aloha indexes for reuse (published articles, known errors and resolved problems, resolved incidents), best match first. */
  search: async (text: string, limit = 20) => hitsOf(await authorized<unknown>(`/search${query({ q: text.trim(), limit })}`)),

  /** Records like this one that S-Aloha indexes for reuse (resolved incidents, known errors and resolved problems, published articles), best match first. */
  similar: async (type: string, id: number, limit = 5) => hitsOf(await authorized<unknown>(`/search/similar${query({ type, id, limit })}`)),

  /** The lists of the web console, their first five rows and their totals (`GET /api/console?limit=5`). */
  work: async () => workOf(await authorized<unknown>(`/console${query({ limit: 5 })}`)),

  /** The indicators of S-Aloha for the last 30 days, in the user's perimeters. */
  overview: async () => overviewOf(await authorized<unknown>('/reports/dashboard/overview')),

  /** The user's notifications, newest first, and how many are unread. */
  notifications: async () => inboxOf(await authorized<unknown>('/notifications')),

  /** Marks a notification as read (the same event of the same record with it). */
  readNotification: (id: number) => authorized<void>(`/notifications/${id}/read`, { method: 'POST' }),

  /** Marks every notification of the user as read. */
  readAllNotifications: () => authorized<void>('/notifications/read-all', { method: 'POST' }),

  /** Records linked to a record, in either direction; those of a perimeter the user does not see are marked `hidden`. */
  links: async (type: string, id: number) => {
    const list = await authorized<LinkedRecord[]>(`/links${query({ type, id })}`);
    return Array.isArray(list) ? list : [];
  },

  /** Links a record to the one with this reference; returns the record linked, as `links` lists it. */
  link: (fromType: string, fromId: number, toReference: string) =>
    authorized<LinkedRecord>('/links', { method: 'POST', body: JSON.stringify({ fromType, fromId, toReference }) }),

  /** Removes a link; both records stay. */
  unlink: (linkId: number) => authorized<void>(`/links/${linkId}`, { method: 'DELETE' }),

  /** Attaches an incident to the parent with this reference, or detaches it (`null`); returns the incident as saved. */
  setParent: (id: number, parentReference: string | null) =>
    authorized<Incident>(`/incidents/${id}/parent`, { method: 'PUT', body: JSON.stringify({ parentReference }) }),

  /** The parent and the children of an incident (one outage), those the user sees. */
  incidentFamily: async (id: number) => familyOf(await authorized<unknown>(`/incidents/${id}/family`)),

  /** Comments of a record, oldest first: the public ones, and the work notes when the user may read them. */
  comments: async (incidentId: number, type = 'incident') => {
    const result = await authorized<{ comments?: Comment[]; canWriteNotes?: boolean }>(`/comments${query({ type, id: incidentId })}`);
    return { comments: result.comments ?? [], canWriteNotes: result.canWriteNotes === true };
  },

  /** Removes a comment: its author or an admin. */
  removeComment: (id: number) => authorized<void>(`/comments/${id}`, { method: 'DELETE' }),

  /** The status graph of incidents: for each status, those it can move to. */
  incidentTransitions: () => authorized<Record<string, string[]>>('/incidents/transitions'),

  /**
   * Changes an incident. The API replaces every field, so the incident is read again just before:
   * the fields this change does not touch are sent as they are now, not as the screen loaded them.
   * `changes` receives that fresh incident. Returns the incident as the API saved it.
   */
  updateIncident: async (id: number, changes: (current: Incident) => IncidentChanges) => {
    const current = await authorized<Incident>(`/incidents/${id}`);
    return authorized<Incident>(`/incidents/${id}`, { method: 'PUT', body: JSON.stringify(updateOf(current, changes(current))) });
  },

  /** Reports an incident; the API sets its reference, status, priority and due times. */
  createIncident: (form: NewIncident) => authorized<Incident>('/incidents', { method: 'POST', body: JSON.stringify(createOf(form)) }),

  /** The perimeters the user may create in, with their role on each. */
  perimeters: () => authorized<Perimeter[]>('/perimeters'),

  /** Names of the active incident categories; none when the organisation keeps no list. */
  incidentCategories: async () =>
    (await authorized<{ name: string; active: boolean }[]>(`/categories${query({ practice: 'incident' })}`)).filter((c) => c.active).map((c) => c.name),

  /** Services of the catalogue that are in service. */
  services: async () =>
    (await authorized<{ id: number; title?: string | null; status?: string | null }[]>('/services'))
      .filter((s) => s.status === 'En service' && s.title).map((s) => ({ id: s.id, title: s.title as string })),

  /** People and groups of the directory whose name contains the text (two characters at least). */
  directory: (text: string) => authorized<Assignee[]>(`/directory/search${query({ q: text.trim() })}`),

  /** Adds a comment to an incident: public, or a work note when the user may write them. */
  addComment: (incidentId: number, body: string, workNote: boolean) =>
    authorized<Comment>('/comments', { method: 'POST', body: JSON.stringify({ type: 'incident', id: incidentId, body, visibility: workNote ? 'Note' : 'Public' }) }),

  /** The organisation's identity, before sign-in; `null` on an S-Aloha version without it (HTTP 404). */
  organisation: async () => {
    try {
      return await request<Organisation>('/organisation');
    } catch (e) {
      if (e instanceof ApiError && e.status === 404) return null;
      throw e;
    }
  },

  /** Logo address; its hash in the query keeps the cached image until the logo changes. */
  logoUrl: (theme: 'clair' | 'sombre', hash: string) =>
    `${server}/api/organisation/logo?theme=${theme}&v=${encodeURIComponent(hash)}`,

  logout: async () => {
    const token = await getToken();
    if (token) await request<void>('/auth/logout', token, { method: 'POST' });
  },
};

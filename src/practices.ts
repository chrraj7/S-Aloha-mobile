/**
 * The other practices the app shows, read-only: service requests, problems and changes. Their
 * registers answer like the incident register (same filters, same pages), so one register screen
 * and one record screen serve the three, driven by this description.
 *
 * No React Native or Expo import: Node.js runs this file as it is, for the tests in `tests/`.
 */

export type PracticeKey = 'requests' | 'problems' | 'changes' | 'articles' | 'cis' | 'services';

/** A record of the API: an identifier, and the fields its practice describes below. */
export type PracticeRecord = { id: number } & Record<string, unknown>;

/**
 * How a field is shown: as it is, with its English label, as a time in the organisation's zone, as
 * yes or no, as a calendar date (shown as entered, never converted), or as a long text in a block of its own.
 */
export type FieldKind = 'text' | 'label' | 'instant' | 'yes' | 'date' | 'block';

/** `keys`: the first one that holds a value is shown (a display name, then an account name). */
export type Field = { label: string; keys: string[]; kind: FieldKind };

export type Practice = {
  /** Orders of its register, as the API sorts it (`sort`), newest first being the default. */
  sorts: Sort[];
  key: PracticeKey;
  /** Under `/api`. */
  path: string;
  /** Type of the record for `GET /api/comments`. */
  commentType: string;
  title: string;
  one: string;
  /** In the order of the record's life, as the API names them. */
  statuses: string[];
  /** Statuses after which nothing more is expected. */
  done: string[];
  /** Fields shown as badges, on the register and at the top of the record. */
  badges: Field[];
  sections: { title: string; fields: Field[] }[];
};

import { valueList } from './edition.ts';
import type { Sort } from './register';

const f = (label: string, key: string | string[], kind: FieldKind = 'text'): Field => ({ label, keys: Array.isArray(key) ? key : [key], kind });

// The orders a register offers (the incident register has its own in `src/register.ts`).
const NEWEST: Sort = { key: '', label: 'Newest' };
const BY_PRIORITY: Sort = { key: 'priority', label: 'Priority' };
const BY_STATUS: Sort = { key: 'status', label: 'Status' };
const BY_DUE_DATE: Sort = { key: 'dueDate', label: 'Due date' };

const assignedTo = f('Assigned to', ['ownerDisplayName', 'ownerId']);
const createdBy = (label: string) => f(label, ['createdByDisplayName', 'createdBy']);
const description = f('Description', 'description', 'block');
const created = (label: string) => f(label, 'createdAt', 'instant');
const updated = f('Updated', 'updatedAt', 'instant');

export const PRACTICES: Record<PracticeKey, Practice> = {
  requests: {
    key: 'requests', path: '/requests', commentType: 'request', title: 'Service requests', one: 'request', sorts: [NEWEST, BY_DUE_DATE, BY_STATUS],
    statuses: valueList(['Soumise', 'Approuvée', 'En cours', 'Satisfaite', 'Close', 'Rejetée', 'Annulée']),
    done: valueList(['Rejetée', 'Annulée', 'Satisfaite', 'Close']),
    badges: [],
    sections: [
      { title: 'Request', fields: [description, f('Requested item', 'requestedItem'), f('Service', 'affectedService'), f('Requested for', ['requestedForDisplayName', 'requestedFor']), createdBy('Requested by'), assignedTo] },
      { title: 'Times', fields: [created('Submitted'), f('Due', 'dueDate', 'instant'), f('Approved', 'approvedAt', 'instant'), f('Approved by', 'approvedBy'), f('Fulfilled', 'fulfilledAt', 'instant'), f('Closed', 'closedAt', 'instant'), f('Cancelled', 'cancelledAt', 'instant'), updated] },
      { title: 'Decisions', fields: [f('Reason for rejection', 'rejectionReason', 'block'), f('Reason for cancellation', 'cancelReason', 'block'), f('Contested because', 'contestReason', 'block'), f('Satisfaction, out of 5', 'satisfactionScore'), f('Requester\'s comment', 'satisfactionComment', 'block')] },
    ],
  },
  problems: {
    key: 'problems', path: '/problems', commentType: 'problem', title: 'Problems', one: 'problem', sorts: [NEWEST, BY_PRIORITY, BY_STATUS],
    statuses: valueList(['Nouveau', 'En analyse', 'Erreur connue', 'Résolu', 'Clos']),
    done: valueList(['Résolu', 'Clos']),
    badges: [f('Priority', 'priority')],
    sections: [
      { title: 'Problem', fields: [description, f('Service', 'affectedService'), f('Category', 'category'), f('Impact', 'impact', 'label'), f('Urgency', 'urgency', 'label'), f('Source', 'source', 'label'), assignedTo, createdBy('Opened by')] },
      { title: 'Analysis', fields: [f('Root cause', 'rootCause', 'block'), f('Workaround of the known error', 'knownErrorWorkaround', 'block'), f('Closure code', 'closureCode', 'label'), f('Reopened because', 'reopenReason', 'block')] },
      { title: 'Times', fields: [created('Opened'), f('Resolved', 'resolvedAt', 'instant'), f('Closed', 'closedAt', 'instant'), updated] },
    ],
  },
  changes: {
    key: 'changes', path: '/changes', commentType: 'change', title: 'Changes', one: 'change', sorts: [NEWEST, BY_STATUS],
    statuses: valueList(['Demandé', 'Évalué', 'Autorisé', 'Planifié', 'Mis en œuvre', 'Clos', 'Rejeté']),
    done: valueList(['Rejeté', 'Clos']),
    badges: [f('Type', 'changeType', 'label')],
    sections: [
      { title: 'Change', fields: [description, f('Type', 'changeType', 'label'), f('Risk', 'risk', 'label'), f('Advisory board required', 'requiresCab', 'yes'), assignedTo, createdBy('Requested by')] },
      { title: 'Schedule', fields: [f('Planned start', 'plannedStart', 'instant'), f('Planned end', 'plannedEnd', 'instant'), f('Actual start', 'actualStart', 'instant'), f('Actual end', 'actualEnd', 'instant'), f('Running late', 'overrun', 'yes')] },
      { title: 'Plans', fields: [f('Implementation plan', 'implementationPlan', 'block'), f('Back-out plan', 'backoutPlan', 'block'), f('Comment on a schedule conflict', 'conflictComment', 'block')] },
      { title: 'Decision and outcome', fields: [f('Authorised by', 'authorizedBy'), f('Authorised', 'authorizedAt', 'instant'), f('Reason for rejection', 'rejectionReason', 'block'), f('Outcome', 'outcome', 'label'), f('Post-implementation review', 'pirNotes', 'block'), f('Follow-up', 'followUp', 'block')] },
      { title: 'Times', fields: [created('Requested'), f('Implemented', 'implementedAt', 'instant'), f('Closed', 'closedAt', 'instant'), updated] },
    ],
  },
  articles: {
    key: 'articles', path: '/knowledge', commentType: 'article', title: 'Knowledge articles', one: 'article', sorts: [NEWEST, BY_STATUS],
    statuses: valueList(['Brouillon', 'Publié', 'Archivé']),
    done: valueList(['Archivé']),
    badges: [f('Type', 'articleType', 'label')],
    sections: [
      { title: 'Article', fields: [description, f('Content', 'content', 'block'), f('Keywords', 'keywords'), f('Type', 'articleType', 'label'), assignedTo, createdBy('Written by')] },
      { title: 'Publication', fields: [f('Version', 'version'), f('Published', 'publishedAt', 'instant'), f('Published by', 'publishedBy'), f('Next review', 'reviewDate', 'date'), f('Last reviewed', 'lastReviewedAt', 'instant'), f('Found helpful', 'helpfulCount'), f('Found not helpful', 'notHelpfulCount')] },
      { title: 'Times', fields: [created('Created'), updated] },
    ],
  },
  cis: {
    key: 'cis', path: '/configuration-items', commentType: 'ci', title: 'Configuration items', one: 'configuration item', sorts: [NEWEST, BY_STATUS],
    statuses: valueList(['Planifié', 'En service', 'Hors service', 'Retiré']),
    done: valueList(['Retiré']),
    badges: [f('Type', 'ciType', 'label'), f('Criticality', 'criticality', 'label')],
    sections: [
      { title: 'Configuration item', fields: [description, f('Type', 'ciType', 'label'), f('Environment', 'environment', 'label'), f('Criticality', 'criticality', 'label'), f('Location', 'location'), f('Application code', 'appCode'), f('Lifecycle', 'appLifecycle', 'label'), f('Business unit', 'businessUnit')] },
      { title: 'People', fields: [assignedTo, f('Business owner', ['businessOwnerDisplayName', 'businessOwnerId']), f('Technical owner', ['technicalOwnerDisplayName', 'technicalOwnerId'])] },
      { title: 'Technical', fields: [f('Operating system', 'operatingSystem'), f('IP address', 'ipAddress'), f('MAC address', 'macAddress'), f('Vendor', 'vendor'), f('Model', 'model'), f('Serial number', 'serialNumber')] },
      { title: 'Resilience and compliance', fields: [f('RTO, hours', 'rtoHours'), f('RPO, hours', 'rpoHours'), f('Personal data (GDPR)', 'gdprSensitive', 'yes'), f('In the NIS 2 scope', 'nis2Scope', 'yes')] },
      { title: 'Dates', fields: [f('Purchased', 'purchaseDate', 'date'), f('Warranty ends', 'warrantyExpiry', 'date'), f('End of support', 'endOfSupport', 'date'), f('Last verified', 'lastVerifiedAt', 'instant'), f('Verified by', 'lastVerifiedBy'), created('Created'), updated] },
    ],
  },
  services: {
    key: 'services', path: '/services', commentType: 'service', title: 'Services', one: 'service', sorts: [NEWEST, BY_STATUS],
    statuses: valueList(['En conception', 'En service', 'Retiré']),
    done: valueList(['Retiré']),
    badges: [f('Criticality', 'criticality', 'label')],
    sections: [
      { title: 'Service', fields: [description, f('Criticality', 'criticality', 'label'), assignedTo, f('Time zone', 'timeZone')] },
      { title: 'Service hours', fields: [f('Hours', 'serviceHours'), f('Working days', 'workingDays'), f('Opens', 'openingTime'), f('Closes', 'closingTime'), f('Holidays', 'holidays', 'block')] },
      { title: 'Resilience', fields: [f('RTO, hours', 'rtoHours'), f('RPO, hours', 'rpoHours')] },
      { title: 'Times', fields: [created('Created'), updated] },
    ],
  },
};

/** The practice of a route parameter, or `null` when the name is unknown. */
export function practiceOf(key: unknown): Practice | null {
  return typeof key === 'string' && Object.prototype.hasOwnProperty.call(PRACTICES, key) ? PRACTICES[key as PracticeKey] : null;
}

/** The value a field shows, before formatting: its first key that holds something; `null` when there is nothing to show. */
export function rawOf(field: Field, record: PracticeRecord): string | number | boolean | null {
  for (const key of field.keys) {
    const value = record[key];
    if (typeof value === 'string' && value.trim()) return value;
    if (typeof value === 'number' && Number.isFinite(value)) return value;
    // "No" is not worth a line: a yes/no field is shown when it is true.
    if (value === true) return true;
  }
  return null;
}

/** Text of a record, whatever its practice. */
export const textOf = (record: PracticeRecord, key: string): string => {
  const value = record[key];
  return typeof value === 'string' ? value : '';
};

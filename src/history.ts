/**
 * The history of a record, from the audit journal of Tafarina (`GET /api/audit`): who changed what,
 * when. The journal names actions in French and fields by their API key; this module gives their
 * English wording and leaves anything it does not know as it is.
 *
 * No React Native or Expo import: Node.js runs this file as it is, for the tests in `tests/`.
 */

export type HistoryEntry = {
  id: number;
  /** `Création`, `Modification`, `Transition`, `Lien ajouté`... */
  action: string;
  field?: string | null;
  oldValue?: string | null;
  newValue?: string | null;
  reason?: string | null;
  author: string;
  authorDisplayName?: string | null;
  at: string;
  /** `Saisie` for a person's entry; otherwise what made the change (an optional feature, for instance). */
  origin?: string | null;
};

const ACTIONS: Record<string, string> = {
  'Création': 'Created', Modification: 'Changed', Transition: 'Status changed', Suppression: 'Deleted',
  'Lien ajouté': 'Link added', 'Lien retiré': 'Link removed',
  'Pièce jointe ajoutée': 'Attachment added', 'Pièce jointe retirée': 'Attachment removed',
};

const FIELDS: Record<string, string> = {
  status: 'Status', title: 'Title', description: 'Description', priority: 'Priority', impact: 'Impact', urgency: 'Urgency',
  category: 'Category', affectedService: 'Service', serviceId: 'Service', channel: 'Channel', isMajor: 'Major incident', isSecurity: 'Security incident',
  ownerDisplayName: 'Assigned to', ownerId: 'Assigned to', callerDisplayName: 'Affected user', callerId: 'Affected user',
  escalationReason: 'Reason for the escalation', onHoldReason: 'Reason for waiting', reopenReason: 'Reason for reopening',
  resolution: 'Resolution', resolutionCode: 'Resolution code', firstContactResolution: 'Resolved at first contact',
  perimeterId: 'Perimeter', occurredAt: 'Started', parentId: 'Parent incident',
  requestedItem: 'Requested item', requestedForDisplayName: 'Requested for', requestedFor: 'Requested for', dueDate: 'Due',
  rejectionReason: 'Reason for rejection', contestReason: 'Contested because', cancelReason: 'Reason for cancellation',
  rootCause: 'Root cause', knownErrorWorkaround: 'Workaround of the known error', closureCode: 'Closure code', source: 'Source',
  changeType: 'Type', risk: 'Risk', plannedStart: 'Planned start', plannedEnd: 'Planned end', actualStart: 'Actual start', actualEnd: 'Actual end',
  implementationPlan: 'Implementation plan', backoutPlan: 'Back-out plan', outcome: 'Outcome', pirNotes: 'Post-implementation review',
};

/** Fields the API keeps for its own rules: a line about them tells the reader nothing. */
const INTERNAL = new Set(['ownerChanged', 'ownerType', 'heldMinutes', 'onHoldSince', 'reopenCount', 'updatedAt']);

/** The English wording of an action; an unknown one as it is. */
export const actionLabel = (action: string | null | undefined): string => (action ? ACTIONS[action] ?? action : '');

/**
 * The English name of a field: a known key, else a key written in words ("firstResponseAt" gives
 * "First response at"), else the text of the journal as it is (it also names things in French,
 * such as an analysis or a corrective action).
 */
export function fieldLabel(field: string | null | undefined): string {
  const key = field?.trim();
  if (!key) return '';
  if (FIELDS[key]) return FIELDS[key];
  if (!/^[a-z][A-Za-z0-9]*$/.test(key)) return key;
  const words = key.replace(/([a-z0-9])([A-Z])/g, '$1 $2').toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/** How a value of the journal is to be shown: a time, yes or no, or a text (which may be a closed value of the API). */
export function valueKind(value: string | null | undefined): 'empty' | 'instant' | 'yes' | 'no' | 'text' {
  const text = value?.trim();
  if (!text) return 'empty';
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(text)) return 'instant';
  if (text === 'oui' || text === 'True' || text === 'true') return 'yes';
  if (text === 'non' || text === 'False' || text === 'false') return 'no';
  return 'text';
}

/** The entries worth showing, newest first as the API gives them: those about a field kept for the API's own rules are left out. */
export const visibleEntries = (entries: HistoryEntry[]): HistoryEntry[] => entries.filter((entry) => !entry.field || !INTERNAL.has(entry.field.trim()));

/** What made the change when it was not a person's entry, or `null`. */
export const originOf = (entry: HistoryEntry): string | null => (entry.origin?.trim() && entry.origin.trim() !== 'Saisie' ? entry.origin.trim() : null);

/** Long values are cut in the list: a description that changed is not read in a history line. */
export function shortened(text: string, max = 160): string {
  const flat = text.replace(/\s+/g, ' ').trim();
  return flat.length > max ? `${flat.slice(0, max - 1).trimEnd()}…` : flat;
}

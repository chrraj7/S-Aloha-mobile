/**
 * The notifications Tafarina keeps for the user (`GET /api/notifications`): one per event, the 50
 * newest of the last 30 days, with how many are unread. The server names each event in French;
 * this module gives the English wording of those it knows and leaves the others as they are.
 *
 * No React Native or Expo import: Node.js runs this file as it is, for the tests in `tests/`.
 */

export type AppNotification = {
  id: number;
  /** `incident`, `request`, `problem`, `change`, `article`... */
  targetType: string;
  targetId: number;
  reference: string;
  title: string;
  /** "Confié à vous", "Demande à approuver"... */
  event: string;
  actorDisplayName?: string | null;
  createdAt: string;
  read: boolean;
};

export type Inbox = { unread: number; items: AppNotification[] };

const EVENTS: Record<string, string> = {
  'Confié à vous': 'Assigned to you',
  'Confié à votre groupe': 'Assigned to your group',
  'Incident résolu': 'Incident resolved',
  'Incident majeur déclaré': 'Major incident declared',
  'Incident P1 ouvert': 'P1 incident opened',
  'Incident clos automatiquement': 'Incident closed automatically',
  'Demande à approuver': 'Request to approve',
  'Demande approuvée': 'Request approved',
  'Demande rejetée': 'Request rejected',
  'Demande satisfaite': 'Request fulfilled',
  'Demande contestée': 'Request contested',
  'Demande close automatiquement': 'Request closed automatically',
  'Demande requalifiée': 'Request requalified',
  'Changement à autoriser': 'Change to authorise',
  'Changement autorisé': 'Change authorised',
  'Changement rejeté': 'Change rejected',
  'Problème qualifié': 'Problem qualified',
  'Problème clos': 'Problem closed',
  'Erreur connue': 'Known error',
  'Erreur connue acceptée': 'Known error accepted',
  'Article publié': 'Article published',
  'Article soumis à publication': 'Article submitted for publication',
  'SLA dépassé': 'SLA breached',
  'Amélioration proposée': 'Improvement proposed',
  'Amélioration validée': 'Improvement approved',
  'Amélioration abandonnée': 'Improvement abandoned',
  'Évaluation validée': 'Assessment approved',
  'Évaluation rouverte': 'Assessment reopened',
  'Déclaration réglementaire créée': 'Regulatory notification created',
};

/** The English wording of an event; one the app does not know (or with a variable part) as the server wrote it. */
export const eventLabel = (event: string | null | undefined): string => {
  const key = event?.trim() ?? '';
  return EVENTS[key] ?? key;
};

/** The inbox from what the API answers; anything unexpected reads as an empty inbox. */
export function inboxOf(value: unknown): Inbox {
  const answer = (value && typeof value === 'object' ? value : {}) as { unread?: unknown; items?: unknown };
  const items = Array.isArray(answer.items)
    ? answer.items.filter((n): n is AppNotification => !!n && typeof n === 'object' && Number.isFinite((n as AppNotification).id))
    : [];
  const unread = typeof answer.unread === 'number' && Number.isFinite(answer.unread) ? answer.unread : items.filter((n) => !n.read).length;
  return { unread, items };
}

/** The inbox once one notification is read: the same event of the same record is read with it, as the API does. */
export function readOne(inbox: Inbox, read: AppNotification): Inbox {
  let newlyRead = 0;
  const items = inbox.items.map((n) => {
    const same = n.id === read.id || (n.targetType === read.targetType && n.targetId === read.targetId && n.event === read.event);
    if (!same || n.read) return n;
    newlyRead++;
    return { ...n, read: true };
  });
  return { unread: Math.max(0, inbox.unread - newlyRead), items };
}

/** The inbox once everything is read. */
export const readAll = (inbox: Inbox): Inbox => ({ unread: 0, items: inbox.items.map((n) => (n.read ? n : { ...n, read: true })) });

/** What the unread count shows: nothing at zero, "99+" above 99. */
export const unreadLabel = (count: number): string => (count <= 0 ? '' : count > 99 ? '99+' : String(count));

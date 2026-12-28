/**
 * English labels for the closed values of the Tafarina API (statuses, SLA states, impact...), which
 * are French words in the French edition. The English edition's values are already English: they
 * are shown as they are, like a value unknown here (a newer Tafarina). The constants give the value
 * of the server's edition (`./edition.ts`); the API value is what the app sends and compares.
 *
 * No React Native or Expo import: Node.js runs this file as it is, for the tests in `tests/`.
 */
import { valueList, values } from './edition.ts';

/** Incident statuses, as the API names them. */
export const STATUS = values({ new: 'Nouveau', inProgress: 'En cours', onHold: 'En attente', resolved: 'Résolu', closed: 'Clos' } as const);

/** In the order of the incident's life. */
export const INCIDENT_STATUSES: readonly string[] = valueList(['Nouveau', 'En cours', 'En attente', 'Résolu', 'Clos']);

/** SLA states, as the API names them (Tafarina rule INC-24). */
export const SLA = values({
  none: 'Sans SLA', breached: 'SLA dépassé', atRisk: 'SLA en risque', within: 'Dans le SLA',
  suspended: 'SLA suspendu', met: 'SLA respecté', missed: 'SLA non respecté',
} as const);

const LABELS: Record<string, string> = {
  // French edition values; the labels are the values of the English edition.
  Nouveau: 'New', 'En cours': 'In progress', 'En attente': 'On hold', 'Résolu': 'Resolved', Clos: 'Closed',
  'Sans SLA': 'No SLA', 'SLA dépassé': 'SLA breached', 'SLA en risque': 'SLA at risk', 'Dans le SLA': 'Within SLA',
  'SLA suspendu': 'SLA suspended', 'SLA respecté': 'SLA met', 'SLA non respecté': 'SLA missed',
  // Impact and urgency.
  Faible: 'Low', Moyen: 'Medium', Moyenne: 'Medium', 'Élevé': 'High', 'Élevée': 'High',
  // Reasons for waiting.
  'Attente utilisateur': 'Awaiting user', 'Attente fournisseur': 'Awaiting supplier', 'Attente changement': 'Awaiting change',
  // Resolution codes.
  'Correctif appliqué': 'Fix applied', Contournement: 'Workaround', 'Résolu sans action': 'Resolved without action',
  'Non reproductible': 'Not reproducible', Doublon: 'Duplicate',
  // Channels.
  Portail: 'Portal', 'Téléphone': 'Phone', Courriel: 'Email', Supervision: 'Monitoring', 'Sur place': 'On site',
  // Service requests.
  Soumise: 'Submitted', 'Approuvée': 'Approved', 'Rejetée': 'Rejected', 'Annulée': 'Cancelled', Satisfaite: 'Fulfilled', Close: 'Closed',
  // Tasks of a service request.
  'À faire': 'To do', 'Terminée': 'Done',
  // Problems.
  'En analyse': 'Under analysis', 'Erreur connue': 'Known error',
  'Corrigé': 'Fixed', 'Erreur connue acceptée': 'Known error accepted', 'Non retenu': 'Not pursued', 'Réactif': 'Reactive', Proactif: 'Proactive',
  // Changes.
  'Demandé': 'Requested', 'Évalué': 'Assessed', 'Autorisé': 'Authorised', 'Rejeté': 'Rejected', 'Planifié': 'Scheduled', 'Mis en œuvre': 'Implemented',
  Standard: 'Standard', Normal: 'Normal', Urgent: 'Emergency', 'Réussi': 'Successful', 'Échoué': 'Failed',
  // Configuration items, services and knowledge articles, as linked records show them.
  'En service': 'In service', 'Hors service': 'Out of service', 'Retiré': 'Retired', 'En conception': 'In design',
  Brouillon: 'Draft', 'Publié': 'Published', 'Archivé': 'Archived',
  // Configuration items: types, environments, criticalities, lifecycles.
  Serveur: 'Server', 'Base de données': 'Database', 'Réseau': 'Network', Stockage: 'Storage', 'Poste de travail': 'Workstation',
  Logiciel: 'Software', Autre: 'Other', 'Données': 'Data', Recette: 'Acceptance', 'Développement': 'Development',
  Vitale: 'Vital', Majeure: 'Major', Mineure: 'Minor',
  'Étude': 'Study', Homologation: 'Accreditation', 'En production': 'In production', 'Dépréciée': 'Deprecated', 'Retirée': 'Retired',
  // Comment visibility.
  Public: 'Public', Note: 'Work note',
};

/** Roles of Tafarina, global or on a perimeter (Tafarina rule PER-03). */
const ROLES: Record<string, string> = { Admin: 'Administrator', Manager: 'Manager', User: 'User' };

/** The English name of a role; an unknown one as it is. */
export const roleLabel = (role: string | null | undefined): string => (role ? ROLES[role.trim()] ?? role.trim() : '');

/** The English label of an API value; the value itself when it is unknown, `fallback` when it is empty. */
export function labelOf(value: string | null | undefined, fallback = '—'): string {
  const key = value?.trim();
  if (!key) return fallback;
  return LABELS[key] ?? key;
}

export type Tone = 'neutral' | 'info' | 'good' | 'warning' | 'danger';

/** Colour family of a priority: P1 red, P2 amber, the others blue. */
export const priorityTone = (priority: string | null | undefined): Tone =>
  priority === 'P1' ? 'danger' : priority === 'P2' ? 'warning' : 'info';

/** Colour family of an SLA state. */
export function slaTone(state: string | null | undefined): Tone {
  if (state === SLA.breached || state === SLA.missed) return 'danger';
  if (state === SLA.atRisk) return 'warning';
  if (state === SLA.within || state === SLA.met) return 'good';
  return 'neutral';
}

/** `true` while the incident is neither resolved nor closed. */
export const isOpen = (status: string | null | undefined) => status !== STATUS.resolved && status !== STATUS.closed;

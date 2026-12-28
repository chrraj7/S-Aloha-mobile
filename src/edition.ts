/**
 * Edition of the Tafarina server the app talks to. The French edition (`main`) stores and compares
 * its closed values in French ("En cours", "Résolu"); the English edition (`pub/en`) in English
 * ("In progress", "Resolved"). The app keeps writing its values in French, as the French edition
 * names them, and reads them through `v`, `values` and `valueList`, which give the value of the
 * server's edition at the time they are read. French to English is one to one or many to one
 * ("Clos" and "Close" are both "Closed"), so comparing and sending stay unambiguous.
 *
 * No React Native or Expo import: Node.js runs this file as it is, for the tests in `tests/`.
 */

export type Edition = 'fr' | 'en';

let current: Edition = 'fr';

/** The edition of the server in use: French until the app has seen otherwise. */
export const edition = (): Edition => current;

/** Talks to a server of this edition from now on. */
export function setEdition(next: Edition): void { current = next; }

/** The English edition's value of each French value the app compares, sends or filters on. */
const ENGLISH: Record<string, string> = {
  'Annulée': 'Cancelled',
  'Approuvée': 'Approved',
  'Archivé': 'Archived',
  'Attente changement': 'Awaiting change',
  'Attente fournisseur': 'Awaiting supplier',
  'Attente utilisateur': 'Awaiting user',
  'Autorisé': 'Authorised',
  'Autre': 'Other',
  'Base de données': 'Database',
  'Basse': 'Low',
  'Bon': 'Good',
  'Brouillon': 'Draft',
  'Clos': 'Closed',
  'Close': 'Closed',
  'Contournement': 'Workaround',
  'Correctif appliqué': 'Fix applied',
  'Corrigé': 'Fixed',
  'Courriel': 'Email',
  'Critique': 'Critical',
  'Dans le SLA': 'Within SLA',
  'Demandé': 'Requested',
  'Données': 'Data',
  'Doublon': 'Duplicate',
  'Dégradé': 'Degraded',
  'Dépréciée': 'Deprecated',
  'Développement': 'Development',
  'En analyse': 'Under analysis',
  'En attente': 'On hold',
  'En conception': 'In design',
  'En cours': 'In progress',
  'En production': 'In production',
  'En service': 'In service',
  'Erreur connue': 'Known error',
  'Erreur connue acceptée': 'Known error accepted',
  'Faible': 'Low',
  'Homologation': 'Accreditation',
  'Hors service': 'Out of service',
  'Logiciel': 'Software',
  'Majeure': 'Major',
  'Mineure': 'Minor',
  'Mis en œuvre': 'Implemented',
  'Moyen': 'Medium',
  'Moyenne': 'Medium',
  'Non reproductible': 'Not reproducible',
  'Non retenu': 'Not pursued',
  'Nouveau': 'New',
  'Planifié': 'Scheduled',
  'Portail': 'Portal',
  'Poste de travail': 'Workstation',
  'Proactif': 'Proactive',
  'Publié': 'Published',
  'Recette': 'Acceptance',
  'Rejeté': 'Rejected',
  'Rejetée': 'Rejected',
  'Retiré': 'Retired',
  'Retirée': 'Retired',
  'risque': 'at-risk',
  'Réactif': 'Reactive',
  'Réseau': 'Network',
  'Résolu': 'Resolved',
  'Résolu sans action': 'Resolved without action',
  'Réussi': 'Successful',
  'Sans SLA': 'No SLA',
  'Satisfaite': 'Fulfilled',
  'Serveur': 'Server',
  'SLA dépassé': 'SLA breached',
  'SLA en risque': 'SLA at risk',
  'SLA non respecté': 'SLA missed',
  'SLA respecté': 'SLA met',
  'SLA suspendu': 'SLA suspended',
  'Soumise': 'Submitted',
  'Stockage': 'Storage',
  'Supervision': 'Monitoring',
  'Sur place': 'On site',
  'Terminée': 'Done',
  'Téléphone': 'Phone',
  'Urgent': 'Emergency',
  'Vitale': 'Vital',
  'À faire': 'To do',
  'Échoué': 'Failed',
  'Élevé': 'High',
  'Élevée': 'High',
  'Étude': 'Study',
  'Évalué': 'Assessed',
};

/** The server's value for a value written as the French edition names it; an unknown one as it is. */
export const v = (french: string): string => (current === 'en' ? ENGLISH[french] ?? french : french);

/** An object of values whose properties give the server's value when they are read. */
export function values<T extends object>(french: T): T {
  return new Proxy(french, { get: (target, key, receiver) => {
    const value = Reflect.get(target, key, receiver);
    return typeof value === 'string' ? v(value) : value;
  } });
}

/** A list of values whose items give the server's value when they are read (map, includes, spread...). */
export function valueList(french: readonly string[]): string[] {
  return new Proxy(french as string[], { get: (target, key, receiver) => {
    const value = Reflect.get(target, key, receiver);
    return typeof key === 'string' && /^\d+$/.test(key) && typeof value === 'string' ? v(value) : value;
  } });
}

/**
 * The edition of a server from its incident status graph (`GET /api/incidents/transitions`): its
 * statuses are "New", "In progress"... in the English edition, "Nouveau", "En cours"... in the French one.
 */
export function editionOf(graph: unknown): Edition {
  if (!graph || typeof graph !== 'object') return 'fr';
  const statuses = Object.keys(graph);
  return statuses.includes('New') || statuses.includes('In progress') ? 'en' : 'fr';
}

/**
 * A status graph written with French statuses, read with the server's: its keys and the statuses
 * they lead to are those of the edition in use (`graph[status]`, `status in graph`, `Object.keys`).
 */
export function valueGraph(french: Record<string, readonly string[]>): Record<string, string[]> {
  const find = (key: string | symbol) => (typeof key === 'string' ? Object.keys(french).find((k) => v(k) === key) : undefined);
  const targets = (key: string) => french[key].map(v);
  return new Proxy({} as Record<string, string[]>, {
    get: (_target, key) => { const k = find(key); return k === undefined ? undefined : targets(k); },
    has: (_target, key) => find(key) !== undefined,
    ownKeys: () => Object.keys(french).map(v),
    getOwnPropertyDescriptor: (_target, key) => {
      const k = find(key);
      return k === undefined ? undefined : { configurable: true, enumerable: true, writable: false, value: targets(k) };
    },
  });
}

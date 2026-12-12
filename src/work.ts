/**
 * The lists of the web console (`GET /api/console?limit=5`): what is asked of the user ("my work")
 * and, for a manager, the steering of the practices. Most rows name their record (type, id,
 * reference, title, and a reason in `status`); problem lists name a problem; corrective actions
 * name the problem they belong to. Each list keeps its first rows and its total.
 *
 * No React Native or Expo import: Node.js runs this file as it is, for the tests in `tests/`.
 */

export type WorkRow = { type: string; id: number; reference: string; title: string; note: string; late: boolean };
export type WorkList = { key: string; label: string; rows: WorkRow[]; total: number };
export type Work = { mine: WorkList[]; management: WorkList[] };

/** [key in the answer, English title, type of a row that does not name one]. */
const MINE: [string, string, string][] = [
  ['myAssignments', 'Assigned to me', 'incident'],
  ['mySlaIncidents', 'My incidents at SLA risk', 'incident'],
  ['myActions', 'My corrective actions', 'problem'],
  ['myChangeFollowUps', 'My changes to follow up', 'change'],
  ['myIncidentFollowUps', 'My incidents on hold for long', 'incident'],
  ['myCisToVerify', 'My configuration items to verify', 'ci'],
  ['myRestorationTestsDue', 'My restoration tests due', 'ci'],
  ['myFollowUpChecks', 'My durability checks due', 'improvement'],
  ['myUnhelpfulArticles', 'My articles found unhelpful', 'article'],
  ['myProjectAlerts', 'My projects to watch', 'project'],
  ['myProblems', 'Problems I reported', 'problem'],
];

const MANAGEMENT: [string, string, string][] = [
  ['majorIncidents', 'Open major incidents', 'incident'],
  ['slaIncidents', 'Incidents at SLA risk', 'incident'],
  ['decisions', 'Decisions to take', 'change'],
  ['regulatory', 'Regulatory qualification due', 'incident'],
  ['toQualify', 'Problems to qualify', 'problem'],
  ['inAnalysisNoRootCause', 'Problems analysed without a root cause', 'problem'],
  ['knownErrorsNoAction', 'Known errors without a corrective action', 'problem'],
  ['overdueActions', 'Corrective actions overdue', 'problem'],
  ['idleProblems', 'Problems without activity', 'problem'],
  ['overdueRequests', 'Requests overdue', 'request'],
  ['incidentFollowUps', 'Incidents on hold for long', 'incident'],
  ['changeFollowUps', 'Changes to follow up', 'change'],
  ['cisToVerify', 'Configuration items to verify', 'ci'],
  ['restorationTestsDue', 'Restoration tests due', 'ci'],
  ['reviewsDue', 'Articles to review', 'article'],
  ['unhelpfulArticles', 'Articles found unhelpful', 'article'],
  ['expiringAgreements', 'Agreements expiring', 'agreement'],
  ['projectAlerts', 'Projects to watch', 'project'],
];

/** Fixed reasons of the console in English; the others (with a date or a count) as the server wrote them. */
const NOTES: Record<string, string> = {
  'Problème à ouvrir': 'Problem to open', 'À publier': 'To publish', 'Archivage demandé': 'Archive requested',
  'Confié à vous': 'Assigned to you', 'Confié à votre groupe': 'Assigned to your group',
};

const obj = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' && !Array.isArray(v) ? v as Record<string, unknown> : {});
const str = (v: unknown): string => (typeof v === 'string' ? v : '');

/** A row of a list, or `null` when it names no record. */
export function rowOf(value: unknown, defaultType: string): WorkRow | null {
  const row = obj(value);
  const problem = obj(row.problem);
  const late = row.overdue === true;
  if (typeof row.type === 'string' && Number.isInteger(row.id)) {
    return { type: row.type, id: row.id as number, reference: str(row.reference), title: str(row.title), note: NOTES[str(row.status)] ?? str(row.status), late };
  }
  if (Number.isInteger(problem.id)) {
    // A corrective action: the problem it belongs to opens; its own title is the row's.
    return { type: 'problem', id: problem.id as number, reference: str(problem.reference), title: str(row.title) || str(problem.title), note: str(problem.title), late };
  }
  if (Number.isInteger(row.id)) {
    return { type: defaultType, id: row.id as number, reference: str(row.reference), title: str(row.title), note: str(row.status), late };
  }
  return null;
}

function listsOf(block: Record<string, unknown>, totals: Record<string, unknown>, defs: [string, string, string][]): WorkList[] {
  return defs.flatMap(([key, label, type]) => {
    const value = block[key];
    if (!Array.isArray(value)) return [];
    const rows = value.map((v) => rowOf(v, type)).filter((r): r is WorkRow => r !== null);
    const total = typeof totals[key] === 'number' ? Math.max(totals[key] as number, rows.length) : rows.length;
    return total > 0 ? [{ key, label, rows, total }] : [];
  });
}

/** The lists with something in them, in the console's order; management only when the answer carries it. */
export function workOf(value: unknown): Work {
  const answer = obj(value);
  const totals = obj(answer.totals);
  return { mine: listsOf(answer, totals, MINE), management: listsOf(obj(answer.management), totals, MANAGEMENT) };
}

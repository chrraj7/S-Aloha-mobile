/**
 * The indicators of Tafarina (`GET /api/reports/dashboard/overview`, the last 30 days by default):
 * a health score and what lowers it, key figures, the daily volume of incidents, requests and
 * changes, and the open incidents and problems by priority. The server words its labels in French;
 * this module gives the English of those it knows.
 *
 * No React Native or Expo import: Node.js runs this file as it is, for the tests in `tests/`.
 */

import { v } from './edition.ts';

export type HealthFactor = { label: string; count: number; penalty: number; rule?: string };
export type DayVolume = { date: string; incidents: number; requests: number; changes: number };
export type PriorityRow = { level: string; incidents: number; problems: number };

export type Overview = {
  period: { from: string; to: string } | null;
  health: { score: number; level: string; factors: HealthFactor[] } | null;
  kpis: { majorIncidentsOpen: number; slaRate: number | null; slaMeasured: number; changesThisWeek: number; projectsAtRisk: number } | null;
  volume: DayVolume[];
  priorityMatrix: PriorityRow[];
};

const WORDS: Record<string, string> = {
  Bon: 'Good', 'Dégradé': 'Degraded', Critique: 'Critical', 'Élevée': 'High', Moyenne: 'Medium', Basse: 'Low',
  'Incidents majeurs ouverts': 'Open major incidents',
  'Incidents P1 ouverts (non majeurs)': 'Open P1 incidents (not major)',
  'Incidents ouverts hors SLA': 'Open incidents past their SLA',
  'Changements en échec sur la période': 'Failed changes in the period',
  'Projets hors tolérance': 'Projects out of tolerance',
};

/** The English of a label of the dashboard; an unknown one as it is. */
export const wordOf = (text: string | null | undefined): string => (text ? WORDS[text.trim()] ?? text.trim() : '');

const num = (value: unknown): number => (typeof value === 'number' && Number.isFinite(value) ? value : 0);
const obj = (value: unknown): Record<string, unknown> => (value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {});
const list = (value: unknown): Record<string, unknown>[] => (Array.isArray(value) ? value.filter((x) => x && typeof x === 'object') as Record<string, unknown>[] : []);
const str = (value: unknown): string => (typeof value === 'string' ? value : '');

/** The overview from what the API answers; a part that is missing or unexpected is left empty. */
export function overviewOf(value: unknown): Overview {
  const answer = obj(value);
  const period = obj(answer.period);
  const health = obj(answer.health);
  const kpis = obj(answer.kpis);
  return {
    period: str(period.from) && str(period.to) ? { from: str(period.from), to: str(period.to) } : null,
    health: typeof health.score === 'number' ? {
      score: num(health.score), level: str(health.level),
      factors: list(health.factors).map((f) => ({ label: str(f.label), count: num(f.count), penalty: num(f.penalty), rule: str(f.rule) || undefined })),
    } : null,
    kpis: Object.keys(kpis).length ? {
      majorIncidentsOpen: num(kpis.majorIncidentsOpen), slaRate: typeof kpis.slaRate === 'number' ? kpis.slaRate : null,
      slaMeasured: num(kpis.slaMeasured), changesThisWeek: num(kpis.changesThisWeek), projectsAtRisk: num(kpis.projectsAtRisk),
    } : null,
    volume: list(answer.volume).map((d) => ({ date: str(d.date), incidents: num(d.incidents), requests: num(d.requests), changes: num(d.changes) })).filter((d) => d.date),
    priorityMatrix: list(answer.priorityMatrix).map((r) => ({ level: str(r.level), incidents: num(r.incidents), problems: num(r.problems) })).filter((r) => r.level),
  };
}

/** "93.5%", or a dash when nothing was measured. */
export const rateLabel = (rate: number | null): string => (rate === null ? '—' : `${Number.isInteger(rate) ? rate : rate.toFixed(1)}%`);

/** The days to draw, newest last, and the largest daily total, for bars in proportion. */
export function volumeBars(volume: DayVolume[], days = 14): { days: (DayVolume & { total: number })[]; max: number } {
  const shown = volume.slice(-days).map((d) => ({ ...d, total: d.incidents + d.requests + d.changes }));
  return { days: shown, max: Math.max(1, ...shown.map((d) => d.total)) };
}

/** The colour family of a health level. */
export const healthTone = (level: string): 'good' | 'warning' | 'danger' => (level === v('Bon') ? 'good' : level === v('Dégradé') ? 'warning' : 'danger');

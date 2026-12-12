import assert from 'node:assert/strict';
import { test } from 'node:test';
import { healthTone, overviewOf, rateLabel, volumeBars, wordOf } from '../src/indicators.ts';
import { formatDay } from '../src/time.ts';

const answer = {
  period: { from: '2026-11-12T21:00:00Z', to: '2026-12-11T21:00:00Z' },
  health: { score: 65, level: 'Dégradé', factors: [{ label: 'Incidents majeurs ouverts', count: 1, penalty: 25, rule: '−25 chacun, 50 au plus' }, { label: 'Projets hors tolérance', count: 0, penalty: 0, rule: '' }] },
  kpis: { majorIncidentsOpen: 1, slaRate: 93.456, slaMeasured: 40, changesThisWeek: 3, projectsAtRisk: 0 },
  volume: [{ date: '2026-12-10T21:00:00Z', incidents: 4, requests: 2, changes: 1 }, { date: '2026-12-11T21:00:00Z', incidents: 1, requests: 0, changes: 0 }],
  priorityMatrix: [{ level: 'Critique', incidents: 1, problems: 0 }, { level: 'Basse', incidents: 5, problems: 2 }],
  badges: {},
};

test('the overview from the answer of the API; a missing part is left empty', () => {
  const o = overviewOf(answer);
  assert.equal(o.health.score, 65);
  assert.equal(o.health.factors[0].penalty, 25);
  assert.equal(o.kpis.slaRate, 93.456);
  assert.equal(o.volume.length, 2);
  assert.deepEqual(o.priorityMatrix[1], { level: 'Basse', incidents: 5, problems: 2 });
  assert.deepEqual(overviewOf(null), { period: null, health: null, kpis: null, volume: [], priorityMatrix: [] });
  assert.equal(overviewOf({ kpis: { slaRate: null } }).kpis.slaRate, null);
});

test('labels in English, an unknown one as it is', () => {
  assert.equal(wordOf('Dégradé'), 'Degraded');
  assert.equal(wordOf('Incidents ouverts hors SLA'), 'Open incidents past their SLA');
  assert.equal(wordOf('Basse'), 'Low');
  assert.equal(wordOf('Facteur futur'), 'Facteur futur');
  assert.deepEqual(['Bon', 'Dégradé', 'Critique'].map(healthTone), ['good', 'warning', 'danger']);
});

test('rates, bars and days', () => {
  assert.equal(rateLabel(93.456), '93.5%');
  assert.equal(rateLabel(100), '100%');
  assert.equal(rateLabel(null), '—');
  const bars = volumeBars(overviewOf(answer).volume);
  assert.equal(bars.max, 7);
  assert.deepEqual(bars.days.map((d) => d.total), [7, 1]);
  assert.equal(volumeBars([]).max, 1);
  // The day of an instant in the organisation's zone: 21:00 UTC is the next day in Antananarivo.
  assert.equal(formatDay('2026-12-11T21:00:00Z', 'Indian/Antananarivo'), '12 Dec');
  assert.equal(formatDay(null, 'Indian/Antananarivo'), '—');
});

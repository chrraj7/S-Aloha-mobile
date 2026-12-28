import { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { api } from '../src/api';
import { healthTone, rateLabel, volumeBars, wordOf, type Overview } from '../src/indicators';
import { loadOrganisation } from '../src/organisation';
import { useApiFailure } from '../src/sessionGuard';
import { colors, radius, typography } from '../src/theme';
import { formatDay } from '../src/time';
import { Badge } from '../src/ui';
import { readable } from '../src/layout';

/**
 * The indicators of Tafarina for the last 30 days, as the reporting of the web interface computes
 * them: health score and what lowers it, key figures, daily volume, open work by priority.
 */
export default function IndicatorsScreen() {
  const router = useRouter();
  const failure = useApiFailure();
  const [overview, setOverview] = useState<Overview | null>(null);
  const [zone, setZone] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const mounted = useRef(true);

  const load = useCallback(async (refresh: boolean) => {
    if (refresh) setRefreshing(true);
    try {
      const [org, found] = await Promise.all([loadOrganisation(), api.overview()]);
      if (!mounted.current) return;
      setZone(org?.timeZone ?? null); setOverview(found); setError('');
    } catch (e) {
      const message = await failure(e);
      if (message !== null && mounted.current) setError(message);
    } finally { if (mounted.current) setRefreshing(false); }
  }, [failure]);

  useFocusEffect(useCallback(() => { mounted.current = true; void load(false); return () => { mounted.current = false; }; }, [load]));

  const back = () => (router.canGoBack() ? router.back() : router.replace('/home'));
  const bars = overview ? volumeBars(overview.volume) : null;

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.content} refreshControl={<RefreshControl colors={[colors.accentBlue]} onRefresh={() => void load(true)} refreshing={refreshing} tintColor={colors.accentBlue} />}>
        <Pressable accessibilityRole="button" hitSlop={10} onPress={back} style={styles.back}><Text style={styles.backText}>‹ Incidents</Text></Pressable>
        <Text accessibilityRole="header" style={styles.title}>Indicators</Text>
        {overview?.period ? <Text style={styles.muted}>{formatDay(overview.period.from, zone)} to {formatDay(overview.period.to, zone)}, in your perimeters</Text> : null}
        {!overview && !error ? <ActivityIndicator color={colors.accentBlue} style={styles.loader} /> : null}
        {error ? (
          <View>
            <Text accessibilityRole="alert" style={styles.message}>{error}</Text>
            <Pressable accessibilityRole="button" onPress={() => { setError(''); void load(false); }} style={styles.action}><Text style={styles.actionText}>Try again</Text></Pressable>
          </View>
        ) : null}

        {overview?.health ? (
          <View style={styles.section}>
            <Text accessibilityRole="header" style={styles.sectionTitle}>HEALTH</Text>
            <View style={styles.healthRow}>
              <Text accessibilityLabel={`Health score ${overview.health.score} out of 100`} style={styles.score}>{overview.health.score}</Text>
              <Badge label={wordOf(overview.health.level)} tone={healthTone(overview.health.level)} />
            </View>
            {overview.health.factors.filter((f) => f.penalty > 0).map((f) => (
              <View key={f.label} style={styles.line}>
                <Text style={styles.lineLabel}>{wordOf(f.label)}{f.count ? ` (${f.count})` : ''}</Text>
                <Text style={styles.penalty}>−{f.penalty}</Text>
              </View>
            ))}
            {overview.health.factors.every((f) => f.penalty === 0) ? <Text style={styles.muted}>Nothing lowers the score.</Text> : null}
          </View>
        ) : null}

        {overview?.kpis ? (
          <View style={styles.tiles}>
            <Tile label="Open major incidents" value={String(overview.kpis.majorIncidentsOpen)} tone={overview.kpis.majorIncidentsOpen ? 'danger' : undefined} />
            <Tile label={`Resolved within SLA${overview.kpis.slaMeasured ? ` (${overview.kpis.slaMeasured})` : ''}`} value={rateLabel(overview.kpis.slaRate)} />
            <Tile label="Changes this week" value={String(overview.kpis.changesThisWeek)} />
            <Tile label="Projects at risk" value={String(overview.kpis.projectsAtRisk)} tone={overview.kpis.projectsAtRisk ? 'warning' : undefined} />
          </View>
        ) : null}

        {bars && bars.days.length ? (
          <View style={styles.section}>
            <Text accessibilityRole="header" style={styles.sectionTitle}>VOLUME, LAST {bars.days.length} DAYS</Text>
            <View style={styles.legend}>
              <Text style={[styles.legendItem, { color: colors.accentBlue }]}>■ Incidents</Text>
              <Text style={[styles.legendItem, { color: colors.accentTeal }]}>■ Requests</Text>
              <Text style={[styles.legendItem, { color: colors.accentViolet }]}>■ Changes</Text>
            </View>
            {bars.days.map((d) => (
              <View accessibilityLabel={`${formatDay(d.date, zone)}: ${d.incidents} incidents, ${d.requests} requests, ${d.changes} changes`} key={d.date} style={styles.barRow}>
                <Text style={styles.day}>{formatDay(d.date, zone)}</Text>
                <View style={styles.barTrack}>
                  <View style={[styles.bar, { backgroundColor: colors.accentBlue, flex: d.incidents }]} />
                  <View style={[styles.bar, { backgroundColor: colors.accentTeal, flex: d.requests }]} />
                  <View style={[styles.bar, { backgroundColor: colors.accentViolet, flex: d.changes }]} />
                  <View style={{ flex: bars.max - d.total }} />
                </View>
                <Text style={styles.total}>{d.total}</Text>
              </View>
            ))}
          </View>
        ) : null}

        {overview?.priorityMatrix.length ? (
          <View style={styles.section}>
            <Text accessibilityRole="header" style={styles.sectionTitle}>OPEN WORK BY PRIORITY</Text>
            <View style={styles.line}><Text style={styles.headCell}>Priority</Text><Text style={styles.headNum}>Incidents</Text><Text style={styles.headNum}>Problems</Text></View>
            {overview.priorityMatrix.map((r) => (
              <View key={r.level} style={styles.line}><Text style={styles.cell}>{wordOf(r.level)}</Text><Text style={styles.num}>{r.incidents}</Text><Text style={styles.num}>{r.problems}</Text></View>
            ))}
          </View>
        ) : null}
        {overview ? <Text style={styles.note}>The detail of each tab of the reporting is in the web interface.</Text> : null}
      </ScrollView>
    </SafeAreaView>
  );
}

function Tile({ label, value, tone }: { label: string; value: string; tone?: 'danger' | 'warning' }) {
  return (
    <View accessibilityLabel={`${label}: ${value}`} style={styles.tile}>
      <Text style={[styles.tileValue, tone === 'danger' && { color: colors.accentRed }, tone === 'warning' && { color: colors.accentAmber }]}>{value}</Text>
      <Text style={styles.tileLabel}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.app },
  content: { padding: 20, paddingBottom: 40, ...readable() },
  back: { alignSelf: 'flex-start', justifyContent: 'center', marginBottom: 10, minHeight: 36 },
  backText: { color: colors.accentBlue, fontFamily: typography.body, fontSize: 14, fontWeight: '700' },
  title: { color: colors.text, fontFamily: typography.display, fontSize: 21, fontWeight: '500' },
  muted: { color: colors.tertiary, fontFamily: typography.body, fontSize: 12, lineHeight: 17, marginTop: 6 },
  loader: { marginTop: 28 },
  message: { color: colors.secondary, fontFamily: typography.body, fontSize: 14, lineHeight: 21, marginTop: 16 },
  action: { alignSelf: 'flex-start', borderColor: colors.borderStrong, borderRadius: radius.control, borderWidth: 1, justifyContent: 'center', marginTop: 12, minHeight: 44, paddingHorizontal: 14 },
  actionText: { color: colors.accentBlue, fontFamily: typography.body, fontSize: 13, fontWeight: '700' },
  section: { backgroundColor: colors.surface, borderColor: colors.border, borderRadius: radius.card, borderWidth: 1, marginTop: 14, padding: 15 },
  sectionTitle: { color: colors.tertiary, fontFamily: typography.body, fontSize: 11, fontWeight: '700', letterSpacing: 1.1, marginBottom: 8 },
  healthRow: { alignItems: 'center', flexDirection: 'row', gap: 12, marginBottom: 6 },
  score: { color: colors.text, fontFamily: typography.display, fontSize: 34, fontWeight: '500' },
  line: { alignItems: 'center', borderTopColor: colors.borderSubtle, borderTopWidth: StyleSheet.hairlineWidth, flexDirection: 'row', gap: 10, justifyContent: 'space-between', paddingVertical: 7 },
  lineLabel: { color: colors.text, flexShrink: 1, fontFamily: typography.body, fontSize: 13 },
  penalty: { color: colors.accentRed, fontFamily: typography.mono, fontSize: 13, fontWeight: '700' },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 14 },
  tile: { backgroundColor: colors.surface, borderColor: colors.border, borderRadius: radius.card, borderWidth: 1, flexBasis: '45%', flexGrow: 1, minHeight: 76, paddingHorizontal: 12, paddingVertical: 10 },
  tileValue: { color: colors.text, fontFamily: typography.display, fontSize: 24, fontWeight: '500' },
  tileLabel: { color: colors.tertiary, fontFamily: typography.body, fontSize: 11, lineHeight: 15, marginTop: 2 },
  legend: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginBottom: 6 },
  legendItem: { fontFamily: typography.body, fontSize: 11, fontWeight: '600' },
  barRow: { alignItems: 'center', flexDirection: 'row', gap: 8, paddingVertical: 3 },
  day: { color: colors.tertiary, fontFamily: typography.body, fontSize: 11, width: 48 },
  barTrack: { backgroundColor: colors.app, borderRadius: 3, flex: 1, flexDirection: 'row', height: 12, overflow: 'hidden' },
  bar: { height: 12 },
  total: { color: colors.secondary, fontFamily: typography.mono, fontSize: 11, textAlign: 'right', width: 26 },
  headCell: { color: colors.tertiary, flex: 1, fontFamily: typography.body, fontSize: 12, fontWeight: '700' },
  headNum: { color: colors.tertiary, fontFamily: typography.body, fontSize: 12, fontWeight: '700', textAlign: 'right', width: 76 },
  cell: { color: colors.text, flex: 1, fontFamily: typography.body, fontSize: 13 },
  num: { color: colors.text, fontFamily: typography.mono, fontSize: 13, textAlign: 'right', width: 76 },
  note: { color: colors.tertiary, fontFamily: typography.body, fontSize: 11, lineHeight: 17, marginTop: 18 },
});

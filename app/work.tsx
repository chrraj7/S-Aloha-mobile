import { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { api } from '../src/api';
import { labelOf } from '../src/labels';
import { readable } from '../src/layout';
import { destinationOf, typeLabel } from '../src/links';
import { useApiFailure } from '../src/sessionGuard';
import { colors, radius, typography } from '../src/theme';
import { Badge } from '../src/ui';
import type { Work, WorkList } from '../src/work';

/**
 * The lists of the web console: what is asked of the user, then, for a manager, the steering of the
 * practices. Each list shows its first five rows and how many there are; a row opens its record
 * when the app shows that type.
 */
export default function WorkScreen() {
  const router = useRouter();
  const failure = useApiFailure();
  const [work, setWork] = useState<Work | null>(null);
  const [error, setError] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const mounted = useRef(true);

  const load = useCallback(async (refresh: boolean) => {
    if (refresh) setRefreshing(true);
    try {
      const found = await api.work();
      if (mounted.current) { setWork(found); setError(''); }
    } catch (e) {
      const message = await failure(e);
      if (message !== null && mounted.current) setError(message);
    } finally { if (mounted.current) setRefreshing(false); }
  }, [failure]);

  useFocusEffect(useCallback(() => { mounted.current = true; void load(false); return () => { mounted.current = false; }; }, [load]));
  const back = () => (router.canGoBack() ? router.back() : router.replace('/home'));

  const list = (l: WorkList) => (
    <View key={l.key} style={styles.section}>
      <Text accessibilityRole="header" style={styles.sectionTitle}>{`${l.label.toUpperCase()} (${l.total})`}</Text>
      {l.rows.map((row) => {
        const destination = destinationOf({ type: row.type, id: row.id });
        return (
          <Pressable
            accessibilityLabel={`${typeLabel(row.type)} ${row.reference}, ${row.title}${row.late ? ', overdue' : ''}`} accessibilityRole={destination ? 'link' : undefined}
            disabled={!destination} key={`${row.type}:${row.id}:${row.title}`} onPress={() => { if (destination) router.push(destination); }}
            style={({ pressed }) => [styles.row, pressed && styles.pressed]}
          >
            <View style={styles.rowTop}>
              <Text style={styles.reference}>{typeLabel(row.type)} · {row.reference || `#${row.id}`}</Text>
              {row.late ? <Badge label="Overdue" tone="danger" /> : null}
            </View>
            <Text numberOfLines={2} style={styles.title}>{row.title || 'Untitled'}{destination ? <Text style={styles.chevron}>  ›</Text> : null}</Text>
            {row.note ? <Text numberOfLines={2} style={styles.note}>{labelOf(row.note)}</Text> : null}
          </Pressable>
        );
      })}
      {l.total > l.rows.length ? <Text style={styles.more}>{`${l.total - l.rows.length} more in the web interface`}</Text> : null}
    </View>
  );

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.content} refreshControl={<RefreshControl colors={[colors.accentBlue]} onRefresh={() => void load(true)} refreshing={refreshing} tintColor={colors.accentBlue} />}>
        <Pressable accessibilityRole="button" hitSlop={10} onPress={back} style={styles.back}><Text style={styles.backText}>‹ Incidents</Text></Pressable>
        <Text accessibilityRole="header" style={styles.heading}>My work</Text>
        <Text style={styles.muted}>As the console of the web interface lists it, in your perimeters.</Text>
        {!work && !error ? <ActivityIndicator color={colors.accentBlue} style={styles.loader} /> : null}
        {error ? (
          <View>
            <Text accessibilityRole="alert" style={styles.message}>{error}</Text>
            <Pressable accessibilityRole="button" onPress={() => { setError(''); void load(false); }} style={styles.action}><Text style={styles.actionText}>Try again</Text></Pressable>
          </View>
        ) : null}
        {work ? (
          <>
            {work.mine.length ? work.mine.map(list) : <Text style={styles.message}>Nothing waits for you.</Text>}
            {work.management.length ? <Text accessibilityRole="header" style={styles.block}>Steering</Text> : null}
            {work.management.map(list)}
          </>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.app },
  content: { padding: 20, paddingBottom: 40, ...readable() },
  back: { alignSelf: 'flex-start', justifyContent: 'center', marginBottom: 10, minHeight: 36 },
  backText: { color: colors.accentBlue, fontFamily: typography.body, fontSize: 14, fontWeight: '700' },
  heading: { color: colors.text, fontFamily: typography.display, fontSize: 21, fontWeight: '500' },
  muted: { color: colors.tertiary, fontFamily: typography.body, fontSize: 12, lineHeight: 17, marginTop: 6 },
  loader: { marginTop: 28 },
  message: { color: colors.secondary, fontFamily: typography.body, fontSize: 14, lineHeight: 21, marginTop: 16 },
  action: { alignSelf: 'flex-start', borderColor: colors.borderStrong, borderRadius: radius.control, borderWidth: 1, justifyContent: 'center', marginTop: 12, minHeight: 44, paddingHorizontal: 14 },
  actionText: { color: colors.accentBlue, fontFamily: typography.body, fontSize: 13, fontWeight: '700' },
  block: { color: colors.text, fontFamily: typography.display, fontSize: 17, fontWeight: '500', marginTop: 22 },
  section: { backgroundColor: colors.surface, borderColor: colors.border, borderRadius: radius.card, borderWidth: 1, marginTop: 14, padding: 15 },
  sectionTitle: { color: colors.tertiary, fontFamily: typography.body, fontSize: 11, fontWeight: '700', letterSpacing: 1.1, marginBottom: 6 },
  row: { borderTopColor: colors.borderSubtle, borderTopWidth: StyleSheet.hairlineWidth, gap: 4, justifyContent: 'center', minHeight: 44, paddingVertical: 8 },
  pressed: { backgroundColor: colors.surfaceHover },
  rowTop: { alignItems: 'center', flexDirection: 'row', gap: 8, justifyContent: 'space-between' },
  reference: { color: colors.secondary, flexShrink: 1, fontFamily: typography.mono, fontSize: 12 },
  title: { color: colors.text, fontFamily: typography.body, fontSize: 14, lineHeight: 20 },
  chevron: { color: colors.accentBlue, fontWeight: '700' },
  note: { color: colors.tertiary, fontFamily: typography.body, fontSize: 12, lineHeight: 17 },
  more: { color: colors.tertiary, fontFamily: typography.body, fontSize: 12, marginTop: 6 },
});

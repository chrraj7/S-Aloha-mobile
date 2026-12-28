import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { api, currentServer } from '../../../src/api';
import { checkedRegister, keptOf, withRegister } from '../../../src/filterMemory';
import { readKeptFilters, writeKeptFilters } from '../../../src/filterStore';
import { presetOf } from '../../../src/dashboard';
import { labelOf, priorityTone } from '../../../src/labels';
import { practiceOf, rawOf, textOf, type Practice, type PracticeRecord } from '../../../src/practices';
import { inOrder, type SortKey } from '../../../src/register';
import { useApiFailure } from '../../../src/sessionGuard';
import { colors, radius, typography } from '../../../src/theme';
import { Badge, Chip } from '../../../src/ui';
import { readable } from '../../../src/layout';
import { formatClock } from '../../../src/time';
import { useForeground } from '../../../src/useForeground';
import { loadOrganisation } from '../../../src/organisation';

/** The register of a practice (service requests, problems, changes): search, "mine", status filter and order, applied by the API. */
export default function RecordsScreen() {
  const router = useRouter();
  const failure = useApiFailure();
  const params = useLocalSearchParams<{ practice: string; status?: string; mine?: string }>();
  const practice = practiceOf(params.practice);
  // A counter of the home screen opens the register already filtered.
  const preset = presetOf(params, practice?.statuses ?? []);
  const [text, setText] = useState('');
  const [search, setSearch] = useState('');
  // A counter of the home screen sets the filters; otherwise those kept from the last session on this server.
  const fromCounter = typeof params.status === 'string' || typeof params.mine === 'string';
  const [initial] = useState(() => (fromCounter || !practice ? null
    : checkedRegister(keptOf(readKeptFilters(), currentServer()).registers[practice.key], practice.statuses, practice.sorts.map((s) => s.key))));
  const [mine, setMine] = useState(initial?.mine ?? preset.mine);
  const [status, setStatus] = useState(initial?.status ?? preset.status);
  const [sort, setSort] = useState<SortKey>(initial?.sort ?? '');
  useEffect(() => {
    if (practice) writeKeptFilters(withRegister(keptOf(readKeptFilters(), currentServer()), practice.key, { mine, status, sort }));
  }, [mine, practice, sort, status]);
  const [records, setRecords] = useState<PracticeRecord[]>([]);
  /** When the list was last read, and the organisation's zone to say it. */
  const [updatedAt, setUpdatedAt] = useState<Date | null>(null);
  const [zone, setZone] = useState<string | null>(null);
  useEffect(() => { void loadOrganisation().then((org) => setZone(org?.timeZone ?? null)); }, []);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState('');
  const [moreError, setMoreError] = useState('');
  const filter = useMemo(() => ({ q: search, status: status || undefined, mine, sort }), [search, status, mine, sort]);
  // Only the answer to the latest request is shown.
  const latest = useRef(0);

  const load = useCallback(async (mode: 'first' | 'refresh' | 'quiet') => {
    if (!practice) { setLoading(false); return; }
    const ticket = ++latest.current;
    if (mode === 'first') setLoading(true);
    if (mode === 'refresh') setRefreshing(true);
    try {
      const result = await api.records(practice, filter, 1);
      if (ticket !== latest.current) return;
      setRecords(result.items); setTotal(result.total); setPage(1); setError(''); setMoreError(''); setUpdatedAt(new Date());
    } catch (e) {
      const message = await failure(e);
      if (ticket !== latest.current || message === null) return;
      setError(message);
    } finally {
      if (ticket === latest.current) { setLoading(false); setRefreshing(false); }
    }
  }, [failure, filter, practice]);

  const shown = useRef('');
  // Back to the front after a call or another app: the list is read again.
  useForeground(() => { void load('quiet'); });
  useFocusEffect(useCallback(() => {
    const key = JSON.stringify(filter);
    void load(shown.current === key ? 'quiet' : 'first');
    shown.current = key;
  }, [load, filter]));

  async function more() {
    if (!practice || loadingMore || records.length >= total) return;
    const ticket = latest.current;
    setLoadingMore(true); setMoreError('');
    try {
      const result = await api.records(practice, filter, page + 1);
      if (ticket !== latest.current) return;
      setRecords((current) => { const known = new Set(current.map((r) => r.id)); return [...current, ...result.items.filter((r) => !known.has(r.id))]; });
      setTotal(result.items.length === 0 ? records.length : result.total); setPage(page + 1);
    } catch (e) {
      const message = await failure(e);
      if (message !== null && ticket === latest.current) setMoreError(message);
    } finally { setLoadingMore(false); }
  }

  const back = () => (router.canGoBack() ? router.back() : router.replace('/home'));
  const filtered = !!search || mine || !!status;
  /** The API did not sort the list as asked (a Tafarina without `sort`): it is newest first, and said so. */
  const unsorted = !!practice && !loading && !error && !inOrder(records, sort, practice.statuses);

  if (!practice) {
    return (
      <SafeAreaView style={styles.safe}>
        <View style={styles.content}>
          <Pressable accessibilityRole="button" hitSlop={10} onPress={back} style={styles.back}><Text style={styles.backText}>‹ Incidents</Text></Pressable>
          <Text accessibilityRole="alert" style={styles.message}>Unknown page.</Text>
        </View>
      </SafeAreaView>
    );
  }

  const header = (
    <View>
      <Pressable accessibilityRole="button" hitSlop={10} onPress={back} style={styles.back}><Text style={styles.backText}>‹ Incidents</Text></Pressable>
      <View style={styles.titleRow}>
        <Text accessibilityRole="header" style={styles.title}>{practice.title}</Text>
        {practice.key === 'requests' ? <Pressable accessibilityLabel="New service request" accessibilityRole="button" onPress={() => router.push('/request/new')} style={styles.create}><Text style={styles.createText}>+ New</Text></Pressable> : null}
      </View>
      <View style={styles.searchRow}>
        <TextInput
          accessibilityLabel={`Search ${practice.title.toLowerCase()} by reference or title`}
          autoCapitalize="none" autoCorrect={false} clearButtonMode="while-editing"
          onChangeText={(value) => { setText(value); if (!value) setSearch(''); }}
          onSubmitEditing={() => setSearch(text.trim())}
          placeholder="Reference or title" placeholderTextColor={colors.tertiary}
          returnKeyType="search" style={styles.search} value={text}
        />
        <Pressable accessibilityRole="button" onPress={() => setSearch(text.trim())} style={styles.searchButton}><Text style={styles.actionText}>Search</Text></Pressable>
      </View>
      <ScrollView contentContainerStyle={styles.chips} horizontal keyboardShouldPersistTaps="handled" showsHorizontalScrollIndicator={false}>
        <Chip label="All" onPress={() => setMine(false)} selected={!mine} />
        <Chip label="Mine" onPress={() => setMine(true)} selected={mine} />
      </ScrollView>
      <ScrollView contentContainerStyle={styles.chips} horizontal keyboardShouldPersistTaps="handled" showsHorizontalScrollIndicator={false}>
        <Chip label="Any status" onPress={() => setStatus('')} selected={!status} />
        {practice.statuses.map((s) => <Chip key={s} label={labelOf(s)} onPress={() => setStatus(s)} selected={status === s} />)}
      </ScrollView>
      <ScrollView accessibilityLabel="Order of the list" contentContainerStyle={styles.chips} horizontal keyboardShouldPersistTaps="handled" showsHorizontalScrollIndicator={false}>
        <Text style={styles.chipsLabel}>Order</Text>
        {practice.sorts.map((s) => <Chip key={s.key || 'newest'} label={s.label} onPress={() => setSort(s.key)} selected={sort === s.key} />)}
      </ScrollView>
      {loading ? <ActivityIndicator color={colors.accentBlue} style={styles.loader} /> : error ? (
        <View style={styles.state}>
          <Text accessibilityRole="alert" style={styles.message}>{error}</Text>
          <Pressable accessibilityRole="button" onPress={() => void load('first')} style={styles.action}><Text style={styles.actionText}>Try again</Text></Pressable>
        </View>
      ) : records.length === 0 ? (
        <View style={styles.state}>
          <Text style={styles.message}>{filtered ? `No ${practice.one} matches these filters.` : `No ${practice.title.toLowerCase()} in your perimeters.`}</Text>
          {filtered ? <Pressable accessibilityRole="button" onPress={() => { setText(''); setSearch(''); setMine(false); setStatus(''); }} style={styles.action}><Text style={styles.actionText}>Clear filters</Text></Pressable> : null}
        </View>
      ) : (
        <>
          <Text style={styles.count}>{records.length} of {total}{search ? ` for “${search}”` : ''}{updatedAt ? ` · updated ${formatClock(updatedAt, zone)}` : ''}</Text>
          {unsorted ? <Text accessibilityRole="alert" style={styles.unsorted}>This Tafarina does not sort its register: {practice.title.toLowerCase()} are shown newest first.</Text> : null}
        </>
      )}
    </View>
  );

  const footer = (
    <View>
      {!loading && !error && records.length < total ? (
        <Pressable accessibilityRole="button" disabled={loadingMore} onPress={() => void more()} style={styles.more}>
          {loadingMore ? <ActivityIndicator color={colors.accentBlue} /> : <Text style={styles.actionText}>Show more</Text>}
        </Pressable>
      ) : null}
      {moreError ? <Text accessibilityRole="alert" style={styles.message}>{moreError}</Text> : null}
      {practice.key === 'articles' || practice.key === 'cis' || practice.key === 'services' ? <Text style={styles.note}>On mobile, {practice.title.toLowerCase()} are read and linked; they are handled in the web interface.</Text> : null}
    </View>
  );

  return (
    <SafeAreaView style={styles.safe}>
      <FlatList
        contentContainerStyle={styles.content}
        data={loading || error ? [] : records}
        keyboardShouldPersistTaps="handled"
        keyExtractor={(record) => String(record.id)}
        ListFooterComponent={footer}
        ListHeaderComponent={header}
        refreshControl={<RefreshControl colors={[colors.accentBlue]} onRefresh={() => void load('refresh')} refreshing={refreshing} tintColor={colors.accentBlue} />}
        renderItem={({ item }) => <RecordCard onPress={() => router.push({ pathname: '/records/[practice]/[id]', params: { practice: practice.key, id: String(item.id) } })} practice={practice} record={item} />}
      />
    </SafeAreaView>
  );
}

function RecordCard({ practice, record, onPress }: { practice: Practice; record: PracticeRecord; onPress: () => void }) {
  const owner = textOf(record, 'ownerDisplayName') || textOf(record, 'ownerId') || 'Unassigned';
  return (
    <Pressable accessibilityHint={`Opens the ${practice.one}`} accessibilityRole="button" onPress={onPress} style={({ pressed }) => [styles.card, pressed && styles.pressed]}>
      <View style={styles.cardTop}>
        <Text style={styles.reference}>{textOf(record, 'reference') || `#${record.id}`}</Text>
        <View style={styles.badges}>
          {record.overdue === true || record.overrun === true ? <Badge label="Late" tone="danger" /> : null}
          {practice.badges.map((field) => {
            const value = rawOf(field, record);
            if (typeof value !== 'string') return null;
            return <Badge key={field.label} label={field.kind === 'label' ? labelOf(value) : value} tone={field.keys[0] === 'priority' ? priorityTone(value) : 'neutral'} />;
          })}
        </View>
      </View>
      <Text numberOfLines={2} style={styles.cardTitle}>{textOf(record, 'title') || `Untitled ${practice.one}`}</Text>
      <Text numberOfLines={1} style={styles.cardMeta}>{labelOf(textOf(record, 'status'), 'Unknown status')} · {owner}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.app },
  content: { padding: 20, paddingBottom: 40, ...readable() },
  back: { alignSelf: 'flex-start', justifyContent: 'center', marginBottom: 10, minHeight: 36 },
  backText: { color: colors.accentBlue, fontFamily: typography.body, fontSize: 14, fontWeight: '700' },
  titleRow: { alignItems: 'center', flexDirection: 'row', gap: 12, justifyContent: 'space-between' },
  title: { color: colors.text, flexShrink: 1, fontFamily: typography.display, fontSize: 21, fontWeight: '500', lineHeight: 28 },
  create: { alignItems: 'center', backgroundColor: colors.accentBlue, borderRadius: radius.control, justifyContent: 'center', minHeight: 40, paddingHorizontal: 14 },
  createText: { color: colors.onAccent, fontFamily: typography.body, fontSize: 13, fontWeight: '700' },
  searchRow: { flexDirection: 'row', gap: 8, marginTop: 12 },
  search: { backgroundColor: colors.surface, borderColor: colors.borderStrong, borderRadius: radius.control, borderWidth: 1, color: colors.text, flex: 1, fontFamily: typography.body, fontSize: 15, minHeight: 44, paddingHorizontal: 12, paddingVertical: 9 },
  searchButton: { alignItems: 'center', borderColor: colors.borderStrong, borderRadius: radius.control, borderWidth: 1, justifyContent: 'center', minHeight: 44, paddingHorizontal: 14 },
  chips: { alignItems: 'center', gap: 8, paddingTop: 12 },
  chipsLabel: { color: colors.tertiary, fontFamily: typography.body, fontSize: 12, fontWeight: '600' },
  unsorted: { color: colors.accentAmber, fontFamily: typography.body, fontSize: 12, lineHeight: 17, marginTop: 6 },
  loader: { marginTop: 28 },
  state: { alignItems: 'flex-start', marginTop: 8 },
  message: { color: colors.secondary, fontFamily: typography.body, fontSize: 14, lineHeight: 21, marginTop: 16 },
  action: { borderColor: colors.borderStrong, borderRadius: radius.control, borderWidth: 1, justifyContent: 'center', marginTop: 12, minHeight: 44, paddingHorizontal: 14 },
  actionText: { color: colors.accentBlue, fontFamily: typography.body, fontSize: 13, fontWeight: '700' },
  count: { color: colors.tertiary, fontFamily: typography.body, fontSize: 12, marginTop: 16 },
  more: { alignItems: 'center', borderColor: colors.borderStrong, borderRadius: radius.control, borderWidth: 1, justifyContent: 'center', marginTop: 14, minHeight: 44 },
  card: { backgroundColor: colors.surface, borderColor: colors.border, borderRadius: radius.card, borderWidth: 1, marginTop: 10, padding: 15 },
  pressed: { backgroundColor: colors.surfaceRaised },
  cardTop: { alignItems: 'center', flexDirection: 'row', gap: 8, justifyContent: 'space-between' },
  badges: { alignItems: 'center', flexDirection: 'row', flexShrink: 1, flexWrap: 'wrap', gap: 6, justifyContent: 'flex-end' },
  reference: { color: colors.secondary, fontFamily: typography.mono, fontSize: 12, fontWeight: '500' },
  cardTitle: { color: colors.text, fontFamily: typography.body, fontSize: 15, fontWeight: '600', lineHeight: 21, marginTop: 10 },
  cardMeta: { color: colors.tertiary, fontFamily: typography.body, fontSize: 12, marginTop: 5 },
  note: { color: colors.tertiary, fontFamily: typography.body, fontSize: 11, lineHeight: 17, marginTop: 22 },
});

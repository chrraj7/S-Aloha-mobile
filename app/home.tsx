import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, Linking, Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, useWindowDimensions, View } from 'react-native';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { api, currentServer, type Incident, type IncidentFilter, type Organisation, type SessionUser } from '../src/api';
import { checkedHome, keptOf, withHome } from '../src/filterMemory';
import { readKeptFilters, writeKeptFilters } from '../src/filterStore';
import { countLabel, tilesFor, type Tile } from '../src/dashboard';
import { BrandMark } from '../src/brandMark';
import { INCIDENT_STATUSES, isOpen, labelOf, priorityTone, SLA, slaTone } from '../src/labels';
import { unreadLabel } from '../src/notifications';
import { loadOrganisation, shortNameOf, SOURCE_URL } from '../src/organisation';
import { PRACTICES } from '../src/practices';
import { inOrder, isAll, NO_VIEWS, ownerOf, SORTS, toggled, viewsOf, VIEWS, type SortKey, type Views } from '../src/register';
import { DirectorySearch } from '../src/directorySearch';
import { changesFor, quickActionFor, type Assignee } from '../src/incidentUpdate';
import { assigneeOfParams } from '../src/ownerLink';
import { getToken, clearToken } from '../src/session';
import { expiryOf, minutesLeft, shouldWarn } from '../src/sessionExpiry';
import { formatClock, formatInstant } from '../src/time';
import { useForeground } from '../src/useForeground';
import { useApiFailure } from '../src/sessionGuard';
import { colors, radius, typography } from '../src/theme';
import { Badge, Chip } from '../src/ui';
import { readable, tilesPerRow } from '../src/layout';

const OTHER_PRACTICES = [PRACTICES.requests, PRACTICES.problems, PRACTICES.changes, PRACTICES.articles, PRACTICES.cis, PRACTICES.services];

/** The incident register: search, views that combine, status filter and order, all applied by the API, one page at a time. */
export default function HomeScreen() {
  const router = useRouter();
  const failure = useApiFailure();
  const [org, setOrg] = useState<Organisation | null>(null);
  const [displayName, setDisplayName] = useState('');
  const [me, setMe] = useState<SessionUser | null>(null);
  const [counts, setCounts] = useState<Record<string, number | null>>({});
  // More counters on a row when the screen is wide (a tablet, landscape).
  const tileBasis = `${Math.floor(100 / tilesPerRow(useWindowDimensions().width)) - 3}%` as const;
  /** When the session ends, read from its token; `now` moves every minute to keep the warning true. */
  const [expiry, setExpiry] = useState<Date | null>(null);
  const [now, setNow] = useState(() => new Date());
  useEffect(() => { const timer = setInterval(() => setNow(new Date()), 60000); return () => clearInterval(timer); }, []);
  /** Unread notifications; `null` while unknown or when they cannot be read. */
  const [unread, setUnread] = useState<number | null>(null);

  // Filters: they stay as they are while an incident is open, the screen remaining in the stack.
  const [text, setText] = useState('');
  const [search, setSearch] = useState('');
  // The filters kept from the last session on this server (read at once: the first load already uses them).
  const [initial] = useState(() => checkedHome(keptOf(readKeptFilters(), currentServer()).home, INCIDENT_STATUSES, SORTS.map((s) => s.key)));
  const [views, setViews] = useState<Views>(initial?.views ?? NO_VIEWS);
  const [status, setStatus] = useState(initial?.status ?? '');
  const [sort, setSort] = useState<SortKey>(initial?.sort ?? '');
  /** A person or a group (a team) the incidents are assigned to; "Mine" and an assignee exclude each other. */
  const [assignee, setAssignee] = useState<Assignee | null>(initial?.assignee ?? null);
  // A person or a team chosen elsewhere (the search screen, the owner of an incident): their incidents.
  const params = useLocalSearchParams<{ owner?: string; ownerName?: string; ownerType?: string }>();
  useEffect(() => {
    const chosen = assigneeOfParams(params);
    if (!chosen) return;
    setAssignee(chosen); setChoosingAssignee(false);
    setViews((current) => ({ ...current, mine: false }));
  }, [params.owner, params.ownerName, params.ownerType]);
  // Kept for the next session; read again first, so that the filters of the other registers stay.
  useEffect(() => { writeKeptFilters(withHome(keptOf(readKeptFilters(), currentServer()), { views, status, sort, assignee })); }, [assignee, sort, status, views]);
  const [choosingAssignee, setChoosingAssignee] = useState(false);

  const [incidents, setIncidents] = useState<Incident[]>([]);
  /** When the list was last read: shown with its count. */
  const [updatedAt, setUpdatedAt] = useState<Date | null>(null);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState('');
  const [moreError, setMoreError] = useState('');
  const filter = useMemo<IncidentFilter>(
    () => ({ q: search, status: status || undefined, mine: views.mine, owner: views.mine ? undefined : ownerOf(views, assignee), major: views.major, slaAtRisk: views.sla, sort: sort || undefined }),
    [assignee, search, sort, status, views],
  );
  // Only the answer to the latest request is shown: a slow one never replaces a newer one.
  const latest = useRef(0);

  const load = useCallback(async (mode: 'first' | 'refresh' | 'quiet') => {
    const ticket = ++latest.current;
    if (mode === 'first') setLoading(true);
    if (mode === 'refresh') setRefreshing(true);
    try {
      const result = await api.incidents(filter, 1);
      if (ticket !== latest.current) return;
      setIncidents(result.items); setTotal(result.total); setPage(1); setError(''); setMoreError(''); setUpdatedAt(new Date());
    } catch (e) {
      const message = await failure(e);
      if (ticket !== latest.current || message === null) return;
      setError(message);
    } finally {
      if (ticket === latest.current) { setLoading(false); setRefreshing(false); }
    }
  }, [failure, filter]);

  // A filter change shows the loader; coming back to the screen refreshes the list in place.
  const shown = useRef('');
  useFocusEffect(useCallback(() => {
    const key = JSON.stringify(filter);
    void load(shown.current === key ? 'quiet' : 'first');
    shown.current = key;
  }, [load, filter]));

  useEffect(() => {
    void loadOrganisation().then(setOrg);
    api.me().then((user) => { setMe(user); setDisplayName(user.displayName || user.username); }, () => { /* the list reports the failure */ });
  }, []);

  async function more() {
    if (loadingMore || incidents.length >= total) return;
    const ticket = latest.current;
    setLoadingMore(true); setMoreError('');
    try {
      const result = await api.incidents(filter, page + 1);
      if (ticket !== latest.current) return;
      // An incident created meanwhile shifts the pages: one already shown is not added twice.
      setIncidents((current) => { const known = new Set(current.map((i) => i.id)); return [...current, ...result.items.filter((i) => !known.has(i.id))]; });
      setTotal(result.items.length === 0 ? incidents.length : result.total); setPage(page + 1);
    } catch (e) {
      const message = await failure(e);
      if (message !== null && ticket === latest.current) setMoreError(message);
    } finally { setLoadingMore(false); }
  }


  const filtered = !!search || !isAll(views) || !!assignee || !!status;
  // The order is not a filter: it stays.
  function reset() { setText(''); setSearch(''); setViews(NO_VIEWS); setAssignee(null); setChoosingAssignee(false); setStatus(''); }
  function toggleView(key: (typeof VIEWS)[number]['key']) {
    const next = toggled(views, key);
    // "Mine" replaces an assignee: the API takes one owner.
    if (key === 'mine' && next.mine) { setAssignee(null); setChoosingAssignee(false); }
    setViews(next);
  }
  /** The API did not sort the list as asked (a Tafarina without `sort`): it is newest first, and said so. */
  const unsorted = !loading && !error && !inOrder(incidents, sort, INCIDENT_STATUSES);

  // The counters: each is the total of a filtered register. One that fails shows a dash; the list reports the failure.
  const tiles = useMemo(() => tilesFor(me), [me]);
  const countAll = useCallback(() => {
    for (const tile of tiles) {
      api.count(tile.path, tile.params).then(
        (total) => setCounts((current) => ({ ...current, [tile.key]: total })),
        () => setCounts((current) => ({ ...current, [tile.key]: null })),
      );
    }
    api.notifications().then((inbox) => setUnread(inbox.unread), () => setUnread(null));
    getToken().then((token) => { setExpiry(expiryOf(token)); setNow(new Date()); }, () => setExpiry(null));
  }, [tiles]);
  useFocusEffect(countAll);
  // Back to the front after a call or another app: the list and the counters are read again.
  useForeground(() => { void load('quiet'); countAll(); });

  /** Ends the session now and goes to sign-in: a new session starts there, for its full length. */
  async function signInAgain() {
    try { await api.logout(); } catch { /* An ended session, or no network: the local session is still cleared. */ }
    await clearToken().catch(() => {});
    router.replace('/login');
  }

  function open(tile: Tile) {
    const target = tile.target;
    if (target.register === 'incidents') { setText(''); setSearch(''); setViews(viewsOf(target.view)); setAssignee(null); setChoosingAssignee(false); setStatus(target.status); return; }
    router.push({ pathname: '/records/[practice]', params: { practice: target.register, status: target.status, mine: target.mine ? '1' : '0' } });
  }

  const header = (
    <View>
      <View style={styles.header}>
        <View style={styles.identity}>
          <BrandMark size={34} />
          <View style={styles.identityText}>
            <Text numberOfLines={1} style={styles.eyebrow}>{shortNameOf(org).toUpperCase()} · MOBILE</Text>
            <Text numberOfLines={1} style={styles.title}>Hello{displayName ? `, ${displayName}` : ''}</Text>
          </View>
        </View>
        <View style={styles.headerButtons}>
          <Pressable accessibilityLabel={`Notifications${unread ? `, ${unread} unread` : ''}`} accessibilityRole="button" hitSlop={8} onPress={() => router.push('/notifications')} style={styles.logout}>
            <Text style={styles.logoutText}>Inbox{unread ? <Text style={styles.unread}> {unreadLabel(unread)}</Text> : null}</Text>
          </Pressable>
          <Pressable accessibilityLabel="Account and sign-out" accessibilityRole="button" hitSlop={8} onPress={() => router.push('/account')} style={styles.logout}><Text style={styles.logoutText}>Account</Text></Pressable>
        </View>
      </View>
      {shouldWarn(expiry, now) && expiry ? (
        <View accessibilityRole="alert" style={styles.expiry}>
          <Text style={styles.expiryText}>{minutesLeft(expiry, now) > 0
            ? `Your session ends at ${formatInstant(expiry.toISOString(), org?.timeZone ?? null)}, in ${minutesLeft(expiry, now)} min. Sign in again to keep working without interruption.`
            : 'Your session has ended. Sign in again.'}</Text>
          <Pressable accessibilityRole="button" onPress={() => void signInAgain()} style={styles.expiryButton}><Text style={styles.expiryButtonText}>Sign in again</Text></Pressable>
        </View>
      ) : null}
      <View accessibilityLabel="Counters" style={styles.tiles}>
        {tiles.map((tile) => {
          const count = counts[tile.key];
          return (
            <Pressable accessibilityLabel={`${tile.label}: ${countLabel(count)}`} accessibilityRole="button" key={tile.key} onPress={() => open(tile)} style={({ pressed }) => [styles.tile, { flexBasis: tileBasis }, pressed && styles.pressed]}>
              <Text style={[styles.tileCount, !!count && styles[tile.tone]]}>{countLabel(count)}</Text>
              <Text numberOfLines={2} style={styles.tileLabel}>{tile.label}</Text>
            </Pressable>
          );
        })}
      </View>
      <View style={styles.practices}>
        {OTHER_PRACTICES.map((p) => (
          <Pressable accessibilityRole="link" key={p.key} onPress={() => router.push({ pathname: '/records/[practice]', params: { practice: p.key } })} style={styles.practice}>
            <Text style={styles.practiceText}>{p.title} ›</Text>
          </Pressable>
        ))}
        <Pressable accessibilityRole="link" onPress={() => router.push('/work')} style={styles.practice}>
          <Text style={styles.practiceText}>My work ›</Text>
        </Pressable>
        <Pressable accessibilityRole="link" onPress={() => router.push('/recent')} style={styles.practice}>
          <Text style={styles.practiceText}>Pinned and recent ›</Text>
        </Pressable>
        <Pressable accessibilityRole="link" onPress={() => router.push('/indicators')} style={styles.practice}>
          <Text style={styles.practiceText}>Indicators ›</Text>
        </Pressable>
        <Pressable accessibilityLabel="Search: a reference, or the knowledge" accessibilityRole="link" onPress={() => router.push('/search')} style={styles.practice}>
          <Text style={styles.practiceText}>Search ›</Text>
        </Pressable>
      </View>
      <View style={styles.sectionRow}>
        <Text accessibilityRole="header" style={styles.sectionTitle}>Incidents</Text>
        <Pressable accessibilityLabel="Report an incident" accessibilityRole="button" onPress={() => router.push('/incident/new')} style={styles.report}><Text style={styles.reportText}>+ Report</Text></Pressable>
      </View>
      <View style={styles.searchRow}>
        <TextInput
          accessibilityLabel="Search incidents by reference or title"
          autoCapitalize="none" autoCorrect={false} clearButtonMode="while-editing"
          onChangeText={(value) => { setText(value); if (!value) setSearch(''); }}
          onSubmitEditing={() => setSearch(text.trim())}
          placeholder="Reference or title" placeholderTextColor={colors.tertiary}
          returnKeyType="search" style={styles.search} value={text}
        />
        <Pressable accessibilityRole="button" onPress={() => setSearch(text.trim())} style={styles.searchButton}><Text style={styles.searchButtonText}>Search</Text></Pressable>
      </View>
      <ScrollView contentContainerStyle={styles.chips} horizontal keyboardShouldPersistTaps="handled" showsHorizontalScrollIndicator={false}>
        <Chip label="All" onPress={() => { setViews(NO_VIEWS); setAssignee(null); setChoosingAssignee(false); }} selected={isAll(views) && !assignee} />
        {VIEWS.map((v) => <Chip key={v.key} label={v.label} onPress={() => toggleView(v.key)} selected={views[v.key]} />)}
        <Chip
          label="Assigned to…"
          onPress={() => { if (assignee) setAssignee(null); else setChoosingAssignee(!choosingAssignee); }}
          selected={!!assignee || choosingAssignee}
        />
      </ScrollView>
      {assignee ? (
        <View style={styles.assigneeRow}>
          <Text numberOfLines={1} style={styles.assigneeText}>Assigned to {assignee.displayName}{assignee.type === 'Group' ? ' (group)' : ''}</Text>
          <Pressable accessibilityLabel={`Clear the filter: assigned to ${assignee.displayName}`} accessibilityRole="button" hitSlop={10} onPress={() => setAssignee(null)}><Text style={styles.clear}>Clear</Text></Pressable>
        </View>
      ) : null}
      {choosingAssignee && !assignee ? (
        <View style={styles.assignee}>
          <DirectorySearch
            failure={failure} label="Assigned to" selected={null}
            onChoose={(entry) => { setAssignee(entry); setViews((current) => ({ ...current, mine: false })); setChoosingAssignee(false); }}
          />
        </View>
      ) : null}
      <ScrollView contentContainerStyle={styles.chips} horizontal keyboardShouldPersistTaps="handled" showsHorizontalScrollIndicator={false}>
        <Chip label="Any status" onPress={() => setStatus('')} selected={!status} />
        {INCIDENT_STATUSES.map((s) => <Chip key={s} label={labelOf(s)} onPress={() => setStatus(s)} selected={status === s} />)}
      </ScrollView>
      <ScrollView accessibilityLabel="Order of the list" contentContainerStyle={styles.chips} horizontal keyboardShouldPersistTaps="handled" showsHorizontalScrollIndicator={false}>
        <Text style={styles.chipsLabel}>Order</Text>
        {SORTS.map((s) => <Chip key={s.key || 'newest'} label={s.label} onPress={() => setSort(s.key)} selected={sort === s.key} />)}
      </ScrollView>
      {loading ? <ActivityIndicator color={colors.accentBlue} style={styles.loader} /> : error ? (
        <View style={styles.state}>
          <Text accessibilityRole="alert" style={styles.message}>{error}</Text>
          <Pressable accessibilityRole="button" onPress={() => void load('first')} style={styles.action}><Text style={styles.actionText}>Try again</Text></Pressable>
        </View>
      ) : incidents.length === 0 ? (
        <View style={styles.state}>
          <Text style={styles.message}>{filtered ? 'No incident matches these filters.' : 'No incidents in your perimeters.'}</Text>
          {filtered ? <Pressable accessibilityRole="button" onPress={reset} style={styles.action}><Text style={styles.actionText}>Clear filters</Text></Pressable> : null}
        </View>
      ) : (
        <>
          <Text style={styles.count}>{incidents.length} of {total}{search ? ` for “${search}”` : ''}{updatedAt ? ` · updated ${formatClock(updatedAt, org?.timeZone ?? null)}` : ''}</Text>
          {unsorted ? <Text accessibilityRole="alert" style={styles.unsorted}>This Tafarina does not sort its register: incidents are shown newest first.</Text> : null}
        </>
      )}
    </View>
  );

  const footer = (
    <View>
      {!loading && !error && incidents.length < total ? (
        <Pressable accessibilityRole="button" disabled={loadingMore} onPress={() => void more()} style={styles.more}>
          {loadingMore ? <ActivityIndicator color={colors.accentBlue} /> : <Text style={styles.actionText}>Show more</Text>}
        </Pressable>
      ) : null}
      {moreError ? <Text accessibilityRole="alert" style={styles.message}>{moreError}</Text> : null}
      <Text style={styles.note}>Tafarina Mobile · <Text accessibilityRole="link" onPress={() => void Linking.openURL(SOURCE_URL)} style={styles.noteStrong}>AGPLv3 source code</Text></Text>
    </View>
  );

  return (
    <SafeAreaView style={styles.safe}>
      <FlatList
        contentContainerStyle={styles.content}
        data={loading || error ? [] : incidents}
        keyboardShouldPersistTaps="handled"
        keyExtractor={(incident) => String(incident.id)}
        ListFooterComponent={footer}
        ListHeaderComponent={header}
        refreshControl={<RefreshControl colors={[colors.accentBlue]} onRefresh={() => { void load('refresh'); countAll(); }} refreshing={refreshing} tintColor={colors.accentBlue} />}
        renderItem={({ item }) => (
          <IncidentCard
            failure={failure} incident={item} me={me}
            onPress={() => router.push({ pathname: '/incident/[id]', params: { id: String(item.id) } })}
            // The incident as the API saved it takes its place in the list; the counters are read again.
            onTaken={(saved) => { setIncidents((current) => current.map((i) => (i.id === saved.id ? saved : i))); countAll(); }}
          />
        )}
      />
    </SafeAreaView>
  );
}

function IncidentCard({ incident, me, onPress, onTaken, failure }: {
  incident: Incident;
  me: SessionUser | null;
  onPress: () => void;
  onTaken: (saved: Incident) => void;
  failure: (e: unknown) => Promise<string | null>;
}) {
  const reference = incident.reference || `#${incident.id}`;
  const quick = quickActionFor(incident, me);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function take() {
    if (busy || !me || !quick) return;
    setBusy(true); setError('');
    try {
      onTaken(await api.updateIncident(incident.id, (current) => changesFor(quick.key, current, me)));
    } catch (e) {
      const message = await failure(e);
      if (message !== null) setError(message);
    } finally { setBusy(false); }
  }

  // The SLA state is worth a badge only when it asks for attention.
  const sla = isOpen(incident.status) && (incident.slaState === SLA.atRisk || incident.slaState === SLA.breached) ? incident.slaState : null;
  return (
    <View style={styles.card}>
    <Pressable accessibilityHint="Opens the incident" accessibilityRole="button" onPress={onPress} style={({ pressed }) => [styles.cardBody, pressed && styles.pressed]}>
      <View style={styles.cardTop}>
        <Text style={styles.reference}>{reference}</Text>
        <View style={styles.badges}>
          {incident.isMajor ? <Badge label="Major" tone="danger" /> : null}
          {sla ? <Badge label={labelOf(sla)} tone={slaTone(sla)} /> : null}
          {incident.priority ? <Badge label={incident.priority} tone={priorityTone(incident.priority)} /> : null}
        </View>
      </View>
      <Text numberOfLines={2} style={styles.cardTitle}>{incident.title || 'Untitled incident'}</Text>
      <Text numberOfLines={1} style={styles.cardMeta}>
        {labelOf(incident.status, 'Unknown status')} · {incident.ownerDisplayName || incident.ownerId || 'Unassigned'}{incident.affectedService ? ` · ${incident.affectedService}` : ''}
      </Text>
    </Pressable>
    {quick ? (
      <View style={styles.quickRow}>
        <Pressable accessibilityLabel={`${quick.label}: ${reference}`} accessibilityRole="button" disabled={busy} hitSlop={4} onPress={() => void take()} style={({ pressed }) => [styles.quick, (busy || pressed) && styles.quickDim]}>
          {busy ? <ActivityIndicator color={colors.accentBlue} /> : <Text style={styles.quickText}>{quick.label}</Text>}
        </Pressable>
        {error ? <Text accessibilityRole="alert" numberOfLines={3} style={styles.quickError}>{error}</Text> : null}
      </View>
    ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.app },
  content: { padding: 20, paddingBottom: 40, ...readable() },
  header: { alignItems: 'center', flexDirection: 'row', gap: 12, justifyContent: 'space-between', marginBottom: 22 },
  identity: { alignItems: 'center', flexDirection: 'row', flexShrink: 1, gap: 10 },
  identityText: { flexShrink: 1 },
  eyebrow: { color: colors.tertiary, fontFamily: typography.body, fontSize: 10, fontWeight: '600', letterSpacing: 1.1 },
  title: { color: colors.text, fontFamily: typography.display, fontSize: 19, fontWeight: '500', marginTop: 2 },
  expiry: { backgroundColor: colors.accentAmberSoft, borderColor: colors.accentAmber, borderLeftWidth: 3, borderRadius: radius.control, gap: 8, marginBottom: 14, padding: 12 },
  expiryText: { color: colors.text, fontFamily: typography.body, fontSize: 13, lineHeight: 19 },
  expiryButton: { alignItems: 'center', alignSelf: 'flex-start', borderColor: colors.accentAmber, borderRadius: radius.control, borderWidth: 1, justifyContent: 'center', minHeight: 40, paddingHorizontal: 12 },
  expiryButtonText: { color: colors.accentAmber, fontFamily: typography.body, fontSize: 13, fontWeight: '700' },
  headerButtons: { flexDirection: 'row', gap: 8 },
  unread: { color: colors.accentBlue, fontWeight: '700' },
  logout: { borderColor: colors.border, borderRadius: radius.control, borderWidth: 1, paddingHorizontal: 11, paddingVertical: 8 },
  logoutText: { color: colors.secondary, fontFamily: typography.body, fontSize: 12, fontWeight: '600' },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 },
  tile: { backgroundColor: colors.surface, borderColor: colors.border, borderRadius: radius.card, borderWidth: 1, flexBasis: '30%', flexGrow: 1, minHeight: 76, paddingHorizontal: 12, paddingVertical: 10 },
  tileCount: { color: colors.secondary, fontFamily: typography.display, fontSize: 24, fontWeight: '500' },
  tileLabel: { color: colors.tertiary, fontFamily: typography.body, fontSize: 11, lineHeight: 15, marginTop: 2 },
  info: { color: colors.accentBlue },
  warning: { color: colors.accentAmber },
  danger: { color: colors.accentRed },
  practices: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 20 },
  practice: { borderColor: colors.border, borderRadius: radius.control, borderWidth: 1, justifyContent: 'center', minHeight: 40, paddingHorizontal: 12 },
  practiceText: { color: colors.secondary, fontFamily: typography.body, fontSize: 12, fontWeight: '600' },
  sectionRow: { alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between' },
  report: { alignItems: 'center', backgroundColor: colors.accentBlue, borderRadius: radius.control, justifyContent: 'center', minHeight: 40, paddingHorizontal: 14 },
  reportText: { color: colors.onAccent, fontFamily: typography.body, fontSize: 13, fontWeight: '700' },
  sectionTitle: { color: colors.text, fontFamily: typography.display, fontSize: 18, fontWeight: '500' },
  searchRow: { flexDirection: 'row', gap: 8, marginTop: 12 },
  search: { backgroundColor: colors.surface, borderColor: colors.borderStrong, borderRadius: radius.control, borderWidth: 1, color: colors.text, flex: 1, fontFamily: typography.body, fontSize: 15, minHeight: 44, paddingHorizontal: 12, paddingVertical: 9 },
  searchButton: { alignItems: 'center', borderColor: colors.borderStrong, borderRadius: radius.control, borderWidth: 1, justifyContent: 'center', minHeight: 44, paddingHorizontal: 14 },
  searchButtonText: { color: colors.accentBlue, fontFamily: typography.body, fontSize: 13, fontWeight: '700' },
  chips: { alignItems: 'center', gap: 8, paddingTop: 12 },
  assignee: { marginTop: 10 },
  assigneeRow: { alignItems: 'center', flexDirection: 'row', gap: 12, marginTop: 10 },
  assigneeText: { color: colors.text, flexShrink: 1, fontFamily: typography.body, fontSize: 13, fontWeight: '600' },
  clear: { color: colors.accentBlue, fontFamily: typography.body, fontSize: 13, fontWeight: '700' },
  chipsLabel: { color: colors.tertiary, fontFamily: typography.body, fontSize: 12, fontWeight: '600' },
  unsorted: { color: colors.accentAmber, fontFamily: typography.body, fontSize: 12, lineHeight: 17, marginTop: 6 },
  loader: { marginTop: 28 },
  state: { alignItems: 'flex-start', marginTop: 8 },
  message: { color: colors.secondary, fontFamily: typography.body, fontSize: 14, lineHeight: 21, marginTop: 16 },
  action: { borderColor: colors.borderStrong, borderRadius: radius.control, borderWidth: 1, justifyContent: 'center', marginTop: 12, minHeight: 44, paddingHorizontal: 14 },
  actionText: { color: colors.accentBlue, fontFamily: typography.body, fontSize: 13, fontWeight: '700' },
  count: { color: colors.tertiary, fontFamily: typography.body, fontSize: 12, marginTop: 16 },
  more: { alignItems: 'center', borderColor: colors.borderStrong, borderRadius: radius.control, borderWidth: 1, justifyContent: 'center', marginTop: 14, minHeight: 44 },
  card: { backgroundColor: colors.surface, borderColor: colors.border, borderRadius: radius.card, borderWidth: 1, marginTop: 10, overflow: 'hidden' },
  cardBody: { padding: 15 },
  quickRow: { alignItems: 'center', borderTopColor: colors.borderSubtle, borderTopWidth: StyleSheet.hairlineWidth, flexDirection: 'row', gap: 10, paddingHorizontal: 15, paddingVertical: 8 },
  quick: { alignItems: 'center', borderColor: colors.borderStrong, borderRadius: radius.control, borderWidth: 1, justifyContent: 'center', minHeight: 40, minWidth: 96, paddingHorizontal: 12 },
  quickDim: { opacity: 0.6 },
  quickText: { color: colors.accentBlue, fontFamily: typography.body, fontSize: 13, fontWeight: '700' },
  quickError: { color: colors.accentRed, flexShrink: 1, fontFamily: typography.body, fontSize: 12, lineHeight: 17 },
  pressed: { backgroundColor: colors.surfaceRaised },
  cardTop: { alignItems: 'center', flexDirection: 'row', gap: 8, justifyContent: 'space-between' },
  badges: { alignItems: 'center', flexDirection: 'row', flexShrink: 1, flexWrap: 'wrap', gap: 6, justifyContent: 'flex-end' },
  reference: { color: colors.secondary, fontFamily: typography.mono, fontSize: 12, fontWeight: '500' },
  cardTitle: { color: colors.text, fontFamily: typography.body, fontSize: 15, fontWeight: '600', lineHeight: 21, marginTop: 10 },
  cardMeta: { color: colors.tertiary, fontFamily: typography.body, fontSize: 12, marginTop: 5 },
  note: { color: colors.tertiary, fontFamily: typography.body, fontSize: 11, lineHeight: 17, marginTop: 22 },
  noteStrong: { color: colors.accentTeal },
});

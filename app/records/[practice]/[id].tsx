import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { api, ApiError, type Comment, type SessionUser } from '../../../src/api';
import { CommentItem } from '../../../src/commentItem';
import { HistorySection } from '../../../src/historySection';
import { LinksSection } from '../../../src/linksSection';
import { PinButton } from '../../../src/pinButton';
import { refOf } from '../../../src/recent';
import { noteViewed } from '../../../src/recentStore';
import { useForeground } from '../../../src/useForeground';
import { labelOf, priorityTone } from '../../../src/labels';
import { loadOrganisation } from '../../../src/organisation';
import { practiceOf, rawOf, textOf, type Field, type PracticeRecord } from '../../../src/practices';
import { ChangeActions } from '../../../src/changeActions';
import { DEFAULT_CHANGE_TRANSITIONS } from '../../../src/changeUpdate';
import { ProblemActions } from '../../../src/problemActions';
import { DEFAULT_PROBLEM_TRANSITIONS } from '../../../src/problemUpdate';
import { RequalifyPanel, RequestActions } from '../../../src/requestActions';
import { RequestTasks, SatisfactionForm } from '../../../src/requestTasks';
import { canRate, canRequalify, DEFAULT_REQUEST_TRANSITIONS, isTaskOpen, type RequestTask } from '../../../src/requestUpdate';
import { canRemoveComment } from '../../../src/incidentUpdate';
import { useApiFailure } from '../../../src/sessionGuard';
import { colors, radius, typography } from '../../../src/theme';
import { formatCalendarDate, formatInstant, knownZone } from '../../../src/time';
import { Badge } from '../../../src/ui';
import { readable } from '../../../src/layout';

/** One service request, problem or change, with its comments. A request can be handled; problems and changes are read-only. */
export default function RecordScreen() {
  const router = useRouter();
  const failure = useApiFailure();
  const params = useLocalSearchParams<{ practice: string; id: string }>();
  const practice = practiceOf(params.practice);
  const id = Number(params.id);
  const [record, setRecord] = useState<PracticeRecord | null>(null);
  const [comments, setComments] = useState<Comment[]>([]);
  const [commentsError, setCommentsError] = useState('');
  const [zone, setZone] = useState<string | null>(null);
  const [me, setMe] = useState<SessionUser | null>(null);
  const [transitions, setTransitions] = useState(DEFAULT_REQUEST_TRANSITIONS);
  const [problemTransitions, setProblemTransitions] = useState(DEFAULT_PROBLEM_TRANSITIONS);
  const [changeTransitions, setChangeTransitions] = useState(DEFAULT_CHANGE_TRANSITIONS);
  const [tasks, setTasks] = useState<RequestTask[]>([]);
  const handled = practice?.key === 'requests';
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  /** Counts the loads: the links are read again with the record. */
  const [loads, setLoads] = useState(0);
  const [error, setError] = useState('');
  const mounted = useRef(true);
  useEffect(() => () => { mounted.current = false; }, []);

  const load = useCallback(async (refresh: boolean) => {
    if (!practice || !Number.isInteger(id) || id <= 0) { setError('Unknown page.'); setLoading(false); return; }
    if (refresh) setRefreshing(true);
    try {
      // The organisation's time zone first: no time is shown in another zone, even briefly.
      const [org, found] = await Promise.all([loadOrganisation(), api.record(practice, id)]);
      if (!mounted.current) return;
      setZone(org?.timeZone ?? null); setRecord(found); setError(''); setLoads((n) => n + 1);
      noteViewed(refOf(practice.commentType, found));
      // Who is asking: whose comments can be removed, and for a request what it offers; without it, the record is only read.
      api.me().then((user) => { if (mounted.current) setMe(user); }, () => {});
      if (practice.key === 'changes') {
        api.changeTransitions().then((graph) => { if (mounted.current && graph && typeof graph === 'object') setChangeTransitions(graph); }, () => {});
      }
      if (practice.key === 'problems') {
        api.problemTransitions().then((graph) => { if (mounted.current && graph && typeof graph === 'object') setProblemTransitions(graph); }, () => {});
      }
      if (handled) {
        // The tasks and the status graph of this Tafarina.
        api.requestTasks(id).then((list) => { if (mounted.current && Array.isArray(list)) setTasks(list); }, () => {});
        api.requestTransitions().then((graph) => { if (mounted.current && graph && typeof graph === 'object') setTransitions(graph); }, () => {});
      }
      try {
        const thread = await api.comments(id, practice.commentType);
        if (mounted.current) { setComments(thread.comments); setCommentsError(''); }
      } catch (e) {
        if (e instanceof ApiError && e.status === 401) throw e;
        if (mounted.current) setCommentsError(e instanceof Error ? e.message : 'Unable to load the comments.');
      }
    } catch (e) {
      const message = await failure(e);
      if (message !== null && mounted.current) setError(message);
    } finally {
      if (mounted.current) { setLoading(false); setRefreshing(false); }
    }
  }, [failure, handled, id, practice]);

  useEffect(() => { void load(false); }, [load]);
  // Back to the front after a call or another app: the record is read again.
  useForeground(() => { void load(false); });

  const back = () => (router.canGoBack() ? router.back() : router.replace('/home'));
  const done = !!record && !!practice && practice.done.includes(textOf(record, 'status'));

  /** The text a field shows, or `null` when it has nothing to show. */
  function shown(field: Field): string | null {
    if (!record) return null;
    const value = rawOf(field, record);
    if (value === null) return null;
    if (field.kind === 'yes') return 'Yes';
    if (field.kind === 'instant') return formatInstant(String(value), zone);
    if (field.kind === 'date') return formatCalendarDate(String(value));
    if (field.kind === 'label') return labelOf(String(value));
    return String(value);
  }

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl colors={[colors.accentBlue]} onRefresh={() => void load(true)} refreshing={refreshing} tintColor={colors.accentBlue} />}
      >
        <View style={styles.bar}>
          <Pressable accessibilityRole="button" hitSlop={10} onPress={back} style={styles.back}><Text style={styles.backText}>‹ {practice?.title ?? 'Incidents'}</Text></Pressable>
          {record && practice && !error ? <PinButton item={refOf(practice.commentType, record)} /> : null}
        </View>
        {loading ? <ActivityIndicator color={colors.accentBlue} style={styles.loader} /> : error || !record || !practice ? (
          <View>
            <Text accessibilityRole="alert" style={styles.message}>{error || 'Unknown page.'}</Text>
            {practice ? <Pressable accessibilityRole="button" onPress={() => { setLoading(true); void load(false); }} style={styles.action}><Text style={styles.actionText}>Try again</Text></Pressable> : null}
          </View>
        ) : (
          <View>
            <View style={styles.top}>
              <Text selectable style={styles.reference}>{textOf(record, 'reference') || `#${record.id}`}</Text>
              <View style={styles.badges}>
                {record.overdue === true || record.overrun === true ? <Badge label="Late" tone="danger" /> : null}
                {practice.badges.map((field) => {
                  const value = rawOf(field, record);
                  if (typeof value !== 'string') return null;
                  return <Badge key={field.label} label={field.kind === 'label' ? labelOf(value) : value} tone={field.keys[0] === 'priority' ? priorityTone(value) : 'neutral'} />;
                })}
              </View>
            </View>
            <Text accessibilityRole="header" selectable style={styles.title}>{textOf(record, 'title') || `Untitled ${practice.one}`}</Text>
            <View style={styles.stateRow}><Badge label={labelOf(textOf(record, 'status'), 'Unknown status')} tone={done ? 'good' : 'info'} /></View>

            {handled ? (
              <RequestActions
                // A refusal about open tasks is out of date as soon as a task moves: the panel starts afresh.
                key={tasks.filter(isTaskOpen).length}
                failure={failure} me={me} record={record} transitions={transitions}
                // An approval can create the tasks of the request's catalogue model: they are read again.
                onChanged={(saved) => { setRecord(saved); api.requestTasks(saved.id).then((list) => { if (mounted.current && Array.isArray(list)) setTasks(list); }, () => {}); }}
              />
            ) : null}
            {practice.key === 'changes' ? <ChangeActions failure={failure} me={me} onChanged={setRecord} record={record} transitions={changeTransitions} zone={zone} /> : null}
            {practice.key === 'problems' ? <ProblemActions failure={failure} me={me} onChanged={setRecord} record={record} transitions={problemTransitions} /> : null}
            {handled && canRequalify(record, me) ? <RequalifyPanel failure={failure} onRequalified={setRecord} record={record} /> : null}
            {handled && canRate(record, me) ? <SatisfactionForm failure={failure} onRated={setRecord} requestId={record.id} /> : null}
            {handled ? (
              <RequestTasks
                failure={failure} requestId={record.id} requestStatus={textOf(record, 'status')} tasks={tasks}
                onChanged={(task) => setTasks((current) => (current.some((t) => t.id === task.id) ? current.map((t) => (t.id === task.id ? task : t)) : [...current, task]))}
              />
            ) : null}

            {practice.sections.map((section) => {
              const fields = section.fields.map((field) => ({ field, text: shown(field) })).filter((entry): entry is { field: Field; text: string } => entry.text !== null);
              if (fields.length === 0) return null;
              return (
                <View key={section.title} style={styles.section}>
                  <Text accessibilityRole="header" style={styles.sectionTitle}>{section.title.toUpperCase()}</Text>
                  {fields.map(({ field, text }) => field.kind === 'block' ? (
                    <View key={field.label} style={styles.block}>
                      <Text style={styles.blockLabel}>{field.label}</Text>
                      <Text selectable style={styles.body}>{text.trim()}</Text>
                    </View>
                  ) : (
                    <View key={field.label} style={styles.field}>
                      <Text style={styles.fieldLabel}>{field.label}</Text>
                      <Text selectable style={styles.fieldValue}>{text}</Text>
                    </View>
                  ))}
                  {section.title === 'Times' && knownZone(zone) ? <Text style={styles.zone}>Times in the organisation's time zone ({zone}).</Text> : null}
                </View>
              );
            })}

            <LinksSection failure={failure} id={record.id} refreshKey={loads} type={practice.commentType} />

            <View style={styles.section}>
              <Text accessibilityRole="header" style={styles.sectionTitle}>{`COMMENTS${comments.length ? ` (${comments.length})` : ''}`}</Text>
              {commentsError ? <Text accessibilityRole="alert" style={styles.muted}>{commentsError}</Text>
                : comments.length === 0 ? <Text style={styles.muted}>No comments.</Text>
                : comments.map((comment) => (
                  <CommentItem
                    comment={comment} failure={failure} key={comment.id} removable={canRemoveComment(comment, me)} zone={zone}
                    onRemoved={(removed) => setComments((current) => current.filter((c) => c.id !== removed))}
                  />
                ))}
            </View>
            <HistorySection failure={failure} id={record.id} type={practice.commentType} zone={zone} />
            {handled ? null : <Text style={styles.note}>{practice.key === 'problems' ? 'On mobile, a manager moves a problem through its statuses; its analyses and corrective actions are handled in the web interface.' : practice.key === 'changes' ? 'On mobile, a change moves through its statuses; its advisory board approvals and schedule conflicts are handled in the web interface.' : `On mobile, ${practice.title.toLowerCase()} are read and linked; they are handled in the web interface.`}</Text>}
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.app },
  content: { padding: 20, paddingBottom: 40, ...readable() },
  bar: { alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between', marginBottom: 10 },
  back: { alignSelf: 'flex-start', justifyContent: 'center', minHeight: 36 },
  backText: { color: colors.accentBlue, fontFamily: typography.body, fontSize: 14, fontWeight: '700' },
  loader: { marginTop: 28 },
  message: { color: colors.secondary, fontFamily: typography.body, fontSize: 14, lineHeight: 21, marginTop: 16 },
  action: { alignSelf: 'flex-start', borderColor: colors.borderStrong, borderRadius: radius.control, borderWidth: 1, justifyContent: 'center', marginTop: 12, minHeight: 44, paddingHorizontal: 14 },
  actionText: { color: colors.accentBlue, fontFamily: typography.body, fontSize: 13, fontWeight: '700' },
  top: { alignItems: 'center', flexDirection: 'row', gap: 8, justifyContent: 'space-between' },
  badges: { alignItems: 'center', flexDirection: 'row', flexShrink: 1, flexWrap: 'wrap', gap: 6, justifyContent: 'flex-end' },
  reference: { color: colors.secondary, fontFamily: typography.mono, fontSize: 13, fontWeight: '500' },
  title: { color: colors.text, fontFamily: typography.display, fontSize: 21, fontWeight: '500', lineHeight: 28, marginTop: 8 },
  stateRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 12 },
  section: { backgroundColor: colors.surface, borderColor: colors.border, borderRadius: radius.card, borderWidth: 1, marginTop: 14, padding: 15 },
  sectionTitle: { color: colors.tertiary, fontFamily: typography.body, fontSize: 11, fontWeight: '700', letterSpacing: 1.1, marginBottom: 8 },
  block: { paddingVertical: 7 },
  blockLabel: { color: colors.tertiary, fontFamily: typography.body, fontSize: 13, marginBottom: 4 },
  body: { color: colors.text, fontFamily: typography.body, fontSize: 14, lineHeight: 21 },
  muted: { color: colors.tertiary, fontFamily: typography.body, fontSize: 13, lineHeight: 19 },
  field: { borderBottomColor: colors.borderSubtle, borderBottomWidth: StyleSheet.hairlineWidth, flexDirection: 'row', gap: 12, justifyContent: 'space-between', paddingVertical: 7 },
  fieldLabel: { color: colors.tertiary, fontFamily: typography.body, fontSize: 13 },
  fieldValue: { color: colors.text, flexShrink: 1, fontFamily: typography.body, fontSize: 13, textAlign: 'right' },
  zone: { color: colors.tertiary, fontFamily: typography.body, fontSize: 11, marginTop: 10 },
  note: { color: colors.tertiary, fontFamily: typography.body, fontSize: 11, lineHeight: 17, marginTop: 22 },
});

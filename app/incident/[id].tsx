import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { api, ApiError, type Comment, type Incident, type SessionUser } from '../../src/api';
import { CommentItem } from '../../src/commentItem';
import { HistorySection } from '../../src/historySection';
import { CommentForm, IncidentActions } from '../../src/incidentActions';
import { canEdit, canRemoveComment, DEFAULT_TRANSITIONS } from '../../src/incidentUpdate';
import { LinksSection } from '../../src/linksSection';
import { PinButton } from '../../src/pinButton';
import { refOf } from '../../src/recent';
import { noteViewed } from '../../src/recentStore';
import { ownerParams } from '../../src/ownerLink';
import { useForeground } from '../../src/useForeground';
import { isOpen, labelOf, priorityTone, slaTone, STATUS } from '../../src/labels';
import { loadOrganisation } from '../../src/organisation';
import { useApiFailure } from '../../src/sessionGuard';
import { colors, radius, typography } from '../../src/theme';
import { formatInstant, fromNow, knownZone } from '../../src/time';
import { Badge } from '../../src/ui';
import { readable } from '../../src/layout';

/** One incident: its state, people, times and comments, and the actions the API allows on it. */
export default function IncidentScreen() {
  const router = useRouter();
  const failure = useApiFailure();
  const params = useLocalSearchParams<{ id: string }>();
  const id = Number(params.id);
  const [incident, setIncident] = useState<Incident | null>(null);
  const [comments, setComments] = useState<Comment[]>([]);
  const [commentsError, setCommentsError] = useState('');
  const [canWriteNotes, setCanWriteNotes] = useState(false);
  const [me, setMe] = useState<SessionUser | null>(null);
  const [transitions, setTransitions] = useState(DEFAULT_TRANSITIONS);
  const [zone, setZone] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  /** Counts the loads: the links are read again with the incident. */
  const [loads, setLoads] = useState(0);
  const [error, setError] = useState('');
  const mounted = useRef(true);
  useEffect(() => () => { mounted.current = false; }, []);

  const load = useCallback(async (refresh: boolean) => {
    if (!Number.isInteger(id) || id <= 0) { setError('Unknown incident.'); setLoading(false); return; }
    if (refresh) setRefreshing(true);
    try {
      // The organisation's time zone first: no time is shown in another zone, even briefly.
      const [org, record, user] = await Promise.all([loadOrganisation(), api.incident(id), api.me()]);
      if (!mounted.current) return;
      setZone(org?.timeZone ?? null); setIncident(record); setMe(user); setError(''); setLoads((n) => n + 1);
      noteViewed(refOf('incident', record));
      // The status graph of this Tafarina; the one known to the app stays when it cannot be read.
      api.incidentTransitions().then((graph) => { if (mounted.current && graph && typeof graph === 'object') setTransitions(graph); }, () => {});
      try {
        const thread = await api.comments(id);
        if (mounted.current) { setComments(thread.comments); setCanWriteNotes(thread.canWriteNotes); setCommentsError(''); }
      } catch (e) {
        // The incident stays readable when only its comments fail.
        if (e instanceof ApiError && e.status === 401) throw e;
        if (mounted.current) setCommentsError(e instanceof Error ? e.message : 'Unable to load the comments.');
      }
    } catch (e) {
      const message = await failure(e);
      if (message !== null && mounted.current) setError(message);
    } finally {
      if (mounted.current) { setLoading(false); setRefreshing(false); }
    }
  }, [failure, id]);

  // Loaded when the screen opens, and again in place when it comes back to the front (after an edit).
  useForeground(() => { void load(false); });
  useFocusEffect(useCallback(() => { void load(false); }, [load]));

  const back = () => (router.canGoBack() ? router.back() : router.replace('/home'));
  const time = (value?: string | null) => formatInstant(value, zone);
  const open = isOpen(incident?.status);
  /** A due time, and how far it is while the incident is open. */
  const due = (value?: string | null) => (value ? `${time(value)}${open ? ` (${fromNow(value)})` : ''}` : null);

  return (
    <SafeAreaView style={styles.safe}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.flex}>
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl colors={[colors.accentBlue]} onRefresh={() => void load(true)} refreshing={refreshing} tintColor={colors.accentBlue} />}
      >
        <View style={styles.bar}>
          <Pressable accessibilityRole="button" hitSlop={10} onPress={back} style={styles.back}><Text style={styles.backText}>‹ Incidents</Text></Pressable>
          {incident && !error ? <View style={styles.barRight}><PinButton item={refOf('incident', incident)} />{canEdit(incident, me) ? <Pressable accessibilityLabel="Edit the incident" accessibilityRole="button" hitSlop={10} onPress={() => router.push({ pathname: '/incident/edit/[id]', params: { id: String(incident.id) } })} style={styles.back}><Text style={styles.backText}>Edit</Text></Pressable> : null}</View> : null}
        </View>
        {loading ? <ActivityIndicator color={colors.accentBlue} style={styles.loader} /> : error || !incident ? (
          <View>
            <Text accessibilityRole="alert" style={styles.message}>{error || 'Unknown incident.'}</Text>
            <Pressable accessibilityRole="button" onPress={() => { setLoading(true); void load(false); }} style={styles.action}><Text style={styles.actionText}>Try again</Text></Pressable>
          </View>
        ) : (
          <View>
            <View style={styles.top}>
              <Text selectable style={styles.reference}>{incident.reference || `#${incident.id}`}</Text>
              <View style={styles.badges}>
                {incident.isMajor ? <Badge label="Major" tone="danger" /> : null}
                {incident.isSecurity ? <Badge label="Security" tone="warning" /> : null}
                {incident.priority ? <Badge label={incident.priority} tone={priorityTone(incident.priority)} /> : null}
              </View>
            </View>
            <Text accessibilityRole="header" selectable style={styles.title}>{incident.title || 'Untitled incident'}</Text>
            <View style={styles.stateRow}>
              <Badge label={labelOf(incident.status, 'Unknown status')} tone={open ? 'info' : 'good'} />
              {incident.slaState ? <Badge label={labelOf(incident.slaState)} tone={slaTone(incident.slaState)} /> : null}
            </View>
            {incident.status === STATUS.onHold && incident.onHoldReason ? <Text style={styles.hold}>{labelOf(incident.onHoldReason)}</Text> : null}

            <IncidentActions failure={failure} incident={incident} me={me} onChanged={setIncident} transitions={transitions} />

            <Section title="Description">
              <Text selectable style={styles.body}>{incident.description?.trim() || 'No description.'}</Text>
            </Section>

            <Section title="Assignment">
              <Field label="Assigned to" value={incident.ownerDisplayName || incident.ownerId || 'Unassigned'} hint={incident.ownerType === 'Group' ? 'Group' : undefined} />
              {incident.ownerId ? (
                <Pressable
                  accessibilityLabel={`Incidents assigned to ${incident.ownerDisplayName || incident.ownerId}`} accessibilityRole="link" hitSlop={8}
                  onPress={() => router.dismissTo({ pathname: '/home', params: ownerParams({ id: incident.ownerId!, displayName: incident.ownerDisplayName, type: incident.ownerType }) })}
                  style={styles.ownerLink}
                >
                  <Text style={styles.backText}>Their incidents ›</Text>
                </Pressable>
              ) : null}
              <Field label="Affected user" value={incident.callerDisplayName || incident.callerId} />
              <Field label="Reported by" value={incident.createdByDisplayName || incident.createdBy} />
              <Field label="Channel" value={incident.channel ? labelOf(incident.channel) : null} />
            </Section>

            <Section title="Classification">
              <Field label="Service" value={incident.affectedService} />
              <Field label="Category" value={incident.category} />
              <Field label="Impact" value={incident.impact ? labelOf(incident.impact) : null} />
              <Field label="Urgency" value={incident.urgency ? labelOf(incident.urgency) : null} />
            </Section>

            <Section title="Times">
              <Field label="Reported" value={time(incident.createdAt)} />
              <Field label="Started" value={incident.occurredAt ? time(incident.occurredAt) : null} />
              <Field label="Response due" value={incident.firstResponseAt ? null : due(incident.responseDueAt)} />
              <Field label="First response" value={incident.firstResponseAt ? time(incident.firstResponseAt) : null} />
              <Field label="Resolution due" value={due(incident.resolutionDueAt)} />
              <Field label="Resolved" value={incident.resolvedAt ? time(incident.resolvedAt) : null} />
              <Field label="Closed" value={incident.closedAt ? time(incident.closedAt) : null} />
              <Field label="Updated" value={time(incident.updatedAt)} />
              {knownZone(zone) ? <Text style={styles.zone}>Times in the organisation's time zone ({zone}).</Text> : null}
            </Section>

            {incident.resolution?.trim() || incident.resolutionCode ? (
              <Section title="Resolution">
                <Field label="Code" value={incident.resolutionCode ? labelOf(incident.resolutionCode) : null} />
                {incident.resolution?.trim() ? <Text selectable style={styles.body}>{incident.resolution.trim()}</Text> : null}
              </Section>
            ) : null}

            {/* A status change can move the children (resolving a parent resolves them): their state is read again. */}
            <LinksSection failure={failure} id={incident.id} isMajor={incident.isMajor === true} open={open} refreshKey={`${loads}:${incident.status}`} type="incident" />

            <Section title={`Comments${comments.length ? ` (${comments.length})` : ''}`}>
              {commentsError ? <Text accessibilityRole="alert" style={styles.muted}>{commentsError}</Text>
                : comments.length === 0 ? <Text style={styles.muted}>No comments.</Text>
                : comments.map((comment) => (
                  <CommentItem
                    comment={comment} failure={failure} key={comment.id} removable={canRemoveComment(comment, me)} zone={zone}
                    onRemoved={(removed) => setComments((current) => current.filter((c) => c.id !== removed))}
                  />
                ))}
              {commentsError ? null : <CommentForm canWriteNotes={canWriteNotes} failure={failure} incidentId={incident.id} onAdded={(comment) => setComments((current) => [...current, comment])} />}
            </Section>

            <HistorySection failure={failure} id={incident.id} type="incident" zone={zone} />
          </View>
        )}
      </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={styles.section}>
      <Text accessibilityRole="header" style={styles.sectionTitle}>{title.toUpperCase()}</Text>
      {children}
    </View>
  );
}

/** A labelled value; nothing at all when the value is empty. */
function Field({ label, value, hint }: { label: string; value?: string | null; hint?: string }) {
  if (!value?.trim()) return null;
  return (
    <View style={styles.field}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <Text selectable style={styles.fieldValue}>{value}{hint ? <Text style={styles.fieldHint}> · {hint}</Text> : null}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.app },
  flex: { flex: 1 },
  content: { padding: 20, paddingBottom: 40, ...readable() },
  bar: { alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between', marginBottom: 10 },
  barRight: { alignItems: 'center', flexDirection: 'row', gap: 18 },
  ownerLink: { alignSelf: 'flex-end', justifyContent: 'center', minHeight: 32 },
  back: { justifyContent: 'center', minHeight: 36 },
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
  hold: { color: colors.accentAmber, fontFamily: typography.body, fontSize: 13, marginTop: 8 },
  section: { backgroundColor: colors.surface, borderColor: colors.border, borderRadius: radius.card, borderWidth: 1, marginTop: 14, padding: 15 },
  sectionTitle: { color: colors.tertiary, fontFamily: typography.body, fontSize: 11, fontWeight: '700', letterSpacing: 1.1, marginBottom: 8 },
  body: { color: colors.text, fontFamily: typography.body, fontSize: 14, lineHeight: 21 },
  muted: { color: colors.tertiary, fontFamily: typography.body, fontSize: 13, lineHeight: 19 },
  field: { borderBottomColor: colors.borderSubtle, borderBottomWidth: StyleSheet.hairlineWidth, flexDirection: 'row', gap: 12, justifyContent: 'space-between', paddingVertical: 7 },
  fieldLabel: { color: colors.tertiary, fontFamily: typography.body, fontSize: 13 },
  fieldValue: { color: colors.text, flexShrink: 1, fontFamily: typography.body, fontSize: 13, textAlign: 'right' },
  fieldHint: { color: colors.tertiary },
  zone: { color: colors.tertiary, fontFamily: typography.body, fontSize: 11, marginTop: 10 },
});

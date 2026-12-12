import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { api, type Comment, type Incident, type SessionUser } from './api';
import {
  actionsFor, changesFor, COMMENT_MAX, missingFor, needsEscalationReason, ON_HOLD_REASONS, RESOLUTION_CODES,
  type ActionValues, type Assignee, type IncidentAction,
} from './incidentUpdate';
import { labelOf } from './labels';
import { colors, radius, typography } from './theme';
import { Chip } from './ui';

type Failure = (e: unknown) => Promise<string | null>;

/**
 * The actions offered on an incident. One that needs a reason or a resolution opens its form here;
 * the API decides, and its refusal is shown under the form.
 */
export function IncidentActions({ incident, me, transitions, onChanged, failure }: {
  incident: Incident;
  me: SessionUser | null;
  transitions: Record<string, string[]>;
  onChanged: (incident: Incident) => void;
  failure: Failure;
}) {
  const actions = actionsFor(incident, me, transitions);
  const [active, setActive] = useState<IncidentAction | null>(null);
  const [values, setValues] = useState<ActionValues>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  /** A new entry answers the message about the missing one. */
  const enter = (next: ActionValues) => { setValues((current) => ({ ...current, ...next })); setError(''); };

  if (!me || actions.length === 0) return null;

  async function run(action: IncidentAction, input: ActionValues) {
    if (busy || !me) return;
    const missing = missingFor(action, input, incident);
    if (missing) { setError(missing); return; }
    setBusy(true); setError('');
    try {
      const saved = await api.updateIncident(incident.id, (current) => changesFor(action.key, current, me, input));
      setActive(null); setValues({});
      onChanged(saved);
    } catch (e) {
      const message = await failure(e);
      if (message !== null) setError(message);
    } finally { setBusy(false); }
  }

  function choose(action: IncidentAction) {
    setError('');
    if (!action.input) { setActive(null); void run(action, {}); return; }
    // The resolution already written (a reopened incident) is proposed again.
    setValues(action.input === 'resolution' ? { resolution: incident.resolution ?? '', resolutionCode: incident.resolutionCode ?? undefined } : {});
    setActive(action);
  }

  return (
    <View style={styles.section}>
      <Text accessibilityRole="header" style={styles.sectionTitle}>ACTIONS</Text>
      <View style={styles.row}>
        {actions.map((action) => (
          <Pressable
            accessibilityRole="button" accessibilityState={{ disabled: busy, selected: active?.key === action.key }} disabled={busy} key={action.key}
            onPress={() => choose(action)}
            style={({ pressed }) => [styles.button, action.primary && styles.primary, active?.key === action.key && styles.selected, (busy || pressed) && styles.dim]}
          >
            <Text style={[styles.buttonText, action.primary && styles.primaryText]}>{action.label}</Text>
          </Pressable>
        ))}
        {busy && !active ? <ActivityIndicator color={colors.accentBlue} /> : null}
      </View>

      {active ? (
        <View style={styles.form}>
          {active.input === 'assignee' ? (
            <>
              <AssigneeSearch failure={failure} onChoose={(assignee) => enter({ assignee })} selected={values.assignee} />
              {needsEscalationReason(incident, values.assignee) ? (
                <>
                  <Text style={styles.label}>Why does it go to this group?</Text>
                  <TextInput accessibilityLabel="Reason for the escalation" multiline onChangeText={(escalationReason) => enter({ escalationReason })} placeholder="Kept in the incident's history" placeholderTextColor={colors.tertiary} style={styles.input} value={values.escalationReason ?? ''} />
                </>
              ) : null}
            </>
          ) : null}
          {active.input === 'onHoldReason' ? (
            <>
              <Text style={styles.label}>Why is it waiting?</Text>
              <View style={styles.row}>{ON_HOLD_REASONS.map((reason) => <Chip key={reason} label={labelOf(reason)} onPress={() => enter({ onHoldReason: reason })} selected={values.onHoldReason === reason} />)}</View>
            </>
          ) : null}
          {active.input === 'resolution' ? (
            <>
              <Text style={styles.label}>Resolution</Text>
              <TextInput accessibilityLabel="Resolution" multiline onChangeText={(resolution) => enter({ resolution })} placeholder="What fixed it" placeholderTextColor={colors.tertiary} style={styles.input} value={values.resolution ?? ''} />
              <Text style={styles.label}>Resolution code</Text>
              <View style={styles.row}>{RESOLUTION_CODES.map((code) => <Chip key={code} label={labelOf(code)} onPress={() => enter({ resolutionCode: code })} selected={values.resolutionCode === code} />)}</View>
            </>
          ) : null}
          {active.input === 'reopenReason' ? (
            <>
              <Text style={styles.label}>Why is it reopened?</Text>
              <TextInput accessibilityLabel="Reason for reopening" multiline onChangeText={(reopenReason) => enter({ reopenReason })} placeholder="What is still wrong" placeholderTextColor={colors.tertiary} style={styles.input} value={values.reopenReason ?? ''} />
            </>
          ) : null}
          <View style={styles.row}>
            <Pressable accessibilityRole="button" disabled={busy} onPress={() => void run(active, values)} style={({ pressed }) => [styles.button, styles.primary, (busy || pressed) && styles.dim]}>
              {busy ? <ActivityIndicator color={colors.nav} /> : <Text style={[styles.buttonText, styles.primaryText]}>{active.input === 'assignee' ? 'Assign' : active.label}</Text>}
            </Pressable>
            <Pressable accessibilityRole="button" disabled={busy} onPress={() => { setActive(null); setError(''); }} style={styles.button}><Text style={styles.buttonText}>Cancel</Text></Pressable>
          </View>
        </View>
      ) : null}
      {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
    </View>
  );
}

/** Finds a person or a group in the directory of the organisation. */
function AssigneeSearch({ selected, onChoose, failure }: { selected?: Assignee; onChoose: (assignee: Assignee) => void; failure: Failure }) {
  const [text, setText] = useState('');
  const [results, setResults] = useState<Assignee[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const ready = text.trim().length >= 2;

  async function search() {
    if (busy || !ready) return;
    setBusy(true); setError('');
    try {
      setResults(await api.directory(text));
    } catch (e) {
      const message = await failure(e);
      if (message !== null) setError(message);
    } finally { setBusy(false); }
  }

  return (
    <>
      <Text style={styles.label}>Assign to</Text>
      <View style={styles.searchRow}>
        <TextInput accessibilityLabel="Name of a person or a group" autoCapitalize="none" autoCorrect={false} onChangeText={setText} onSubmitEditing={() => void search()} placeholder="Name, two letters at least" placeholderTextColor={colors.tertiary} returnKeyType="search" style={[styles.input, styles.searchInput]} value={text} />
        <Pressable accessibilityRole="button" accessibilityState={{ disabled: busy || !ready }} disabled={busy || !ready} onPress={() => void search()} style={[styles.button, (busy || !ready) && styles.dim]}>
          {busy ? <ActivityIndicator color={colors.accentBlue} /> : <Text style={styles.buttonText}>Search</Text>}
        </Pressable>
      </View>
      {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
      {results && results.length === 0 ? <Text style={styles.hint}>Nobody and no group by that name.</Text> : null}
      {results?.length ? (
        <View style={styles.row}>
          {results.slice(0, 12).map((entry) => (
            <Chip key={`${entry.type}:${entry.id}`} label={entry.type === 'Group' ? `${entry.displayName} · group` : entry.displayName} onPress={() => onChoose(entry)} selected={selected?.id === entry.id && selected.type === entry.type} />
          ))}
        </View>
      ) : null}
      {results && results.length > 12 ? <Text style={styles.hint}>{results.length - 12} more: type more of the name.</Text> : null}
    </>
  );
}

/** Adds a comment: public, or a work note when the account may write them. */
export function CommentForm({ incidentId, canWriteNotes, onAdded, failure }: {
  incidentId: number;
  canWriteNotes: boolean;
  onAdded: (comment: Comment) => void;
  failure: Failure;
}) {
  const [body, setBody] = useState('');
  const [workNote, setWorkNote] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const text = body.trim();

  async function send() {
    if (busy || !text) return;
    setBusy(true); setError('');
    try {
      const added = await api.addComment(incidentId, text, canWriteNotes && workNote);
      setBody(''); onAdded(added);
    } catch (e) {
      const message = await failure(e);
      if (message !== null) setError(message);
    } finally { setBusy(false); }
  }

  return (
    <View style={styles.form}>
      <TextInput accessibilityLabel="New comment" maxLength={COMMENT_MAX} multiline onChangeText={setBody} placeholder="Add a comment" placeholderTextColor={colors.tertiary} style={styles.input} value={body} />
      {canWriteNotes ? (
        <View style={styles.row}>
          <Chip label="Public" onPress={() => setWorkNote(false)} selected={!workNote} />
          <Chip label="Work note" onPress={() => setWorkNote(true)} selected={workNote} />
        </View>
      ) : null}
      <Text style={styles.hint}>{canWriteNotes && workNote ? 'Read by those who handle the incident, not by its requester.' : 'Read by everyone who sees the incident, its requester included.'}</Text>
      {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
      <Pressable accessibilityRole="button" accessibilityState={{ disabled: busy || !text }} disabled={busy || !text} onPress={() => void send()} style={({ pressed }) => [styles.button, styles.primary, styles.send, (busy || !text || pressed) && styles.dim]}>
        {busy ? <ActivityIndicator color={colors.nav} /> : <Text style={[styles.buttonText, styles.primaryText]}>Send</Text>}
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  section: { backgroundColor: colors.surface, borderColor: colors.border, borderRadius: radius.card, borderWidth: 1, marginTop: 14, padding: 15 },
  sectionTitle: { color: colors.tertiary, fontFamily: typography.body, fontSize: 11, fontWeight: '700', letterSpacing: 1.1, marginBottom: 8 },
  row: { alignItems: 'center', flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  button: { alignItems: 'center', borderColor: colors.borderStrong, borderRadius: radius.control, borderWidth: 1, justifyContent: 'center', minHeight: 44, minWidth: 88, paddingHorizontal: 14 },
  buttonText: { color: colors.accentBlue, fontFamily: typography.body, fontSize: 13, fontWeight: '700' },
  primary: { backgroundColor: colors.accentBlue, borderColor: colors.accentBlue },
  primaryText: { color: '#04101f' },
  selected: { borderColor: colors.focus },
  dim: { opacity: 0.6 },
  form: { borderTopColor: colors.borderSubtle, borderTopWidth: StyleSheet.hairlineWidth, gap: 8, marginTop: 12, paddingTop: 12 },
  label: { color: colors.secondary, fontFamily: typography.body, fontSize: 13, fontWeight: '600' },
  input: { backgroundColor: colors.app, borderColor: colors.borderStrong, borderRadius: radius.control, borderWidth: 1, color: colors.text, fontFamily: typography.body, fontSize: 15, minHeight: 72, paddingHorizontal: 12, paddingVertical: 10, textAlignVertical: 'top' },
  searchRow: { flexDirection: 'row', gap: 8 },
  searchInput: { flex: 1, minHeight: 44 },
  hint: { color: colors.tertiary, fontFamily: typography.body, fontSize: 11, lineHeight: 16 },
  send: { alignSelf: 'flex-start' },
  error: { backgroundColor: colors.accentRedSoft, borderColor: colors.accentRed, borderLeftWidth: 3, borderRadius: radius.control, color: colors.text, fontFamily: typography.body, fontSize: 13, lineHeight: 19, marginTop: 10, padding: 10 },
});

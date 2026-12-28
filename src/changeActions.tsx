import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { api, type SessionUser } from './api';
import { changeActionsFor, changeChangesFor, missingForChange, needsReview, OUTCOMES, type ChangeAction, type ChangeValues } from './changeUpdate';
import { labelOf } from './labels';
import type { PracticeRecord } from './practices';
import { colors, radius, typography } from './theme';
import { instantFromLocal, localInputOf } from './time';
import { Chip } from './ui';

/**
 * The actions offered on a change: assess it with its plans, authorise or reject it (managers),
 * schedule it, start its implementation, close it with its outcome. Planned times are typed in the
 * organisation's zone. The API decides, and its refusal is shown.
 */
export function ChangeActions({ record, me, transitions, zone, onChanged, failure }: {
  record: PracticeRecord;
  me: SessionUser | null;
  transitions: Record<string, string[]>;
  zone: string | null;
  onChanged: (record: PracticeRecord) => void;
  failure: (e: unknown) => Promise<string | null>;
}) {
  const actions = changeActionsFor(record, me, transitions);
  const [active, setActive] = useState<ChangeAction | null>(null);
  const [values, setValues] = useState<ChangeValues>({});
  const [start, setStart] = useState('');
  const [end, setEnd] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const enter = (next: ChangeValues) => { setValues((current) => ({ ...current, ...next })); setError(''); };
  const text = (key: string) => (typeof record[key] === 'string' ? (record[key] as string) : '');

  if (!me || actions.length === 0) return null;

  async function run(action: ChangeAction, input: ChangeValues) {
    if (busy) return;
    // Planned times typed in the organisation's zone become instants.
    const typed = action.input === 'schedule'
      ? { ...input, plannedStart: instantFromLocal(start, zone)?.toISOString() ?? null, plannedEnd: instantFromLocal(end, zone)?.toISOString() ?? null }
      : input;
    const missing = missingForChange(action, typed, record);
    if (missing) { setError(missing); return; }
    setBusy(true); setError('');
    try {
      const saved = await api.updateChange(record.id, (current) => changeChangesFor(action.key, current, typed));
      setActive(null); setValues({});
      onChanged(saved);
    } catch (e) {
      const message = await failure(e);
      if (message !== null) setError(message);
    } finally { setBusy(false); }
  }

  function choose(action: ChangeAction) {
    setError('');
    if (!action.input) { setActive(null); void run(action, {}); return; }
    // What the change already says is proposed again.
    setValues(action.input === 'plans' ? { implementationPlan: text('implementationPlan'), backoutPlan: text('backoutPlan') } : action.input === 'outcome' ? { pirNotes: text('pirNotes') } : {});
    if (action.input === 'schedule') { setStart(localInputOf(text('plannedStart'), zone)); setEnd(localInputOf(text('plannedEnd'), zone)); }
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
          {active.input === 'plans' ? (
            <>
              <Text style={styles.label}>Implementation plan</Text>
              <TextInput accessibilityLabel="Implementation plan" multiline onChangeText={(implementationPlan) => enter({ implementationPlan })} placeholder="The steps, in order" placeholderTextColor={colors.tertiary} style={styles.input} value={values.implementationPlan ?? ''} />
              <Text style={styles.label}>Back-out plan</Text>
              <TextInput accessibilityLabel="Back-out plan" multiline onChangeText={(backoutPlan) => enter({ backoutPlan })} placeholder="How to go back if it fails" placeholderTextColor={colors.tertiary} style={styles.input} value={values.backoutPlan ?? ''} />
              <Text style={styles.hint}>Tafarina assesses a change once a configuration item is linked to it: its impact analysis starts there.</Text>
            </>
          ) : null}
          {active.input === 'rejectionReason' ? (
            <>
              <Text style={styles.label}>Why is it rejected?</Text>
              <TextInput accessibilityLabel="Reason for rejection" multiline onChangeText={(rejectionReason) => enter({ rejectionReason })} placeholder="Told to the requester" placeholderTextColor={colors.tertiary} style={styles.input} value={values.rejectionReason ?? ''} />
            </>
          ) : null}
          {active.input === 'schedule' ? (
            <>
              <Text style={styles.label}>Planned start</Text>
              <TextInput accessibilityLabel="Planned start" autoCapitalize="none" onChangeText={(value) => { setStart(value); setError(''); }} placeholder="2026-12-20 22:00" placeholderTextColor={colors.tertiary} style={styles.line} value={start} />
              <Text style={styles.label}>Planned end</Text>
              <TextInput accessibilityLabel="Planned end" autoCapitalize="none" onChangeText={(value) => { setEnd(value); setError(''); }} placeholder="2026-12-20 23:30" placeholderTextColor={colors.tertiary} style={styles.line} value={end} />
              <Text style={styles.hint}>{zone ? `Times in the organisation's time zone (${zone}). ` : ''}Tafarina refuses a slot in a freeze window, unless the change is an emergency.</Text>
            </>
          ) : null}
          {active.input === 'outcome' ? (
            <>
              <Text style={styles.label}>Outcome</Text>
              <View style={styles.row}>{OUTCOMES.map((outcome) => <Chip key={outcome} label={labelOf(outcome)} onPress={() => enter({ outcome })} selected={values.outcome === outcome} />)}</View>
              {needsReview(record, values.outcome) ? (
                <>
                  <Text style={styles.label}>Post-implementation review</Text>
                  <TextInput accessibilityLabel="Post-implementation review" multiline onChangeText={(pirNotes) => enter({ pirNotes })} placeholder="What happened, causes, lessons" placeholderTextColor={colors.tertiary} style={styles.input} value={values.pirNotes ?? ''} />
                </>
              ) : null}
              {text('actualEnd') ? null : <Text style={styles.hint}>The end of the implementation is dated now.</Text>}
            </>
          ) : null}
          <View style={styles.row}>
            <Pressable accessibilityRole="button" disabled={busy} onPress={() => void run(active, values)} style={({ pressed }) => [styles.button, styles.primary, (busy || pressed) && styles.dim]}>
              {busy ? <ActivityIndicator color={colors.onAccent} /> : <Text style={[styles.buttonText, styles.primaryText]}>{active.label}</Text>}
            </Pressable>
            <Pressable accessibilityRole="button" disabled={busy} onPress={() => { setActive(null); setError(''); }} style={styles.button}><Text style={styles.buttonText}>Cancel</Text></Pressable>
          </View>
        </View>
      ) : null}
      {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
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
  primaryText: { color: colors.onAccent },
  selected: { borderColor: colors.focus },
  dim: { opacity: 0.6 },
  form: { borderTopColor: colors.borderSubtle, borderTopWidth: StyleSheet.hairlineWidth, gap: 8, marginTop: 12, paddingTop: 12 },
  label: { color: colors.secondary, fontFamily: typography.body, fontSize: 13, fontWeight: '600' },
  input: { backgroundColor: colors.app, borderColor: colors.borderStrong, borderRadius: radius.control, borderWidth: 1, color: colors.text, fontFamily: typography.body, fontSize: 15, minHeight: 72, paddingHorizontal: 12, paddingVertical: 10, textAlignVertical: 'top' },
  line: { backgroundColor: colors.app, borderColor: colors.borderStrong, borderRadius: radius.control, borderWidth: 1, color: colors.text, fontFamily: typography.mono, fontSize: 15, minHeight: 44, paddingHorizontal: 12 },
  hint: { color: colors.tertiary, fontFamily: typography.body, fontSize: 12, lineHeight: 17 },
  error: { backgroundColor: colors.accentRedSoft, borderColor: colors.accentRed, borderLeftWidth: 3, borderRadius: radius.control, color: colors.text, fontFamily: typography.body, fontSize: 13, lineHeight: 19, marginTop: 10, padding: 10 },
});

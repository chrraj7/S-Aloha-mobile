import { v } from './edition';
import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { api, type SessionUser } from './api';
import { labelOf } from './labels';
import type { PracticeRecord } from './practices';
import { closureCodesFrom, missingForProblem, problemActionsFor, problemChangesFor, type ProblemAction, type ProblemValues } from './problemUpdate';
import { colors, radius, typography } from './theme';
import { Chip } from './ui';

/**
 * The actions offered on a problem to a manager: take it, start the analysis, record the known
 * error and its workaround, resolve with the root cause, close with its code, reopen with a reason.
 * An action that needs an entry opens its form here; the API decides, and its refusal is shown.
 */
export function ProblemActions({ record, me, transitions, onChanged, failure }: {
  record: PracticeRecord;
  me: SessionUser | null;
  transitions: Record<string, string[]>;
  onChanged: (record: PracticeRecord) => void;
  failure: (e: unknown) => Promise<string | null>;
}) {
  const actions = problemActionsFor(record, me, transitions);
  const [active, setActive] = useState<ProblemAction | null>(null);
  const [values, setValues] = useState<ProblemValues>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const status = typeof record.status === 'string' ? record.status : '';
  const enter = (next: ProblemValues) => { setValues((current) => ({ ...current, ...next })); setError(''); };

  if (!me || actions.length === 0) return null;

  async function run(action: ProblemAction, input: ProblemValues) {
    if (busy || !me) return;
    const missing = missingForProblem(action, input);
    if (missing) { setError(missing); return; }
    setBusy(true); setError('');
    try {
      const saved = await api.updateProblem(record.id, () => problemChangesFor(action.key, me, input));
      setActive(null); setValues({});
      onChanged(saved);
    } catch (e) {
      const message = await failure(e);
      if (message !== null) setError(message);
    } finally { setBusy(false); }
  }

  function choose(action: ProblemAction) {
    setError('');
    if (!action.input) { setActive(null); void run(action, {}); return; }
    // What the problem already says is proposed again: its workaround, its root cause.
    const text = (key: string) => (typeof record[key] === 'string' ? (record[key] as string) : '');
    setValues(action.input === 'workaround' ? { workaround: text('knownErrorWorkaround') } : action.input === 'rootCause' ? { rootCause: text('rootCause') } : {});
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
          {active.input === 'workaround' ? (
            <>
              <Text style={styles.label}>Workaround</Text>
              <TextInput accessibilityLabel="Workaround of the known error" multiline onChangeText={(workaround) => enter({ workaround })} placeholder="How users keep working until the fix" placeholderTextColor={colors.tertiary} style={styles.input} value={values.workaround ?? ''} />
            </>
          ) : null}
          {active.input === 'rootCause' ? (
            <>
              <Text style={styles.label}>Validated root cause</Text>
              <TextInput accessibilityLabel="Root cause" multiline onChangeText={(rootCause) => enter({ rootCause })} placeholder="What caused the incidents" placeholderTextColor={colors.tertiary} style={styles.input} value={values.rootCause ?? ''} />
              <Text style={styles.hint}>Tafarina resolves a problem once its corrective actions are done or cancelled; a known error needs at least one done.</Text>
            </>
          ) : null}
          {active.input === 'closureCode' ? (
            <>
              <Text style={styles.label}>Closure code</Text>
              <View style={styles.row}>{closureCodesFrom(status).map((code) => <Chip key={code} label={labelOf(code)} onPress={() => enter({ closureCode: code })} selected={values.closureCode === code} />)}</View>
              {values.closureCode === v('Doublon') ? <Text style={styles.hint}>A duplicate is linked to the problem kept, in its links, before it is closed.</Text> : null}
            </>
          ) : null}
          {active.input === 'reopenReason' ? (
            <>
              <Text style={styles.label}>Why is it reopened?</Text>
              <TextInput accessibilityLabel="Reason for reopening" multiline onChangeText={(reopenReason) => enter({ reopenReason })} placeholder="What came back" placeholderTextColor={colors.tertiary} style={styles.input} value={values.reopenReason ?? ''} />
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
  hint: { color: colors.tertiary, fontFamily: typography.body, fontSize: 12, lineHeight: 17 },
  error: { backgroundColor: colors.accentRedSoft, borderColor: colors.accentRed, borderLeftWidth: 3, borderRadius: radius.control, color: colors.text, fontFamily: typography.body, fontSize: 13, lineHeight: 19, marginTop: 10, padding: 10 },
});

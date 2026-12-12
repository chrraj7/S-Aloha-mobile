import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { api, type SessionUser } from './api';
import type { PracticeRecord } from './practices';
import { missingForRequest, requestActionsFor, requestChangesFor, type RequestAction, type RequestValues } from './requestUpdate';
import { colors, radius, typography } from './theme';

/**
 * The actions offered on a service request. One that needs a reason, or that cannot be undone,
 * opens a panel here first; the API decides, and its refusal is shown under the panel.
 */
export function RequestActions({ record, me, transitions, onChanged, failure }: {
  record: PracticeRecord;
  me: SessionUser | null;
  transitions: Record<string, string[]>;
  onChanged: (record: PracticeRecord) => void;
  failure: (e: unknown) => Promise<string | null>;
}) {
  const actions = requestActionsFor(record, me, transitions);
  const [active, setActive] = useState<RequestAction | null>(null);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  if (!me || actions.length === 0) return null;

  async function run(action: RequestAction, values: RequestValues) {
    if (busy || !me) return;
    const missing = missingForRequest(action, values);
    if (missing) { setError(missing); return; }
    setBusy(true); setError('');
    try {
      const saved = await api.updateRequest(record.id, () => requestChangesFor(action.key, me, values));
      setActive(null); setReason('');
      onChanged(saved);
    } catch (e) {
      const message = await failure(e);
      if (message !== null) setError(message);
    } finally { setBusy(false); }
  }

  function choose(action: RequestAction) {
    setError(''); setReason('');
    if (action.input || action.confirm) setActive(action);
    else { setActive(null); void run(action, {}); }
  }

  const valuesOf = (action: RequestAction): RequestValues => (action.input ? { [action.input]: reason } : {});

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
          {active.confirm ? <Text style={styles.label}>{active.confirm}</Text> : null}
          {active.input ? (
            <>
              <Text style={styles.label}>{active.input === 'rejectionReason' ? 'Why is it rejected?' : 'What does not match the request?'}</Text>
              <TextInput
                accessibilityLabel={active.input === 'rejectionReason' ? 'Reason for the rejection' : 'Reason for contesting'} multiline
                onChangeText={(value) => { setReason(value); setError(''); }}
                placeholder={active.input === 'rejectionReason' ? 'The requester is told' : 'The owner of the request is told'} placeholderTextColor={colors.tertiary}
                style={styles.input} value={reason}
              />
            </>
          ) : null}
          <View style={styles.row}>
            <Pressable accessibilityRole="button" disabled={busy} onPress={() => void run(active, valuesOf(active))} style={({ pressed }) => [styles.button, styles.primary, (busy || pressed) && styles.dim]}>
              {busy ? <ActivityIndicator color={colors.nav} /> : <Text style={[styles.buttonText, styles.primaryText]}>{active.label}</Text>}
            </Pressable>
            <Pressable accessibilityRole="button" disabled={busy} onPress={() => { setActive(null); setError(''); }} style={styles.button}><Text style={styles.buttonText}>{active.confirm ? 'Keep it' : 'Back'}</Text></Pressable>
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
  primaryText: { color: '#04101f' },
  selected: { borderColor: colors.focus },
  dim: { opacity: 0.6 },
  form: { borderTopColor: colors.borderSubtle, borderTopWidth: StyleSheet.hairlineWidth, gap: 8, marginTop: 12, paddingTop: 12 },
  label: { color: colors.secondary, fontFamily: typography.body, fontSize: 13, fontWeight: '600' },
  input: { backgroundColor: colors.app, borderColor: colors.borderStrong, borderRadius: radius.control, borderWidth: 1, color: colors.text, fontFamily: typography.body, fontSize: 15, minHeight: 72, paddingHorizontal: 12, paddingVertical: 10, textAlignVertical: 'top' },
  error: { backgroundColor: colors.accentRedSoft, borderColor: colors.accentRed, borderLeftWidth: 3, borderRadius: radius.control, color: colors.text, fontFamily: typography.body, fontSize: 13, lineHeight: 19, marginTop: 10, padding: 10 },
});

import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { api } from './api';
import { actionLabel, fieldLabel, originOf, shortened, valueKind, visibleEntries, type HistoryEntry } from './history';
import { labelOf } from './labels';
import { colors, radius, typography } from './theme';
import { formatInstant } from './time';

/**
 * The history of a record, read on request (it is one more call, and few readers want it): who did
 * what and when, newest first, 20 lines at a time.
 */
export function HistorySection({ type, id, zone, failure }: { type: string; id: number; zone: string | null; failure: (e: unknown) => Promise<string | null> }) {
  const [entries, setEntries] = useState<HistoryEntry[] | null>(null);
  const [shown, setShown] = useState(20);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function load() {
    if (busy) return;
    setBusy(true); setError('');
    try {
      setEntries(visibleEntries(await api.history(type, id)));
    } catch (e) {
      const message = await failure(e);
      if (message !== null) setError(message);
    } finally { setBusy(false); }
  }

  const value = (text: string | null | undefined): string => {
    const kind = valueKind(text);
    if (kind === 'empty') return 'nothing';
    if (kind === 'instant') return formatInstant(text, zone);
    if (kind === 'yes') return 'yes';
    if (kind === 'no') return 'no';
    return shortened(labelOf(text));
  };

  return (
    <View style={styles.section}>
      <Text accessibilityRole="header" style={styles.sectionTitle}>{`HISTORY${entries ? ` (${entries.length})` : ''}`}</Text>
      {entries === null ? (
        <Pressable accessibilityRole="button" disabled={busy} onPress={() => void load()} style={styles.button}>
          {busy ? <ActivityIndicator color={colors.accentBlue} /> : <Text style={styles.buttonText}>Show the history</Text>}
        </Pressable>
      ) : entries.length === 0 ? <Text style={styles.muted}>Nothing recorded.</Text> : entries.slice(0, shown).map((entry) => {
        const origin = originOf(entry);
        const changed = entry.field && (valueKind(entry.oldValue) !== 'empty' || valueKind(entry.newValue) !== 'empty');
        return (
          <View key={entry.id} style={styles.entry}>
            <Text style={styles.what}>
              {entry.field ? `${fieldLabel(entry.field)}: ` : ''}
              {changed ? <>{value(entry.oldValue)} <Text style={styles.arrow}>→</Text> {value(entry.newValue)}</> : actionLabel(entry.action)}
            </Text>
            {entry.reason?.trim() ? <Text style={styles.reason}>{shortened(entry.reason)}</Text> : null}
            <Text style={styles.muted}>{formatInstant(entry.at, zone)} · {entry.authorDisplayName || entry.author}{origin ? ` · via ${origin}` : ''}</Text>
          </View>
        );
      })}
      {entries && entries.length > shown ? <Pressable accessibilityRole="button" onPress={() => setShown(shown + 20)} style={styles.button}><Text style={styles.buttonText}>Show older lines</Text></Pressable> : null}
      {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  section: { backgroundColor: colors.surface, borderColor: colors.border, borderRadius: radius.card, borderWidth: 1, gap: 8, marginTop: 14, padding: 15 },
  sectionTitle: { color: colors.tertiary, fontFamily: typography.body, fontSize: 11, fontWeight: '700', letterSpacing: 1.1 },
  button: { alignItems: 'center', alignSelf: 'flex-start', borderColor: colors.borderStrong, borderRadius: radius.control, borderWidth: 1, justifyContent: 'center', minHeight: 44, minWidth: 140, paddingHorizontal: 14 },
  buttonText: { color: colors.accentBlue, fontFamily: typography.body, fontSize: 13, fontWeight: '700' },
  entry: { borderTopColor: colors.borderSubtle, borderTopWidth: StyleSheet.hairlineWidth, gap: 3, paddingTop: 9 },
  what: { color: colors.text, fontFamily: typography.body, fontSize: 14, lineHeight: 20 },
  arrow: { color: colors.tertiary },
  reason: { color: colors.secondary, fontFamily: typography.body, fontSize: 13, fontStyle: 'italic', lineHeight: 19 },
  muted: { color: colors.tertiary, fontFamily: typography.body, fontSize: 12, lineHeight: 17 },
  error: { backgroundColor: colors.accentRedSoft, borderColor: colors.accentRed, borderLeftWidth: 3, borderRadius: radius.control, color: colors.text, fontFamily: typography.body, fontSize: 13, lineHeight: 19, padding: 10 },
});

import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { api } from './api';
import type { Assignee } from './incidentUpdate';
import { colors, radius, typography } from './theme';
import { Chip } from './ui';

/**
 * Finds a person or a group in the directory of the organisation (`GET /api/directory/search`, two
 * characters at least). `peopleOnly` leaves the groups out, for a field that names a person.
 */
export function DirectorySearch({ label, selected, onChoose, failure, peopleOnly = false }: {
  label: string;
  selected?: Assignee | null;
  onChoose: (entry: Assignee) => void;
  failure: (e: unknown) => Promise<string | null>;
  peopleOnly?: boolean;
}) {
  const [text, setText] = useState('');
  const [results, setResults] = useState<Assignee[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const ready = text.trim().length >= 2;

  async function search() {
    if (busy || !ready) return;
    setBusy(true); setError('');
    try {
      const found = await api.directory(text);
      setResults(peopleOnly ? found.filter((entry) => entry.type !== 'Group') : found);
    } catch (e) {
      const message = await failure(e);
      if (message !== null) setError(message);
    } finally { setBusy(false); }
  }

  return (
    <>
      <Text style={styles.label}>{label}</Text>
      <View style={styles.searchRow}>
        <TextInput accessibilityLabel={peopleOnly ? `${label}: name of a person` : `${label}: name of a person or a group`} autoCapitalize="none" autoCorrect={false} onChangeText={setText} onSubmitEditing={() => void search()} placeholder="Name, two letters at least" placeholderTextColor={colors.tertiary} returnKeyType="search" style={styles.input} value={text} />
        <Pressable accessibilityLabel={`Search the directory: ${label}`} accessibilityRole="button" accessibilityState={{ disabled: busy || !ready }} disabled={busy || !ready} onPress={() => void search()} style={[styles.button, (busy || !ready) && styles.dim]}>
          {busy ? <ActivityIndicator color={colors.accentBlue} /> : <Text style={styles.buttonText}>Search</Text>}
        </Pressable>
      </View>
      {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
      {results && results.length === 0 ? <Text style={styles.hint}>{peopleOnly ? 'Nobody by that name.' : 'Nobody and no group by that name.'}</Text> : null}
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

const styles = StyleSheet.create({
  label: { color: colors.secondary, fontFamily: typography.body, fontSize: 13, fontWeight: '600' },
  searchRow: { flexDirection: 'row', gap: 8 },
  input: { backgroundColor: colors.app, borderColor: colors.borderStrong, borderRadius: radius.control, borderWidth: 1, color: colors.text, flex: 1, fontFamily: typography.body, fontSize: 15, minHeight: 44, paddingHorizontal: 12, paddingVertical: 10 },
  button: { alignItems: 'center', borderColor: colors.borderStrong, borderRadius: radius.control, borderWidth: 1, justifyContent: 'center', minHeight: 44, minWidth: 88, paddingHorizontal: 14 },
  buttonText: { color: colors.accentBlue, fontFamily: typography.body, fontSize: 13, fontWeight: '700' },
  dim: { opacity: 0.6 },
  row: { alignItems: 'center', flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  hint: { color: colors.tertiary, fontFamily: typography.body, fontSize: 11, lineHeight: 16 },
  error: { backgroundColor: colors.accentRedSoft, borderColor: colors.accentRed, borderLeftWidth: 3, borderRadius: radius.control, color: colors.text, fontFamily: typography.body, fontSize: 13, lineHeight: 19, padding: 10 },
});

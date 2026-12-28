import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { api, BUILT_API_URL, currentServer, switchServer } from './api';
import { resetOrganisation } from './organisation';
import { loadServers, saveServers } from './serverStore';
import { isClearText, remember, serverOf } from './servers';
import { colors, radius, typography } from './theme';
import { Chip } from './ui';

/**
 * The server, on the sign-in screen: shown, and changed to another Tafarina (typed, or one used
 * before). The new address is tried first: a Tafarina API must answer there, or nothing changes.
 * The choice is kept on the device, in the secure store.
 */
export function ServerChooser({ onChanged }: { onChanged: () => void }) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState(currentServer());
  const [known, setKnown] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const typed = serverOf(text);

  useEffect(() => { void loadServers().then((config) => setKnown(config.known)); }, []);
  const choices = [...new Set([...known, BUILT_API_URL])];

  async function use() {
    if (busy) return;
    if (!typed) { setError('Write the address of Tafarina, as https://tafarina.example.org.'); return; }
    setBusy(true); setError('');
    const previous = currentServer();
    switchServer(typed);
    try {
      // A Tafarina API must answer there (an older one without the organisation route answers too).
      await api.organisation();
      const next = remember(known, typed);
      setKnown(next);
      await saveServers({ current: typed, known: next }).catch(() => { /* kept for this launch only */ });
      resetOrganisation();
      setOpen(false);
      onChanged();
    } catch (e) {
      switchServer(previous);
      setError(`Not changed: ${e instanceof Error ? e.message : 'the server did not answer.'}`);
    } finally { setBusy(false); }
  }

  if (!open) {
    return (
      <View style={styles.row}>
        <Text numberOfLines={1} style={styles.server}>Server: {currentServer()}</Text>
        <Pressable accessibilityLabel="Change the server" accessibilityRole="button" hitSlop={10} onPress={() => { setText(currentServer()); setError(''); setOpen(true); }}>
          <Text style={styles.link}>Change</Text>
        </Pressable>
      </View>
    );
  }
  return (
    <View style={styles.panel}>
      <Text style={styles.label}>Tafarina server</Text>
      <TextInput accessibilityLabel="Address of the Tafarina server" autoCapitalize="none" autoCorrect={false} keyboardType="url" onChangeText={(value) => { setText(value); setError(''); }} onSubmitEditing={() => void use()} placeholder="https://tafarina.example.org" placeholderTextColor={colors.tertiary} style={styles.input} value={text} />
      {choices.length > 1 ? <View style={styles.chips}>{choices.map((s) => <Chip key={s} label={s.replace(/^https?:\/\//, '')} onPress={() => { setText(s); setError(''); }} selected={typed === s} />)}</View> : null}
      {typed && isClearText(typed) ? <Text style={styles.warning}>This address is not encrypted (http): your password would cross the network in clear text.</Text> : null}
      {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
      <View style={styles.row}>
        <Pressable accessibilityRole="button" disabled={busy} onPress={() => void use()} style={({ pressed }) => [styles.button, styles.primary, (busy || pressed) && styles.dim]}>
          {busy ? <ActivityIndicator color={colors.onAccent} /> : <Text style={[styles.buttonText, styles.primaryText]}>Use this server</Text>}
        </Pressable>
        <Pressable accessibilityRole="button" disabled={busy} onPress={() => { setOpen(false); setError(''); }} style={styles.button}><Text style={styles.buttonText}>Cancel</Text></Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { alignItems: 'center', flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  server: { color: colors.tertiary, flexShrink: 1, fontFamily: typography.mono, fontSize: 12 },
  link: { color: colors.accentBlue, fontFamily: typography.body, fontSize: 13, fontWeight: '700' },
  panel: { gap: 8 },
  label: { color: colors.secondary, fontFamily: typography.body, fontSize: 13, fontWeight: '600' },
  input: { backgroundColor: colors.surface, borderColor: colors.borderStrong, borderRadius: radius.control, borderWidth: 1, color: colors.text, fontFamily: typography.mono, fontSize: 14, minHeight: 44, paddingHorizontal: 12 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  warning: { color: colors.accentAmber, fontFamily: typography.body, fontSize: 12, lineHeight: 17 },
  error: { backgroundColor: colors.accentRedSoft, borderColor: colors.accentRed, borderLeftWidth: 3, borderRadius: radius.control, color: colors.text, fontFamily: typography.body, fontSize: 13, lineHeight: 19, padding: 10 },
  button: { alignItems: 'center', borderColor: colors.borderStrong, borderRadius: radius.control, borderWidth: 1, justifyContent: 'center', minHeight: 44, minWidth: 96, paddingHorizontal: 14 },
  buttonText: { color: colors.accentBlue, fontFamily: typography.body, fontSize: 13, fontWeight: '700' },
  primary: { backgroundColor: colors.accentBlue, borderColor: colors.accentBlue },
  primaryText: { color: colors.onAccent },
  dim: { opacity: 0.6 },
});

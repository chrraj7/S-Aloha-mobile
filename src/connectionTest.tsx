import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { api, currentServer } from './api';
import { diagnose, type Check } from './diagnostics';
import { getToken } from './session';
import { colors, radius, typography } from './theme';

/**
 * "Test the connection": whether the server answers as an S-Aloha API and how fast, then whether the
 * stored session is valid. Shows the address and the results, nothing sensitive (no token).
 */
export function ConnectionTest() {
  const [checks, setChecks] = useState<Check[] | null>(null);
  const [busy, setBusy] = useState(false);

  async function run() {
    if (busy) return;
    setBusy(true);
    try {
      const token = await getToken().catch(() => null);
      setChecks(await diagnose({ organisation: () => api.organisation(), me: token ? () => api.me() : null }));
    } finally { setBusy(false); }
  }

  return (
    <View style={styles.box}>
      <Text style={styles.address}>Server: {currentServer()}</Text>
      {checks ? checks.map((check) => (
        <View accessibilityLabel={`${check.label}: ${check.ok ? 'working' : 'not working'}. ${check.detail}`} key={check.key} style={styles.check}>
          <Text style={[styles.mark, { color: check.ok ? colors.accentTeal : colors.accentRed }]}>{check.ok ? '✓' : '✕'}</Text>
          <View style={styles.flex}>
            <Text style={styles.label}>{check.label}</Text>
            <Text style={styles.detail}>{check.detail}</Text>
          </View>
        </View>
      )) : null}
      <Pressable accessibilityRole="button" disabled={busy} onPress={() => void run()} style={({ pressed }) => [styles.button, (busy || pressed) && styles.dim]}>
        {busy ? <ActivityIndicator color={colors.accentBlue} /> : <Text style={styles.buttonText}>{checks ? 'Test again' : 'Test the connection'}</Text>}
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { gap: 8 },
  address: { color: colors.tertiary, fontFamily: typography.mono, fontSize: 12 },
  check: { alignItems: 'flex-start', flexDirection: 'row', gap: 10 },
  mark: { fontFamily: typography.body, fontSize: 16, fontWeight: '700', width: 18 },
  flex: { flex: 1 },
  label: { color: colors.text, fontFamily: typography.body, fontSize: 13, fontWeight: '600' },
  detail: { color: colors.secondary, fontFamily: typography.body, fontSize: 13, lineHeight: 19 },
  button: { alignItems: 'center', alignSelf: 'flex-start', borderColor: colors.borderStrong, borderRadius: radius.control, borderWidth: 1, justifyContent: 'center', minHeight: 44, minWidth: 160, paddingHorizontal: 14 },
  buttonText: { color: colors.accentBlue, fontFamily: typography.body, fontSize: 13, fontWeight: '700' },
  dim: { opacity: 0.6 },
});

import { useEffect, useState } from 'react';
import { ActivityIndicator, Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Constants from 'expo-constants';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { api, currentServer, type Organisation, type Perimeter, type SessionUser } from '../src/api';
import { roleLabel } from '../src/labels';
import { ConnectionTest } from '../src/connectionTest';
import { loadOrganisation, SOURCE_URL } from '../src/organisation';
import { clearToken, getToken } from '../src/session';
import { expiryOf } from '../src/sessionExpiry';
import { formatInstant } from '../src/time';
import { useApiFailure } from '../src/sessionGuard';
import { colors, keepThemePreference, radius, themeName, themePreference, typography } from '../src/theme';
import type { ThemePreference } from '../src/palette';
import { Chip } from '../src/ui';
import { knownZone } from '../src/time';
import { readable } from '../src/layout';

/** Who is signed in, on which server, with which version of the app; and the way out. */
export default function AccountScreen() {
  const router = useRouter();
  const failure = useApiFailure();
  const [me, setMe] = useState<SessionUser | null>(null);
  const [org, setOrg] = useState<Organisation | null>(null);
  const [expiry, setExpiry] = useState<Date | null>(null);
  /** `null` while unknown; a list that cannot be read leaves the section out. */
  const [perimeters, setPerimeters] = useState<Perimeter[] | null>(null);
  const [error, setError] = useState('');
  const [leaving, setLeaving] = useState(false);
  /** The appearance chosen on this screen; it applies at the next launch. */
  const [appearance, setAppearance] = useState<ThemePreference>(themePreference);
  function chooseAppearance(preference: ThemePreference) {
    setAppearance(preference);
    keepThemePreference(preference).catch(() => { /* not kept: the current appearance stays */ });
  }

  useEffect(() => {
    let alive = true;
    void loadOrganisation().then((found) => { if (alive) setOrg(found); });
    getToken().then((token) => { if (alive) setExpiry(expiryOf(token)); }, () => {});
    api.perimeters().then((list) => { if (alive) setPerimeters(Array.isArray(list) ? list : []); }, () => { if (alive) setPerimeters([]); });
    api.me().then((user) => { if (alive) setMe(user); }, async (e) => {
      const message = await failure(e);
      if (alive && message !== null) setError(message);
    });
    return () => { alive = false; };
  }, [failure]);

  async function logout() {
    if (leaving) return;
    setLeaving(true);
    try { await api.logout(); } catch { /* An expired session, or no network: the local session is still cleared. */ }
    await clearToken().catch(() => {});
    router.replace('/login');
  }

  const back = () => (router.canGoBack() ? router.back() : router.replace('/home'));
  const version = Constants.expoConfig?.version ?? '';

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.content}>
        <Pressable accessibilityRole="button" hitSlop={10} onPress={back} style={styles.back}><Text style={styles.backText}>‹ Incidents</Text></Pressable>
        <Text accessibilityRole="header" style={styles.title}>Account</Text>

        <View style={styles.section}>
          <Text accessibilityRole="header" style={styles.sectionTitle}>YOU</Text>
          {me ? (
            <>
              <Field label="Name" value={me.displayName || me.username} />
              <Field label="Account" value={me.username} />
              <Field label="Role" value={roleLabel(me.role)} />
              <Field label="Session ends" value={expiry ? formatInstant(expiry.toISOString(), org?.timeZone ?? null) : null} />
              <Text style={styles.hint}>The role of your Active Directory groups. On each record, Tafarina applies your role on its perimeter.</Text>
            </>
          ) : error ? <Text accessibilityRole="alert" style={styles.message}>{error}</Text> : <ActivityIndicator color={colors.accentBlue} style={styles.loader} />}
        </View>

        {perimeters?.length ? (
          <View style={styles.section}>
            <Text accessibilityRole="header" style={styles.sectionTitle}>{`PERIMETERS (${perimeters.length})`}</Text>
            {perimeters.map((perimeter) => <Field key={perimeter.id} label={perimeter.name} value={roleLabel(perimeter.role) || '—'} />)}
            <Text style={styles.hint}>Your role on each perimeter you see: there, a manager approves requests, closes incidents and declares major ones.</Text>
          </View>
        ) : null}

        <View style={styles.section}>
          <Text accessibilityRole="header" style={styles.sectionTitle}>SERVER</Text>
          <Field label="Organisation" value={org?.name?.trim() || org?.shortName?.trim() || null} />
          <Field label="Address" value={currentServer()} />
          <Field label="Time zone" value={knownZone(org?.timeZone) ? org.timeZone : null} />
          <Text style={styles.hint}>To use another server, sign out and change it on the sign-in screen. Times are shown in the organisation's time zone.</Text>
        </View>

        <View style={styles.section}>
          <Text accessibilityRole="header" style={styles.sectionTitle}>CONNECTION</Text>
          <ConnectionTest />
        </View>

        <View style={styles.section}>
          <Text accessibilityRole="header" style={styles.sectionTitle}>APPEARANCE</Text>
          <View style={styles.chips}>
            {(['system', 'light', 'dark'] as const).map((p) => <Chip key={p} label={p === 'system' ? 'As the system' : p === 'light' ? 'Light' : 'Dark'} onPress={() => chooseAppearance(p)} selected={appearance === p} />)}
          </View>
          <Text style={styles.hint}>{appearance === themePreference
            ? `Now ${themeName}${themePreference === 'system' ? ', as the system was when the app started' : ''}.`
            : 'Applies the next time the app starts.'}</Text>
        </View>

        <View style={styles.section}>
          <Text accessibilityRole="header" style={styles.sectionTitle}>APP</Text>
          <Field label="Version" value={version || null} />
          <Field label="Licence" value="AGPL-3.0-or-later" />
          <Text accessibilityRole="link" onPress={() => void Linking.openURL(SOURCE_URL)} style={styles.link}>Source code</Text>
        </View>

        <Pressable accessibilityRole="button" disabled={leaving} onPress={() => void logout()} style={({ pressed }) => [styles.logout, (leaving || pressed) && styles.dim]}>
          {leaving ? <ActivityIndicator color={colors.accentBlue} /> : <Text style={styles.logoutText}>Sign out</Text>}
        </Pressable>
        <Text style={styles.hint}>Signing out removes the session from this device. Tafarina does not revoke it on the server: it stays valid until it expires, 8 hours after sign-in by default.</Text>
      </ScrollView>
    </SafeAreaView>
  );
}

function Field({ label, value }: { label: string; value?: string | null }) {
  if (!value?.trim()) return null;
  return (
    <View style={styles.field}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <Text selectable style={styles.fieldValue}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 8 },
  safe: { flex: 1, backgroundColor: colors.app },
  content: { padding: 20, paddingBottom: 40, ...readable() },
  back: { alignSelf: 'flex-start', justifyContent: 'center', marginBottom: 10, minHeight: 36 },
  backText: { color: colors.accentBlue, fontFamily: typography.body, fontSize: 14, fontWeight: '700' },
  title: { color: colors.text, fontFamily: typography.display, fontSize: 21, fontWeight: '500', lineHeight: 28 },
  section: { backgroundColor: colors.surface, borderColor: colors.border, borderRadius: radius.card, borderWidth: 1, marginTop: 14, padding: 15 },
  sectionTitle: { color: colors.tertiary, fontFamily: typography.body, fontSize: 11, fontWeight: '700', letterSpacing: 1.1, marginBottom: 8 },
  loader: { alignSelf: 'flex-start' },
  message: { color: colors.secondary, fontFamily: typography.body, fontSize: 14, lineHeight: 21 },
  field: { borderBottomColor: colors.borderSubtle, borderBottomWidth: StyleSheet.hairlineWidth, flexDirection: 'row', gap: 12, justifyContent: 'space-between', paddingVertical: 7 },
  fieldLabel: { color: colors.tertiary, fontFamily: typography.body, fontSize: 13 },
  fieldValue: { color: colors.text, flexShrink: 1, fontFamily: typography.body, fontSize: 13, textAlign: 'right' },
  hint: { color: colors.tertiary, fontFamily: typography.body, fontSize: 11, lineHeight: 16, marginTop: 10 },
  link: { color: colors.accentTeal, fontFamily: typography.body, fontSize: 13, fontWeight: '600', marginTop: 10 },
  logout: { alignItems: 'center', borderColor: colors.borderStrong, borderRadius: radius.control, borderWidth: 1, justifyContent: 'center', marginTop: 20, minHeight: 44 },
  logoutText: { color: colors.accentBlue, fontFamily: typography.body, fontSize: 13, fontWeight: '700' },
  dim: { opacity: 0.6 },
});

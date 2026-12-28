import { useEffect, useState } from 'react';
import { ActivityIndicator, Image, KeyboardAvoidingView, Linking, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { api, type Organisation } from '../src/api';
import { BrandMark } from '../src/brandMark';
import { ConnectionTest } from '../src/connectionTest';
import { ServerChooser } from '../src/serverChooser';
import { colors, radius, typography } from '../src/theme';
import { saveToken } from '../src/session';
import { loadOrganisation, logoOf, SOURCE_URL, supportActionsOf } from '../src/organisation';
import { FORM_MAX_WIDTH, readable } from '../src/layout';

export default function LoginScreen() {
  const router = useRouter();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  /** The connection test, opened from below the form. */
  const [testing, setTesting] = useState(false);
  const [busy, setBusy] = useState(false);
  const [org, setOrg] = useState<Organisation | null>(null);

  useEffect(() => { void loadOrganisation().then(setOrg); }, []);

  // Without any setting, the screen is exactly the Tafarina one (ORG-02).
  const logo = logoOf(org);
  const orgName = org?.name?.trim() ?? '';
  const message = org?.loginMessage?.trim() ?? '';
  const support = supportActionsOf(org);
  // The logo keeps its proportions: 46 px high, as wide as its shape asks, at most 160 px.
  const [ratio, setRatio] = useState(1);
  useEffect(() => { if (logo) Image.getSize(logo, (w, h) => { if (h) setRatio(w / h); }, () => {}); }, [logo]);

  async function submit() {
    // The keyboard's "go" key reaches here too: same condition as the button.
    if (busy || !username.trim() || !password) return;
    setError(''); setBusy(true);
    try {
      const result = await api.login(username.trim(), password);
      await saveToken(result.token);
      router.replace('/home');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to connect.');
    } finally { setBusy(false); }
  }

  return (
    <SafeAreaView style={styles.safe}>
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        {/* Scrolls when the screen is short, the keyboard is open or the organisation adds a message and contacts. */}
        <ScrollView contentContainerStyle={styles.page} keyboardShouldPersistTaps="handled">
        {logo || orgName ? (
          // Co-branding: the organisation first, Tafarina still named (ORG-04); dark logo, else the light one (ORG-05).
          <View style={styles.header}>
            {logo ? <Image accessibilityLabel={orgName ? `${orgName} logo` : 'Organisation logo'} resizeMode="contain" source={{ uri: logo }} style={[styles.logo, { width: Math.min(46 * ratio, 160) }]} /> : <BrandMark size={46} />}
            <View style={styles.headerText}>{orgName ? <Text style={styles.brand}>{orgName}</Text> : null}<Text style={styles.brandSub}>with Tafarina</Text></View>
          </View>
        ) : (
          <View style={styles.header}>
            <BrandMark size={46} />
            <View><Text style={styles.brand}>Tafarina</Text><Text style={styles.brandSub}>ITIL Platform</Text></View>
          </View>
        )}
        <View style={styles.intro}>
          <Text style={styles.kicker}>ITIL PLATFORM FOR IT</Text>
          <Text style={styles.title}>Manage IT service, from incidents to improvement.</Text>
          <View style={styles.motto}><Text style={styles.mottoMg}>« Service alohan’ny zavatra rehetra »</Text><Text style={styles.mottoEn}>Service comes before everything else.</Text></View>
        </View>
        <View style={styles.card}>
          <Text style={styles.formTitle}>Sign in</Text>
          <Text style={styles.formSubtitle}>With your Active Directory account.</Text>
          {message ? <Text style={styles.message}>{message}</Text> : null /* sign-in message, plain text (ORG-06) */}
          <Text style={styles.label}>Username</Text>
          <TextInput autoCapitalize="none" autoCorrect={false} onChangeText={setUsername} placeholder="first.last" placeholderTextColor={colors.tertiary} style={styles.input} value={username} returnKeyType="next" />
          <Text style={styles.label}>Password</Text>
          <TextInput onChangeText={setPassword} placeholder="Password" placeholderTextColor={colors.tertiary} secureTextEntry style={styles.input} value={password} onSubmitEditing={submit} returnKeyType="go" />
          {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
          <Pressable accessibilityRole="button" disabled={busy || !username.trim() || !password} onPress={submit} style={({ pressed }) => [styles.button, (busy || !username.trim() || !password) && styles.disabled, pressed && styles.pressed]}>
            {busy ? <ActivityIndicator color={colors.onAccent} /> : <Text style={styles.buttonText}>Sign in</Text>}
          </Pressable>
          <Text accessibilityRole="link" onPress={() => void Linking.openURL(SOURCE_URL)} style={styles.source}>Source code · AGPLv3</Text>
        </View>
        {support.length ? (
          <View style={styles.support}>
            <Text style={styles.supportTitle}>Need help?</Text>
            {support.map((a) => <Text accessibilityRole="link" key={a.url} onPress={() => void Linking.openURL(a.url)} style={styles.supportLink}>{a.label}</Text>)}
          </View>
        ) : null}
        <View style={styles.diagnostics}>
          {/* A new server: its identity is read again; the connection test starts afresh. */}
          <ServerChooser onChanged={() => { setTesting(false); void loadOrganisation().then(setOrg); }} />
          {testing ? <ConnectionTest /> : <Text accessibilityRole="button" onPress={() => setTesting(true)} style={styles.supportLink}>Cannot sign in? Test the connection</Text>}
        </View>
        <Text style={styles.footer}>Your credentials are verified by your organization’s directory.</Text>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  diagnostics: { gap: 14, marginTop: 18 },
  safe: { flex: 1, backgroundColor: colors.app },
  flex: { flex: 1 },
  page: { flexGrow: 1, justifyContent: 'center', paddingHorizontal: 24, paddingVertical: 28, ...readable(FORM_MAX_WIDTH) },
  header: { alignItems: 'center', flexDirection: 'row', gap: 12, marginBottom: 34 },
  logo: { height: 46 },
  headerText: { flexShrink: 1 },
  brand: { color: colors.text, fontFamily: typography.display, fontSize: 22, fontWeight: '600', letterSpacing: 0.2 },
  brandSub: { color: colors.tertiary, fontFamily: typography.body, fontSize: 12, marginTop: 3 },
  intro: { marginBottom: 24 },
  kicker: { color: colors.accentTeal, fontFamily: typography.body, fontSize: 11, fontWeight: '700', letterSpacing: 1.4, marginBottom: 10 },
  title: { color: colors.text, fontFamily: typography.display, fontSize: 27, fontWeight: '500', lineHeight: 35, letterSpacing: -0.5 },
  motto: { borderLeftColor: colors.accentTeal, borderLeftWidth: 2, marginTop: 18, paddingLeft: 12 },
  mottoMg: { color: colors.text, fontFamily: typography.body, fontSize: 14, fontStyle: 'italic' },
  mottoEn: { color: colors.secondary, fontFamily: typography.body, fontSize: 12, marginTop: 3 },
  card: { backgroundColor: colors.surface, borderColor: colors.border, borderRadius: radius.panel, borderWidth: 1, padding: 22 },
  formTitle: { color: colors.text, fontFamily: typography.display, fontSize: 20, fontWeight: '500' },
  formSubtitle: { color: colors.secondary, fontFamily: typography.body, fontSize: 13, marginBottom: 18, marginTop: 5 },
  label: { color: colors.secondary, fontFamily: typography.body, fontSize: 13, fontWeight: '600', marginBottom: 6, marginTop: 12 },
  input: { backgroundColor: colors.app, borderColor: colors.borderStrong, borderRadius: radius.control, borderWidth: 1, color: colors.text, fontFamily: typography.body, fontSize: 15, paddingHorizontal: 12, paddingVertical: 11 },
  button: { alignItems: 'center', backgroundColor: colors.accentBlue, borderColor: colors.accentBlue, borderRadius: radius.control, borderWidth: 1, justifyContent: 'center', marginTop: 20, minHeight: 44 },
  buttonText: { color: colors.onAccent, fontFamily: typography.body, fontSize: 14, fontWeight: '700' },
  disabled: { opacity: 0.5 }, pressed: { opacity: 0.8 },
  error: { backgroundColor: colors.accentRedSoft, borderColor: colors.accentRed, borderLeftWidth: 3, borderRadius: radius.control, color: colors.text, fontFamily: typography.body, fontSize: 13, marginTop: 12, padding: 10 },
  message: { borderLeftColor: colors.accentBlue, borderLeftWidth: 2, color: colors.text, fontFamily: typography.body, fontSize: 13, lineHeight: 19, marginBottom: 6, paddingLeft: 10 },
  support: { alignItems: 'center', gap: 6, marginTop: 18 },
  supportTitle: { color: colors.secondary, fontFamily: typography.body, fontSize: 12, fontWeight: '600' },
  supportLink: { color: colors.accentBlue, fontFamily: typography.body, fontSize: 13, fontWeight: '600' },
  source: { color: colors.tertiary, fontFamily: typography.body, fontSize: 12, marginTop: 18, textAlign: 'center' },
  footer: { color: colors.tertiary, fontFamily: typography.body, fontSize: 12, lineHeight: 18, marginTop: 20, textAlign: 'center' },
});

import { useEffect, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { api, type Perimeter } from '../../src/api';
import { DirectorySearch } from '../../src/directorySearch';
import { catalogHint, EMPTY_REQUEST, missingForNewRequest, type CatalogItem, type NewRequest } from '../../src/requestUpdate';
import { useApiFailure } from '../../src/sessionGuard';
import { colors, radius, typography } from '../../src/theme';
import { Chip } from '../../src/ui';
import { readable } from '../../src/layout';

/** Submits a service request: a model of the catalogue, or a need that the catalogue does not list. The API does the rest. */
export default function NewRequestScreen() {
  const router = useRouter();
  const failure = useApiFailure();
  const [form, setForm] = useState<NewRequest>(EMPTY_REQUEST);
  const [catalog, setCatalog] = useState<CatalogItem[] | null>(null);
  const [perimeters, setPerimeters] = useState<Perimeter[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  // A catalogue that cannot be read leaves the free request, which the API accepts on its own.
  useEffect(() => {
    let alive = true;
    api.requestCatalog().then((list) => { if (alive) setCatalog(list); }, () => { if (alive) setCatalog([]); });
    api.perimeters().then((list) => { if (alive) setPerimeters(list); }, () => {});
    return () => { alive = false; };
  }, []);

  const set = (changes: Partial<NewRequest>) => { setForm((current) => ({ ...current, ...changes })); setError(''); };
  const back = () => (router.canGoBack() ? router.back() : router.replace('/home'));
  const item = catalog?.find((entry) => entry.id === form.catalogItemId) ?? null;

  async function submit() {
    if (busy) return;
    const missing = missingForNewRequest(form, perimeters.length);
    if (missing) { setError(missing); return; }
    setBusy(true); setError('');
    try {
      const created = await api.createRequest(form, item);
      // The new request takes the place of the form: "back" returns to the register.
      router.replace({ pathname: '/records/[practice]/[id]', params: { practice: 'requests', id: String(created.id) } });
    } catch (e) {
      const message = await failure(e);
      if (message !== null) setError(message);
    } finally { setBusy(false); }
  }

  return (
    <SafeAreaView style={styles.safe}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.flex}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <Pressable accessibilityRole="button" hitSlop={10} onPress={back} style={styles.back}><Text style={styles.backText}>‹ Service requests</Text></Pressable>
          <Text accessibilityRole="header" style={styles.title}>New service request</Text>

          <Text style={styles.label}>What do you need?</Text>
          {catalog === null ? <ActivityIndicator color={colors.accentBlue} style={styles.loader} /> : (
            <View style={styles.row}>
              {catalog.map((entry) => <Chip key={entry.id} label={entry.name} onPress={() => set({ catalogItemId: form.catalogItemId === entry.id ? null : entry.id })} selected={form.catalogItemId === entry.id} />)}
              {catalog.length ? <Chip label="Something else" onPress={() => set({ catalogItemId: null })} selected={form.catalogItemId === null} /> : null}
            </View>
          )}
          {item ? (
            <View style={styles.model}>
              {item.description?.trim() ? <Text style={styles.body}>{item.description.trim()}</Text> : null}
              <Text style={styles.hint}>{catalogHint(item)}</Text>
            </View>
          ) : null}

          {item ? null : (
            <>
              <Text style={styles.label}>Requested item</Text>
              <TextInput accessibilityLabel="Requested item" maxLength={200} onChangeText={(requestedItem) => set({ requestedItem })} placeholder="A laptop, an access, a licence" placeholderTextColor={colors.tertiary} style={styles.input} value={form.requestedItem} />
            </>
          )}

          <Text style={styles.label}>Title{item ? ' (optional)' : ''}</Text>
          <TextInput accessibilityLabel="Title" maxLength={200} onChangeText={(title) => set({ title })} placeholder={item ? item.name : 'The request in a few words'} placeholderTextColor={colors.tertiary} style={styles.input} value={form.title} />

          <Text style={styles.label}>Details</Text>
          <TextInput accessibilityLabel="Details" multiline onChangeText={(description) => set({ description })} placeholder="For what use, by when, anything that helps to fulfil it" placeholderTextColor={colors.tertiary} style={[styles.input, styles.area]} value={form.description} />

          {perimeters.length > 1 ? (
            <>
              <Text style={styles.label}>Perimeter</Text>
              <View style={styles.row}>{perimeters.map((p) => <Chip key={p.id} label={p.name} onPress={() => set({ perimeterId: p.id })} selected={form.perimeterId === p.id} />)}</View>
            </>
          ) : null}

          <View style={styles.person}>
            <DirectorySearch failure={failure} label="Requested for" onChoose={(entry) => set({ requestedFor: entry.id, requestedForDisplayName: entry.displayName })} peopleOnly selected={form.requestedFor ? { id: form.requestedFor, displayName: form.requestedForDisplayName ?? form.requestedFor, type: 'User' } : null} />
            {form.requestedFor ? (
              <View style={styles.row}>
                <Text style={styles.chosen}>{form.requestedForDisplayName || form.requestedFor}</Text>
                <Pressable accessibilityLabel="The request is for me" accessibilityRole="button" hitSlop={8} onPress={() => set({ requestedFor: null, requestedForDisplayName: null })}><Text style={styles.backText}>For me</Text></Pressable>
              </View>
            ) : null}
          </View>

          <Text style={styles.hint}>{form.requestedFor
            ? `The request is for ${form.requestedForDisplayName || form.requestedFor}. A manager approves it unless its model says otherwise; you and they are told when it is approved, rejected or fulfilled.`
            : 'The request is for you, unless you choose someone above. A manager approves it unless its model says otherwise; you are told at each step.'}</Text>
          {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
          <View style={[styles.row, styles.buttons]}>
            <Pressable accessibilityRole="button" disabled={busy} onPress={() => void submit()} style={({ pressed }) => [styles.button, styles.primary, (busy || pressed) && styles.dim]}>
              {busy ? <ActivityIndicator color={colors.onAccent} /> : <Text style={[styles.buttonText, styles.primaryText]}>Submit</Text>}
            </Pressable>
            <Pressable accessibilityRole="button" disabled={busy} onPress={back} style={styles.button}><Text style={styles.buttonText}>Cancel</Text></Pressable>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.app },
  flex: { flex: 1 },
  content: { padding: 20, paddingBottom: 40, ...readable() },
  back: { alignSelf: 'flex-start', justifyContent: 'center', marginBottom: 10, minHeight: 36 },
  backText: { color: colors.accentBlue, fontFamily: typography.body, fontSize: 14, fontWeight: '700' },
  title: { color: colors.text, fontFamily: typography.display, fontSize: 21, fontWeight: '500', lineHeight: 28 },
  label: { color: colors.secondary, fontFamily: typography.body, fontSize: 13, fontWeight: '600', marginBottom: 8, marginTop: 18 },
  loader: { alignSelf: 'flex-start' },
  model: { borderLeftColor: colors.accentBlue, borderLeftWidth: 2, gap: 4, marginTop: 12, paddingLeft: 10 },
  body: { color: colors.text, fontFamily: typography.body, fontSize: 14, lineHeight: 21 },
  hint: { color: colors.tertiary, fontFamily: typography.body, fontSize: 12, lineHeight: 17, marginTop: 2 },
  input: { backgroundColor: colors.surface, borderColor: colors.borderStrong, borderRadius: radius.control, borderWidth: 1, color: colors.text, fontFamily: typography.body, fontSize: 15, minHeight: 44, paddingHorizontal: 12, paddingVertical: 10 },
  area: { marginBottom: 14, minHeight: 96, textAlignVertical: 'top' },
  row: { alignItems: 'center', flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  person: { gap: 8, marginBottom: 14 },
  chosen: { color: colors.text, fontFamily: typography.body, fontSize: 14, fontWeight: '600' },
  buttons: { marginTop: 22 },
  button: { alignItems: 'center', borderColor: colors.borderStrong, borderRadius: radius.control, borderWidth: 1, justifyContent: 'center', minHeight: 44, minWidth: 96, paddingHorizontal: 14 },
  buttonText: { color: colors.accentBlue, fontFamily: typography.body, fontSize: 13, fontWeight: '700' },
  primary: { backgroundColor: colors.accentBlue, borderColor: colors.accentBlue },
  primaryText: { color: colors.onAccent },
  dim: { opacity: 0.6 },
  error: { backgroundColor: colors.accentRedSoft, borderColor: colors.accentRed, borderLeftWidth: 3, borderRadius: radius.control, color: colors.text, fontFamily: typography.body, fontSize: 13, lineHeight: 19, marginTop: 18, padding: 10 },
});

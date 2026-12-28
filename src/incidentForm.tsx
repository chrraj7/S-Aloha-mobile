import { useEffect, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { api, type Perimeter } from './api';
import { DirectorySearch } from './directorySearch';
import { CHANNELS, IMPACTS, missingForNew, URGENCIES, type NewIncident } from './incidentUpdate';
import { labelOf } from './labels';
import { useApiFailure } from './sessionGuard';
import { colors, radius, typography } from './theme';
import { Chip } from './ui';
import { readable } from './layout';

/**
 * The form of an incident, to report one or to edit one. The choices are those of this Tafarina:
 * services in service, active categories, and the account's perimeters when reporting. `onSubmit`
 * sends the form; its failure is shown under the form.
 */
export function IncidentForm({ heading, backLabel, submitLabel, initial, choosePerimeter, freeService, offerMajor = false, onSubmit }: {
  heading: string;
  backLabel: string;
  submitLabel: string;
  initial: NewIncident;
  /** Reporting only: the perimeter is asked when the account has several. */
  choosePerimeter: boolean;
  /** Editing only: the service label of the incident when it is not a catalogue service. */
  freeService?: string | null;
  /** Reporting by a manager: the incident can be declared major at once (Tafarina rule INC-13). */
  offerMajor?: boolean;
  onSubmit: (form: NewIncident) => Promise<void>;
}) {
  const router = useRouter();
  const failure = useApiFailure();
  const [form, setForm] = useState<NewIncident>(initial);
  const [perimeters, setPerimeters] = useState<Perimeter[]>([]);
  const [categories, setCategories] = useState<string[]>([]);
  const [services, setServices] = useState<{ id: number; title: string }[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  // A choice that cannot be read leaves its field out: the incident can still be sent.
  useEffect(() => {
    let alive = true;
    if (choosePerimeter) api.perimeters().then((list) => { if (alive) setPerimeters(list); }, () => {});
    api.incidentCategories().then((list) => { if (alive) setCategories(list); }, () => {});
    api.services().then((list) => { if (alive) setServices(list); }, () => {});
    return () => { alive = false; };
  }, [choosePerimeter]);

  const set = (changes: Partial<NewIncident>) => { setForm((current) => ({ ...current, ...changes })); setError(''); };
  const back = () => (router.canGoBack() ? router.back() : router.replace('/home'));
  // A category or a service that the lists no longer offer stays visible, and selected, on the incident that has it.
  const categoryChoices = form.category && !categories.includes(form.category) ? [form.category, ...categories] : categories;

  async function submit() {
    if (busy) return;
    const missing = missingForNew(form, choosePerimeter ? perimeters.length : 0);
    if (missing) { setError(missing); return; }
    setBusy(true); setError('');
    try {
      await onSubmit(form);
    } catch (e) {
      const message = await failure(e);
      if (message !== null) setError(message);
    } finally { setBusy(false); }
  }

  return (
    <SafeAreaView style={styles.safe}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.flex}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <Pressable accessibilityRole="button" hitSlop={10} onPress={back} style={styles.back}><Text style={styles.backText}>‹ {backLabel}</Text></Pressable>
          <Text accessibilityRole="header" style={styles.title}>{heading}</Text>

          <Text style={styles.label}>Title</Text>
          <TextInput accessibilityLabel="Title" maxLength={200} onChangeText={(title) => set({ title })} placeholder="What is not working" placeholderTextColor={colors.tertiary} style={styles.input} value={form.title} />

          <Text style={styles.label}>Description</Text>
          <TextInput accessibilityLabel="Description" multiline onChangeText={(description) => set({ description })} placeholder="Symptoms, who is affected, since when" placeholderTextColor={colors.tertiary} style={[styles.input, styles.area]} value={form.description} />

          <Text style={styles.label}>Impact</Text>
          <View style={styles.row}>{IMPACTS.map((v) => <Chip key={v} label={labelOf(v)} onPress={() => set({ impact: v })} selected={form.impact === v} />)}</View>

          <Text style={styles.label}>Urgency</Text>
          <View style={styles.row}>{URGENCIES.map((v) => <Chip key={v} label={labelOf(v)} onPress={() => set({ urgency: v })} selected={form.urgency === v} />)}</View>
          <Text style={styles.hint}>The priority is computed by Tafarina from the impact and the urgency.</Text>

          {services.length ? (
            <>
              <Text style={styles.label}>Service</Text>
              <View style={styles.row}>{services.map((s) => <Chip key={s.id} label={s.title} onPress={() => set({ serviceId: form.serviceId === s.id ? null : s.id })} selected={form.serviceId === s.id} />)}</View>
              {freeService?.trim() && form.serviceId === null ? <Text style={styles.hint}>Now: “{freeService.trim()}”, which is not a catalogue service. It stays unless you choose one.</Text> : null}
            </>
          ) : null}

          {categoryChoices.length ? (
            <>
              <Text style={styles.label}>Category</Text>
              <View style={styles.row}>{categoryChoices.map((c) => <Chip key={c} label={c} onPress={() => set({ category: form.category === c ? null : c })} selected={form.category === c} />)}</View>
            </>
          ) : null}

          <Text style={styles.label}>Channel</Text>
          <View style={styles.row}>{CHANNELS.map((c) => <Chip key={c} label={labelOf(c)} onPress={() => set({ channel: form.channel === c ? null : c })} selected={form.channel === c} />)}</View>

          {choosePerimeter && perimeters.length > 1 ? (
            <>
              <Text style={styles.label}>Perimeter</Text>
              <View style={styles.row}>{perimeters.map((p) => <Chip key={p.id} label={p.name} onPress={() => set({ perimeterId: p.id })} selected={form.perimeterId === p.id} />)}</View>
            </>
          ) : null}

          <View style={styles.person}>
            <DirectorySearch failure={failure} label="Affected user" onChoose={(entry) => set({ callerId: entry.id, callerDisplayName: entry.displayName })} peopleOnly selected={form.callerId ? { id: form.callerId, displayName: form.callerDisplayName ?? form.callerId, type: 'User' } : null} />
            {form.callerId ? (
              <View style={styles.row}>
                <Text style={styles.chosen}>{form.callerDisplayName || form.callerId}</Text>
                <Pressable accessibilityLabel="Remove the affected user" accessibilityRole="button" hitSlop={8} onPress={() => set({ callerId: null, callerDisplayName: null })}><Text style={styles.backText}>Remove</Text></Pressable>
              </View>
            ) : <Text style={styles.hint}>The person who has the problem, when it is not you. They are told when the incident is resolved.</Text>}
          </View>

          <Text style={styles.label}>Security</Text>
          <View style={styles.row}><Chip label="Security incident (cyber)" onPress={() => set({ isSecurity: !form.isSecurity })} selected={form.isSecurity} /></View>

          {offerMajor ? (
            <>
              <Text style={styles.label}>Major incident</Text>
              <View style={styles.row}><Chip label="Declare it major" onPress={() => set({ isMajor: !form.isMajor })} selected={form.isMajor} /></View>
              <Text style={styles.hint}>{form.isMajor
                ? 'P1 at once. Its owner will be a person, a manager of its perimeter; it is resolved only once linked to a problem.'
                : 'A major incident is a manager\'s decision; it can also be declared later, from its actions.'}</Text>
            </>
          ) : null}

          {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
          <View style={[styles.row, styles.buttons]}>
            <Pressable accessibilityRole="button" disabled={busy} onPress={() => void submit()} style={({ pressed }) => [styles.button, styles.primary, (busy || pressed) && styles.dim]}>
              {busy ? <ActivityIndicator color={colors.onAccent} /> : <Text style={[styles.buttonText, styles.primaryText]}>{submitLabel}</Text>}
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
  hint: { color: colors.tertiary, fontFamily: typography.body, fontSize: 11, lineHeight: 16, marginTop: 8 },
  input: { backgroundColor: colors.surface, borderColor: colors.borderStrong, borderRadius: radius.control, borderWidth: 1, color: colors.text, fontFamily: typography.body, fontSize: 15, minHeight: 44, paddingHorizontal: 12, paddingVertical: 10 },
  area: { minHeight: 96, textAlignVertical: 'top' },
  row: { alignItems: 'center', flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  person: { gap: 8, marginTop: 18 },
  chosen: { color: colors.text, fontFamily: typography.body, fontSize: 14, fontWeight: '600' },
  buttons: { marginTop: 22 },
  button: { alignItems: 'center', borderColor: colors.borderStrong, borderRadius: radius.control, borderWidth: 1, justifyContent: 'center', minHeight: 44, minWidth: 96, paddingHorizontal: 14 },
  buttonText: { color: colors.accentBlue, fontFamily: typography.body, fontSize: 13, fontWeight: '700' },
  primary: { backgroundColor: colors.accentBlue, borderColor: colors.accentBlue },
  primaryText: { color: colors.onAccent },
  dim: { opacity: 0.6 },
  error: { backgroundColor: colors.accentRedSoft, borderColor: colors.accentRed, borderLeftWidth: 3, borderRadius: radius.control, color: colors.text, fontFamily: typography.body, fontSize: 13, lineHeight: 19, marginTop: 18, padding: 10 },
});

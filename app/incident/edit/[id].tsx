import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { api, type Incident } from '../../../src/api';
import { IncidentForm } from '../../../src/incidentForm';
import { editChanges, formOf, isEdited } from '../../../src/incidentUpdate';
import { useApiFailure } from '../../../src/sessionGuard';
import { colors, typography } from '../../../src/theme';
import { readable } from '../../../src/layout';

/** Edits the fields of an incident. Only what the user changed is sent over the incident as it is now. */
export default function EditIncidentScreen() {
  const router = useRouter();
  const failure = useApiFailure();
  const id = Number(useLocalSearchParams<{ id: string }>().id);
  const [incident, setIncident] = useState<Incident | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let alive = true;
    api.incident(id).then((record) => { if (alive) setIncident(record); }, async (e) => {
      const message = await failure(e);
      if (alive && message !== null) setError(message);
    });
    return () => { alive = false; };
  }, [failure, id]);

  const back = () => (router.canGoBack() ? router.back() : router.replace('/home'));

  if (!incident) {
    return (
      <SafeAreaView style={styles.safe}>
        <View style={styles.content}>
          <Pressable accessibilityRole="button" hitSlop={10} onPress={back} style={styles.back}><Text style={styles.backText}>‹ Incident</Text></Pressable>
          {error ? <Text accessibilityRole="alert" style={styles.message}>{error}</Text> : <ActivityIndicator color={colors.accentBlue} style={styles.loader} />}
        </View>
      </SafeAreaView>
    );
  }

  const opened = formOf(incident);
  return (
    <IncidentForm
      backLabel={incident.reference || 'Incident'} choosePerimeter={false} freeService={incident.serviceId == null ? incident.affectedService : null}
      heading="Edit the incident" initial={opened} submitLabel="Save"
      onSubmit={async (form) => {
        // Nothing changed: nothing is sent, and the incident keeps its date of update.
        if (isEdited(form, opened)) await api.updateIncident(id, (current) => editChanges(form, opened, current));
        back();
      }}
    />
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.app },
  content: { padding: 20, ...readable() },
  back: { alignSelf: 'flex-start', justifyContent: 'center', marginBottom: 10, minHeight: 36 },
  backText: { color: colors.accentBlue, fontFamily: typography.body, fontSize: 14, fontWeight: '700' },
  loader: { marginTop: 28 },
  message: { color: colors.secondary, fontFamily: typography.body, fontSize: 14, lineHeight: 21, marginTop: 16 },
});

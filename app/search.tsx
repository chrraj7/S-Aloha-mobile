import { useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { api, ApiError } from '../src/api';
import { labelOf } from '../src/labels';
import { destinationOf, typeLabel } from '../src/links';
import { DirectorySearch } from '../src/directorySearch';
import { ownerParams } from '../src/ownerLink';
import { looksLikeReference, snippetOf, type SearchHit } from '../src/search';
import { useApiFailure } from '../src/sessionGuard';
import { colors, radius, typography } from '../src/theme';
import { Badge } from '../src/ui';
import { readable } from '../src/layout';

/**
 * Search: a reference opens its record at once; any other text searches what Tafarina keeps for
 * reuse (published articles, known errors and resolved problems, resolved incidents).
 */
export default function SearchScreen() {
  const router = useRouter();
  const failure = useApiFailure();
  const [text, setText] = useState('');
  const [hits, setHits] = useState<SearchHit[] | null>(null);
  const [searched, setSearched] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  async function run() {
    const query = text.trim();
    if (busy || query.length < 2) return;
    setBusy(true); setMessage('');
    try {
      if (looksLikeReference(query)) {
        try {
          const found = await api.resolve(query);
          const destination = destinationOf({ type: found.type, id: found.id });
          if (destination) { router.push(destination); return; }
          setMessage(`${found.reference} is a ${typeLabel(found.type).toLowerCase()}: open it in the web interface.`);
          return;
        } catch (e) {
          // Unknown, or outside the user's perimeters: the API answers 404 alike; the text is then searched.
          if (!(e instanceof ApiError && e.status === 404)) throw e;
        }
      }
      setHits(await api.search(query));
      setSearched(query);
    } catch (e) {
      const failed = await failure(e);
      if (failed !== null) setMessage(failed);
    } finally { setBusy(false); }
  }

  const back = () => (router.canGoBack() ? router.back() : router.replace('/home'));

  const header = (
    <View>
      <Pressable accessibilityRole="button" hitSlop={10} onPress={back} style={styles.back}><Text style={styles.backText}>‹ Incidents</Text></Pressable>
      <Text accessibilityRole="header" style={styles.title}>Search</Text>
      <View style={styles.searchRow}>
        <TextInput
          accessibilityLabel="A reference, or words to search" autoCapitalize="none" autoCorrect={false} autoFocus
          onChangeText={setText} onSubmitEditing={() => void run()} placeholder="INC-2026-0007, or what goes wrong"
          placeholderTextColor={colors.tertiary} returnKeyType="search" style={styles.input} value={text}
        />
        <Pressable accessibilityRole="button" accessibilityState={{ disabled: busy || text.trim().length < 2 }} disabled={busy || text.trim().length < 2} onPress={() => void run()} style={[styles.button, (busy || text.trim().length < 2) && styles.dim]}>
          {busy ? <ActivityIndicator color={colors.accentBlue} /> : <Text style={styles.buttonText}>Search</Text>}
        </Pressable>
      </View>
      <Text style={styles.hint}>A reference opens its record. Words search the published articles, the known errors and resolved problems, and the resolved incidents.</Text>
      <View style={styles.people}>
        <DirectorySearch failure={failure} label="People and teams" onChoose={(who) => router.dismissTo({ pathname: '/home', params: ownerParams(who) })} selected={null} />
        <Text style={styles.hint}>Choosing someone opens the incidents assigned to them.</Text>
      </View>
      {message ? <Text accessibilityRole="alert" style={styles.message}>{message}</Text> : null}
      {hits && !message ? <Text style={styles.count}>{hits.length ? `${hits.length} result${hits.length > 1 ? 's' : ''} for “${searched}”` : `Nothing found for “${searched}”.`}</Text> : null}
    </View>
  );

  return (
    <SafeAreaView style={styles.safe}>
      <FlatList
        contentContainerStyle={styles.content}
        data={hits ?? []}
        keyboardShouldPersistTaps="handled"
        keyExtractor={(hit) => `${hit.type}:${hit.id}`}
        ListHeaderComponent={header}
        renderItem={({ item }) => {
          const destination = destinationOf({ type: item.type, id: item.id });
          return (
            <Pressable
              accessibilityLabel={`${typeLabel(item.type)} ${item.reference}, ${item.title}`}
              accessibilityRole={destination ? 'link' : undefined}
              disabled={!destination}
              onPress={() => { if (destination) router.push(destination); }}
              style={({ pressed }) => [styles.card, pressed && styles.pressed]}
            >
              <View style={styles.cardTop}>
                <Text style={styles.reference}>{typeLabel(item.type)} · {item.reference}</Text>
                {item.status ? <Badge label={labelOf(item.status)} /> : null}
              </View>
              <Text numberOfLines={2} style={styles.cardTitle}>{item.title}</Text>
              {item.snippet ? <Text numberOfLines={3} style={styles.snippet}>{snippetOf(item.snippet)}</Text> : null}
            </Pressable>
          );
        }}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.app },
  content: { padding: 20, paddingBottom: 40, ...readable() },
  back: { alignSelf: 'flex-start', justifyContent: 'center', marginBottom: 10, minHeight: 36 },
  backText: { color: colors.accentBlue, fontFamily: typography.body, fontSize: 14, fontWeight: '700' },
  title: { color: colors.text, fontFamily: typography.display, fontSize: 21, fontWeight: '500' },
  searchRow: { flexDirection: 'row', gap: 8, marginTop: 14 },
  input: { backgroundColor: colors.surface, borderColor: colors.borderStrong, borderRadius: radius.control, borderWidth: 1, color: colors.text, flex: 1, fontFamily: typography.body, fontSize: 15, minHeight: 44, paddingHorizontal: 12 },
  button: { alignItems: 'center', borderColor: colors.borderStrong, borderRadius: radius.control, borderWidth: 1, justifyContent: 'center', minHeight: 44, paddingHorizontal: 14 },
  buttonText: { color: colors.accentBlue, fontFamily: typography.body, fontSize: 13, fontWeight: '700' },
  dim: { opacity: 0.6 },
  people: { gap: 6, marginTop: 18 },
  hint: { color: colors.tertiary, fontFamily: typography.body, fontSize: 12, lineHeight: 17, marginTop: 8 },
  message: { color: colors.secondary, fontFamily: typography.body, fontSize: 14, lineHeight: 21, marginTop: 16 },
  count: { color: colors.tertiary, fontFamily: typography.body, fontSize: 12, marginTop: 16 },
  card: { backgroundColor: colors.surface, borderColor: colors.border, borderRadius: radius.card, borderWidth: 1, marginTop: 10, padding: 14 },
  pressed: { backgroundColor: colors.surfaceRaised },
  cardTop: { alignItems: 'center', flexDirection: 'row', gap: 8, justifyContent: 'space-between' },
  reference: { color: colors.secondary, flexShrink: 1, fontFamily: typography.mono, fontSize: 12 },
  cardTitle: { color: colors.text, fontFamily: typography.body, fontSize: 15, fontWeight: '600', lineHeight: 21, marginTop: 8 },
  snippet: { color: colors.secondary, fontFamily: typography.body, fontSize: 13, lineHeight: 19, marginTop: 6 },
});

import { useCallback, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { readable } from '../src/layout';
import { destinationOf, typeLabel } from '../src/links';
import type { RecordRef } from '../src/recent';
import { pinnedRecords, recentRecords } from '../src/recentStore';
import { colors, radius, typography } from '../src/theme';

/** The records pinned by the user, then those viewed lately, on this server: each opens its screen. */
export default function RecentScreen() {
  const router = useRouter();
  const [pinned, setPinned] = useState<RecordRef[]>([]);
  const [recent, setRecent] = useState<RecordRef[]>([]);
  // Read again each time the screen comes back to the front (a record pinned or viewed meanwhile).
  useFocusEffect(useCallback(() => { setPinned(pinnedRecords()); setRecent(recentRecords()); }, []));
  const back = () => (router.canGoBack() ? router.back() : router.replace('/home'));

  const row = (item: RecordRef) => {
    const destination = destinationOf({ type: item.type, id: item.id });
    return (
      <Pressable
        accessibilityLabel={`${typeLabel(item.type)} ${item.reference}, ${item.title}`} accessibilityRole={destination ? 'link' : undefined}
        disabled={!destination} key={`${item.type}:${item.id}`} onPress={() => { if (destination) router.push(destination); }}
        style={({ pressed }) => [styles.row, pressed && styles.pressed]}
      >
        <Text style={styles.reference}>{typeLabel(item.type)} · {item.reference || `#${item.id}`}</Text>
        <Text numberOfLines={2} style={styles.title}>{item.title || 'Untitled'}{destination ? <Text style={styles.chevron}>  ›</Text> : null}</Text>
      </Pressable>
    );
  };

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.content}>
        <Pressable accessibilityRole="button" hitSlop={10} onPress={back} style={styles.back}><Text style={styles.backText}>‹ Incidents</Text></Pressable>
        <Text accessibilityRole="header" style={styles.heading}>Pinned and recent</Text>
        <View style={styles.section}>
          <Text accessibilityRole="header" style={styles.sectionTitle}>{`PINNED${pinned.length ? ` (${pinned.length})` : ''}`}</Text>
          {pinned.length ? pinned.map(row) : <Text style={styles.muted}>Nothing pinned. “☆ Pin” at the top of a record keeps it here.</Text>}
        </View>
        <View style={styles.section}>
          <Text accessibilityRole="header" style={styles.sectionTitle}>RECENTLY VIEWED</Text>
          {recent.length ? recent.map(row) : <Text style={styles.muted}>No record viewed yet on this server.</Text>}
        </View>
        <Text style={styles.note}>Kept on this device only, for this server; ten of each at most.</Text>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.app },
  content: { padding: 20, paddingBottom: 40, ...readable() },
  back: { alignSelf: 'flex-start', justifyContent: 'center', marginBottom: 10, minHeight: 36 },
  backText: { color: colors.accentBlue, fontFamily: typography.body, fontSize: 14, fontWeight: '700' },
  heading: { color: colors.text, fontFamily: typography.display, fontSize: 21, fontWeight: '500' },
  section: { backgroundColor: colors.surface, borderColor: colors.border, borderRadius: radius.card, borderWidth: 1, marginTop: 14, padding: 15 },
  sectionTitle: { color: colors.tertiary, fontFamily: typography.body, fontSize: 11, fontWeight: '700', letterSpacing: 1.1, marginBottom: 6 },
  row: { borderTopColor: colors.borderSubtle, borderTopWidth: StyleSheet.hairlineWidth, gap: 4, justifyContent: 'center', minHeight: 44, paddingVertical: 8 },
  pressed: { backgroundColor: colors.surfaceHover },
  reference: { color: colors.secondary, fontFamily: typography.mono, fontSize: 12 },
  title: { color: colors.text, fontFamily: typography.body, fontSize: 14, lineHeight: 20 },
  chevron: { color: colors.accentBlue, fontWeight: '700' },
  muted: { color: colors.tertiary, fontFamily: typography.body, fontSize: 13, lineHeight: 19 },
  note: { color: colors.tertiary, fontFamily: typography.body, fontSize: 11, lineHeight: 17, marginTop: 18 },
});

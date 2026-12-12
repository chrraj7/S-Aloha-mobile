import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { api, ApiError } from './api';
import { labelOf, priorityTone } from './labels';
import { destinationOf, groupedLinks, isFinished, typeLabel, type Family, type LinkedRecord, type Relative } from './links';
import { colors, radius, typography } from './theme';
import { Badge } from './ui';

/**
 * The records linked to a record, each opening its own screen when the app shows its type; for an
 * incident, its parent and its children first. Read with the record, and again whenever
 * `refreshKey` changes; the record stays readable when only its links fail.
 */
export function LinksSection({ type, id, refreshKey, failure }: { type: string; id: number; refreshKey: string | number; failure: (e: unknown) => Promise<string | null> }) {
  const [links, setLinks] = useState<LinkedRecord[] | null>(null);
  const [family, setFamily] = useState<Family | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let live = true;
    const fail = async (e: unknown) => {
      // An expired session leaves the screen; any other failure is said here, the rest still shows.
      const message = e instanceof ApiError && e.status === 401 ? await failure(e) : e instanceof Error && e.message ? e.message : 'Unable to load the links.';
      if (live && message !== null) setError(message);
    };
    setError('');
    api.links(type, id).then((list) => { if (live) setLinks(list); }, fail);
    if (type === 'incident') api.incidentFamily(id).then((found) => { if (live) setFamily(found); }, fail);
    return () => { live = false; };
  }, [failure, id, refreshKey, type]);

  const count = (links?.length ?? 0) + (family?.parent ? 1 : 0) + (family?.children.length ?? 0);
  const loading = links === null || (type === 'incident' && family === null);

  return (
    <View style={styles.section}>
      <Text accessibilityRole="header" style={styles.sectionTitle}>{`LINKS${count ? ` (${count})` : ''}`}</Text>
      {family?.parent ? (
        <View style={styles.group}>
          <Text style={styles.groupTitle}>Parent incident</Text>
          <RelativeRow relative={family.parent} />
          <Text style={styles.hint}>Same outage: this incident is resolved with its parent.</Text>
        </View>
      ) : null}
      {family?.children.length ? (
        <View style={styles.group}>
          <Text style={styles.groupTitle}>{`Child incidents (${family.children.length})`}</Text>
          {family.children.map((child) => <RelativeRow key={child.id} relative={child} />)}
          <Text style={styles.hint}>Same outage: resolving this incident resolves its open children.</Text>
        </View>
      ) : null}
      {groupedLinks(links ?? []).map((group) => (
        <View key={group.type} style={styles.group}>
          <Text style={styles.groupTitle}>{`${group.label}${group.links.length > 1 ? ` (${group.links.length})` : ''}`}</Text>
          {group.links.map((link) => <LinkRow key={link.linkId} link={link} />)}
        </View>
      ))}
      {loading && !error ? <ActivityIndicator color={colors.accentBlue} style={styles.loader} />
        : !loading && count === 0 && !error ? <Text style={styles.muted}>No linked records.</Text> : null}
      {error ? <Text accessibilityRole="alert" style={styles.muted}>{error}</Text> : null}
    </View>
  );
}

/** A parent or child incident: always an incident the user sees, so it opens. */
function RelativeRow({ relative }: { relative: Relative }) {
  return <Row type="incident" id={relative.id} reference={relative.reference} title={relative.title} status={relative.status} priority={relative.priority} />;
}

function LinkRow({ link }: { link: LinkedRecord }) {
  // PER-08: the link shows, not the record of a perimeter the user does not see.
  if (link.hidden) return <View style={styles.row}><Text style={styles.hidden}>A record of another perimeter</Text></View>;
  return <Row type={link.type} id={link.id} reference={link.reference} title={link.title} status={link.status} />;
}

function Row({ type, id, reference, title, status, priority }: { type: string; id: number; reference: string; title: string; status: string; priority?: string | null }) {
  const router = useRouter();
  const destination = destinationOf({ type, id });
  const content = (
    <>
      <View style={styles.rowTop}>
        <Text style={styles.reference}>{reference || `#${id}`}</Text>
        <View style={styles.badges}>
          {priority ? <Badge label={priority} tone={priorityTone(priority)} /> : null}
          {status ? <Badge label={labelOf(status)} tone={isFinished(status) ? 'good' : 'info'} /> : null}
        </View>
      </View>
      <Text numberOfLines={2} style={styles.title}>{title || 'Untitled'}{destination ? <Text style={styles.chevron}>  ›</Text> : null}</Text>
    </>
  );
  if (!destination) return <View accessibilityLabel={`${typeLabel(type)} ${reference}, ${title}`} style={styles.row}>{content}</View>;
  return (
    <Pressable
      accessibilityHint="Opens the record"
      accessibilityLabel={`${typeLabel(type)} ${reference}, ${title}${status ? `, ${labelOf(status)}` : ''}`}
      accessibilityRole="link"
      onPress={() => router.push(destination)}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
    >
      {content}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  section: { backgroundColor: colors.surface, borderColor: colors.border, borderRadius: radius.card, borderWidth: 1, gap: 6, marginTop: 14, padding: 15 },
  sectionTitle: { color: colors.tertiary, fontFamily: typography.body, fontSize: 11, fontWeight: '700', letterSpacing: 1.1 },
  group: { gap: 2, marginTop: 10 },
  groupTitle: { color: colors.secondary, fontFamily: typography.body, fontSize: 12, fontWeight: '700', marginBottom: 2 },
  row: { borderTopColor: colors.borderSubtle, borderTopWidth: StyleSheet.hairlineWidth, gap: 4, justifyContent: 'center', minHeight: 44, paddingVertical: 8 },
  pressed: { backgroundColor: colors.surfaceHover },
  rowTop: { alignItems: 'center', flexDirection: 'row', gap: 8, justifyContent: 'space-between' },
  badges: { alignItems: 'center', flexDirection: 'row', flexShrink: 1, flexWrap: 'wrap', gap: 6, justifyContent: 'flex-end' },
  reference: { color: colors.secondary, fontFamily: typography.mono, fontSize: 12, fontWeight: '500' },
  title: { color: colors.text, fontFamily: typography.body, fontSize: 14, lineHeight: 20 },
  chevron: { color: colors.accentBlue, fontWeight: '700' },
  hidden: { color: colors.tertiary, fontFamily: typography.body, fontSize: 13, fontStyle: 'italic' },
  hint: { color: colors.tertiary, fontFamily: typography.body, fontSize: 12, lineHeight: 17, marginTop: 4 },
  muted: { color: colors.tertiary, fontFamily: typography.body, fontSize: 13, lineHeight: 19 },
  loader: { alignSelf: 'flex-start', marginVertical: 4 },
});

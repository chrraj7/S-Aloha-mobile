import { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { api } from '../src/api';
import { destinationOf, typeLabel } from '../src/links';
import { eventLabel, readAll, readOne, type AppNotification, type Inbox } from '../src/notifications';
import { loadOrganisation } from '../src/organisation';
import { useApiFailure } from '../src/sessionGuard';
import { colors, radius, typography } from '../src/theme';
import { formatInstant } from '../src/time';
import { readable } from '../src/layout';

/**
 * The notifications Tafarina keeps for the user, newest first: what was assigned to them or their
 * group, what waits for their approval, what was resolved... Opening one marks it read and opens
 * its record when the app shows that type.
 */
export default function NotificationsScreen() {
  const router = useRouter();
  const failure = useApiFailure();
  const [inbox, setInbox] = useState<Inbox | null>(null);
  const [zone, setZone] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [actionError, setActionError] = useState('');
  const [busy, setBusy] = useState(false);
  const mounted = useRef(true);

  const load = useCallback(async (refresh: boolean) => {
    if (refresh) setRefreshing(true);
    try {
      const [org, found] = await Promise.all([loadOrganisation(), api.notifications()]);
      if (!mounted.current) return;
      setZone(org?.timeZone ?? null); setInbox(found); setError('');
    } catch (e) {
      const message = await failure(e);
      if (message !== null && mounted.current) setError(message);
    } finally {
      if (mounted.current) setRefreshing(false);
    }
  }, [failure]);

  // Read again each time the screen comes to the front (back from a record).
  useFocusEffect(useCallback(() => { mounted.current = true; void load(false); return () => { mounted.current = false; }; }, [load]));

  async function open(notification: AppNotification) {
    setActionError('');
    if (!notification.read && inbox) {
      setInbox(readOne(inbox, notification));
      // Read on the server too; a failure only leaves it unread there, the record still opens.
      api.readNotification(notification.id).catch(async (e) => { await failure(e); });
    }
    const destination = destinationOf({ type: notification.targetType, id: notification.targetId });
    if (destination) router.push(destination);
  }

  async function markAll() {
    if (busy || !inbox) return;
    setBusy(true); setActionError('');
    try {
      await api.readAllNotifications();
      setInbox(readAll(inbox));
    } catch (e) {
      const message = await failure(e);
      if (message !== null) setActionError(message);
    } finally { setBusy(false); }
  }

  const back = () => (router.canGoBack() ? router.back() : router.replace('/home'));

  const header = (
    <View>
      <Pressable accessibilityRole="button" hitSlop={10} onPress={back} style={styles.back}><Text style={styles.backText}>‹ Incidents</Text></Pressable>
      <View style={styles.titleRow}>
        <Text accessibilityRole="header" style={styles.title}>Notifications</Text>
        {inbox && inbox.unread > 0 ? (
          <Pressable accessibilityRole="button" disabled={busy} onPress={() => void markAll()} style={[styles.markAll, busy && styles.dim]}>
            {busy ? <ActivityIndicator color={colors.accentBlue} /> : <Text style={styles.markAllText}>Mark all as read</Text>}
          </Pressable>
        ) : null}
      </View>
      {inbox ? <Text style={styles.count}>{inbox.unread ? `${inbox.unread} unread · ` : ''}the last 30 days, at most 50</Text> : null}
      {actionError ? <Text accessibilityRole="alert" style={styles.error}>{actionError}</Text> : null}
      {inbox === null && !error ? <ActivityIndicator color={colors.accentBlue} style={styles.loader} /> : null}
      {error ? (
        <View>
          <Text accessibilityRole="alert" style={styles.message}>{error}</Text>
          <Pressable accessibilityRole="button" onPress={() => { setError(''); void load(false); }} style={styles.action}><Text style={styles.actionText}>Try again</Text></Pressable>
        </View>
      ) : inbox && inbox.items.length === 0 ? <Text style={styles.message}>No notifications.</Text> : null}
    </View>
  );

  return (
    <SafeAreaView style={styles.safe}>
      <FlatList
        contentContainerStyle={styles.content}
        data={error ? [] : inbox?.items ?? []}
        keyExtractor={(n) => String(n.id)}
        ListHeaderComponent={header}
        refreshControl={<RefreshControl colors={[colors.accentBlue]} onRefresh={() => void load(true)} refreshing={refreshing} tintColor={colors.accentBlue} />}
        renderItem={({ item }) => {
          const opens = !!destinationOf({ type: item.targetType, id: item.targetId });
          return (
            <Pressable
              accessibilityHint={opens ? 'Opens the record' : undefined}
              accessibilityLabel={`${item.read ? '' : 'Unread. '}${eventLabel(item.event)}: ${typeLabel(item.targetType)} ${item.reference}, ${item.title}`}
              accessibilityRole="button"
              onPress={() => void open(item)}
              style={({ pressed }) => [styles.card, !item.read && styles.unread, pressed && styles.pressed]}
            >
              <View style={styles.cardTop}>
                <Text style={[styles.event, !item.read && styles.eventUnread]}>{eventLabel(item.event)}</Text>
                {!item.read ? <View accessibilityElementsHidden style={styles.dot} /> : null}
              </View>
              <Text numberOfLines={2} style={styles.cardTitle}><Text style={styles.reference}>{item.reference} </Text>{item.title}</Text>
              <Text numberOfLines={1} style={styles.meta}>{formatInstant(item.createdAt, zone)}{item.actorDisplayName ? ` · ${item.actorDisplayName}` : ''}{opens ? '' : ` · ${typeLabel(item.targetType)}, in the web interface`}</Text>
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
  titleRow: { alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between' },
  title: { color: colors.text, fontFamily: typography.display, fontSize: 21, fontWeight: '500' },
  markAll: { alignItems: 'center', borderColor: colors.borderStrong, borderRadius: radius.control, borderWidth: 1, justifyContent: 'center', minHeight: 40, paddingHorizontal: 12 },
  markAllText: { color: colors.accentBlue, fontFamily: typography.body, fontSize: 12, fontWeight: '700' },
  dim: { opacity: 0.6 },
  count: { color: colors.tertiary, fontFamily: typography.body, fontSize: 12, marginTop: 8 },
  loader: { marginTop: 28 },
  message: { color: colors.secondary, fontFamily: typography.body, fontSize: 14, lineHeight: 21, marginTop: 16 },
  action: { alignSelf: 'flex-start', borderColor: colors.borderStrong, borderRadius: radius.control, borderWidth: 1, justifyContent: 'center', marginTop: 12, minHeight: 44, paddingHorizontal: 14 },
  actionText: { color: colors.accentBlue, fontFamily: typography.body, fontSize: 13, fontWeight: '700' },
  error: { backgroundColor: colors.accentRedSoft, borderColor: colors.accentRed, borderLeftWidth: 3, borderRadius: radius.control, color: colors.text, fontFamily: typography.body, fontSize: 13, lineHeight: 19, marginTop: 10, padding: 10 },
  card: { backgroundColor: colors.surface, borderColor: colors.border, borderRadius: radius.card, borderWidth: 1, marginTop: 10, padding: 14 },
  unread: { borderColor: colors.borderStrong },
  pressed: { backgroundColor: colors.surfaceRaised },
  cardTop: { alignItems: 'center', flexDirection: 'row', gap: 8, justifyContent: 'space-between' },
  event: { color: colors.secondary, fontFamily: typography.body, fontSize: 13, fontWeight: '600' },
  eventUnread: { color: colors.text, fontWeight: '700' },
  dot: { backgroundColor: colors.accentBlue, borderRadius: 4, height: 8, width: 8 },
  cardTitle: { color: colors.text, fontFamily: typography.body, fontSize: 14, lineHeight: 20, marginTop: 6 },
  reference: { color: colors.secondary, fontFamily: typography.mono, fontSize: 12 },
  meta: { color: colors.tertiary, fontFamily: typography.body, fontSize: 12, marginTop: 5 },
});

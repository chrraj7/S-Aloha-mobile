import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import { api, ApiError } from './api';
import { labelOf, priorityTone } from './labels';
import {
  destinationOf, groupedLinks, isFinished, needsProblem, parentActionOf, referenceOf, typeLabel,
  type Family, type LinkedRecord, type Relative,
} from './links';
import { snippetOf, suggestsSimilar, unlinked, type SearchHit } from './search';
import { colors, radius, typography } from './theme';
import { Badge } from './ui';

type Failure = (e: unknown) => Promise<string | null>;

/**
 * The records linked to a record, each opening its own screen when the app shows its type; for an
 * incident, its parent and its children first. Read with the record, again whenever `refreshKey`
 * changes and after each change made here; the record stays readable when only its links fail.
 * Here a record is linked by its reference or unlinked, and an open incident attached to a parent
 * or detached from it. The API decides, and its refusal is shown.
 */
export function LinksSection({ type, id, refreshKey, failure, open = false, isMajor = false }: {
  type: string;
  id: number;
  refreshKey: string | number;
  failure: Failure;
  /** For an incident: neither resolved nor closed, so its parent may still change. */
  open?: boolean;
  /** For an incident: a major one is resolved only once linked to a problem. */
  isMajor?: boolean;
}) {
  const [links, setLinks] = useState<LinkedRecord[] | null>(null);
  const [family, setFamily] = useState<Family | null>(null);
  const [error, setError] = useState('');
  /** Counts the changes made here: the section is read again after each. */
  const [changes, setChanges] = useState(0);
  const [form, setForm] = useState<'link' | 'attach' | null>(null);
  const [reference, setReference] = useState('');
  const [removing, setRemoving] = useState(false);
  /** The link, or the parent, whose removal waits for confirmation. */
  const [confirming, setConfirming] = useState<LinkedRecord | 'parent' | null>(null);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState('');
  /** Similar cases the API suggests, not linked yet; `null` until asked for. */
  const [similar, setSimilar] = useState<SearchHit[] | null>(null);
  const [finding, setFinding] = useState(false);
  const incident = type === 'incident';
  const router = useRouter();

  useEffect(() => {
    let live = true;
    const fail = async (e: unknown) => {
      // An expired session leaves the screen; any other failure is said here, the rest still shows.
      const message = e instanceof ApiError && e.status === 401 ? await failure(e) : e instanceof Error && e.message ? e.message : 'Unable to load the links.';
      if (live && message !== null) setError(message);
    };
    setError('');
    api.links(type, id).then((list) => { if (live) setLinks(list); }, fail);
    if (incident) api.incidentFamily(id).then((found) => { if (live) setFamily(found); }, fail);
    return () => { live = false; };
  }, [changes, failure, id, incident, refreshKey, type]);

  const removable = (links ?? []).filter((link) => !link.hidden);
  const parentAction = incident ? parentActionOf(open, family) : null;
  const count = (links?.length ?? 0) + (family?.parent ? 1 : 0) + (family?.children.length ?? 0);
  const loading = links === null || (incident && family === null);
  const typed = referenceOf(reference);

  async function findSimilar() {
    if (finding) return;
    setFinding(true); setActionError('');
    try {
      setSimilar(unlinked(await api.similar(type, id), links ?? []));
    } catch (e) {
      const message = await failure(e);
      if (message !== null) setActionError(message);
    } finally { setFinding(false); }
  }

  const linkSimilar = (hit: SearchHit) => act(async () => {
    await api.link(type, id, hit.reference);
    setSimilar((current) => (current ? current.filter((h) => !(h.type === hit.type && h.id === hit.id)) : current));
  });

  function close() { setForm(null); setReference(''); setConfirming(null); setActionError(''); }

  async function act(work: () => Promise<unknown>) {
    if (busy) return;
    setBusy(true); setActionError('');
    try {
      await work();
      setForm(null); setReference(''); setConfirming(null);
      setChanges((n) => n + 1);
    } catch (e) {
      const message = await failure(e);
      if (message !== null) setActionError(message);
    } finally { setBusy(false); }
  }

  const unlink = (link: LinkedRecord) => act(async () => {
    await api.unlink(link.linkId);
    if (removable.length <= 1) setRemoving(false);
  });

  return (
    <View style={styles.section}>
      <Text accessibilityRole="header" style={styles.sectionTitle}>{`LINKS${count ? ` (${count})` : ''}`}</Text>
      {incident && needsProblem(isMajor, links) ? <Text style={styles.warning}>Major incident: link it to a problem before resolving it.</Text> : null}

      {family?.parent ? (
        <View style={styles.group}>
          <Text style={styles.groupTitle}>Parent incident</Text>
          <RelativeRow relative={family.parent} />
          <Text style={styles.hint}>Same outage: this incident is resolved with its parent.</Text>
          {parentAction === 'detach' ? (
            confirming === 'parent' ? (
              <Confirm
                busy={busy} label="Detach" onCancel={() => setConfirming(null)}
                onConfirm={() => void act(() => api.setParent(id, null))}
                question={`Detach from ${family.parent.reference}? It will no longer be resolved with it.`}
              />
            ) : <SmallButton disabled={busy} label="Detach from the parent" onPress={() => { close(); setConfirming('parent'); }} />
          ) : null}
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
          {group.links.map((link) => removing && !link.hidden ? (
            <View key={link.linkId}>
              <View style={[styles.row, styles.removeRow]}>
                <View style={styles.flex}>
                  <Text style={styles.reference}>{link.reference}</Text>
                  <Text numberOfLines={2} style={styles.title}>{link.title || 'Untitled'}</Text>
                </View>
                <SmallButton accessibilityLabel={`Remove the link to ${link.reference}`} danger disabled={busy} label="Remove" onPress={() => { setActionError(''); setConfirming(link); }} />
              </View>
              {confirming !== 'parent' && confirming?.linkId === link.linkId ? (
                <Confirm busy={busy} label="Remove" onCancel={() => setConfirming(null)} onConfirm={() => void unlink(link)} question={`Remove the link to ${link.reference}? Both records stay.`} />
              ) : null}
            </View>
          ) : <LinkRow key={link.linkId} link={link} />)}
        </View>
      ))}
      {similar ? (
        <View style={styles.group}>
          <Text style={styles.groupTitle}>{`Similar cases${similar.length ? ` (${similar.length})` : ''}`}</Text>
          {similar.length === 0 ? <Text style={styles.muted}>No similar case that is not linked yet.</Text> : similar.map((hit) => {
            const destination = destinationOf({ type: hit.type, id: hit.id });
            return (
              <View key={`${hit.type}:${hit.id}`} style={[styles.row, styles.removeRow]}>
                <Pressable accessibilityLabel={`${typeLabel(hit.type)} ${hit.reference}, ${hit.title}`} accessibilityRole={destination ? 'link' : undefined} disabled={!destination} onPress={() => { if (destination) router.push(destination); }} style={styles.flex}>
                  <Text style={styles.reference}>{typeLabel(hit.type)} · {hit.reference}</Text>
                  <Text numberOfLines={2} style={styles.title}>{hit.title}</Text>
                  {hit.snippet ? <Text numberOfLines={2} style={styles.hint}>{snippetOf(hit.snippet, 140)}</Text> : null}
                </Pressable>
                <SmallButton accessibilityLabel={`Link ${hit.reference}`} disabled={busy} label="Link" onPress={() => void linkSimilar(hit)} />
              </View>
            );
          })}
        </View>
      ) : null}
      {loading && !error ? <ActivityIndicator color={colors.accentBlue} style={styles.loader} />
        : !loading && count === 0 && !error ? <Text style={styles.muted}>No linked records.</Text> : null}
      {error ? <Text accessibilityRole="alert" style={styles.muted}>{error}</Text> : null}

      {form ? (
        <View style={styles.form}>
          <Text style={styles.label}>{form === 'link' ? 'Reference of the record to link' : 'Reference of the parent incident'}</Text>
          <TextInput
            accessibilityLabel={form === 'link' ? 'Reference of the record to link' : 'Reference of the parent incident'}
            autoCapitalize="characters" autoCorrect={false} autoFocus
            onChangeText={(text) => { setReference(text); setActionError(''); }}
            onSubmitEditing={() => { if (typed) void submit(); }}
            placeholder={form === 'link' ? 'PRB-2026-0001, CHG-…, INC-…' : 'INC-2026-0001'} placeholderTextColor={colors.tertiary}
            returnKeyType="done" style={styles.input} value={reference}
          />
          <Text style={styles.hint}>{form === 'link'
            ? 'An incident, a request, a problem, a change, a configuration item, a service, an article...'
            : 'Same outage: this incident will be resolved with its parent.'}</Text>
          <View style={styles.buttons}>
            <Pressable accessibilityRole="button" accessibilityState={{ disabled: busy || !typed }} disabled={busy || !typed} onPress={() => void submit()} style={({ pressed }) => [styles.button, styles.primary, (busy || !typed || pressed) && styles.dim]}>
              {busy ? <ActivityIndicator color={colors.onAccent} /> : <Text style={[styles.buttonText, styles.primaryText]}>{form === 'link' ? 'Link' : 'Attach'}</Text>}
            </Pressable>
            <Pressable accessibilityRole="button" disabled={busy} onPress={close} style={styles.button}><Text style={styles.buttonText}>Cancel</Text></Pressable>
          </View>
        </View>
      ) : loading ? null : (
        <View style={[styles.buttons, styles.footer]}>
          {removing ? <SmallButton label="Done" onPress={() => { setRemoving(false); close(); }} /> : (
            <>
              <SmallButton label="Link a record" onPress={() => { close(); setForm('link'); }} />
              {parentAction === 'attach' ? <SmallButton label="Attach to a parent" onPress={() => { close(); setForm('attach'); }} /> : null}
              {removable.length ? <SmallButton label="Remove a link…" onPress={() => { close(); setRemoving(true); }} /> : null}
              {suggestsSimilar(type) && similar === null ? <SmallButton disabled={finding} label={finding ? 'Searching…' : 'Similar cases'} onPress={() => void findSimilar()} /> : null}
            </>
          )}
        </View>
      )}
      {actionError ? <Text accessibilityRole="alert" style={styles.error}>{actionError}</Text> : null}
    </View>
  );

  function submit() {
    return form === 'attach' ? act(() => api.setParent(id, typed)) : act(() => api.link(type, id, typed));
  }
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

function SmallButton({ label, onPress, disabled, danger, accessibilityLabel }: { label: string; onPress: () => void; disabled?: boolean; danger?: boolean; accessibilityLabel?: string }) {
  return (
    <Pressable accessibilityLabel={accessibilityLabel} accessibilityRole="button" disabled={disabled} hitSlop={4} onPress={onPress} style={({ pressed }) => [styles.small, danger && styles.smallDanger, (disabled || pressed) && styles.dim]}>
      <Text style={[styles.smallText, danger && styles.dangerText]}>{label}</Text>
    </Pressable>
  );
}

/** A question asked before a removal, with its two answers. */
function Confirm({ question, label, busy, onConfirm, onCancel }: { question: string; label: string; busy: boolean; onConfirm: () => void; onCancel: () => void }) {
  return (
    <View style={styles.confirm}>
      <Text style={styles.question}>{question}</Text>
      <View style={styles.buttons}>
        <Pressable accessibilityRole="button" disabled={busy} onPress={onConfirm} style={({ pressed }) => [styles.button, styles.danger, (busy || pressed) && styles.dim]}>
          {busy ? <ActivityIndicator color={colors.text} /> : <Text style={[styles.buttonText, styles.dangerText]}>{label}</Text>}
        </Pressable>
        <Pressable accessibilityRole="button" disabled={busy} onPress={onCancel} style={styles.button}><Text style={styles.buttonText}>Cancel</Text></Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  section: { backgroundColor: colors.surface, borderColor: colors.border, borderRadius: radius.card, borderWidth: 1, gap: 6, marginTop: 14, padding: 15 },
  sectionTitle: { color: colors.tertiary, fontFamily: typography.body, fontSize: 11, fontWeight: '700', letterSpacing: 1.1 },
  flex: { flex: 1, gap: 4 },
  group: { gap: 2, marginTop: 10 },
  groupTitle: { color: colors.secondary, fontFamily: typography.body, fontSize: 12, fontWeight: '700', marginBottom: 2 },
  row: { borderTopColor: colors.borderSubtle, borderTopWidth: StyleSheet.hairlineWidth, gap: 4, justifyContent: 'center', minHeight: 44, paddingVertical: 8 },
  removeRow: { alignItems: 'center', flexDirection: 'row', gap: 10 },
  pressed: { backgroundColor: colors.surfaceHover },
  rowTop: { alignItems: 'center', flexDirection: 'row', gap: 8, justifyContent: 'space-between' },
  badges: { alignItems: 'center', flexDirection: 'row', flexShrink: 1, flexWrap: 'wrap', gap: 6, justifyContent: 'flex-end' },
  reference: { color: colors.secondary, fontFamily: typography.mono, fontSize: 12, fontWeight: '500' },
  title: { color: colors.text, fontFamily: typography.body, fontSize: 14, lineHeight: 20 },
  chevron: { color: colors.accentBlue, fontWeight: '700' },
  hidden: { color: colors.tertiary, fontFamily: typography.body, fontSize: 13, fontStyle: 'italic' },
  hint: { color: colors.tertiary, fontFamily: typography.body, fontSize: 12, lineHeight: 17, marginTop: 4 },
  warning: { color: colors.accentAmber, fontFamily: typography.body, fontSize: 13, lineHeight: 19 },
  muted: { color: colors.tertiary, fontFamily: typography.body, fontSize: 13, lineHeight: 19 },
  loader: { alignSelf: 'flex-start', marginVertical: 4 },
  footer: { marginTop: 10 },
  buttons: { alignItems: 'center', flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  small: { alignItems: 'center', alignSelf: 'flex-start', borderColor: colors.borderStrong, borderRadius: radius.control, borderWidth: 1, justifyContent: 'center', marginTop: 4, minHeight: 40, paddingHorizontal: 12 },
  smallDanger: { borderColor: colors.accentRed },
  smallText: { color: colors.accentBlue, fontFamily: typography.body, fontSize: 13, fontWeight: '700' },
  form: { borderTopColor: colors.borderSubtle, borderTopWidth: StyleSheet.hairlineWidth, gap: 8, marginTop: 10, paddingTop: 12 },
  label: { color: colors.secondary, fontFamily: typography.body, fontSize: 13, fontWeight: '600' },
  input: { backgroundColor: colors.app, borderColor: colors.borderStrong, borderRadius: radius.control, borderWidth: 1, color: colors.text, fontFamily: typography.mono, fontSize: 15, minHeight: 44, paddingHorizontal: 12 },
  button: { alignItems: 'center', borderColor: colors.borderStrong, borderRadius: radius.control, borderWidth: 1, justifyContent: 'center', minHeight: 44, minWidth: 88, paddingHorizontal: 14 },
  buttonText: { color: colors.accentBlue, fontFamily: typography.body, fontSize: 13, fontWeight: '700' },
  primary: { backgroundColor: colors.accentBlue, borderColor: colors.accentBlue },
  primaryText: { color: colors.onAccent },
  danger: { backgroundColor: colors.accentRedSoft, borderColor: colors.accentRed },
  dangerText: { color: colors.accentRed },
  dim: { opacity: 0.6 },
  confirm: { backgroundColor: colors.surfaceRaised, borderRadius: radius.control, gap: 8, marginTop: 6, padding: 10 },
  question: { color: colors.text, fontFamily: typography.body, fontSize: 13, lineHeight: 19 },
  error: { backgroundColor: colors.accentRedSoft, borderColor: colors.accentRed, borderLeftWidth: 3, borderRadius: radius.control, color: colors.text, fontFamily: typography.body, fontSize: 13, lineHeight: 19, marginTop: 6, padding: 10 },
});

import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { api, type Comment } from './api';
import { colors, radius, typography } from './theme';
import { formatInstant } from './time';
import { Badge } from './ui';

/**
 * One comment of a record: author, work-note mark, time and text. Its author, or an admin, removes
 * it after a confirmation (`DELETE /api/comments/{id}`); the API decides, and its refusal is shown.
 */
export function CommentItem({ comment, zone, removable, onRemoved, failure }: {
  comment: Comment;
  zone: string | null;
  removable: boolean;
  onRemoved: (id: number) => void;
  failure: (e: unknown) => Promise<string | null>;
}) {
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function remove() {
    if (busy) return;
    setBusy(true); setError('');
    try {
      await api.removeComment(comment.id);
      onRemoved(comment.id);
    } catch (e) {
      const message = await failure(e);
      if (message !== null) setError(message);
      setBusy(false);
    }
  }

  return (
    <View style={styles.comment}>
      <View style={styles.top}>
        <Text style={styles.author}>{comment.authorDisplayName || comment.author}</Text>
        <View style={styles.right}>
          {comment.visibility === 'Note' ? <Badge label="Work note" tone="warning" /> : null}
          {removable && !confirming ? (
            <Pressable accessibilityLabel="Remove this comment" accessibilityRole="button" hitSlop={10} onPress={() => { setConfirming(true); setError(''); }} style={styles.remove}>
              <Text style={styles.removeText}>Remove</Text>
            </Pressable>
          ) : null}
        </View>
      </View>
      <Text style={styles.time}>{formatInstant(comment.createdAt, zone)}</Text>
      <Text selectable style={styles.body}>{comment.body}</Text>
      {confirming ? (
        <View style={styles.confirm}>
          <Text style={styles.question}>Remove this comment? It cannot be brought back.</Text>
          <View style={styles.buttons}>
            <Pressable accessibilityRole="button" disabled={busy} onPress={() => void remove()} style={({ pressed }) => [styles.button, styles.danger, (busy || pressed) && styles.dim]}>
              {busy ? <ActivityIndicator color={colors.text} /> : <Text style={[styles.buttonText, styles.dangerText]}>Remove</Text>}
            </Pressable>
            <Pressable accessibilityRole="button" disabled={busy} onPress={() => { setConfirming(false); setError(''); }} style={styles.button}><Text style={styles.buttonText}>Cancel</Text></Pressable>
          </View>
        </View>
      ) : null}
      {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  comment: { borderTopColor: colors.borderSubtle, borderTopWidth: StyleSheet.hairlineWidth, paddingVertical: 10 },
  top: { alignItems: 'center', flexDirection: 'row', gap: 8, justifyContent: 'space-between' },
  right: { alignItems: 'center', flexDirection: 'row', gap: 10 },
  author: { color: colors.text, flexShrink: 1, fontFamily: typography.body, fontSize: 13, fontWeight: '600' },
  time: { color: colors.tertiary, fontFamily: typography.body, fontSize: 11, marginBottom: 6, marginTop: 2 },
  body: { color: colors.text, fontFamily: typography.body, fontSize: 14, lineHeight: 21 },
  remove: { justifyContent: 'center', minHeight: 28 },
  removeText: { color: colors.accentRed, fontFamily: typography.body, fontSize: 12, fontWeight: '700' },
  confirm: { backgroundColor: colors.surfaceRaised, borderRadius: radius.control, gap: 8, marginTop: 8, padding: 10 },
  question: { color: colors.text, fontFamily: typography.body, fontSize: 13, lineHeight: 19 },
  buttons: { alignItems: 'center', flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  button: { alignItems: 'center', borderColor: colors.borderStrong, borderRadius: radius.control, borderWidth: 1, justifyContent: 'center', minHeight: 44, minWidth: 88, paddingHorizontal: 14 },
  buttonText: { color: colors.accentBlue, fontFamily: typography.body, fontSize: 13, fontWeight: '700' },
  danger: { backgroundColor: colors.accentRedSoft, borderColor: colors.accentRed },
  dangerText: { color: colors.accentRed },
  dim: { opacity: 0.6 },
  error: { backgroundColor: colors.accentRedSoft, borderColor: colors.accentRed, borderLeftWidth: 3, borderRadius: radius.control, color: colors.text, fontFamily: typography.body, fontSize: 13, lineHeight: 19, marginTop: 8, padding: 10 },
});

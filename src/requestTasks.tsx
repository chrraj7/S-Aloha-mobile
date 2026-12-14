import { v } from './edition';
import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { api } from './api';
import { DirectorySearch } from './directorySearch';
import { labelOf } from './labels';
import type { PracticeRecord } from './practices';
import { canAddTask, isTaskOpen, taskMovesFor, type RequestTask } from './requestUpdate';
import { colors, radius, typography } from './theme';
import { Badge, Chip } from './ui';

type Failure = (e: unknown) => Promise<string | null>;

/** The tasks of a service request: their state, the moves the request still allows, and a field to add one. */
export function RequestTasks({ requestId, requestStatus, tasks, onChanged, failure }: {
  requestId: number;
  requestStatus: string;
  tasks: RequestTask[];
  /** Called with the task as the API saved it, or with a new one. */
  onChanged: (task: RequestTask) => void;
  failure: Failure;
}) {
  const [busy, setBusy] = useState<number | 'new' | null>(null);
  const [error, setError] = useState('');
  const [title, setTitle] = useState('');
  /** The task whose owner is being chosen in the directory. */
  const [assigning, setAssigning] = useState<number | null>(null);
  const adding = canAddTask(requestStatus);
  if (tasks.length === 0 && !adding) return null;
  const open = tasks.filter(isTaskOpen).length;

  async function run(key: number | 'new', call: () => Promise<RequestTask>) {
    if (busy !== null) return;
    setBusy(key); setError('');
    try {
      onChanged(await call());
      if (key === 'new') setTitle('');
      setAssigning(null);
    } catch (e) {
      const message = await failure(e);
      if (message !== null) setError(message);
    } finally { setBusy(null); }
  }

  return (
    <View style={styles.section}>
      <Text accessibilityRole="header" style={styles.sectionTitle}>{`TASKS${tasks.length ? ` (${open} OPEN OF ${tasks.length})` : ''}`}</Text>
      {tasks.length === 0 ? <Text style={styles.muted}>No task.</Text> : tasks.map((task) => {
        const moves = taskMovesFor(task, requestStatus);
        return (
          <View key={task.id} style={styles.task}>
            <View style={styles.taskTop}>
              <Text style={[styles.taskTitle, !isTaskOpen(task) && styles.finished]}>{task.title}</Text>
              <Badge label={labelOf(task.status)} tone={task.status === v('Terminée') ? 'good' : isTaskOpen(task) ? 'info' : 'neutral'} />
            </View>
            {task.ownerDisplayName || task.ownerId ? <Text style={styles.muted}>{task.ownerDisplayName || task.ownerId}</Text> : null}
            {moves.length ? (
              <View style={styles.row}>
                {moves.map((move) => (
                  <Pressable
                    accessibilityLabel={`${move.label}: ${task.title}`} accessibilityRole="button" disabled={busy !== null} key={move.status}
                    onPress={() => void run(task.id, () => api.moveRequestTask(requestId, task, move.status))}
                    style={({ pressed }) => [styles.button, move.primary && styles.primary, (busy !== null || pressed) && styles.dim]}
                  >
                    <Text style={[styles.buttonText, move.primary && styles.primaryText]}>{move.label}</Text>
                  </Pressable>
                ))}
                {isTaskOpen(task) ? (
                  <Pressable accessibilityLabel={`Assign the task: ${task.title}`} accessibilityRole="button" disabled={busy !== null} onPress={() => setAssigning(assigning === task.id ? null : task.id)} style={[styles.button, assigning === task.id && styles.selected, busy !== null && styles.dim]}>
                    <Text style={styles.buttonText}>Assign…</Text>
                  </Pressable>
                ) : null}
                {busy === task.id ? <ActivityIndicator color={colors.accentBlue} /> : null}
              </View>
            ) : null}
            {assigning === task.id && moves.length ? (
              <DirectorySearch failure={failure} label="Assign the task to" onChoose={(owner) => void run(task.id, () => api.assignRequestTask(requestId, task, owner))} selected={null} />
            ) : null}
          </View>
        );
      })}
      {adding ? (
        <View style={styles.add}>
          <TextInput accessibilityLabel="New task" maxLength={200} onChangeText={setTitle} onSubmitEditing={() => { if (title.trim()) void run('new', () => api.addRequestTask(requestId, title)); }} placeholder="Add a task" placeholderTextColor={colors.tertiary} returnKeyType="done" style={styles.input} value={title} />
          <Pressable accessibilityRole="button" accessibilityState={{ disabled: busy !== null || !title.trim() }} disabled={busy !== null || !title.trim()} onPress={() => void run('new', () => api.addRequestTask(requestId, title))} style={[styles.button, (busy !== null || !title.trim()) && styles.dim]}>
            {busy === 'new' ? <ActivityIndicator color={colors.accentBlue} /> : <Text style={styles.buttonText}>Add</Text>}
          </Pressable>
        </View>
      ) : null}
      {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
    </View>
  );
}

/** The satisfaction survey of a closed request, for its requester or beneficiary: a score from 1 to 5 and an optional comment. */
export function SatisfactionForm({ requestId, onRated, failure }: { requestId: number; onRated: (record: PracticeRecord) => void; failure: Failure }) {
  const [score, setScore] = useState(0);
  const [comment, setComment] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function send() {
    if (busy) return;
    if (!score) { setError('Choose a score from 1 to 5.'); return; }
    setBusy(true); setError('');
    try {
      onRated(await api.rateRequest(requestId, score, comment));
    } catch (e) {
      const message = await failure(e);
      if (message !== null) setError(message);
    } finally { setBusy(false); }
  }

  return (
    <View style={styles.section}>
      <Text accessibilityRole="header" style={styles.sectionTitle}>YOUR SATISFACTION</Text>
      <Text style={styles.label}>How well did this request meet your need? 1 is poorly, 5 is very well.</Text>
      <View style={styles.row}>{[1, 2, 3, 4, 5].map((n) => <Chip key={n} label={String(n)} onPress={() => { setScore(n); setError(''); }} selected={score === n} />)}</View>
      <TextInput accessibilityLabel="Comment on the request" multiline onChangeText={setComment} placeholder="A comment, if you wish" placeholderTextColor={colors.tertiary} style={[styles.input, styles.area]} value={comment} />
      {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
      <Pressable accessibilityRole="button" disabled={busy} onPress={() => void send()} style={({ pressed }) => [styles.button, styles.primary, styles.send, (busy || pressed) && styles.dim]}>
        {busy ? <ActivityIndicator color={colors.onAccent} /> : <Text style={[styles.buttonText, styles.primaryText]}>Send</Text>}
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  selected: { borderColor: colors.focus },
  section: { backgroundColor: colors.surface, borderColor: colors.border, borderRadius: radius.card, borderWidth: 1, gap: 8, marginTop: 14, padding: 15 },
  sectionTitle: { color: colors.tertiary, fontFamily: typography.body, fontSize: 11, fontWeight: '700', letterSpacing: 1.1 },
  muted: { color: colors.tertiary, fontFamily: typography.body, fontSize: 12, lineHeight: 17 },
  label: { color: colors.secondary, fontFamily: typography.body, fontSize: 13, lineHeight: 19 },
  task: { borderTopColor: colors.borderSubtle, borderTopWidth: StyleSheet.hairlineWidth, gap: 6, paddingTop: 10 },
  taskTop: { alignItems: 'flex-start', flexDirection: 'row', gap: 8, justifyContent: 'space-between' },
  taskTitle: { color: colors.text, flexShrink: 1, fontFamily: typography.body, fontSize: 14, fontWeight: '600', lineHeight: 20 },
  finished: { color: colors.secondary, fontWeight: '400' },
  row: { alignItems: 'center', flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  add: { borderTopColor: colors.borderSubtle, borderTopWidth: StyleSheet.hairlineWidth, flexDirection: 'row', gap: 8, paddingTop: 10 },
  button: { alignItems: 'center', borderColor: colors.borderStrong, borderRadius: radius.control, borderWidth: 1, justifyContent: 'center', minHeight: 44, minWidth: 72, paddingHorizontal: 12 },
  buttonText: { color: colors.accentBlue, fontFamily: typography.body, fontSize: 13, fontWeight: '700' },
  primary: { backgroundColor: colors.accentBlue, borderColor: colors.accentBlue },
  primaryText: { color: colors.onAccent },
  dim: { opacity: 0.6 },
  input: { backgroundColor: colors.app, borderColor: colors.borderStrong, borderRadius: radius.control, borderWidth: 1, color: colors.text, flex: 1, fontFamily: typography.body, fontSize: 15, minHeight: 44, paddingHorizontal: 12, paddingVertical: 10 },
  area: { flex: 0, minHeight: 72, textAlignVertical: 'top' },
  send: { alignSelf: 'flex-start' },
  error: { backgroundColor: colors.accentRedSoft, borderColor: colors.accentRed, borderLeftWidth: 3, borderRadius: radius.control, color: colors.text, fontFamily: typography.body, fontSize: 13, lineHeight: 19, padding: 10 },
});

import * as SecureStore from 'expo-secure-store';
import { currentServer } from './api';
import { listOf, refreshed, toggled, withFirst, type KeptList, type RecordRef } from './recent';

const RECENT = 'tafarina_recent';
const PINNED = 'tafarina_pinned';

function read(key: string): KeptList {
  let text: string | null = null;
  try { text = SecureStore.getItem(key); } catch { /* not kept on this platform */ }
  return listOf(text, currentServer());
}

function write(key: string, list: KeptList) {
  SecureStore.setItemAsync(key, JSON.stringify(list)).catch(() => { /* not kept: the list stays as it was */ });
}

/** Records recently viewed on this server, the latest first. */
export const recentRecords = (): RecordRef[] => read(RECENT).items;

/** Records pinned on this server, the latest pinned first. */
export const pinnedRecords = (): RecordRef[] => read(PINNED).items;

/** Notes that a record was viewed; a pinned one takes its current reference and title. */
export function noteViewed(item: RecordRef) {
  write(RECENT, withFirst(read(RECENT), item));
  const pinned = read(PINNED);
  if (pinned.items.some((i) => i.type === item.type && i.id === item.id)) write(PINNED, refreshed(pinned, item));
}

/** Pins or unpins a record; returns `true` when it is now pinned. */
export function togglePinned(item: RecordRef): boolean {
  const next = toggled(read(PINNED), item);
  write(PINNED, next);
  return next.items.some((i) => i.type === item.type && i.id === item.id);
}

/** `true` when the record is pinned on this server. */
export const isPinned = (item: { type: string; id: number }): boolean => read(PINNED).items.some((i) => i.type === item.type && i.id === item.id);

import * as SecureStore from 'expo-secure-store';

const KEY = 'tafarina_filters';

/** The kept filters as stored, read at once (a register starts with them, without a second load); `null` when none or unreadable. */
export function readKeptFilters(): string | null {
  try { return SecureStore.getItem(KEY); } catch { return null; }
}

/** Keeps the filters; a failure only means they are not kept. */
export function writeKeptFilters(text: string) {
  SecureStore.setItemAsync(KEY, text).catch(() => {});
}

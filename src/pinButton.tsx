import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';
import type { RecordRef } from './recent';
import { isPinned, togglePinned } from './recentStore';
import { colors, typography } from './theme';

/** Pins the record on screen, or unpins it: pinned records are listed first on the "Pinned and recent" screen. */
export function PinButton({ item }: { item: RecordRef }) {
  const [pinned, setPinned] = useState(() => isPinned(item));
  useEffect(() => { setPinned(isPinned(item)); }, [item.type, item.id]);
  return (
    <Pressable
      accessibilityLabel={pinned ? 'Unpin this record' : 'Pin this record'} accessibilityRole="button" accessibilityState={{ selected: pinned }}
      hitSlop={10} onPress={() => setPinned(togglePinned(item))} style={styles.pin}
    >
      <Text style={[styles.text, pinned && styles.on]}>{pinned ? '★ Pinned' : '☆ Pin'}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  pin: { justifyContent: 'center', minHeight: 36 },
  text: { color: colors.accentBlue, fontFamily: typography.body, fontSize: 14, fontWeight: '700' },
  on: { color: colors.accentAmber },
});

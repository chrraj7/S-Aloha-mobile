import { Pressable, StyleSheet, Text } from 'react-native';
import { colors, radius, typography } from './theme';
import type { Tone } from './labels';

const TONES: Record<Tone, { backgroundColor: string; borderColor: string; color: string }> = {
  neutral: { backgroundColor: colors.surfaceRaised, borderColor: colors.border, color: colors.secondary },
  info: { backgroundColor: colors.accentBlueSoft, borderColor: colors.infoBorder, color: colors.accentBlue },
  good: { backgroundColor: colors.accentTealSoft, borderColor: colors.goodBorder, color: colors.accentTeal },
  warning: { backgroundColor: colors.accentAmberSoft, borderColor: colors.warningBorder, color: colors.accentAmber },
  danger: { backgroundColor: colors.accentRedSoft, borderColor: colors.dangerBorder, color: colors.accentRed },
};

/** Small label in a colour family: priority, SLA state, "Major". */
export function Badge({ label, tone = 'neutral' }: { label: string; tone?: Tone }) {
  return <Text style={[styles.badge, TONES[tone]]}>{label}</Text>;
}

/** Filter that is on or off; 44 pt high with its margin, the minimum touch target. */
export function Chip({ label, selected, onPress }: { label: string; selected: boolean; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ selected }} hitSlop={6} onPress={onPress} style={[styles.chip, selected && styles.chipOn]}>
      <Text style={[styles.chipText, selected && styles.chipTextOn]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  badge: { borderRadius: radius.badge, borderWidth: 1, fontFamily: typography.mono, fontSize: 11, fontWeight: '700', overflow: 'hidden', paddingHorizontal: 7, paddingVertical: 3 },
  chip: { borderColor: colors.border, borderRadius: 16, borderWidth: 1, justifyContent: 'center', minHeight: 32, paddingHorizontal: 12 },
  chipOn: { backgroundColor: colors.accentBlueSoft, borderColor: colors.accentBlue },
  chipText: { color: colors.secondary, fontFamily: typography.body, fontSize: 12, fontWeight: '600' },
  chipTextOn: { color: colors.text },
});

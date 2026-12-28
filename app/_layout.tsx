import { useEffect, useState } from 'react';
import { AppState, StyleSheet, Text, View } from 'react-native';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { BrandMark } from '../src/brandMark';
import { coversScreen } from '../src/privacy';
import { colors, themeName, typography } from '../src/theme';

/**
 * The theme of this launch (src/theme.ts) sets the status bar: light text on the dark theme, dark on the light one.
 * When the app leaves the front, a cover hides its content from the app switcher (src/privacy.ts).
 */
export default function RootLayout() {
  const [covered, setCovered] = useState(coversScreen(AppState.currentState));
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => setCovered(coversScreen(state)));
    return () => subscription.remove();
  }, []);
  return (
    <>
      <StatusBar style={themeName === 'dark' ? 'light' : 'dark'} />
      <Stack screenOptions={{ contentStyle: { backgroundColor: colors.app }, headerShown: false }} />
      {covered ? (
        <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" pointerEvents="none" style={styles.cover} testID="privacy-cover">
          <BrandMark size={56} />
          <Text style={styles.coverText}>Tafarina</Text>
        </View>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  cover: { bottom: 0, left: 0, position: 'absolute', right: 0, top: 0, alignItems: 'center', backgroundColor: colors.app, gap: 12, justifyContent: 'center' },
  coverText: { color: colors.secondary, fontFamily: typography.display, fontSize: 18, fontWeight: '500' },
});

import { Appearance } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import { DARK, LIGHT, preferenceOf, themeOf, type ThemePreference } from './palette';

const KEY = 'tafarina_theme';

/** The preference kept on the device, read at once: every style of the app is built from the palette chosen here. */
function readPreference(): ThemePreference {
  try { return preferenceOf(SecureStore.getItem(KEY)); } catch { return 'system'; }
}

/** The preference this launch started with. */
export const themePreference: ThemePreference = readPreference();

/** The theme of this launch: the preference, or the system's appearance at launch. */
export const themeName: 'light' | 'dark' = themeOf(themePreference, Appearance.getColorScheme());

/**
 * The colours of this launch (src/palette.ts). Styles are built once, from these values: a new
 * preference, or a change of the system's appearance, applies the next time the app starts.
 */
export const colors = themeName === 'light' ? LIGHT : DARK;

/** Keeps the preference for the next launch. */
export function keepThemePreference(preference: ThemePreference): Promise<void> {
  return SecureStore.setItemAsync(KEY, preference);
}

export const radius = { badge: 3, control: 6, card: 10, panel: 14 } as const;
export const typography = {
  // Geologica and IBM Plex are the parent app's display and body faces. The
  // parent ships WOFF2 assets; native builds use platform sans until native
  // font files are added, while preserving the font-weight hierarchy.
  display: 'Geologica',
  body: 'IBM Plex Sans',
  mono: 'IBM Plex Mono',
} as const;

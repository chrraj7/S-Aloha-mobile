/**
 * The two palettes of the app. The dark one is the native equivalent of the visual tokens of
 * Tafarina (frontend/src/styles.css); the light one keeps its accents, darkened where needed so that
 * text keeps a contrast of 4.5:1 at least on its backgrounds (WCAG AA), which the tests check.
 *
 * No React Native or Expo import: Node.js runs this file as it is, for the tests in `tests/`.
 */

export type Palette = {
  app: string; surface: string; surfaceRaised: string; surfaceHover: string;
  text: string; secondary: string; tertiary: string; disabled: string;
  border: string; borderSubtle: string; borderStrong: string; focus: string;
  accentBlue: string; accentBlueSoft: string; accentTeal: string; accentTealSoft: string; accentEmerald: string;
  accentAmber: string; accentAmberSoft: string; accentRed: string; accentRedSoft: string; accentViolet: string;
  /** Borders of the badges of each tone. */
  infoBorder: string; goodBorder: string; warningBorder: string; dangerBorder: string;
  /** Text and spinners on an accent-coloured (primary) button. */
  onAccent: string;
  brandNavy: string; brandNavyDeep: string; brandBlue: string; brandTeal: string; white: string;
};

export const DARK: Palette = {
  app: '#070d1a', surface: '#0d1729', surfaceRaised: '#13213b', surfaceHover: '#1a2c4d',
  text: '#f2f4f8', secondary: '#aeb6c8', tertiary: '#8a95ad', disabled: '#4d5873',
  border: '#223658', borderSubtle: '#16243f', borderStrong: '#4a66a3', focus: '#a8f5e2',
  accentBlue: '#4aa8ff', accentBlueSoft: '#102542', accentTeal: '#2fe0b5', accentTealSoft: '#0b2a28', accentEmerald: '#4bd37b',
  accentAmber: '#ffad4a', accentAmberSoft: '#2d1d0b', accentRed: '#ff6b5f', accentRedSoft: '#2e1215', accentViolet: '#b794f6',
  infoBorder: '#274b77', goodBorder: '#1c5a50', warningBorder: '#65411b', dangerBorder: '#71302f',
  onAccent: '#04101f',
  brandNavy: '#070d1a', brandNavyDeep: '#050a14', brandBlue: '#4aa8ff', brandTeal: '#2fe0b5', white: '#ffffff',
};

export const LIGHT: Palette = {
  app: '#f4f6fa', surface: '#ffffff', surfaceRaised: '#eef2f8', surfaceHover: '#e2e8f2',
  text: '#0b1324', secondary: '#3b475e', tertiary: '#566379', disabled: '#a3adbf',
  border: '#d3dae6', borderSubtle: '#e5eaf2', borderStrong: '#8a9cc0', focus: '#0b7a63',
  accentBlue: '#1a5fc2', accentBlueSoft: '#e4eefb', accentTeal: '#0b7461', accentTealSoft: '#dcf3ec', accentEmerald: '#1c7d45',
  accentAmber: '#8f5200', accentAmberSoft: '#fdf0dc', accentRed: '#bd2f27', accentRedSoft: '#fce7e5', accentViolet: '#6a40c2',
  infoBorder: '#a9c4ec', goodBorder: '#9ed6c6', warningBorder: '#efc78a', dangerBorder: '#eeb0aa',
  onAccent: '#ffffff',
  brandNavy: '#070d1a', brandNavyDeep: '#050a14', brandBlue: '#1a5fc2', brandTeal: '#0b9a7f', white: '#ffffff',
};

/** How the user wants the app to look: as the system, or always light, or always dark. */
export type ThemePreference = 'system' | 'light' | 'dark';

/** The preference from what is stored; anything else is `system`. */
export const preferenceOf = (value: string | null | undefined): ThemePreference => (value === 'light' || value === 'dark' ? value : 'system');

/** The theme to use: the preference, or the system's scheme (dark when the system says nothing). */
export const themeOf = (preference: ThemePreference, system: string | null | undefined): 'light' | 'dark' =>
  preference === 'system' ? (system === 'light' ? 'light' : 'dark') : preference;

/** Contrast ratio of two colours (WCAG 2), from 1 to 21. */
export function contrast(a: string, b: string): number {
  const lum = (hex: string) => {
    const n = parseInt(hex.slice(1), 16);
    const [r, g, bl] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((c) => { const s = c / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; });
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
  };
  const [l1, l2] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (l1 + 0.05) / (l2 + 0.05);
}

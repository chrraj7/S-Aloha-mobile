/**
 * The Tafarina servers the app knows: the one built in (`EXPO_PUBLIC_API_URL`), and those the user
 * typed on the sign-in screen. The address is the one of the web interface or of the API, without
 * `/api`; the app adds it.
 *
 * No React Native or Expo import: Node.js runs this file as it is, for the tests in `tests/`.
 */

export type ServerConfig = { current: string | null; known: string[] };

export const NO_SERVERS: ServerConfig = { current: null, known: [] };

/**
 * The address of a server as typed ("tafarina.example.org", "https://host:8443/", "http://localhost:8080/api"),
 * written as the app uses it ("https://tafarina.example.org"); `null` when it is not an http or https address.
 * Without a scheme, https is assumed.
 */
export function serverOf(text: string): string | null {
  const typed = text.trim();
  if (!typed || /\s/.test(typed)) return null;
  const withScheme = /^[a-z][a-z0-9+.-]*:\/\//i.test(typed) ? typed : `https://${typed}`;
  let url: URL;
  try { url = new URL(withScheme); } catch { return null; }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
  if (!url.hostname || url.username || url.password || url.search || url.hash) return null;
  const path = url.pathname.replace(/\/+$/, '').replace(/\/api$/i, '');
  return `${url.protocol}//${url.host}${path}`;
}

/** `true` for an address sent in clear text to another machine than the device itself. */
export const isClearText = (server: string): boolean =>
  server.startsWith('http://') && !/^http:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?(\/|$)/i.test(server);

/** The known servers with this one first, without duplicates, at most `max`. */
export function remember(known: string[], server: string, max = 5): string[] {
  const key = server.toLowerCase();
  return [server, ...known.filter((s) => s.toLowerCase() !== key)].slice(0, max);
}

/** The configuration from what the store keeps; anything unexpected reads as none. */
export function configOf(value: unknown): ServerConfig {
  const v = (value && typeof value === 'object' ? value : {}) as { current?: unknown; known?: unknown };
  const current = typeof v.current === 'string' ? serverOf(v.current) : null;
  const known = Array.isArray(v.known) ? v.known.map((s) => (typeof s === 'string' ? serverOf(s) : null)).filter((s): s is string => !!s) : [];
  return { current, known: [...new Set(known)].slice(0, 5) };
}

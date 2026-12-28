/**
 * When the session ends. The session token of Tafarina is a JWT whose `exp` claim says when it
 * expires (8 hours after sign-in by default); the app reads it from the token it keeps, without
 * asking the API, to warn before the session ends rather than only after.
 *
 * No React Native or Expo import: Node.js runs this file as it is, for the tests in `tests/`.
 */

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';

/** Decodes base64url text into a string (the payload of a JWT is ASCII JSON). */
function fromBase64Url(text: string): string {
  let bits = 0;
  let value = 0;
  let out = '';
  for (const char of text.replace(/=+$/, '')) {
    const index = ALPHABET.indexOf(char === '+' ? '-' : char === '/' ? '_' : char);
    if (index < 0) throw new Error('Not base64url');
    value = (value << 6) | index;
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      out += String.fromCharCode((value >> bits) & 0xff);
    }
  }
  return decodeURIComponent(Array.from(out, (c) => `%${c.charCodeAt(0).toString(16).padStart(2, '0')}`).join(''));
}

/** When the token expires, or `null` when it is not a JWT with an `exp` claim. */
export function expiryOf(token: string | null | undefined): Date | null {
  const payload = token?.split('.')[1];
  if (!payload) return null;
  try {
    const exp = (JSON.parse(fromBase64Url(payload)) as { exp?: unknown }).exp;
    return typeof exp === 'number' && Number.isFinite(exp) ? new Date(exp * 1000) : null;
  } catch {
    return null;
  }
}

/** Minutes the session has left, rounded down; 0 once it has ended. */
export const minutesLeft = (expiry: Date, now: Date = new Date()): number =>
  Math.max(0, Math.floor((expiry.getTime() - now.getTime()) / 60000));

/** How long before the end the app warns. */
export const WARN_MINUTES = 30;

/** `true` when the session ends within `WARN_MINUTES`, or has ended. */
export const shouldWarn = (expiry: Date | null, now: Date = new Date()): boolean =>
  !!expiry && expiry.getTime() - now.getTime() <= WARN_MINUTES * 60000;

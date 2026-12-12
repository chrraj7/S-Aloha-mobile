/**
 * Coming back to the front after a call, another app or a locked screen: what was shown may be out
 * of date, so the screen reads its data again, once the app was away long enough for it to matter.
 *
 * No React Native or Expo import: Node.js runs this file as it is, for the tests in `tests/`.
 */

/** Least time away, in milliseconds, before a screen reads its data again. */
export const AWAY_MS = 30_000;

/** `true` when the app comes back to the front (`active`) after `AWAY_MS` at least away from it. */
export function backAfterAway(state: string, leftAt: number | null, now: number): boolean {
  return state === 'active' && leftAt !== null && now - leftAt >= AWAY_MS;
}

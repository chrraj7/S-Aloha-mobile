/**
 * Layout on wide screens (tablets, landscape): the content of a screen keeps a readable width,
 * centred, rather than stretching lines and lists across the whole screen. A phone in portrait is
 * narrower than this width and sees no change.
 *
 * No React Native or Expo import: Node.js runs this file as it is, for the tests in `tests/`.
 */

/** Widest a screen's content grows, in points. */
export const CONTENT_MAX_WIDTH = 760;

/** Widest the sign-in form grows, in points. */
export const FORM_MAX_WIDTH = 480;

/** Style of a screen's content: full width up to `max`, centred beyond. */
export const readable = (max: number = CONTENT_MAX_WIDTH) => ({ alignSelf: 'center' as const, maxWidth: max, width: '100%' as const });

/** How many counters fit on a row: three on a phone, up to five on a wide screen (at least 140 points each). */
export const tilesPerRow = (width: number): number => Math.max(3, Math.min(5, Math.floor(Math.min(width, CONTENT_MAX_WIDTH) / 140)));

/**
 * What the app shows when it leaves the front: the system takes a picture of the screen for the
 * app switcher as the app goes to the background (and, on iOS, as soon as it becomes inactive), so
 * the app covers its content before, and no incident, request or comment shows there.
 *
 * No React Native or Expo import: Node.js runs this file as it is, for the tests in `tests/`.
 */

/** `true` when the screen is to be covered: any state but `active` (`inactive`, `background`, an unknown one). */
export const coversScreen = (state: string | null | undefined): boolean => state !== 'active';

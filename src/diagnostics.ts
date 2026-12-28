/**
 * Testing the connection to Tafarina, without showing anything sensitive (no token, no password):
 * whether the server answers as a Tafarina API (`GET /api/organisation`, readable without a
 * session) and how fast, then whether the stored session is still valid (`GET /api/auth/me`).
 *
 * No React Native or Expo import: Node.js runs this file as it is, for the tests in `tests/`.
 */

export type Check = { key: 'server' | 'session'; label: string; ok: boolean; detail: string };

const statusOf = (e: unknown): number | null => (e && typeof e === 'object' && typeof (e as { status?: unknown }).status === 'number' ? (e as { status: number }).status : null);
const messageOf = (e: unknown): string => (e instanceof Error && e.message ? e.message : 'Unknown failure.');

/**
 * Runs the checks. `organisation` reads the organisation; `me`, when a session is stored, reads the
 * signed-in user. `clock` gives milliseconds (injected by the tests).
 */
export async function diagnose(
  calls: { organisation: () => Promise<unknown>; me: (() => Promise<{ username?: string; role?: string }>) | null },
  clock: () => number = () => Date.now(),
): Promise<Check[]> {
  const checks: Check[] = [];
  const start = clock();
  try {
    await calls.organisation();
    checks.push({ key: 'server', label: 'Server', ok: true, detail: `A Tafarina API answered in ${Math.max(0, Math.round(clock() - start))} ms.` });
  } catch (e) {
    const status = statusOf(e);
    // An HTTP error comes from a server that answered: an older Tafarina without the route (v1.1.1) answers 404.
    if (status === 404) checks.push({ key: 'server', label: 'Server', ok: true, detail: `Reached in ${Math.max(0, Math.round(clock() - start))} ms; this Tafarina does not share its organisation yet.` });
    else checks.push({ key: 'server', label: 'Server', ok: false, detail: messageOf(e) });
  }
  if (!calls.me) {
    checks.push({ key: 'session', label: 'Session', ok: false, detail: 'Not signed in on this device.' });
    return checks;
  }
  if (!checks[0].ok) {
    checks.push({ key: 'session', label: 'Session', ok: false, detail: 'Not checked: the server cannot be reached.' });
    return checks;
  }
  try {
    const user = await calls.me();
    checks.push({ key: 'session', label: 'Session', ok: true, detail: `Valid, for ${user?.username || 'this account'}${user?.role ? ` (${user.role})` : ''}.` });
  } catch (e) {
    checks.push({ key: 'session', label: 'Session', ok: false, detail: statusOf(e) === 401 ? 'Expired or revoked: sign in again.' : messageOf(e) });
  }
  return checks;
}

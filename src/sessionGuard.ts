import { useCallback } from 'react';
import { useRouter } from 'expo-router';
import { ApiError } from './api';
import { clearToken } from './session';

/**
 * What every signed-in screen does with a failed API call: a missing or rejected token (HTTP 401)
 * ends the local session and returns to sign-in (the function then resolves to `null`); any other
 * failure gives the message to show.
 */
export function useApiFailure(): (e: unknown) => Promise<string | null> {
  const router = useRouter();
  return useCallback(async (e: unknown) => {
    if (e instanceof ApiError && e.status === 401) {
      await clearToken().catch(() => {});
      router.replace('/login');
      return null;
    }
    return e instanceof Error && e.message ? e.message : 'Unable to load data.';
  }, [router]);
}

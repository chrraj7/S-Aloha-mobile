import { useEffect, useRef } from 'react';
import { AppState } from 'react-native';
import { backAfterAway } from './foreground';

/** Calls `refresh` when the app comes back to the front after being away for a while (src/foreground.ts). */
export function useForeground(refresh: () => void) {
  const latest = useRef(refresh);
  latest.current = refresh;
  useEffect(() => {
    let leftAt: number | null = null;
    const subscription = AppState.addEventListener('change', (state) => {
      if (state !== 'active') { leftAt ??= Date.now(); return; }
      if (backAfterAway(state, leftAt, Date.now())) latest.current();
      leftAt = null;
    });
    return () => subscription.remove();
  }, []);
}

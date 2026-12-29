import { useEffect } from 'react';

/**
 * Requests a Screen Wake Lock while `active` is true (e.g. hands-free voice
 * conversation or live mock interview), re-acquiring on tab visibility restore.
 */
export function useWakeLock(active) {
  useEffect(() => {
    if (!active || typeof navigator === 'undefined' || !navigator.wakeLock) {
      return undefined;
    }

    let lock = null;
    let cancelled = false;

    const acquire = async () => {
      if (document.visibilityState !== 'visible') return;
      try {
        const nextLock = await navigator.wakeLock.request('screen');
        if (cancelled) {
          await nextLock.release();
          return;
        }
        lock = nextLock;
      } catch {
        // Low battery mode or denied permission — silently ignore
      }
    };

    acquire();
    document.addEventListener('visibilitychange', acquire);

    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', acquire);
      if (lock) {
        lock.release().catch(() => {});
      }
    };
  }, [active]);
}

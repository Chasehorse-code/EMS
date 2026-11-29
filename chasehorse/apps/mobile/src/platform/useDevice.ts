import { useCallback, useEffect, useState } from 'react';
import { platform, type DeviceView } from './platformClient';

/**
 * Registers this phone after sign-in (idempotent) and reports whether it is approved.
 * A person's first phone is approved automatically; a later one waits for their manager.
 */
export function useDevice(enabled: boolean) {
  const [device, setDevice] = useState<DeviceView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const refresh = useCallback(async () => {
    if (!enabled) return;
    setLoading(true);
    try {
      setDevice(await platform.registerDevice());
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not register this phone');
    } finally {
      setLoading(false);
    }
  }, [enabled]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  return { device, approved: device?.status === 'APPROVED', error, loading, refresh };
}

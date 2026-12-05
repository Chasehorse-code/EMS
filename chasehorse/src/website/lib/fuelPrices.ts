import { useEffect, useState } from 'react';

/**
 * Live diesel prices for the website. The backend clock refreshes from API Mitra every minute
 * (the key never leaves the server); the browser re-reads the snapshot every minute too.
 */

const PUBLIC_BASE = `${import.meta.env.VITE_API_BASE_URL ?? '/api/v1'}/public`;
export const FUEL_POLL_MS = 60_000;

export interface FuelCityPrice {
  city: string;
  price: number;
  changePct: number | null;
}

export interface FuelSnapshot {
  live: boolean;
  fuel: string;
  averagePrice: number | null;
  averageChangePct: number | null;
  cityCount: number;
  cities: FuelCityPrice[];
  sourceUpdatedAt: string | null;
  fetchedAt: string | null;
  checkedAt: string | null;
  error: string | null;
}

export async function fetchFuelSnapshot(signal?: AbortSignal): Promise<FuelSnapshot> {
  const res = await fetch(`${PUBLIC_BASE}/market/fuel`, { signal, headers: { Accept: 'application/json' } });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return (await res.json()) as FuelSnapshot;
}

export interface FuelState {
  snapshot: FuelSnapshot | null;
  /** When the browser last read the backend (successfully or not). */
  lastPolledAt: Date | null;
  pollError: string | null;
}

/** Polls the backend snapshot every minute while the component is mounted. */
export function useFuelPrices(intervalMs = FUEL_POLL_MS): FuelState {
  const [state, setState] = useState<FuelState>({ snapshot: null, lastPolledAt: null, pollError: null });

  useEffect(() => {
    let ctrl = new AbortController();
    const load = () => {
      ctrl.abort();
      ctrl = new AbortController();
      fetchFuelSnapshot(ctrl.signal)
        .then((snapshot) => setState({ snapshot, lastPolledAt: new Date(), pollError: null }))
        .catch((e: unknown) => {
          if ((e as Error)?.name === 'AbortError') return;
          setState((s) => ({ ...s, lastPolledAt: new Date(), pollError: (e as Error)?.message ?? 'Request failed' }));
        });
    };
    load();
    const id = window.setInterval(load, intervalMs);
    return () => {
      window.clearInterval(id);
      ctrl.abort();
    };
  }, [intervalMs]);

  return state;
}

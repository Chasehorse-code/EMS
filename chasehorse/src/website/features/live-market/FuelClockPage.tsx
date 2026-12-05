import React, { useEffect, useState } from 'react';
import { FUEL_POLL_MS, useFuelPrices } from '../../lib/fuelPrices';

/**
 * Unlisted status page for the fuel-price clock. Not linked from any menu: open it by typing the
 * URL. Shows the live time, the backend's last refresh, and the countdown to the next browser poll.
 */
export const FuelClockPage: React.FC = () => {
  const { snapshot, lastPolledAt, pollError } = useFuelPrices();
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const nextPollIn = lastPolledAt
    ? Math.min(FUEL_POLL_MS / 1000, Math.max(0, Math.ceil((lastPolledAt.getTime() + FUEL_POLL_MS - now.getTime()) / 1000)))
    : null;
  const fmt = (iso: string | null | undefined) => (iso ? new Date(iso).toLocaleString('en-IN') : '—');

  return (
    <div className="w-full bg-white py-10 lg:py-16">
      <div className="max-w-3xl mx-auto px-4 sm:px-6 space-y-6">
        <div className="rounded-3xl border border-[#E2DED5] p-8 text-center space-y-2">
          <p className="text-xs font-mono uppercase tracking-wider text-[#8C877D]">Fuel price clock</p>
          <p className="text-5xl sm:text-6xl font-extrabold font-mono text-[#171717]">
            {now.toLocaleTimeString('en-IN', { hour12: false })}
          </p>
          <p className="text-sm text-[#625E58]">
            {nextPollIn == null ? 'Fetching…' : `Next fetch in ${nextPollIn}s`} · runs every {FUEL_POLL_MS / 1000}s
          </p>
        </div>

        <div className="rounded-3xl border border-[#E2DED5] p-6 text-sm font-mono space-y-1.5 text-[#171717]">
          <Row label="Status" value={pollError ? `Backend unreachable (${pollError})` : snapshot?.live ? 'Live' : 'Waiting for data'} />
          <Row label="Upstream error" value={snapshot?.error ?? '—'} />
          <Row label="Avg diesel (₹/L)" value={snapshot?.averagePrice?.toFixed(2) ?? '—'} />
          <Row label="Avg change" value={snapshot?.averageChangePct != null ? `${snapshot.averageChangePct}%` : '—'} />
          <Row label="Cities" value={String(snapshot?.cityCount ?? 0)} />
          <Row label="Source updated" value={fmt(snapshot?.sourceUpdatedAt)} />
          <Row label="Backend fetched" value={fmt(snapshot?.fetchedAt)} />
          <Row label="Backend checked" value={fmt(snapshot?.checkedAt)} />
          <Row label="Browser polled" value={lastPolledAt ? lastPolledAt.toLocaleString('en-IN') : '—'} />
        </div>

        {snapshot?.cities?.length ? (
          <div className="rounded-3xl border border-[#E2DED5] p-6">
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs font-mono">
              {snapshot.cities.map((c) => (
                <div key={c.city} className="flex justify-between rounded-lg bg-[#FAF8F5] px-3 py-2">
                  <span>{c.city}</span>
                  <span className="font-bold">₹{c.price.toFixed(2)}</span>
                </div>
              ))}
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
};

const Row: React.FC<{ label: string; value: string }> = ({ label, value }) => (
  <div className="flex justify-between gap-4">
    <span className="text-[#8C877D]">{label}</span>
    <span className="text-right break-all">{value}</span>
  </div>
);

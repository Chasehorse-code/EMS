import React, { useEffect, useMemo, useState } from 'react';
import { MapPin, Truck } from 'lucide-react';
import { LOGISTICS_LOCATIONS } from '../../data/logisticsLocations';
import type { LogisticsLocation } from '../../data/logisticsLocations';
import { roadRoute } from '../../lib/roadRoute';
import { NetworkMap } from '../discover/network/NetworkMap';

/** Older or common spellings → the names used on the map. */
const ALIASES: Record<string, string> = {
  bangalore: 'bengaluru',
  gurgaon: 'gurugram',
  bombay: 'mumbai',
  calcutta: 'kolkata',
  madras: 'chennai',
  poona: 'pune',
  mysore: 'mysuru',
  trivandrum: 'thiruvananthapuram',
  cochin: 'kochi',
  baroda: 'vadodara',
  vizag: 'visakhapatnam',
  allahabad: 'prayagraj',
  pondicherry: 'puducherry',
  mangalore: 'mangaluru',
  belgaum: 'belagavi',
  hubli: 'hubballi',
  benares: 'varanasi',
  banaras: 'varanasi',
};

/**
 * Finds the mapped location named in a free-text address ("Andheri East, Mumbai" → Mumbai).
 * Longest name wins; on a tie, cities beat ports, airports and terminals.
 */
export function matchLocation(text: string | undefined): LogisticsLocation | undefined {
  const words = (text ?? '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim().split(' ');
  const t = ` ${words.map((w) => ALIASES[w] ?? w).join(' ')} `;
  if (!t.trim()) return undefined;
  const cityRank = (l: LogisticsLocation) => (l.chasehorseHub ? 2 : l.kinds.some((k) => k === 'metro' || k === 'city') ? 1 : 0);
  let best: LogisticsLocation | undefined;
  for (const l of LOGISTICS_LOCATIONS) {
    const name = ` ${l.name.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()} `;
    if (!t.includes(name)) continue;
    if (!best || l.name.length > best.name.length || (l.name.length === best.name.length && cityRank(l) > cityRank(best))) {
      best = l;
    }
  }
  return best;
}

/** Map beside the Book Truck form: shows the pickup → delivery path as soon as both cities are recognised. */
export const BookTruckRouteMap: React.FC<{ pickup?: string; delivery?: string }> = ({ pickup, delivery }) => {
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const from = useMemo(() => matchLocation(pickup), [pickup]);
  const to = useMemo(() => matchLocation(delivery), [delivery]);
  const hasPath = Boolean(from && to && from.id !== to.id);

  const ids = [from?.id, to?.id].filter(Boolean) as string[];
  const focusKey = ids.join('|');
  const [focus, setFocus] = useState<{ key: string; ids: string[] } | null>(null);
  useEffect(() => {
    setFocus(ids.length ? { key: `${focusKey}-${Date.now()}`, ids } : { key: `all-${Date.now()}`, ids: [] });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusKey]);

  const road = useMemo(() => (hasPath ? roadRoute(from!, to!) : null), [hasPath, from, to]);
  const roadKm = road ? Math.round(road.km) : 0;

  const stops = [
    { label: 'Pickup', typed: pickup, loc: from, dot: 'bg-white ring-4 ring-white/15' },
    { label: 'Delivery', typed: delivery, loc: to, dot: 'bg-[#C8582F] ring-4 ring-[#C8582F]/25' },
  ];

  return (
    <div className="rounded-3xl overflow-hidden border border-[#2A2A2A] bg-[#0E0E0E] text-white shadow-xl">
      {/* Header */}
      <div className="flex items-center justify-between gap-3 px-5 py-3.5 border-b border-white/10">
        <span className="flex items-center gap-2 text-[11px] font-mono font-bold uppercase tracking-widest text-[#DB8160]">
          <span className="relative flex w-2 h-2">
            <span className="absolute inline-flex h-full w-full rounded-full bg-[#C8582F] opacity-60 animate-ping" />
            <span className="relative inline-flex w-2 h-2 rounded-full bg-[#C8582F]" />
          </span>
          Route preview
        </span>
        {hasPath && (
          <span className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/[0.07] text-xs font-bold">
            <Truck className="w-3.5 h-3.5 text-[#DB8160]" /> ~{roadKm.toLocaleString('en-IN')} km
          </span>
        )}
      </div>

      {/* Map */}
      <div className="relative h-[320px] sm:h-[360px]">
        <NetworkMap
          compact
          locations={LOGISTICS_LOCATIONS}
          hoveredId={hoveredId}
          onHover={setHoveredId}
          onSelect={() => {}}
          focus={focus}
          stopIds={ids}
          route={road?.points}
          routeVia={road?.via}
        />
        {!hasPath && (
          <div className="pointer-events-none absolute inset-x-0 bottom-0 p-4 bg-gradient-to-t from-[#0E0E0E] to-transparent">
            <p className="flex items-center gap-2 text-xs text-white/60">
              <MapPin className="w-3.5 h-3.5 text-[#DB8160]" /> Enter pickup and delivery cities to draw the route.
            </p>
          </div>
        )}
      </div>

      {/* Pickup → delivery */}
      <ol className="relative px-5 py-4 border-t border-white/10 space-y-4">
        <span aria-hidden className="absolute left-[25px] top-[30px] bottom-[30px] border-l border-dashed border-white/20" />
        {stops.map(({ label, typed, loc, dot }) => (
          <li key={label} className="relative flex items-center gap-3.5">
            <span className={`shrink-0 w-2.5 h-2.5 rounded-full ${dot}`} />
            <span className="min-w-0 flex-1">
              <span className="block text-[10px] font-mono uppercase tracking-widest text-white/40">{label}</span>
              <span className={`block text-sm font-bold truncate ${loc ? '' : 'text-white/40'}`}>
                {loc ? (loc.state === loc.name ? loc.name : `${loc.name}, ${loc.state}`) : typed?.trim() || 'Not entered yet'}
              </span>
            </span>
            {!loc && typed?.trim() && <span className="shrink-0 text-[10px] text-amber-400/80">Not on map</span>}
          </li>
        ))}
      </ol>
    </div>
  );
};

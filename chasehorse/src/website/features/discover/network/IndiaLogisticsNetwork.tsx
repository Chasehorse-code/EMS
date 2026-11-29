import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Truck, UserCheck, TrendingUp, ArrowRight, X, MessageSquare } from 'lucide-react';
import { LOGISTICS_LOCATIONS, KIND_LABELS } from '../../../data/logisticsLocations';
import type { LogisticsLocation } from '../../../data/logisticsLocations';
import { NAV_DROPDOWNS } from '../../../data/navCards';
import { findNearby } from '../../../lib/geoNetwork';
import { APP_CONFIG } from '../../../lib/config';
import { NetworkMap } from './NetworkMap';

const NEARBY_RADIUS_KM = 50;
const byId = new Map(LOGISTICS_LOCATIONS.map((l) => [l.id, l]));

// Live Market options: same titles, descriptions and pages as the navbar's Live Market menu
const LIVE_MARKET_ICONS: Record<string, React.ElementType> = {
  '/live-market/book-truck': Truck,
  '/live-market/on-field-lead': UserCheck,
  '/live-market/freight-index': TrendingUp,
};
const LIVE_MARKET = (NAV_DROPDOWNS['live-market']?.cards ?? []).map((card) => ({
  ...card,
  icon: LIVE_MARKET_ICONS[card.path] ?? ArrowRight,
}));

export const IndiaLogisticsNetwork: React.FC = () => {
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [focus, setFocus] = useState<{ key: string; ids: string[] } | null>(null);

  const selected = selectedId ? byId.get(selectedId) : undefined;
  const nearby = useMemo(
    () => (selected ? findNearby(selected, LOGISTICS_LOCATIONS, NEARBY_RADIUS_KM) : []),
    [selected]
  );

  const selectLocation = (l: LogisticsLocation) => {
    setSelectedId(l.id);
    const near = findNearby(l, LOGISTICS_LOCATIONS, NEARBY_RADIUS_KM).map((r) => r.location.id);
    setFocus({ key: `${l.id}-${Date.now()}`, ids: [l.id, ...near] });
  };

  const whatsappUrl = `https://wa.me/${APP_CONFIG.ENQUIRY_WHATSAPP_NUMBER}?text=${encodeURIComponent(
    selected
      ? `Hi Chasehorse team! I'm looking for Live Market support at ${selected.name}, ${selected.state}.`
      : "Hi Chasehorse team! I'd like to know more about your Live Market services."
  )}`;

  return (
    <section className="space-y-5">
      <div className="space-y-1.5">
        <span className="text-xs font-mono uppercase tracking-widest text-[#C8582F] font-bold">● Network discovery</span>
        <h2 className="text-2xl sm:text-3xl font-extrabold text-[#171717] tracking-tight">India Logistics Network</h2>
        <p className="text-sm text-[#625E58] max-w-2xl">
          Explore logistics locations and operational hubs across India, and act on them straight from the Live Market.
        </p>
      </div>

      <div className="rounded-3xl overflow-hidden border border-[#2A2A2A] bg-[#0E0E0E] shadow-2xl grid grid-cols-1 lg:grid-cols-12">
        {/* Map */}
        <div className="lg:col-span-8 h-[480px] sm:h-[600px] lg:h-[720px] border-b lg:border-b-0 lg:border-r border-white/10">
          <NetworkMap
            locations={LOGISTICS_LOCATIONS}
            hoveredId={hoveredId}
            onHover={setHoveredId}
            onSelect={selectLocation}
            focus={focus}
            selectedId={selectedId}
            emphasisIds={new Set(nearby.map((n) => n.location.id))}
            radiusKm={NEARBY_RADIUS_KM}
          />
        </div>

        {/* Live Market panel */}
        <aside className="lg:col-span-4 flex flex-col text-white lg:h-[720px]">
          <div className="p-5 border-b border-white/10">
            <span className="flex items-center gap-2 text-[11px] font-mono font-bold uppercase tracking-widest text-[#C8582F]">
              <span className="relative flex w-2 h-2">
                <span className="absolute inline-flex h-full w-full rounded-full bg-[#C8582F] opacity-60 animate-ping" />
                <span className="relative inline-flex w-2 h-2 rounded-full bg-[#C8582F]" />
              </span>
              Live Market
            </span>
            <p className="mt-2 text-sm text-white/60">
              {selected ? 'Book capacity and people for this location.' : 'Pick a point on the map, or go straight to a service.'}
            </p>
          </div>

          <div className="flex-1 overflow-y-auto p-5 space-y-4">
            {/* Selected location */}
            {selected && (
              <div className="rounded-2xl bg-white/[0.04] border border-white/10 p-4 space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-lg font-extrabold leading-tight">{selected.name}</div>
                    <div className="text-xs text-white/50">{selected.state}</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedId(null)}
                    aria-label="Clear selection"
                    className="p-1 text-white/40 hover:text-white"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
                <div className="flex flex-wrap gap-1">
                  {selected.kinds.map((k) => (
                    <span key={k} className="px-1.5 py-0.5 rounded bg-white/[0.07] text-[10px] text-white/60">
                      {KIND_LABELS[k]}
                    </span>
                  ))}
                </div>
                <div className={`text-[11px] font-semibold ${selected.chasehorseHub ? 'text-[#DB8160]' : 'text-white/50'}`}>
                  {selected.chasehorseHub ? '● Chasehorse operating hub city' : `○ ${nearby.length} mapped locations within ${NEARBY_RADIUS_KM} km`}
                </div>
              </div>
            )}

            {/* Live Market options */}
            <ul className="space-y-3">
              {LIVE_MARKET.map(({ title, description, path, icon: Icon }) => (
                <li key={path}>
                  <Link
                    to={path}
                    className="group flex items-start gap-3.5 p-4 rounded-2xl bg-white/[0.04] border border-white/10 hover:border-[#C8582F]/60 hover:bg-white/[0.07] transition-colors"
                  >
                    <span className="shrink-0 w-10 h-10 rounded-xl bg-[#C8582F] flex items-center justify-center">
                      <Icon className="w-5 h-5 text-white" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center justify-between gap-2 text-[15px] font-bold">
                        {title}
                        <ArrowRight className="w-4 h-4 text-white/40 group-hover:text-[#C8582F] group-hover:translate-x-0.5 transition-all" />
                      </span>
                      <span className="mt-0.5 block text-[12.5px] leading-snug text-white/55">{description}</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          <div className="p-5 border-t border-white/10">
            <a
              href={whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full py-3 rounded-xl bg-[#25D366] hover:bg-[#1EBE5D] text-white text-sm font-bold flex items-center justify-center gap-2 transition-colors"
            >
              <MessageSquare className="w-4 h-4" />
              {selected ? `Chat about ${selected.name}` : 'Chat with the Live Market desk'}
            </a>
          </div>
        </aside>
      </div>
    </section>
  );
};

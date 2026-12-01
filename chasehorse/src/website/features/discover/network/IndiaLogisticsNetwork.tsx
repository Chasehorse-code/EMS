import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Search, ArrowUpDown, Route, Compass, X, MessageSquare, MapPin, Info, Truck, UserCheck, ArrowRight } from 'lucide-react';
import { LOGISTICS_LOCATIONS, KIND_LABELS, LogisticsLocation } from '../../../data/logisticsLocations';
import { findNearby } from '../../../lib/geoNetwork';
import { APP_CONFIG } from '../../../lib/config';
import { NetworkMap } from './NetworkMap';
import { roadRoute } from '../../../lib/roadRoute';
import { EnquiryModal } from '../../../components/ui/EnquiryModal';
import { NAV_DROPDOWNS } from '../../../data/navCards';

// Live Market options: same titles, descriptions and pages as the navbar's Live Market menu
const LIVE_MARKET_ICONS: Record<string, React.ElementType> = {
  '/live-market/book-truck': Truck,
  '/live-market/on-field-lead': UserCheck,
  '/live-market/tracking': Compass,
};
// Today Freight Index is left out here; it stays in the navbar's Live Market menu
const LIVE_MARKET = (NAV_DROPDOWNS['live-market']?.cards ?? []).filter((card) => card.path !== '/live-market/freight-index').map((card) => ({
  ...card,
  icon: LIVE_MARKET_ICONS[card.path] ?? ArrowRight,
}));

/** Nearby locations are listed within this distance of the selected point. */
const RADIUS_KM = 50;
const byId = new Map(LOGISTICS_LOCATIONS.map((l) => [l.id, l]));
const km = (n: number) => `${Math.round(n).toLocaleString('en-IN')} km`;

/** Search box with suggestions over all locations. */
const LocationSearch: React.FC<{
  placeholder: string;
  value?: LogisticsLocation;
  onPick: (l: LogisticsLocation) => void;
  onClear?: () => void;
}> = ({ placeholder, value, onPick, onClear }) => {
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);
  const results = useMemo(() => {
    const t = q.trim().toLowerCase();
    if (!t) return [];
    return LOGISTICS_LOCATIONS.filter((l) => l.name.toLowerCase().includes(t) || l.state.toLowerCase().includes(t))
      .sort((a, b) => Number(!a.name.toLowerCase().startsWith(t)) - Number(!b.name.toLowerCase().startsWith(t)))
      .slice(0, 7);
  }, [q]);

  if (value) {
    return (
      <div className="flex items-center gap-2 px-3 py-2.5 rounded-xl bg-white/[0.06] border border-white/10">
        <MapPin className="w-4 h-4 text-[#C8582F] shrink-0" />
        <div className="min-w-0 flex-1">
          <div className="text-sm font-semibold text-white truncate">{value.name}</div>
          <div className="text-[11px] text-white/45 truncate">{value.state}</div>
        </div>
        {onClear && (
          <button type="button" onClick={onClear} aria-label={`Clear ${value.name}`} className="p-1 rounded text-white/50 hover:text-white">
            <X className="w-4 h-4" />
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="relative">
      <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-white/40" />
      <input
        value={q}
        onChange={(e) => {
          setQ(e.target.value);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && results[0]) {
            onPick(results[0]);
            setQ('');
            setOpen(false);
          }
        }}
        placeholder={placeholder}
        aria-label={placeholder}
        className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-white/[0.06] border border-white/10 text-sm text-white placeholder:text-white/35 outline-none focus:border-[#C8582F]/70"
      />
      {open && results.length > 0 && (
        <ul className="absolute z-20 mt-1 w-full rounded-xl bg-[#1C1C1C] border border-white/10 shadow-2xl overflow-hidden">
          {results.map((l) => (
            <li key={l.id}>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => {
                  onPick(l);
                  setQ('');
                  setOpen(false);
                }}
                className="w-full text-left px-3 py-2 hover:bg-white/[0.06] flex items-center justify-between gap-2"
              >
                <span className="min-w-0">
                  <span className="block text-sm text-white truncate">{l.name}</span>
                  <span className="block text-[11px] text-white/45 truncate">{l.state}</span>
                </span>
                <span className="shrink-0 text-[10px] text-white/45">{KIND_LABELS[l.kinds[0]]}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};

const KindTags: React.FC<{ loc: LogisticsLocation }> = ({ loc }) => (
  <div className="flex flex-wrap gap-1">
    {loc.kinds.map((k) => (
      <span key={k} className="px-1.5 py-0.5 rounded bg-white/[0.07] text-[10px] text-white/60">
        {KIND_LABELS[k]}
      </span>
    ))}
  </div>
);


export const IndiaLogisticsNetwork: React.FC = () => {
  const [mode, setMode] = useState<'explore' | 'plan'>('explore');
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [originId, setOriginId] = useState<string | null>(null);
  const [destId, setDestId] = useState<string | null>(null);
  const [focus, setFocus] = useState<{ key: string; ids: string[] } | null>(null);


  const selected = selectedId ? byId.get(selectedId) : undefined;
  const origin = originId ? byId.get(originId) : undefined;
  const dest = destId ? byId.get(destId) : undefined;

  const nearby = useMemo(
    () => (selected ? findNearby(selected, LOGISTICS_LOCATIONS, RADIUS_KM) : []),
    [selected]
  );

  const road = useMemo(() => (origin && dest && origin.id !== dest.id ? roadRoute(origin, dest) : null), [origin, dest]);

  const focusOn = (ids: string[]) => setFocus({ key: `${ids.join('|')}-${Date.now()}`, ids });

  const selectLocation = (l: LogisticsLocation) => {
    if (mode === 'plan') {
      if (!originId) setOriginId(l.id);
      else if (!destId && l.id !== originId) setDestId(l.id);
      else if (l.id !== originId) setDestId(l.id);
      return;
    }
    setSelectedId(l.id);
    const near = findNearby(l, LOGISTICS_LOCATIONS, RADIUS_KM).map((r) => r.location.id);
    focusOn([l.id, ...near]);
  };

  // Fit the map to origin and destination
  const roadKey = road ? `${originId}|${destId}` : '';
  React.useEffect(() => {
    if (road && originId && destId) focusOn([originId, destId]);
  }, [roadKey]); // eslint-disable-line react-hooks/exhaustive-deps

  const switchMode = (m: 'explore' | 'plan') => {
    setMode(m);
    setHoveredId(null);
  };

  const [enquiryOpen, setEnquiryOpen] = useState(false);
  const routeSummary = road ? `${origin!.name} → ${dest!.name} by road (~${km(road.km)})` : '';
  const corridorDetails: Record<string, string> | undefined = road
    ? {
        From: `${origin!.name}, ${origin!.state}`,
        To: `${dest!.name}, ${dest!.state}`,
        'Path type': 'Road',
        Route: routeSummary,
      }
    : undefined;

  const enquiryUrl = road
    ? `https://wa.me/${APP_CONFIG.ENQUIRY_WHATSAPP_NUMBER}?text=${encodeURIComponent(
        [
          'Hi Chasehorse team! I planned a route on the India Logistics Network on your website.',
          '',
          `From: ${origin!.name}, ${origin!.state}`,
          `To: ${dest!.name}, ${dest!.state}`,
          'Path type: Road',
          `Route: ${routeSummary}`,
          '',
          'Please share how Chasehorse can support this route.',
        ].join('\n')
      )}`
    : '';

  // Map highlighting per mode
  const highlight =
    mode === 'explore'
      ? { selectedId, emphasisIds: new Set(nearby.map((n) => n.location.id)), radiusKm: RADIUS_KM }
      : {
          stopIds: [originId, destId].filter(Boolean) as string[],
          route: road?.points,
          routeVia: road?.via,
        };

  const hubCount = LOGISTICS_LOCATIONS.filter((l) => l.chasehorseHub).length;

  return (
    <section className="space-y-5">
      <div className="space-y-1.5">
        <span className="text-xs font-mono uppercase tracking-widest text-[#C8582F] font-bold">● Network discovery</span>
        <h2 className="text-2xl sm:text-3xl font-extrabold text-[#171717] tracking-tight">India Logistics Network</h2>
        <p className="text-sm text-[#625E58] max-w-2xl">
          Explore logistics locations, operational hubs, and potential network opportunities across India.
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
            {...highlight}
          />
        </div>

        {/* Panel */}
        <aside className="lg:col-span-4 flex flex-col text-white lg:h-[720px]">
          <div className="p-4 border-b border-white/10 space-y-3">
            <div role="tablist" className="grid grid-cols-2 p-1 rounded-xl bg-white/[0.05]">
              {([
                { id: 'explore', label: 'Explore', icon: Compass },
                { id: 'plan', label: 'Plan a path', icon: Route },
              ] as const).map(({ id, label, icon: Icon }) => (
                <button
                  key={id}
                  role="tab"
                  aria-selected={mode === id}
                  type="button"
                  onClick={() => switchMode(id)}
                  className={`flex items-center justify-center gap-1.5 py-2 rounded-lg text-sm font-bold transition-colors ${
                    mode === id ? 'bg-white text-[#141414]' : 'text-white/60 hover:text-white'
                  }`}
                >
                  <Icon className="w-4 h-4" /> {label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-4 space-y-4">
            {mode === 'explore' ? (
              <>
                <LocationSearch placeholder="Search a city, port or industrial area" onPick={selectLocation} />

                {selected ? (
                  <div className="space-y-4">
                    <div className="rounded-2xl bg-white/[0.04] border border-white/10 p-4 space-y-2.5">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="text-lg font-extrabold leading-tight">{selected.name}</div>
                          <div className="text-xs text-white/50">{selected.state}</div>
                        </div>
                        <button type="button" onClick={() => setSelectedId(null)} aria-label="Clear selection" className="p-1 text-white/40 hover:text-white">
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                      <KindTags loc={selected} />
                      <div
                        className={`text-[11px] font-semibold ${selected.chasehorseHub ? 'text-[#DB8160]' : 'text-white/50'}`}
                      >
                        {selected.chasehorseHub ? '● Chasehorse operating hub city' : '○ Potential network location — not a Chasehorse facility'}
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setOriginId(selected.id);
                          setDestId(null);
                          switchMode('plan');
                        }}
                        className="w-full mt-1 py-2 rounded-lg bg-white/[0.08] hover:bg-white/[0.14] text-xs font-bold flex items-center justify-center gap-1.5"
                      >
                        <Route className="w-3.5 h-3.5" /> Plan a path from here
                      </button>
                    </div>

                    <div className="space-y-2">
                      <div className="flex items-baseline justify-between">
                        <h4 className="text-sm font-bold">Within {RADIUS_KM} km</h4>
                        <span className="text-xs text-white/45">{nearby.length} locations</span>
                      </div>
                      {nearby.length === 0 ? (
                        <p className="text-xs text-white/45">
                          No mapped locations within {RADIUS_KM} km.
                        </p>
                      ) : (
                        <ul className="space-y-1">
                          {nearby.map(({ location: l, distanceKm }) => (
                            <li key={l.id}>
                              <button
                                type="button"
                                onClick={() => selectLocation(l)}
                                onMouseEnter={() => setHoveredId(l.id)}
                                onMouseLeave={() => setHoveredId(null)}
                                className="w-full flex items-center justify-between gap-3 px-3 py-2 rounded-lg hover:bg-white/[0.05] text-left"
                              >
                                <span className="min-w-0">
                                  <span className="block text-sm font-semibold truncate">{l.name}</span>
                                  <span className="block text-[11px] text-white/45 truncate">{l.kinds.map((k) => KIND_LABELS[k]).join(' · ')}</span>
                                </span>
                                <span className="shrink-0 text-xs font-mono text-[#DB8160]">{km(distanceKm)}</span>
                              </button>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="space-y-3 text-sm text-white/60">
                    <p>Select any point on the map, or search, to discover locations within {RADIUS_KM} km.</p>
                    <div className="grid grid-cols-2 gap-2 text-xs">
                      <div className="rounded-xl bg-white/[0.04] border border-white/10 p-3">
                        <div className="text-xl font-black text-white">{LOGISTICS_LOCATIONS.length}</div>
                        <div className="text-white/45">Mapped locations</div>
                      </div>
                      <div className="rounded-xl bg-white/[0.04] border border-white/10 p-3">
                        <div className="text-xl font-black text-[#DB8160]">{hubCount}</div>
                        <div className="text-white/45">Chasehorse hub cities</div>
                      </div>
                    </div>
                  </div>
                )}
              </>
            ) : (
              <>
                <div className="space-y-2">
                  <LocationSearch placeholder="From — city or location" value={origin} onPick={(l) => setOriginId(l.id)} onClear={() => setOriginId(null)} />
                  <div className="flex justify-center">
                    <button
                      type="button"
                      aria-label="Swap origin and destination"
                      onClick={() => {
                        setOriginId(destId);
                        setDestId(originId);
                      }}
                      className="p-1.5 rounded-lg bg-white/[0.06] text-white/60 hover:text-white"
                    >
                      <ArrowUpDown className="w-4 h-4" />
                    </button>
                  </div>
                  <LocationSearch placeholder="To — city or location" value={dest} onPick={(l) => setDestId(l.id)} onClear={() => setDestId(null)} />
                </div>

                {!road ? (
                  <p className="text-sm text-white/55">
                    Choose two locations, search above or tap points on the map.
                  </p>
                ) : (
                  <div className="space-y-4">
                    <div className="flex items-center gap-3 p-3 rounded-xl border border-[#C8582F] bg-[#C8582F]/10">
                      <span className="shrink-0 w-9 h-9 rounded-lg bg-[#C8582F] flex items-center justify-center">
                        <Truck className="w-4 h-4 text-white" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm font-bold">Road</span>
                        <span className="block text-[11px] text-white/50 truncate">FTL / part-load truck, door to door</span>
                      </span>
                      <span className="shrink-0 text-sm font-black">~{km(road.km)}</span>
                    </div>

                    <p className="flex gap-2 text-[11px] text-white/45 leading-relaxed">
                      <Info className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                      Route follows the main national highways. Distance is indicative, not a quote.
                    </p>

                    <button
                      type="button"
                      onClick={() => setEnquiryOpen(true)}
                      className="w-full py-3 rounded-xl bg-[#C8582F] hover:bg-[#B44C27] text-white text-sm font-bold flex items-center justify-center gap-2 transition-colors"
                    >
                      <MessageSquare className="w-4 h-4" /> Enquire about this route
                    </button>
                    <a
                      href={enquiryUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="block text-center text-[11px] font-bold text-[#25D366] hover:underline"
                    >
                      or chat about it on WhatsApp
                    </a>
                  </div>
                )}
              </>
            )}
          </div>
        </aside>

        {/* Live Market options, below the map in the same card */}
        <div className="lg:col-span-12 border-t border-white/10 p-4 sm:p-5 text-white">
          <span className="block pb-3 text-[10px] font-mono font-bold uppercase tracking-widest text-[#C8582F]">Live Market</span>
          <ul className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-stretch">
            {LIVE_MARKET.map(({ title, description, path, icon: Icon }) => (
              <li key={path} className="flex">
                <Link
                  to={path}
                  className="group flex-1 flex flex-col gap-2 p-4 rounded-xl bg-white/[0.04] border border-white/10 hover:border-[#C8582F]/60 hover:bg-white/[0.07] transition-colors"
                >
                  <span className="flex items-center justify-between">
                    <span className="w-10 h-10 rounded-xl bg-[#C8582F] flex items-center justify-center">
                      <Icon className="w-5 h-5 text-white" />
                    </span>
                    <ArrowRight className="w-4 h-4 text-white/40 group-hover:text-[#C8582F] group-hover:translate-x-0.5 transition-all" />
                  </span>
                  <span className="text-sm font-bold leading-tight">{title}</span>
                  <span className="text-xs leading-snug text-white/55">{description}</span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </div>

      <EnquiryModal
        isOpen={enquiryOpen}
        onClose={() => setEnquiryOpen(false)}
        title="Enquire about this route"
        defaultService="India Logistics Network corridor"
        formType="NETWORK_ENQUIRY"
        extraDetails={corridorDetails}
      />
    </section>
  );
};

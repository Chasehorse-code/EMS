import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Search, Route, Compass, X, MessageSquare, MapPin, Truck, UserCheck, ArrowRight } from 'lucide-react';
import { LOGISTICS_LOCATIONS, KIND_LABELS, LogisticsLocation } from '../../../data/logisticsLocations';
import { findNearby } from '../../../lib/geoNetwork';
import { APP_CONFIG } from '../../../lib/config';
import { NetworkMap } from './NetworkMap';
import { roadRoute } from '../../../lib/roadRoute';
import { EnquiryModal } from '../../../components/ui/EnquiryModal';
import { NAV_DROPDOWNS } from '../../../data/navCards';
import { nearbyCountsFor } from '../../../data/networkNearby';
import { matchLocation } from '../../live-market/BookTruckRouteMap';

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
const RADII = [25, 50, 100] as const;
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

/** Free-text destination: type any place in India; mapped locations are offered as suggestions. */
const DestinationInput: React.FC<{ value: string; onChange: (v: string) => void }> = ({ value, onChange }) => {
  const [open, setOpen] = useState(false);
  const results = useMemo(() => {
    const t = value.trim().toLowerCase();
    if (!t) return [];
    return LOGISTICS_LOCATIONS.filter((l) => l.name.toLowerCase().includes(t) || l.state.toLowerCase().includes(t))
      .filter((l) => l.name.toLowerCase() !== t)
      .sort((a, b) => Number(!a.name.toLowerCase().startsWith(t)) - Number(!b.name.toLowerCase().startsWith(t)))
      .slice(0, 6);
  }, [value]);

  return (
    <div className="relative">
      <MapPin className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[#C8582F]" />
      <input
        value={value}
        onChange={(e) => {
          onChange(e.target.value);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        placeholder="To: type any city or place in India"
        aria-label="Destination"
        className="w-full pl-9 pr-8 py-2.5 rounded-xl bg-white/[0.06] border border-white/10 text-sm text-white placeholder:text-white/35 outline-none focus:border-[#C8582F]/70"
      />
      {value && (
        <button type="button" onClick={() => onChange('')} aria-label="Clear destination" className="absolute right-2 top-1/2 -translate-y-1/2 p-1 rounded text-white/50 hover:text-white">
          <X className="w-4 h-4" />
        </button>
      )}
      {open && results.length > 0 && (
        <ul className="absolute z-20 mt-1 w-full rounded-xl bg-[#1C1C1C] border border-white/10 shadow-2xl overflow-hidden">
          {results.map((l) => (
            <li key={l.id}>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => {
                  onChange(l.name);
                  setOpen(false);
                }}
                className="w-full text-left px-3 py-2 hover:bg-white/[0.06]"
              >
                <span className="block text-sm text-white truncate">{l.name}</span>
                <span className="block text-[11px] text-white/45 truncate">{l.state}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};

export const IndiaLogisticsNetwork: React.FC<{
  /** Location to open with (e.g. the city passed to the Deploy On-Field Lead page). */
  initialLocationId?: string;
  /** Scroll the map card fully into view when the page opens (the CH India Network page). */
  scrollIntoViewOnOpen?: boolean;
}> = ({ initialLocationId, scrollIntoViewOnOpen }) => {
  // On the CH India Network page, show the whole map and panel (not cut off below the screen).
  React.useEffect(() => {
    if (!scrollIntoViewOnOpen) return;
    const t = window.setTimeout(() => {
      const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      document.getElementById('network-map-card')?.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
    }, 150);
    return () => window.clearTimeout(t);
  }, [scrollIntoViewOnOpen]);

  /** Radius only changes the circle and highlighted points on the map. */
  const [radius, setRadius] = useState<number>(50);
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [originId, setOriginId] = useState<string | null>(null);
  /** Destination is free text (any place in India); if it matches a mapped location the road route is drawn. */
  const [destText, setDestText] = useState('');
  const [focus, setFocus] = useState<{ key: string; ids: string[] } | null>(null);
  const [enquiryOpen, setEnquiryOpen] = useState(false);

  const selected = selectedId ? byId.get(selectedId) : undefined;
  const origin = originId ? byId.get(originId) : undefined;
  const dest = useMemo(() => (destText.trim() ? matchLocation(destText) : undefined), [destText]);
  const destId = dest?.id ?? null;
  const destLabel = dest ? `${dest.name}, ${dest.state}` : destText.trim();

  const nearby = useMemo(() => (selected ? findNearby(selected, LOGISTICS_LOCATIONS, radius) : []), [selected, radius]);
  const emphasisIds = useMemo(() => new Set(nearby.map((n) => n.location.id)), [nearby]);
  const road = useMemo(() => (origin && dest && origin.id !== dest.id ? roadRoute(origin, dest) : null), [origin, dest]);

  const focusOn = (ids: string[]) => setFocus({ key: `${ids.join('|')}-${Date.now()}`, ids });

  /** Clicking the map or a search result explores that location: details plus everything within the radius. */
  const selectLocation = (l: LogisticsLocation) => {
    setSelectedId(l.id);
    focusOn([l.id, ...findNearby(l, LOGISTICS_LOCATIONS, radius).map((r) => r.location.id)]);
  };

  const changeRadius = (r: number) => {
    setRadius(r);
    if (selected) focusOn([selected.id, ...findNearby(selected, LOGISTICS_LOCATIONS, r).map((n) => n.location.id)]);
  };

  // Open on a given location (e.g. from the Deploy On-Field Lead page)
  React.useEffect(() => {
    const l = initialLocationId ? byId.get(initialLocationId) : undefined;
    if (l) selectLocation(l);
  }, [initialLocationId]); // eslint-disable-line react-hooks/exhaustive-deps

  // Fit the map to origin and destination once both are set
  const roadKey = road ? `${originId}|${destId}` : '';
  React.useEffect(() => {
    if (road && originId && destId) focusOn([originId, destId]);
  }, [roadKey]); // eslint-disable-line react-hooks/exhaustive-deps

  const hasPath = Boolean(origin && destText.trim());
  /** Live Market links carry the route (Book Truck) or the city (Deploy) entered on the map. */
  const city = origin ?? selected;
  const liveMarketLink = (path: string) => {
    if (path === '/live-market/book-truck' && hasPath)
      return `${path}?from=${encodeURIComponent(origin!.name)}&to=${encodeURIComponent(destText.trim())}`;
    if (path === '/live-market/on-field-lead' && city)
      return `${path}?city=${encodeURIComponent(city.name)}&loc=${encodeURIComponent(city.id)}`;
    return path;
  };
  const routeSummary = hasPath
    ? `${origin!.name} → ${road ? dest!.name : destText.trim()} by road${road ? ` (~${km(road.km)})` : ''}`
    : '';
  const corridorDetails: Record<string, string> | undefined = hasPath
    ? { From: `${origin!.name}, ${origin!.state}`, To: destLabel, 'Path type': 'Road', Route: routeSummary }
    : undefined;
  const enquiryUrl = hasPath
    ? `https://wa.me/${APP_CONFIG.ENQUIRY_WHATSAPP_NUMBER}?text=${encodeURIComponent(
        [
          'Hi Chasehorse team! I planned a route on the CH India Network on your website.',
          '',
          `From: ${origin!.name}, ${origin!.state}`,
          `To: ${destLabel}`,
          'Path type: Road',
          `Route: ${routeSummary}`,
          '',
          'Please share how Chasehorse can support this route.',
        ].join('\n')
      )}`
    : '';

  // Nearby counts: route origin + destination added together when both are mapped cities,
  // otherwise the selected city (or the route origin). Hidden until a city is entered.
  const statCities: LogisticsLocation[] =
    origin && dest && origin.id !== dest.id ? [origin, dest] : selected ? [selected] : origin ? [origin] : [];
  const counts = useMemo(
    () => nearbyCountsFor(statCities, radius),
    [statCities.map((c) => c.id).join('|'), radius] // eslint-disable-line react-hooks/exhaustive-deps
  );
  const near = statCities.length > 0;
  const NETWORK_STATS: { value: number; label: string; accent?: boolean }[] = [
    { value: counts.leads, label: 'Nearby leads', accent: true },
    { value: counts.trucks, label: 'Nearby trucks' },
    { value: counts.terminals, label: 'Nearby terminals' },
    { value: counts.locations, label: 'Locations in range', accent: true },
  ];

  return (
    <section className="space-y-5">
      <div className="space-y-1.5">
        <span className="text-xs font-mono uppercase tracking-widest text-[#C8582F] font-bold">● Network discovery</span>
        <h2 className="text-2xl sm:text-3xl font-extrabold text-[#171717] tracking-tight">CH India Network</h2>
        <p className="text-sm text-[#625E58] max-w-2xl">
          Explore logistics locations, operational hubs, and potential network opportunities across India.
        </p>
      </div>

      {/* Hero "Live" button scrolls here; heights fit the screen so the whole map shows */}
      <div id="network-map-card" className="scroll-mt-20 rounded-3xl overflow-hidden border border-[#2A2A2A] bg-[#0E0E0E] shadow-2xl grid grid-cols-1 lg:grid-cols-12">
        {/* Map */}
        <div className="lg:col-span-7 h-[480px] sm:h-[600px] lg:h-[min(760px,calc(100svh-6rem))] border-b lg:border-b-0 lg:border-r border-white/10">
          <NetworkMap
            locations={LOGISTICS_LOCATIONS}
            hoveredId={hoveredId}
            onHover={setHoveredId}
            onSelect={selectLocation}
            focus={focus}
            selectedId={selectedId}
            emphasisIds={emphasisIds}
            radiusKm={radius}
            stopIds={[originId, destId].filter(Boolean) as string[]}
            route={road?.points}
            routeVia={road?.via}
          />
        </div>

        {/* Panel beside the map: Find Us Near You and the route (step 1), Live Market (step 2) pinned at the bottom */}
        <aside className="lg:col-span-5 flex flex-col text-white lg:h-[min(760px,calc(100svh-6rem))]">
          <div className="flex-1 overflow-y-auto p-4 space-y-4">
            {/* Find Us Near You */}
            <div className="space-y-2.5">
              <h3 className="flex items-center gap-1.5 text-sm font-bold">
                <Compass className="w-4 h-4 text-[#C8582F]" /> Find Us Near You
              </h3>

              <LocationSearch placeholder="Search a city, port or industrial area" onPick={selectLocation} />

              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] text-white/45">Search radius</span>
                <div role="radiogroup" aria-label="Radius shown on the map" className="flex items-center gap-0.5 p-0.5 rounded-lg bg-white/[0.06]">
                  {RADII.map((r) => (
                    <button
                      key={r}
                      type="button"
                      role="radio"
                      aria-checked={radius === r}
                      onClick={() => changeRadius(r)}
                      className={`px-2.5 py-1 rounded-md text-[11px] font-bold whitespace-nowrap transition-colors ${
                        radius === r ? 'bg-[#C8582F] text-white' : 'text-white/60 hover:text-white'
                      }`}
                    >
                      {r} km
                    </button>
                  ))}
                </div>
              </div>

              {/* Once a route is started its From box shows the city, so the card is hidden */}
              {selected && !origin ? (
                <div className="space-y-3">
                  <div className="rounded-xl bg-white/[0.04] border border-white/10 p-2.5 space-y-2">
                    <div className="flex items-center gap-2">
                      <MapPin className={`w-4 h-4 shrink-0 ${selected.chasehorseHub ? 'text-[#DB8160]' : 'text-white/40'}`} />
                      <span className="min-w-0 flex-1 truncate text-sm">
                        <span className="font-bold">{selected.name}</span>
                        <span className="text-white/45">, {selected.state}</span>
                      </span>
                      <button type="button" onClick={() => setSelectedId(null)} aria-label="Clear selection" className="shrink-0 p-0.5 text-white/40 hover:text-white">
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setOriginId(selected.id);
                        setDestText('');
                      }}
                      className="w-full py-1.5 rounded-lg bg-[#C8582F] hover:bg-[#B44C27] text-[11px] font-bold flex items-center justify-center gap-1"
                    >
                      <Route className="w-3.5 h-3.5" /> Plan a route
                    </button>
                  </div>
                </div>
              ) : null}

              {/* Four counts: within the radius of the entered city (both cities added together on a route) */}
              {near && (
              <div className="text-xs text-white/60 space-y-1.5">
                <div className="text-[11px] text-white/45">
                  Within {radius} km of {statCities.map((c) => c.name).join(' + ')}
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {NETWORK_STATS.map(({ value, label, accent }) => (
                    <div key={label} className="rounded-xl bg-white/[0.04] border border-white/10 px-2.5 py-1.5">
                      <div className={`text-base font-black ${accent ? 'text-[#DB8160]' : 'text-white'}`}>{value.toLocaleString('en-IN')}</div>
                      <div className="text-white/45">{label}</div>
                    </div>
                  ))}
                </div>
              </div>
              )}
            </div>

            {/* Path: starts from the place picked in Find Us Near You; the destination is typed */}
            {origin && (
            <div className="space-y-2.5 pt-4 border-t border-white/10">
              <div className="flex items-center justify-between">
                <h3 className="flex items-center gap-1.5 text-sm font-bold">
                  <Route className="w-4 h-4 text-[#C8582F]" /> Your route
                </h3>
                <button
                  type="button"
                  onClick={() => {
                    setOriginId(null);
                    setDestText('');
                  }}
                  className="text-[11px] font-bold text-white/50 hover:text-white"
                >
                  Clear
                </button>
              </div>
              <div className="space-y-1.5">
                <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-white/[0.06] border border-white/10 text-sm">
                  <span className="text-[11px] text-white/45 w-8">From</span>
                  <span className="font-semibold truncate">{origin.name}</span>
                </div>
                <DestinationInput value={destText} onChange={setDestText} />
              </div>

              {!destText.trim() ? (
                <p className="text-[11px] text-white/45">Enter where it is going to enquire about this route.</p>
              ) : (
                /* Step 1: enquire. Step 2 (book a truck, deploy) is the Live Market list below. */
                <div className="space-y-2.5">
                  <div className="flex items-center gap-2">
                    <span className="shrink-0 w-5 h-5 rounded-full bg-[#C8582F] text-[11px] font-bold flex items-center justify-center">1</span>
                    <span className="text-[13px] font-bold">Enquire about this route</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setEnquiryOpen(true)}
                    className="w-full py-2.5 rounded-xl bg-[#C8582F] hover:bg-[#B44C27] text-white text-sm font-bold flex items-center justify-center gap-2 transition-colors"
                  >
                    <MessageSquare className="w-4 h-4" /> Send enquiry
                  </button>
                  <a href={enquiryUrl} target="_blank" rel="noopener noreferrer" className="block text-center text-[11px] font-bold text-[#25D366] hover:underline">
                    or chat about it on WhatsApp
                  </a>
                  <p className="hidden lg:block text-[11px] text-white/45">Next: book a truck or deploy a lead from Live Market below.</p>
                </div>
              )}
            </div>
            )}
          </div>

          {/* Live Market pinned at the bottom: Book Truck Now, Deploy On-Field Lead, Live Fleet Tracking.
              With a route entered this is step 2, and the links carry the route / city. */}
          <div id="network-live-market" className="border-t border-white/10 p-4 space-y-2.5 scroll-mt-24">
            {hasPath ? (
              <div className="space-y-0.5">
                <div className="flex items-center gap-2">
                  <span className="shrink-0 w-5 h-5 rounded-full bg-[#C8582F] text-[11px] font-bold flex items-center justify-center">2</span>
                  <span className="text-[13px] font-bold">Book or deploy</span>
                </div>
                <p className="pl-7 text-[11px] text-white/45 truncate">{routeSummary.split(' by road')[0]}</p>
              </div>
            ) : (
              <h3 className="flex items-center gap-1.5 text-sm font-bold">
                <Truck className="w-4 h-4 text-[#C8582F]" /> Live Market
              </h3>
            )}
            <ul className="space-y-1.5">
              {LIVE_MARKET.map(({ title, short, path, icon: Icon }) => (
                <li key={path}>
                  <Link
                    to={liveMarketLink(path)}
                    className="group flex items-center gap-2.5 p-2.5 rounded-xl bg-white/[0.04] border border-white/10 hover:border-[#C8582F]/60 hover:bg-white/[0.07] transition-colors"
                  >
                    <span className="shrink-0 w-7 h-7 rounded-lg bg-[#C8582F] flex items-center justify-center">
                      <Icon className="w-3.5 h-3.5 text-white" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-[12px] font-bold leading-tight">{title}</span>
                      <span className="block mt-0.5 text-[10px] leading-snug text-white/50">{short}</span>
                    </span>
                    <ArrowRight className="shrink-0 w-3.5 h-3.5 text-white/40 group-hover:text-[#C8582F] group-hover:translate-x-0.5 transition-all" />
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </aside>
      </div>

      <EnquiryModal
        isOpen={enquiryOpen}
        onClose={() => setEnquiryOpen(false)}
        title="Enquire about this route"
        defaultService="CH India Network corridor"
        formType="NETWORK_ENQUIRY"
        extraDetails={corridorDetails}
      />
    </section>
  );
};

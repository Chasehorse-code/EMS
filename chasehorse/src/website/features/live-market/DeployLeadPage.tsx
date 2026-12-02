import React, { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { MapPin, X } from 'lucide-react';
import { DEPLOY_LEAD_FORM } from '../../data/serviceForms';
import { ServiceFormCard } from '../../components/forms/ServiceForm';
import { LOGISTICS_LOCATIONS } from '../../data/logisticsLocations';
import type { LogisticsLocation } from '../../data/logisticsLocations';
import { findNearby } from '../../lib/geoNetwork';
import { NetworkMap } from '../discover/network/NetworkMap';
import { matchLocation } from './BookTruckRouteMap';

const RADII = [25, 50, 100] as const;
const byId = new Map(LOGISTICS_LOCATIONS.map((l) => [l.id, l]));

/** India map shown beside the Deploy On-Field Lead form. The radius only changes what is shown on the map. */
const DeployMap: React.FC<{ initialId?: string; typedLocation?: string }> = ({ initialId, typedLocation }) => {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [radius, setRadius] = useState<number>(50);
  const [focus, setFocus] = useState<{ key: string; ids: string[] } | null>(null);

  const selected = selectedId ? byId.get(selectedId) : undefined;
  const nearby = useMemo(() => (selected ? findNearby(selected, LOGISTICS_LOCATIONS, radius) : []), [selected, radius]);
  const emphasisIds = useMemo(() => new Set(nearby.map((n) => n.location.id)), [nearby]);

  const show = (l: LogisticsLocation, r = radius) => {
    setSelectedId(l.id);
    const ids = [l.id, ...findNearby(l, LOGISTICS_LOCATIONS, r).map((n) => n.location.id)];
    setFocus({ key: `${ids.join('|')}-${Date.now()}`, ids });
  };

  useEffect(() => {
    const l = initialId ? byId.get(initialId) : undefined;
    if (l) show(l);
  }, [initialId]); // eslint-disable-line react-hooks/exhaustive-deps

  // Follow the town typed in the form's Location field (short pause so the map doesn't jump on every key)
  useEffect(() => {
    const text = (typedLocation ?? '').trim();
    if (text.length < 3) return;
    const t = setTimeout(() => {
      const l = matchLocation(text);
      if (l && l.id !== selectedId) show(l);
    }, 400);
    return () => clearTimeout(t);
  }, [typedLocation]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="flex flex-col h-full rounded-3xl overflow-hidden border border-[#2A2A2A] bg-[#0E0E0E] shadow-sm text-white">
      <div className="flex items-center justify-between gap-2 px-3 py-2.5 border-b border-white/10">
        <span className="min-w-0 flex items-center gap-1.5 text-sm truncate">
          <MapPin className="w-4 h-4 shrink-0 text-[#C8582F]" />
          {selected ? (
            <>
              <span className="font-bold truncate">{selected.name}</span>
              <button type="button" onClick={() => setSelectedId(null)} aria-label="Clear selection" className="p-0.5 text-white/40 hover:text-white">
                <X className="w-3.5 h-3.5" />
              </button>
            </>
          ) : (
            <span className="text-white/60">India Logistics Network</span>
          )}
        </span>
        <div role="radiogroup" aria-label="Radius shown on the map" className="shrink-0 flex items-center gap-0.5 p-0.5 rounded-lg bg-white/[0.06]">
          {RADII.map((r) => (
            <button
              key={r}
              type="button"
              role="radio"
              aria-checked={radius === r}
              onClick={() => {
                setRadius(r);
                if (selected) show(selected, r);
              }}
              className={`px-2 py-1 rounded-md text-[11px] font-bold transition-colors ${
                radius === r ? 'bg-[#C8582F] text-white' : 'text-white/60 hover:text-white'
              }`}
            >
              {r} km
            </button>
          ))}
        </div>
      </div>
      <div className="h-[360px] sm:h-[460px] lg:h-auto lg:flex-1 lg:min-h-0">
        <NetworkMap
          compact
          locations={LOGISTICS_LOCATIONS}
          hoveredId={hoveredId}
          onHover={setHoveredId}
          onSelect={(l) => show(l)}
          focus={focus}
          selectedId={selectedId}
          emphasisIds={emphasisIds}
          radiusKm={radius}
        />
      </div>
    </div>
  );
};

/** Deploy On-Field Lead: the form with the India map beside it. ?city=&loc= (from the home map) pre-fill the location. */
export const DeployLeadPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const city = searchParams.get('city') ?? '';
  const locId = searchParams.get('loc') ?? undefined;
  const [typedLocation, setTypedLocation] = useState(city);

  return (
    <div className="w-full bg-white py-10 lg:py-16">
      {/* Desktop: title + form on the left, map on the right from the very top. Phones: title, map, form. */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-x-8 lg:gap-y-8">
        <div className="lg:col-span-7 lg:col-start-1 lg:row-start-1 space-y-2">
          <div className="inline-flex items-center px-3 py-1 rounded-full bg-white text-[#C8582F] text-xs font-mono font-bold uppercase border border-[#E2DED5]">
            Rapid field supervision dispatch
          </div>
          <h1 className="text-3xl sm:text-5xl font-extrabold text-[#171717]">Deploy On-Field Lead</h1>
          <p className="text-sm text-[#625E58] max-w-2xl">
            Certified logistics supervisors, dock inspectors and GST checkpoint coordinators, sent to your facility or loading dock.
          </p>
        </div>

        <aside className="lg:col-span-5 lg:col-start-8 lg:row-start-1 lg:row-span-2 lg:sticky lg:top-24 lg:self-start lg:h-[calc(100svh-8rem)] lg:max-h-[820px]">
          <DeployMap initialId={locId} typedLocation={typedLocation} />
        </aside>

        <div className="lg:col-span-7 lg:col-start-1 lg:row-start-2">
          <ServiceFormCard
            key={city}
            def={DEPLOY_LEAD_FORM}
            initialValues={city ? { location: city } : undefined}
            onValuesChange={(v) => setTypedLocation(v.location ?? '')}
          />
        </div>
      </div>
    </div>
  );
};

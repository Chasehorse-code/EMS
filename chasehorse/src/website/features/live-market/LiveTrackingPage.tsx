import React, { useState, useEffect, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Truck, Compass, Search, ShieldCheck, Clock, AlertTriangle, Info } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { TrackingAccessFlow } from './TrackingAccessFlow';
import { sameVehicleOrRef, vehicleQueryProblem } from './trackingAccess';
import { LiveTruckRouteMap } from '@/components/tracking/LiveTruckRouteMap';
import { IndiaOrangeNetworkMap } from '@/components/tracking/IndiaOrangeNetworkMap';
import { useTms } from '@/context/TmsContext';
import { type TmsTrip } from '@/api/tmsData';

export const LiveTrackingPage: React.FC = () => {
  const { data, loading: tmsLoading } = useTms();
  const { user } = useAuth();
  const signedIn = Boolean(user);
  const [searchParams, setSearchParams] = useSearchParams();
  const initialMode = searchParams.get('mode') === 'network' ? 'network' : 'corridor';
  const [viewMode, setViewMode] = useState<'corridor' | 'network'>(initialMode);
  const [searchRef, setSearchRef] = useState(searchParams.get('ref') || '');
  // The vehicle number / reference last searched (validated), or '' for no search.
  const [searched, setSearched] = useState(() => {
    const ref = searchParams.get('ref') || '';
    return ref && !vehicleQueryProblem(ref) ? ref.toUpperCase() : '';
  });
  const [problem, setProblem] = useState<string | null>(null);

  useEffect(() => {
    const mode = searchParams.get('mode');
    if (mode === 'network' || mode === 'corridor') {
      setViewMode(mode);
    }
  }, [searchParams]);

  const handleModeChange = (mode: 'corridor' | 'network') => {
    setViewMode(mode);
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      next.set('mode', mode);
      return next;
    });
  };

  // A search returns ONLY an exact vehicle / reference belonging to this verified, signed-in user.
  // Until a shipment relationship is verified, no shipment/driver/route details are shown — only the India map.
  const match: TmsTrip | null = useMemo(
    () => (searched && signedIn ? data.trips.find((t) => sameVehicleOrRef(searched, t)) ?? null : null),
    [searched, signedIn, data.trips],
  );

  const verifiedTrip = Boolean(searched && signedIn && match);

  const minutesSincePing = match?.last_ping_at
    ? Math.round((Date.now() - new Date(match.last_ping_at).getTime()) / 60000)
    : null;

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const issue = vehicleQueryProblem(searchRef);
    setProblem(issue);
    if (issue) return;
    const value = searchRef.trim().toUpperCase();
    setSearched(value);
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      next.set('ref', value);
      return next;
    });
  };

  const nextPath = `/live-market/tracking?ref=${encodeURIComponent(searched)}`;

  return (
    <div className="w-full bg-white py-10 lg:py-16">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
        {/* Header section */}
        <div className="space-y-3">
          <div className="inline-flex items-center space-x-2 px-3 py-1 rounded-full bg-white text-[#D9531E] text-xs font-mono font-bold uppercase border border-[#E2DED5]">
            <span className="w-2 h-2 rounded-full bg-[#D9531E] animate-pulse" />
            <span>REAL-TIME FLEET TELEMETRY</span>
          </div>

          <h1 className="text-3xl sm:text-5xl font-extrabold text-[#171717] tracking-tight">
            Live Truck & Shipment Tracking
          </h1>
        </div>

        {/* Tracking Search & Mode Switcher Bar */}
        <div className="bg-white rounded-2xl p-4 sm:p-5 border border-[#E2DED5] shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
          <form onSubmit={handleSearch} className="flex-1 w-full flex flex-col sm:flex-row items-stretch sm:items-center gap-2 max-w-xl">
            <div className="relative flex-1">
              <Search className="absolute left-3.5 top-3.5 w-4 h-4 text-[#8C887B]" />
              <input
                type="text"
                id="tracking-query"
                aria-label="Vehicle number or shipment reference"
                aria-invalid={Boolean(problem)}
                placeholder="Enter vehicle number or shipment ref to verify & track…"
                value={searchRef}
                onChange={(e) => { setSearchRef(e.target.value); setProblem(null); }}
                className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-[#E2DED5] text-sm focus:outline-none focus:border-[#D9531E]"
              />
            </div>
            <button
              type="submit"
              className="px-5 py-2.5 rounded-xl bg-[#D9531E] text-white text-sm font-bold hover:bg-[#C24514] transition-colors shrink-0"
            >
              Track
            </button>
          </form>

          {/* Show route vs network switcher only after shipment relationship is verified */}
          {verifiedTrip ? (
            <div className="flex flex-wrap items-center gap-2 bg-[#F4F1EA] p-1.5 rounded-xl w-full md:w-auto justify-center">
              <button
                type="button"
                onClick={() => handleModeChange('corridor')}
                className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-bold transition-all ${
                  viewMode === 'corridor'
                    ? 'bg-white text-[#D9531E] shadow-sm'
                    : 'text-[#625E58] hover:text-[#171717]'
                }`}
              >
                <Compass className="w-3.5 h-3.5" />
                Live Delivery Route (2 Locations)
              </button>

              <button
                type="button"
                onClick={() => handleModeChange('network')}
                className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-bold transition-all ${
                  viewMode === 'network'
                    ? 'bg-[#141412] text-[#D9531E] shadow-sm'
                    : 'text-[#625E58] hover:text-[#171717]'
                }`}
              >
                <Truck className="w-3.5 h-3.5" />
                Pan-India Orange Map
              </button>
            </div>
          ) : (
            <div className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-[#F4F1EA] text-xs font-bold text-[#625E58]">
              <ShieldCheck className="w-4 h-4 text-[#D9531E]" />
              <span>Pan-India Network · Verify shipment to view live route</span>
            </div>
          )}
        </div>

        {problem && (
          <p role="alert" className="flex items-start gap-2 text-sm text-[#B3261E] bg-[#FBE7E5] rounded-xl px-4 py-3">
            <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" /> {problem}
          </p>
        )}

        {/* Quick selector for signed-in users with linked shipments */}
        {signedIn && !tmsLoading && data.trips.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="font-bold text-[#625E58]">Your verified shipments:</span>
            {data.trips.slice(0, 6).map((t) => {
              const target = t.vehicle_no || t.ref;
              const isSelected = searched && sameVehicleOrRef(searched, t);
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => {
                    const upper = target.toUpperCase();
                    setSearchRef(upper);
                    setSearched(upper);
                    setProblem(null);
                    setSearchParams((prev) => {
                      const next = new URLSearchParams(prev);
                      next.set('ref', upper);
                      return next;
                    });
                  }}
                  className={`px-3 py-1.5 rounded-full font-semibold border transition-colors ${
                    isSelected
                      ? 'bg-[#D9531E] text-white border-[#D9531E]'
                      : 'bg-[#FAF8F5] text-[#171717] border-[#E2DED5] hover:border-[#D9531E]'
                  }`}
                >
                  {target} ({t.from_city.toUpperCase()} → {t.to_city.toUpperCase()})
                </button>
              );
            })}
          </div>
        )}

        {/* Visitors verify their relationship to the shipment before seeing any vehicle's live position */}
        {searched && !signedIn && <TrackingAccessFlow vehicle={searched} nextPath={nextPath} />}

        {searched && signedIn && tmsLoading && (
          <p className="text-sm text-[#625E58]">Verifying your shipment access…</p>
        )}

        {searched && signedIn && !tmsLoading && !match && (
          <div role="status" className="flex items-start gap-3 bg-[#F4F1EA] rounded-2xl p-5 text-sm text-[#171717]">
            <Info className="w-5 h-5 text-[#D9531E] shrink-0" />
            <div className="space-y-1">
              <p className="font-bold">Shipment access could not be verified for {searched}</p>
              <p className="text-[#625E58]">
                This vehicle or shipment reference is not linked to your verified account. Live consignment telemetry is
                visible only to authorized shippers, transporters, or operations teams associated with the shipment.
              </p>
            </div>
          </div>
        )}

        {verifiedTrip && match && (
          !match.last_ping_at ? (
            <p role="status" className="flex items-start gap-2 text-sm text-[#9A6300] bg-[#FBF1DC] rounded-xl px-4 py-3">
              <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
              No GPS update has been received for {searched} yet. The route is shown; the live position appears once the driver starts sharing location.
            </p>
          ) : minutesSincePing !== null && minutesSincePing > 30 ? (
            <p role="status" className="flex items-start gap-2 text-sm text-[#9A6300] bg-[#FBF1DC] rounded-xl px-4 py-3">
              <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
              Last GPS update {minutesSincePing >= 120 ? `${Math.round(minutesSincePing / 60)} hours` : `${minutesSincePing} minutes`} ago: the position shown may be out of date.
            </p>
          ) : null
        )}

        {/* Map Display Card:
            - Before shipment verification: shows ONLY the Pan-India Orange Network Map (no individual truck/shipment data).
            - After verification (verifiedTrip && match): shows LiveTruckRouteMap or IndiaOrangeNetworkMap with the verified trip. */}
        <div className="rounded-3xl overflow-hidden border border-[#E2DED5] bg-white shadow-xl">
          {verifiedTrip && match && viewMode === 'corridor' ? (
            <LiveTruckRouteMap
              trip={match}
              showDetailsCard={true}
            />
          ) : (
            <div className="p-2 bg-[#141412] h-[400px] sm:h-[520px] lg:h-[640px]">
              <IndiaOrangeNetworkMap
                selectedTrip={verifiedTrip ? match : null}
                showCorridors={verifiedTrip}
                height="100%"
              />
            </div>
          )}
        </div>

        {/* Informative Highlights */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 pt-4">
          <div className="bg-white rounded-2xl border border-[#E2DED5] p-6 space-y-2 shadow-sm">
            <div className="w-10 h-10 rounded-xl bg-[#F7ECE6] text-[#D9531E] flex items-center justify-center">
              <Clock className="w-5 h-5" />
            </div>
            <h3 className="font-bold text-[#171717] text-base">5-Minute Automated GPS Ping</h3>
            <p className="text-xs text-[#625E58] leading-relaxed">
              Every driver device uploads cryptographic location coordinates every 5 minutes with offline caching when cellular connectivity drops.
            </p>
          </div>

          <div className="bg-white rounded-2xl border border-[#E2DED5] p-6 space-y-2 shadow-sm">
            <div className="w-10 h-10 rounded-xl bg-[#F7ECE6] text-[#D9531E] flex items-center justify-center">
              <Compass className="w-5 h-5" />
            </div>
            <h3 className="font-bold text-[#171717] text-base">Corridor & Milestone Accuracy</h3>
            <p className="text-xs text-[#625E58] leading-relaxed">
              Live distance calculations along India's National Highway network with automatic geofenced arrival notifications.
            </p>
          </div>

          <div className="bg-white rounded-2xl border border-[#E2DED5] p-6 space-y-2 shadow-sm">
            <div className="w-10 h-10 rounded-xl bg-[#F7ECE6] text-[#D9531E] flex items-center justify-center">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <h3 className="font-bold text-[#171717] text-base">Client & Tenant Isolation</h3>
            <p className="text-xs text-[#625E58] leading-relaxed">
              Consignment telemetry is protected with strict Row-Level Security so clients only ever see their own active freight shipments.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};

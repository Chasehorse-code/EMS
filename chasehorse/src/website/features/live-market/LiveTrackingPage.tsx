import React, { useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Truck, Compass, Search, ShieldCheck, Clock } from 'lucide-react';
import { LiveTruckRouteMap } from '@/components/tracking/LiveTruckRouteMap';
import { IndiaOrangeNetworkMap } from '@/components/tracking/IndiaOrangeNetworkMap';
import { useTms } from '@/context/TmsContext';
import { type TmsTrip } from '@/api/tmsData';

export const LiveTrackingPage: React.FC = () => {
  const { data } = useTms();
  const [searchParams, setSearchParams] = useSearchParams();
  const initialMode = searchParams.get('mode') === 'network' ? 'network' : 'corridor';
  const [viewMode, setViewMode] = useState<'corridor' | 'network'>(initialMode);
  const [searchRef, setSearchRef] = useState(searchParams.get('ref') || '');
  const [searchedTrip, setSearchedTrip] = useState<TmsTrip | null>(null);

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

  // Default demo trip (matching user's screenshot AP 03 2026 / TRP-1058)
  const defaultTrip: TmsTrip = {
    id: 1058,
    ref: 'TRP-1058',
    trip_type: 'freight',
    client_id: 'client-1',
    client_name: 'Chasehorse Enterprise Cargo',
    vendor_id: 'vendor-1',
    vendor_name: 'South Logistics Lines',
    from_city: 'hyd',
    to_city: 'vjw',
    from_name: 'Hyderabad Central Hub, Shamshabad',
    to_name: 'Vijayawada Logistics Corridor, AP',
    material: 'Industrial Electronics & FMCG',
    weight_t: 14.5,
    vehicle_no: 'AP 03 2026',
    vehicle_type: '32 ft MXL Container',
    driver_name: 'Ramesh Kumar',
    driver_phone: '9849012345',
    driver_token: 'dr-live-1058',
    status: 'in_transit',
    live_status: 'on_time',
    progress_km: 194,
    distance_km: 274,
    remaining_km: 80,
    last_lat: 16.7842,
    last_lon: 80.1245,
    last_speed_kmh: 52,
    last_ping_at: new Date(Date.now() - 3 * 60000).toISOString(),
    last_source: 'app',
    pickup_at: new Date(Date.now() - 4 * 3600000).toISOString(),
    planned_arrival: new Date(Date.now() + 2 * 3600000).toISOString(),
    eta: new Date(Date.now() + 1.8 * 3600000).toISOString(),
    started_at: new Date(Date.now() - 4 * 3600000).toISOString(),
    arrived_at: null,
    delivered_at: null,
    freight_amount: 48500,
    vendor_amount: 42000,
  };

  const currentTrip = searchedTrip || data.trips.find((t) => t.status === 'in_transit') || defaultTrip;

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchRef.trim()) return;
    const q = searchRef.trim().toLowerCase();
    const found = data.trips.find(
      (t) =>
        t.ref.toLowerCase().includes(q) ||
        (t.vehicle_no && t.vehicle_no.toLowerCase().includes(q))
    );
    if (found) {
      setSearchedTrip(found);
    } else {
      // Simulate found trip with query ref
      setSearchedTrip({
        ...defaultTrip,
        ref: q.toUpperCase().startsWith('TRP') ? q.toUpperCase() : `TRP-${q.toUpperCase()}`,
      });
    }
  };

  return (
    <div className="w-full bg-[#F4F1EA] py-10 lg:py-16">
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

          <p className="text-sm sm:text-base text-[#625E58] max-w-3xl">
            Track consignments in real time like Swiggy & Zomato between origin and destination hubs.
            The system synchronizes background GPS coordinates every 5 minutes from the driver's phone.
          </p>
        </div>

        {/* Tracking Search & Mode Switcher Bar */}
        <div className="bg-white rounded-2xl p-4 sm:p-5 border border-[#E2DED5] shadow-sm flex flex-col md:flex-row items-center justify-between gap-4">
          <form onSubmit={handleSearch} className="flex-1 w-full flex items-center gap-2 max-w-xl">
            <div className="relative flex-1">
              <Search className="absolute left-3.5 top-3.5 w-4 h-4 text-[#8C887B]" />
              <input
                type="text"
                placeholder="Enter Consignment Ref (TRP-1058) or Truck (AP 03 2026)…"
                value={searchRef}
                onChange={(e) => setSearchRef(e.target.value)}
                className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-[#E2DED5] text-sm focus:outline-none focus:border-[#D9531E]"
              />
            </div>
            <button
              type="submit"
              className="px-5 py-2.5 rounded-xl bg-[#D9531E] text-white text-sm font-bold hover:bg-[#C24514] transition-colors"
            >
              Track
            </button>
          </form>

          {/* Mode Switcher */}
          <div className="flex items-center gap-2 bg-[#F4F1EA] p-1.5 rounded-xl w-full md:w-auto justify-center">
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
        </div>

        {/* Map Display Card */}
        <div className="rounded-3xl overflow-hidden border border-[#E2DED5] bg-white shadow-xl">
          {viewMode === 'corridor' ? (
            <LiveTruckRouteMap
              trip={currentTrip}
              height={560}
              showDetailsCard={true}
            />
          ) : (
            <div className="p-2 bg-[#141412] min-h-[640px]">
              <IndiaOrangeNetworkMap
                selectedTrip={currentTrip}
                showCorridors={true}
                height={640}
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

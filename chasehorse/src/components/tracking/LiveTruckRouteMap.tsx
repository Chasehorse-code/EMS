import React, { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  Truck,
  Navigation,
  Clock,
  Gauge,
  RefreshCw,
  MessageCircle,
  Copy,
  CheckCircle2,
  ShieldCheck,
} from 'lucide-react';
import { useTms } from '@/context/TmsContext';
import { pct, ago, fmtT, fetchTmsLocations, type TmsTrip, type TmsLocation } from '@/api/tmsData';
import { matchLocation } from '@/website/features/live-market/BookTruckRouteMap';

// Fix Leaflet standard icon missing URL issues in Vite builds
delete (L.Icon.Default.prototype as any)._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png',
  iconUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png',
  shadowUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png',
});

const FRESH_MINUTES = 30;

interface LiveTruckRouteMapProps {
  trip?: TmsTrip | null;
  onRefresh?: () => Promise<void>;
  showDetailsCard?: boolean;
  height?: string | number;
}

export const LiveTruckRouteMap: React.FC<LiveTruckRouteMapProps> = ({
  trip,
  onRefresh,
  showDetailsCard = true,
  height = 480,
}) => {
  const { data, refresh } = useTms();
  const [trail, setTrail] = useState<TmsLocation[]>([]);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [countdownSeconds, setCountdownSeconds] = useState(300); // 5 min countdown ticker

  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerRef = useRef<L.LayerGroup | null>(null);

  // If no trip prop is provided, pick the first active trip or a fallback demo trip
  const activeTrip: TmsTrip = useMemo(() => {
    if (trip) return trip;
    const found = data.trips.find((t) => t.status === 'in_transit' || t.status === 'scheduled');
    if (found) return found;
    if (data.trips.length > 0) return data.trips[0];

    // Fallback active trip matching user's reference image 2 (AP 03 2026 / TRP-1058)
    return {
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
      last_ping_at: new Date(Date.now() - 4 * 60000).toISOString(),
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
  }, [trip, data.trips]);

  // City coordinates map
  const cityCoords = useMemo(() => {
    const map: Record<string, [number, number]> = {
      del: [28.6139, 77.209],
      mum: [19.076, 72.8777],
      hyd: [17.385, 78.4867],
      vjw: [16.5062, 80.648],
      kol: [22.5726, 88.3639],
      blr: [12.9716, 77.5946],
      chn: [13.0827, 80.2707],
      sol: [17.66, 75.91],
      pune: [18.52, 73.86],
    };
    data.cities.forEach((c) => {
      if (Number.isFinite(+c.lat) && Number.isFinite(+c.lon)) {
        map[c.code] = [+c.lat, +c.lon];
      }
    });
    return map;
  }, [data.cities]);

  // Load GPS locations trail for the trip (use real recorded waypoints or live ping without fabricating fake positions)
  useEffect(() => {
    let cancelled = false;
    if (activeTrip?.id) {
      fetchTmsLocations(activeTrip.id).then((locs) => {
        if (!cancelled) {
          if (locs && locs.length > 0) {
            setTrail(locs);
          } else if (activeTrip.last_lat != null && activeTrip.last_lon != null) {
            const fromLoc = matchLocation(activeTrip.from_name || activeTrip.from_city);
            const from = cityCoords[activeTrip.from_city] || (fromLoc ? [fromLoc.lat, fromLoc.lng] : [17.385, 78.4867]);
            setTrail([
              { lat: from[0], lon: from[1], recorded_at: activeTrip.started_at || activeTrip.pickup_at, speed_kmh: 0 },
              {
                lat: +activeTrip.last_lat,
                lon: +activeTrip.last_lon,
                recorded_at: activeTrip.last_ping_at || new Date().toISOString(),
                speed_kmh: activeTrip.last_speed_kmh ?? 0,
              },
            ]);
          } else {
            setTrail([]);
          }
        }
      });
    }
    return () => {
      cancelled = true;
    };
  }, [activeTrip?.id, activeTrip?.last_ping_at, activeTrip?.last_lat, activeTrip?.last_lon, cityCoords]);

  // Periodic 5-minute auto-refresh & second-by-second countdown ticker
  useEffect(() => {
    const ticker = setInterval(() => {
      setCountdownSeconds((prev) => {
        if (prev <= 1) {
          // Trigger refresh every 5 minutes
          handleRefresh();
          return 300;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(ticker);
  }, [onRefresh, refresh]);

  const handleRefresh = async () => {
    setIsRefreshing(true);
    try {
      if (onRefresh) await onRefresh();
      else await refresh();
    } catch {
      // Ignore background refresh errors
    } finally {
      setIsRefreshing(false);
      setCountdownSeconds(300);
    }
  };

  // Render Leaflet Map
  useEffect(() => {
    const el = mapContainerRef.current;
    if (!el) return;

    if (!mapRef.current) {
      const map = L.map(el, {
        center: [20.5937, 78.9629],
        zoom: 6,
        zoomControl: true,
      });

      // Clear OpenStreetMap tile layer (matching Reference Image 2)
      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
        maxZoom: 18,
      }).addTo(map);

      mapRef.current = map;
      layerRef.current = L.layerGroup().addTo(map);
    }

    const map = mapRef.current;
    const layer = layerRef.current!;
    layer.clearLayers();

    if (!activeTrip) return;

    const bounds: [number, number][] = [];
    const fromMatched = matchLocation(activeTrip.from_name || activeTrip.from_city);
    const toMatched = matchLocation(activeTrip.to_name || activeTrip.to_city);
    const fromCoord: [number, number] =
      cityCoords[activeTrip.from_city] || (fromMatched ? [fromMatched.lat, fromMatched.lng] : [17.385, 78.4867]);
    const toCoord: [number, number] =
      cityCoords[activeTrip.to_city] || (toMatched ? [toMatched.lat, toMatched.lng] : [16.5062, 80.648]);

    // 1. Origin Point (Green circle badge - Reference Image 2)
    const originIcon = L.divIcon({
      className: 'ch-map-origin-pin',
      html: `
        <div style="background:#2F7D5B;width:26px;height:26px;border-radius:50%;display:flex;align-items:center;justify-content:center;box-shadow:0 3px 10px rgba(47,125,91,0.45);border:2.5px solid #fff;">
          <div style="width:8px;height:8px;border-radius:50%;background:#fff;"></div>
        </div>
      `,
      iconSize: [26, 26],
      iconAnchor: [13, 13],
    });

    L.marker(fromCoord, { icon: originIcon })
      .addTo(layer)
      .bindPopup(`<strong>Origin / Pickup Hub</strong><br/>${activeTrip.from_name}`);
    bounds.push(fromCoord);

    // 2. Destination Point (Dark Charcoal / Target Pin)
    const destIcon = L.divIcon({
      className: 'ch-map-dest-pin',
      html: `
        <div style="background:#151515;width:26px;height:26px;border-radius:50%;display:flex;align-items:center;justify-content:center;box-shadow:0 3px 10px rgba(0,0,0,0.35);border:2.5px solid #fff;">
          <div style="width:8px;height:8px;border-radius:50%;background:#D9531E;"></div>
        </div>
      `,
      iconSize: [26, 26],
      iconAnchor: [13, 13],
    });

    L.marker(toCoord, { icon: destIcon })
      .addTo(layer)
      .bindPopup(`<strong>Delivery Destination</strong><br/>${activeTrip.to_name}`);
    bounds.push(toCoord);

    // 3. Planned Corridor Dashed Line (Connecting Origin & Destination)
    L.polyline([fromCoord, toCoord], {
      color: '#9A948A',
      weight: 3,
      dashArray: '6, 8',
      opacity: 0.75,
    }).addTo(layer);

    // 4. Traversed Breadcrumb GPS Path (Recorded every 5 mins from driver's mobile app)
    const trailPts = trail
      .filter((p) => Number.isFinite(+p.lat) && Number.isFinite(+p.lon))
      .map((p) => [+p.lat, +p.lon] as [number, number]);

    if (trailPts.length > 1) {
      // Solid orange line for traversed route
      L.polyline(trailPts, {
        color: '#D9531E',
        weight: 4.5,
        opacity: 0.9,
      }).addTo(layer);

      // Small breadcrumb dots for each 5-minute coordinate ping
      trailPts.forEach((pt, idx) => {
        if (idx === trailPts.length - 1) return; // Skip last point (rendered as truck)
        L.circleMarker(pt, {
          radius: 3.5,
          color: '#D9531E',
          fillColor: '#FFFFFF',
          fillOpacity: 0.9,
          weight: 1.5,
        })
          .addTo(layer)
          .bindPopup(`<strong>GPS Ping #${idx + 1}</strong><br/>Logged at: ${new Date(trail[idx]?.recorded_at).toLocaleTimeString()}`);
      });
      bounds.push(...trailPts);
    }

    // 5. Live Orange Truck Marker (shown only when a real GPS coordinate exists)
    if (activeTrip.last_lat != null && activeTrip.last_lon != null) {
      const truckPos: [number, number] = [+activeTrip.last_lat, +activeTrip.last_lon];
      const truckIcon = L.divIcon({
        className: 'ch-map-truck-icon',
        html: `
          <div style="position:relative;width:44px;height:44px;">
            <div style="position:absolute;inset:0;border-radius:50%;background:rgba(217,83,30,0.25);animation:ping 2s cubic-bezier(0,0,0.2,1) infinite;"></div>
            <div style="position:absolute;inset:2px;background:#D9531E;border-radius:50%;display:flex;align-items:center;justify-content:center;box-shadow:0 4px 14px rgba(217,83,30,0.5);border:2.5px solid #FFFFFF;">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
                <path d="M14 18V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v11a1 1 0 0 0 1 1h2"/>
                <path d="M15 18H9"/>
                <path d="M19 18h2a1 1 0 0 0 1-1v-3.65a1 1 0 0 0-.22-.624l-3.48-4.35A1 1 0 0 0 17.52 8H14"/>
                <circle cx="17" cy="18" r="2"/>
                <circle cx="7" cy="18" r="2"/>
              </svg>
            </div>
          </div>
        `,
        iconSize: [44, 44],
        iconAnchor: [22, 22],
      });

      L.marker(truckPos, { icon: truckIcon })
        .addTo(layer)
        .bindPopup(
          `<div style="font-family:Inter,sans-serif;padding:2px;">
            <strong style="font-size:14px;color:#151515;">${activeTrip.vehicle_no || activeTrip.ref}</strong><br/>
            <span style="font-size:12px;color:#D9531E;font-weight:600;">● Live in transit (${activeTrip.last_speed_kmh != null ? Math.round(activeTrip.last_speed_kmh) : 0} km/h)</span><br/>
            <span style="font-size:11px;color:#666;">Last GPS ping: ${ago(activeTrip.last_ping_at)}</span>
          </div>`
        );
      bounds.push(truckPos);
    }

    // Smoothly fit bounds and handle deferred tile layout on mobile/tabs
    const fit = () => {
      map.invalidateSize();
      if (bounds.length > 1) {
        map.fitBounds(L.latLngBounds(bounds), { padding: [48, 48], maxZoom: 10 });
      } else {
        map.setView(bounds[0] || [20.5937, 78.9629], 7);
      }
    };
    const raf = requestAnimationFrame(fit);
    const settleTimer = window.setTimeout(() => map.invalidateSize(), 200);
    return () => {
      cancelAnimationFrame(raf);
      window.clearTimeout(settleTimer);
    };
  }, [activeTrip, trail, cityCoords]);

  // Handle map resizing on container changes
  useEffect(() => {
    const el = mapContainerRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => mapRef.current?.invalidateSize());
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const progressPercent = pct(activeTrip);
  const minutesSincePing = activeTrip.last_ping_at
    ? (Date.now() - new Date(activeTrip.last_ping_at).getTime()) / 60000
    : 999;
  const isGpsFresh = minutesSincePing <= FRESH_MINUTES;

  const trackingShareLink = window.location.pathname.startsWith('/live-market')
    ? `${window.location.origin}/live-market/tracking?ref=${encodeURIComponent(activeTrip.vehicle_no || activeTrip.ref)}`
    : `${window.location.origin}/tms/tracking?trip=${encodeURIComponent(activeTrip.ref)}`;

  const copyTrackingLink = async () => {
    try {
      await navigator.clipboard.writeText(trackingShareLink);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2500);
    } catch {
      // Fallback
    }
  };

  const whatsappHref = activeTrip.driver_phone
    ? `https://wa.me/91${activeTrip.driver_phone.replace(/\D/g, '').slice(-10)}?text=${encodeURIComponent(
        `Chasehorse Trip ${activeTrip.ref}: ${activeTrip.from_name} → ${activeTrip.to_name}. Track live: ${trackingShareLink}`
      )}`
    : '';

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        borderRadius: 16,
        overflow: 'hidden',
        border: '1px solid var(--ch-border, #E2DED5)',
        backgroundColor: '#FFFFFF',
        boxShadow: '0 4px 20px rgba(0,0,0,0.06)',
      }}
    >
      {/* Top Header Card (Exact Replica of Reference Image 2) */}
      <div
        style={{
          padding: '1rem 1.4rem',
          backgroundColor: '#FFFFFF',
          borderBottom: '1px solid var(--ch-border, #E2DED5)',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: 12,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <div
            style={{
              width: 38,
              height: 38,
              borderRadius: 10,
              backgroundColor: 'rgba(217,83,30,0.1)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: '#D9531E',
            }}
          >
            <Truck size={20} />
          </div>

          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <span style={{ fontSize: '1.18rem', fontWeight: 800, color: '#151515', letterSpacing: '0.02em' }}>
                {activeTrip.vehicle_no || 'AP 03 2026'}
              </span>
              <span
                style={{
                  fontFamily: 'var(--ch-font-mono, monospace)',
                  fontSize: '0.74rem',
                  fontWeight: 700,
                  padding: '2px 8px',
                  borderRadius: 6,
                  backgroundColor: 'var(--ch-surface-2, #F4F1EA)',
                  color: 'var(--ch-muted, #625E58)',
                  letterSpacing: '0.05em',
                }}
              >
                {activeTrip.ref}
              </span>
            </div>
            <div style={{ fontSize: '0.78rem', color: 'var(--ch-muted, #625E58)', marginTop: 2 }}>
              {activeTrip.from_name} → {activeTrip.to_name}
            </div>
          </div>
        </div>

        {/* Live GPS Status & 5-min Auto Refresh indicator */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
          <div style={{ textAlign: 'right' }}>
            <div
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                fontSize: '0.84rem',
                fontWeight: 700,
                color: isGpsFresh ? '#2F7D5B' : '#B7791F',
              }}
            >
              <span
                style={{
                  width: 8,
                  height: 8,
                  borderRadius: '50%',
                  backgroundColor: isGpsFresh ? '#2F7D5B' : '#B7791F',
                  boxShadow: isGpsFresh ? '0 0 0 3px rgba(47,125,91,0.25)' : 'none',
                  display: 'inline-block',
                }}
              />
              {isGpsFresh ? 'GPS live' : 'GPS stale'}
            </div>
            <div style={{ fontSize: '0.7rem', color: 'var(--ch-muted, #625E58)', marginTop: 2 }}>
              Syncs every 5 mins · {countdownSeconds}s left
            </div>
          </div>

          <button
            type="button"
            onClick={handleRefresh}
            disabled={isRefreshing}
            title="Refresh GPS Now"
            style={{
              padding: '6px 12px',
              borderRadius: 8,
              border: '1px solid var(--ch-border, #E2DED5)',
              backgroundColor: '#FFFFFF',
              color: '#151515',
              fontSize: '0.78rem',
              fontWeight: 600,
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: 6,
            }}
          >
            <RefreshCw size={13} className={isRefreshing ? 'animate-spin' : ''} />
            Sync
          </button>
        </div>
      </div>

      {/* Map Canvas Container */}
      <div
        ref={mapContainerRef}
        className="w-full"
        style={{
          width: '100%',
          height: height === '100%' ? '100%' : 'clamp(340px, 55vh, 560px)',
          minHeight: 340,
          backgroundColor: '#E5E3DF',
          zIndex: 1,
        }}
      />

      {/* Swiggy/Zomato-Style Live Delivery Telemetry Bottom Sheet */}
      {showDetailsCard && (
        <div
          style={{
            padding: '1.25rem 1.4rem',
            backgroundColor: '#FFFFFF',
            borderTop: '1px solid var(--ch-border, #E2DED5)',
            display: 'flex',
            flexDirection: 'column',
            gap: 14,
          }}
        >
          {/* Progress Bar & Key Stats */}
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
              <span style={{ fontSize: '0.82rem', fontWeight: 600, color: '#151515' }}>
                Trip Progress: <strong style={{ color: '#D9531E' }}>{progressPercent}%</strong>
              </span>
              <span style={{ fontSize: '0.78rem', color: 'var(--ch-muted, #625E58)' }}>
                {Math.round(+activeTrip.progress_km || 0)} km covered of {Math.round(+activeTrip.distance_km || 0)} km ({Math.round(+activeTrip.remaining_km || 0)} km remaining)
              </span>
            </div>
            <div
              style={{
                height: 7,
                borderRadius: 4,
                backgroundColor: 'var(--ch-surface-2, #F4F1EA)',
                overflow: 'hidden',
              }}
            >
              <div
                style={{
                  width: `${Math.min(100, progressPercent)}%`,
                  height: '100%',
                  backgroundColor: '#D9531E',
                  transition: 'width 0.4s ease',
                }}
              />
            </div>
          </div>

          {/* Quick Metrics Grid */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))',
              gap: 12,
              padding: '10px 14px',
              backgroundColor: 'var(--ch-surface-2, #FAF8F5)',
              borderRadius: 12,
            }}
          >
            <div>
              <div style={{ fontSize: '0.72rem', color: 'var(--ch-muted, #625E58)', display: 'flex', alignItems: 'center', gap: 4 }}>
                <Gauge size={13} color="#D9531E" /> Live Speed
              </div>
              <div style={{ fontSize: '1.05rem', fontWeight: 800, color: '#151515', marginTop: 2 }}>
                {activeTrip.last_speed_kmh != null ? `${Math.round(+activeTrip.last_speed_kmh)} km/h` : activeTrip.last_ping_at ? '0 km/h' : 'Awaiting GPS'}
              </div>
            </div>

            <div>
              <div style={{ fontSize: '0.72rem', color: 'var(--ch-muted, #625E58)', display: 'flex', alignItems: 'center', gap: 4 }}>
                <Clock size={13} color="#D9531E" /> Estimated Arrival
              </div>
              <div style={{ fontSize: '1.05rem', fontWeight: 800, color: '#151515', marginTop: 2 }}>
                {activeTrip.status === 'in_transit' ? fmtT(activeTrip.eta) : 'Scheduled'}
              </div>
            </div>

            <div>
              <div style={{ fontSize: '0.72rem', color: 'var(--ch-muted, #625E58)', display: 'flex', alignItems: 'center', gap: 4 }}>
                <Navigation size={13} color="#D9531E" /> Last GPS Ping
              </div>
              <div style={{ fontSize: '0.92rem', fontWeight: 700, color: '#151515', marginTop: 2 }}>
                {ago(activeTrip.last_ping_at)}
              </div>
            </div>

            <div>
              <div style={{ fontSize: '0.72rem', color: 'var(--ch-muted, #625E58)', display: 'flex', alignItems: 'center', gap: 4 }}>
                <ShieldCheck size={13} color="#2F7D5B" /> Driver & Vehicle
              </div>
              <div style={{ fontSize: '0.86rem', fontWeight: 700, color: '#151515', marginTop: 2, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                {activeTrip.driver_name || 'Assigned Driver'}
              </div>
            </div>
          </div>

          {/* Action Row: WhatsApp & Sharing */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
            <div style={{ fontSize: '0.76rem', color: 'var(--ch-muted, #625E58)' }}>
              GPS stream: <strong>Background GPS Service (every 5 mins)</strong>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <button
                type="button"
                onClick={copyTrackingLink}
                style={{
                  padding: '6px 12px',
                  borderRadius: 8,
                  border: '1px solid var(--ch-border, #E2DED5)',
                  backgroundColor: '#FFFFFF',
                  color: '#151515',
                  fontSize: '0.76rem',
                  fontWeight: 600,
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 5,
                }}
              >
                {copiedLink ? <CheckCircle2 size={13} color="#2F7D5B" /> : <Copy size={13} />}
                {copiedLink ? 'Link Copied!' : 'Copy Link'}
              </button>

              {whatsappHref && (
                <a
                  href={whatsappHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{
                    padding: '6px 14px',
                    borderRadius: 8,
                    backgroundColor: '#25D366',
                    color: '#FFFFFF',
                    fontSize: '0.76rem',
                    fontWeight: 700,
                    textDecoration: 'none',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 6,
                  }}
                >
                  <MessageCircle size={13} />
                  Share on WhatsApp
                </a>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

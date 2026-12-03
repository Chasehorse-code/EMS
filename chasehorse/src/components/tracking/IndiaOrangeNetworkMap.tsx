import React, { useState, useRef, useMemo, useCallback, useEffect } from 'react';
import { Plus, Minus, Maximize2 } from 'lucide-react';
import { INDIA_MAP_OUTLINE_PATH } from '@/website/data/indiaPathData';
import { LOGISTICS_LOCATIONS, type LogisticsLocation } from '@/website/data/logisticsLocations';
import { projectLatLng } from '@/website/components/maps/indiaProjection';
import { matchLocation } from '@/website/features/live-market/BookTruckRouteMap';
import { useTms } from '@/context/TmsContext';
import { type TmsTrip } from '@/api/tmsData';

// Map boundary constants matching viewBox 0 0 600 660
const FULL = { x: 0, y: 0, w: 600, h: 660 };
const ASPECT = FULL.h / FULL.w;
const MIN_W = 70;

export type ViewBox = typeof FULL;

const REGIONS: { label: string; bbox?: [number, number, number, number] }[] = [
  { label: 'All India' },
  { label: 'North', bbox: [26, 73, 33, 80.5] },
  { label: 'West', bbox: [18, 68.5, 24.6, 76] },
  { label: 'Central', bbox: [20.5, 74.5, 27, 84] },
  { label: 'South', bbox: [8, 74, 17.6, 81.5] },
  { label: 'East', bbox: [19, 83, 27, 89] },
];

const fitBox = (pts: [number, number][], padUnits = 25): ViewBox => {
  if (pts.length === 0) return FULL;
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  pts.forEach(([x, y]) => {
    x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y);
  });
  let w = Math.max(x1 - x0 + padUnits * 2, MIN_W * 1.5);
  let h = Math.max(y1 - y0 + padUnits * 2, w * ASPECT);
  w = Math.max(w, h / ASPECT);
  h = w * ASPECT;
  return clampBox({ x: (x0 + x1) / 2 - w / 2, y: (y0 + y1) / 2 - h / 2, w, h });
};

const clampBox = (b: ViewBox): ViewBox => {
  const w = Math.min(FULL.w, Math.max(MIN_W, b.w));
  const h = w * ASPECT;
  const x = Math.min(FULL.w - w * 0.2, Math.max(-w * 0.8, b.x));
  const y = Math.min(FULL.h - h * 0.2, Math.max(-h * 0.8, b.y));
  return { x, y, w, h };
};

// Major 6 Hub coordinates on the 600x660 canvas
const MAJOR_HUBS_CONFIG: Record<string, { label: string; x: number; y: number; labelPos: 'top' | 'bottom' | 'left' | 'right' }> = {
  Delhi: { label: 'Delhi', x: 205.5, y: 198.3, labelPos: 'right' },
  Mumbai: { label: 'Mumbai', x: 119.0, y: 387.1, labelPos: 'left' },
  Hyderabad: { label: 'Hyderabad', x: 223.1, y: 425.1, labelPos: 'right' },
  Kolkata: { label: 'Kolkata', x: 406.3, y: 318.8, labelPos: 'right' },
  Bengaluru: { label: 'Bengaluru', x: 204.0, y: 513.5, labelPos: 'left' },
  Chennai: { label: 'Chennai', x: 256.2, y: 512.3, labelPos: 'right' },
};

export interface IndiaOrangeNetworkMapProps {
  selectedTrip?: TmsTrip | null;
  onSelectTrip?: (trip: TmsTrip) => void;
  onSelectLocation?: (loc: LogisticsLocation) => void;
  showCorridors?: boolean;
  compact?: boolean;
  height?: string | number;
}

export const IndiaOrangeNetworkMap: React.FC<IndiaOrangeNetworkMapProps> = ({
  selectedTrip,
  onSelectTrip,
  onSelectLocation,
  showCorridors = true,
  compact = false,
  height = '100%',
}) => {
  const { data } = useTms();
  const svgRef = useRef<SVGSVGElement>(null);
  const [box, setBox] = useState<ViewBox>(FULL);
  const [region, setRegion] = useState('All India');
  const [hoveredLocation, setHoveredLocation] = useState<LogisticsLocation | null>(null);
  const drag = useRef<{ x: number; y: number; box: ViewBox; moved: boolean } | null>(null);
  const justDragged = useRef(false);

  // Projected coordinates map for all locations
  const projectedMap = useMemo(() => {
    const map = new Map<string, [number, number]>();
    LOGISTICS_LOCATIONS.forEach((l) => {
      map.set(l.id, projectLatLng(l.lat, l.lng));
    });
    return map;
  }, []);

  // Calculate scaling factor s for zoom-independent elements
  const s = box.w / FULL.w;
  const zoom = 1 / s;

  // Zoom at target center
  const zoomAt = useCallback((factor: number) => {
    setBox((b) => {
      const px = b.x + b.w / 2;
      const py = b.y + b.h / 2;
      const w = Math.min(FULL.w, Math.max(MIN_W, b.w / factor));
      const h = w * ASPECT;
      return clampBox({ x: px - ((px - b.x) / b.w) * w, y: py - ((py - b.y) / b.h) * h, w, h });
    });
  }, []);

  // Mouse wheel zoom
  useEffect(() => {
    const el = svgRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const rect = el.getBoundingClientRect();
      const mx = box.x + ((e.clientX - rect.left) / rect.width) * box.w;
      const my = box.y + ((e.clientY - rect.top) / rect.height) * box.h;
      const factor = e.deltaY < 0 ? 1.25 : 1 / 1.25;
      const w = Math.min(FULL.w, Math.max(MIN_W, box.w / factor));
      const h = w * ASPECT;
      setBox(clampBox({ x: mx - ((mx - box.x) / box.w) * w, y: my - ((my - box.y) / box.h) * h, w, h }));
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [box]);

  const onPointerDown = (e: React.PointerEvent) => {
    justDragged.current = false;
    drag.current = { x: e.clientX, y: e.clientY, box, moved: false };
  };

  const onPointerMove = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d || !svgRef.current) return;
    const rect = svgRef.current.getBoundingClientRect();
    const dx = ((e.clientX - d.x) / rect.width) * d.box.w;
    const dy = ((e.clientY - d.y) / rect.height) * d.box.h;
    if (!d.moved && Math.hypot(e.clientX - d.x, e.clientY - d.y) < 4) return;
    if (!d.moved) {
      d.moved = true;
      (e.currentTarget as Element).setPointerCapture(e.pointerId);
    }
    setBox(clampBox({ ...d.box, x: d.box.x - dx, y: d.box.y - dy }));
  };

  const onPointerUp = () => {
    if (drag.current?.moved) justDragged.current = true;
    drag.current = null;
  };

  const goRegion = (r: (typeof REGIONS)[number]) => {
    setRegion(r.label);
    if (!r.bbox) {
      setBox(FULL);
      return;
    }
    const [la0, lo0, la1, lo1] = r.bbox;
    setBox(fitBox([projectLatLng(la0, lo0), projectLatLng(la1, lo1), projectLatLng(la0, lo1), projectLatLng(la1, lo0)], 10));
  };

  // Active trips with coordinates for corridor overlay
  const activeTripsWithCoords = useMemo(() => {
    if (!showCorridors) return [];
    return (data.trips || []).filter((t) => t.status === 'in_transit' || t.status === 'scheduled');
  }, [data.trips, showCorridors]);

  // City lookup helper (supports TMS cities table, 6 major hubs, and full LOGISTICS_LOCATIONS catalogue)
  const resolveCityPt = useCallback((code: string | null | undefined, name: string | null | undefined): [number, number] | null => {
    const key = (code || '').trim().toLowerCase();
    const fromTable = data.cities.find((c) => c.code.toLowerCase() === key);
    if (fromTable && Number.isFinite(+fromTable.lat) && Number.isFinite(+fromTable.lon)) {
      return projectLatLng(+fromTable.lat, +fromTable.lon);
    }
    const hubMap: Record<string, [number, number]> = {
      del: [205.5, 198.3],
      mum: [119.0, 387.1],
      hyd: [223.1, 425.1],
      kol: [406.3, 318.8],
      blr: [204.0, 513.5],
      chn: [256.2, 512.3],
    };
    if (hubMap[key]) return hubMap[key];
    const matched = matchLocation(name || code || '');
    return matched ? projectLatLng(matched.lat, matched.lng) : null;
  }, [data.cities]);

  return (
    <div
      style={{
        position: 'relative',
        width: '100%',
        height: height || '100%',
        minHeight: compact ? 320 : 380,
        backgroundColor: '#141412',
        borderRadius: 16,
        overflow: 'hidden',
        userSelect: 'none',
        boxShadow: '0 8px 32px rgba(0,0,0,0.4)',
        border: '1px solid rgba(255,255,255,0.08)',
      }}
    >
      {/* Top Header & Region Filter Bar */}
      <div
        style={{
          position: 'absolute',
          top: 14,
          left: 14,
          right: 56,
          zIndex: 10,
          display: 'flex',
          gap: 6,
          alignItems: 'center',
          overflowX: 'auto',
          scrollbarWidth: 'none',
        }}
      >
        <span
          style={{
            background: 'rgba(217,83,30,0.18)',
            border: '1px solid rgba(217,83,30,0.4)',
            color: '#D9531E',
            fontSize: '0.68rem',
            fontFamily: 'var(--ch-font-mono, monospace)',
            fontWeight: 800,
            padding: '3px 9px',
            borderRadius: 6,
            whiteSpace: 'nowrap',
            display: 'flex',
            alignItems: 'center',
            gap: 5,
          }}
        >
          <span style={{ width: 6, height: 6, borderRadius: '50%', background: '#D9531E', display: 'inline-block' }} />
          CHASEHORSE NETWORK
        </span>

        {REGIONS.map((r) => (
          <button
            key={r.label}
            type="button"
            onClick={() => goRegion(r)}
            style={{
              flexShrink: 0,
              padding: '4px 10px',
              borderRadius: 6,
              fontSize: '0.74rem',
              fontWeight: 600,
              border: region === r.label ? '1px solid #D9531E' : '1px solid rgba(255,255,255,0.08)',
              backgroundColor: region === r.label ? '#D9531E' : 'rgba(255,255,255,0.06)',
              color: '#fff',
              cursor: 'pointer',
              transition: 'all 0.15s ease',
            }}
          >
            {r.label}
          </button>
        ))}
      </div>

      {/* Top-Right Map Controls */}
      <div
        style={{
          position: 'absolute',
          top: 14,
          right: 14,
          zIndex: 10,
          display: 'flex',
          flexDirection: 'column',
          borderRadius: 8,
          overflow: 'hidden',
          backgroundColor: '#1C1C19',
          border: '1px solid rgba(255,255,255,0.12)',
        }}
      >
        <button
          type="button"
          onClick={() => zoomAt(1.4)}
          title="Zoom In"
          style={{ padding: 7, border: 'none', background: 'transparent', color: '#fff', cursor: 'pointer', borderBottom: '1px solid rgba(255,255,255,0.08)' }}
        >
          <Plus size={15} />
        </button>
        <button
          type="button"
          onClick={() => zoomAt(1 / 1.4)}
          title="Zoom Out"
          style={{ padding: 7, border: 'none', background: 'transparent', color: '#fff', cursor: 'pointer', borderBottom: '1px solid rgba(255,255,255,0.08)' }}
        >
          <Minus size={15} />
        </button>
        <button
          type="button"
          onClick={() => goRegion(REGIONS[0])}
          title="Reset View"
          style={{ padding: 7, border: 'none', background: 'transparent', color: '#fff', cursor: 'pointer' }}
        >
          <Maximize2 size={15} />
        </button>
      </div>

      {/* SVG Canvas */}
      <svg
        ref={svgRef}
        viewBox={`${box.x} ${box.y} ${box.w} ${box.h}`}
        style={{ width: '100%', height: '100%', cursor: 'grab', touchAction: 'none' }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerLeave={onPointerUp}
      >
        <defs>
          {/* Dotted Grid Pattern across India */}
          <pattern id="chOrangeDots" width={4.8 * s} height={4.8 * s} patternUnits="userSpaceOnUse">
            <circle cx={2.4 * s} cy={2.4 * s} r={0.78 * s} fill="rgba(255,255,255,0.22)" />
          </pattern>

          {/* Warm Amber Radial Glow centered on India */}
          <radialGradient id="chMapGlow" cx="50%" cy="46%" r="55%">
            <stop offset="0%" stopColor="rgba(217, 83, 30, 0.16)" />
            <stop offset="50%" stopColor="rgba(217, 83, 30, 0.05)" />
            <stop offset="100%" stopColor="rgba(20, 20, 18, 0)" />
          </radialGradient>

          {/* Active Corridor Glow */}
          <filter id="corridorGlow" x="-20%" y="-20%" width="140%" height="140%">
            <feGaussianBlur stdDeviation="2.5" result="blur" />
            <feComposite in="SourceGraphic" in2="blur" operator="over" />
          </filter>
        </defs>

        {/* Ambient Dark Orange Radial Background */}
        <rect x={-400} y={-400} width={1400} height={1460} fill="url(#chMapGlow)" />

        {/* Dark Dotted India Landmass (Matching Reference Image 1) */}
        <path d={INDIA_MAP_OUTLINE_PATH} fill="url(#chOrangeDots)" />

        {/* Soft India Outline Stroke */}
        <path
          d={INDIA_MAP_OUTLINE_PATH}
          fill="none"
          stroke="rgba(255,255,255,0.18)"
          strokeWidth={0.8 * s}
          strokeLinejoin="round"
        />

        {/* Active Truck Corridor Lines */}
        {activeTripsWithCoords.map((trip) => {
          const fromPt = resolveCityPt(trip.from_city, trip.from_name);
          const toPt = resolveCityPt(trip.to_city, trip.to_name);
          if (!fromPt || !toPt) return null;
          const isSelected = selectedTrip?.id === trip.id;

          return (
            <g key={`corridor-${trip.id}`}>
              {/* Outer Glow Line */}
              <line
                x1={fromPt[0]}
                y1={fromPt[1]}
                x2={toPt[0]}
                y2={toPt[1]}
                stroke="#D9531E"
                strokeWidth={(isSelected ? 3.5 : 2) * s}
                strokeOpacity={isSelected ? 0.7 : 0.35}
                strokeDasharray={`${4 * s} ${4 * s}`}
                filter="url(#corridorGlow)"
              />
              {/* Core Line */}
              <line
                x1={fromPt[0]}
                y1={fromPt[1]}
                x2={toPt[0]}
                y2={toPt[1]}
                stroke="#fff"
                strokeWidth={(isSelected ? 1.4 : 0.9) * s}
                strokeOpacity={isSelected ? 0.9 : 0.5}
                strokeDasharray={`${3 * s} ${3 * s}`}
              />
            </g>
          );
        })}

        {/* All Potential Locations & Path Stops (Dotted across India) */}
        {LOGISTICS_LOCATIONS.map((loc) => {
          const pt = projectedMap.get(loc.id);
          if (!pt) return null;
          const isChasehorseHub = !!loc.chasehorseHub;
          if (isChasehorseHub) return null; // Rendered below with high priority & labels

          const isHovered = hoveredLocation?.id === loc.id;
          const isPathStop = loc.kinds.includes('industrial') || loc.kinds.includes('port') || loc.kinds.includes('rail');
          const r = (isPathStop ? 1.6 : 2.1) * s;

          return (
            <g
              key={loc.id}
              style={{ cursor: 'pointer' }}
              onPointerEnter={() => setHoveredLocation(loc)}
              onPointerLeave={() => setHoveredLocation(null)}
              onClick={() => {
                if (!justDragged.current && onSelectLocation) onSelectLocation(loc);
              }}
            >
              <circle
                cx={pt[0]}
                cy={pt[1]}
                r={isHovered ? r * 2.2 : r}
                fill={isPathStop ? '#FFFFFF' : '#D9531E'}
                fillOpacity={isHovered ? 1 : isPathStop ? 0.85 : 0.75}
                stroke={isPathStop ? '#D9531E' : 'none'}
                strokeWidth={isPathStop ? 0.9 * s : 0}
              />
              {zoom >= 3.2 && (
                <text
                  x={pt[0] + r + 2.5 * s}
                  y={pt[1] + 2.5 * s}
                  fontSize={7.5 * s}
                  fontWeight={500}
                  fill="rgba(255,255,255,0.7)"
                  stroke="#141412"
                  strokeWidth={2 * s}
                  paintOrder="stroke"
                >
                  {loc.name}
                </text>
              )}
            </g>
          );
        })}

        {/* Major 6 Chasehorse Hubs (Delhi, Mumbai, Hyderabad, Kolkata, Bengaluru, Chennai) */}
        {Object.entries(MAJOR_HUBS_CONFIG).map(([cityKey, hub]) => {
          return (
            <g key={`hub-${cityKey}`} style={{ cursor: 'pointer' }}>
              {/* Outer Glowing Concentric Ring */}
              <circle
                cx={hub.x}
                cy={hub.y}
                r={12 * s}
                fill="none"
                stroke="#D9531E"
                strokeWidth={1.2 * s}
                strokeOpacity={0.4}
              />
              {/* Mid Ring */}
              <circle
                cx={hub.x}
                cy={hub.y}
                r={7.5 * s}
                fill="rgba(217,83,30,0.25)"
                stroke="#D9531E"
                strokeWidth={1.5 * s}
              />
              {/* Core Hub Dot */}
              <circle
                cx={hub.x}
                cy={hub.y}
                r={4 * s}
                fill="#D9531E"
                stroke="#FFFFFF"
                strokeWidth={1.5 * s}
              />

              {/* Bold White City Name with Dark Backdrop Outline */}
              <text
                x={hub.labelPos === 'left' ? hub.x - 14 * s : hub.x + 14 * s}
                y={hub.y + 3.8 * s}
                textAnchor={hub.labelPos === 'left' ? 'end' : 'start'}
                fontSize={12 * s}
                fontWeight={700}
                fill="#FFFFFF"
                stroke="#141412"
                strokeWidth={3.8 * s}
                paintOrder="stroke"
                style={{ fontFamily: 'Inter, system-ui, sans-serif', letterSpacing: '-0.01em' }}
              >
                {hub.label}
              </text>
            </g>
          );
        })}

        {/* Live Truck Position Markers along Corridors */}
        {activeTripsWithCoords.map((trip) => {
          if (!trip.last_lat || !trip.last_lon) return null;
          const [tx, ty] = projectLatLng(+trip.last_lat, +trip.last_lon);
          const isSelected = selectedTrip?.id === trip.id;
          const r = (isSelected ? 9 : 7) * s;

          return (
            <g
              key={`truck-pin-${trip.id}`}
              style={{ cursor: 'pointer' }}
              onClick={() => onSelectTrip && onSelectTrip(trip)}
            >
              {/* Pulsing Radar Ring */}
              <circle
                cx={tx}
                cy={ty}
                r={r * 2.2}
                fill="rgba(217,83,30,0.2)"
                stroke="#D9531E"
                strokeWidth={1 * s}
                strokeOpacity={0.8}
              />
              {/* Orange Truck Badge */}
              <circle
                cx={tx}
                cy={ty}
                r={r}
                fill="#D9531E"
                stroke="#FFFFFF"
                strokeWidth={1.8 * s}
              />
              {/* Minimalist Truck Cab SVG Icon */}
              <path
                d={`M${tx - 4 * s} ${ty - 2 * s} h${5 * s} l${2 * s} ${2 * s} v${3 * s} h${-7 * s} z`}
                fill="#FFFFFF"
              />
            </g>
          );
        })}
      </svg>

      {/* Floating Hover Card */}
      {hoveredLocation && (
        <div
          style={{
            position: 'absolute',
            top: 54,
            left: 14,
            zIndex: 15,
            backgroundColor: 'rgba(20,20,18,0.94)',
            backdropFilter: 'blur(8px)',
            border: '1px solid rgba(217,83,30,0.4)',
            borderRadius: 10,
            padding: '8px 14px',
            color: '#fff',
            boxShadow: '0 6px 20px rgba(0,0,0,0.5)',
            pointerEvents: 'none',
          }}
        >
          <div style={{ fontSize: '0.85rem', fontWeight: 700, color: '#fff' }}>{hoveredLocation.name}</div>
          <div style={{ fontSize: '0.72rem', color: '#999' }}>{hoveredLocation.state}</div>
          <div style={{ fontSize: '0.68rem', color: '#D9531E', marginTop: 4, fontWeight: 600 }}>
            {hoveredLocation.chasehorseHub ? '★ Chasehorse Operating Hub' : 'Operational Delivery Node'}
          </div>
        </div>
      )}

      {/* Bottom Legend + Live Sync Status (wraps cleanly on mobile without overlapping) */}
      <div
        style={{
          position: 'absolute',
          bottom: 10,
          left: 10,
          right: 10,
          zIndex: 10,
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: 8,
          pointerEvents: 'none',
        }}
      >
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            gap: '8px 14px',
            backgroundColor: 'rgba(20,20,18,0.92)',
            border: '1px solid rgba(255,255,255,0.12)',
            borderRadius: 8,
            padding: '6px 12px',
            fontSize: '0.7rem',
            color: 'rgba(255,255,255,0.85)',
            boxShadow: '0 4px 16px rgba(0,0,0,0.4)',
          }}
        >
          <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <span
              style={{
                width: 9,
                height: 9,
                borderRadius: '50%',
                backgroundColor: '#D9531E',
                boxShadow: '0 0 0 2px rgba(217,83,30,0.4)',
                display: 'inline-block',
              }}
            />
            Chasehorse hub
          </span>
          <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <span
              style={{
                width: 7,
                height: 7,
                borderRadius: '50%',
                backgroundColor: '#D9531E',
                display: 'inline-block',
              }}
            />
            Potential location
          </span>
          <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <span
              style={{
                width: 8,
                height: 8,
                borderRadius: '50%',
                backgroundColor: '#FFFFFF',
                border: '2px solid #D9531E',
                display: 'inline-block',
              }}
            />
            Path stop
          </span>
        </div>

        <div
          style={{
            fontSize: '0.68rem',
            color: 'rgba(255,255,255,0.7)',
            backgroundColor: 'rgba(20,20,18,0.85)',
            padding: '4px 10px',
            borderRadius: 8,
            border: '1px solid rgba(255,255,255,0.08)',
            fontFamily: 'var(--ch-font-mono, monospace)',
            display: 'flex',
            alignItems: 'center',
            gap: 6,
          }}
        >
          <span style={{ width: 6, height: 6, borderRadius: '50%', background: '#22c55e', display: 'inline-block' }} />
          GPS synced every 5 mins
        </div>
      </div>
    </div>
  );
};

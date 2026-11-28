import React, { useRef, useState, useEffect } from 'react';
import {
  NODES,
  IND_PATH,
  route,
  partial,
  posAt,
  pl,
  proj,
} from '@/utils/tmsMap';
import { TmsTrip, pct, tstatus, TmsLocation } from '@/api/tmsData';

interface IndiaMapProps {
  trips: TmsTrip[];
  selectedTripId?: number | null;
  onSelectTrip?: (tripId: number) => void;
  mode?: 'overview' | 'live' | 'focus';
  locationsMap?: Record<number, TmsLocation[]>;
  height?: number | string;
}

export const IndiaMap: React.FC<IndiaMapProps> = ({
  trips,
  selectedTripId,
  onSelectTrip,
  mode = 'overview',
  locationsMap = {},
  height = '100%',
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [viewBox, setViewBox] = useState({ x: -8, y: -8, w: 564, h: 628 });
  const [isDragging, setIsDragging] = useState(false);
  const [dragStart, setDragStart] = useState({ x: 0, y: 0, vx: 0, vy: 0 });

  // Initial bounds fit
  useEffect(() => {
    if (mode === 'focus' && trips.length > 0) {
      const r = route(trips[0].from_city, trips[0].to_city);
      const xs = r.pts.map(p => p[0]);
      const ys = r.pts.map(p => p[1]);
      const pad = 46;
      const x0 = Math.min(...xs) - pad;
      const x1 = Math.max(...xs) + pad;
      const y0 = Math.min(...ys) - pad;
      const y1 = Math.max(...ys) + pad;
      const vw = Math.max(x1 - x0, (y1 - y0) * 16 / 9);
      const vh = vw * 9 / 16;
      setViewBox({
        x: (x0 + x1) / 2 - vw / 2,
        y: (y0 + y1) / 2 - vh / 2,
        w: vw,
        h: vh,
      });
    } else if (mode === 'live' && trips.length > 0) {
      let xs: number[] = [];
      let ys: number[] = [];
      trips.forEach(t => {
        route(t.from_city, t.to_city).pts.forEach(p => {
          xs.push(p[0]);
          ys.push(p[1]);
        });
      });
      if (!xs.length) {
        xs = [0, 548];
        ys = [0, 612];
      }
      const pad = 40;
      const x0 = Math.min(...xs) - pad;
      const x1 = Math.max(...xs) + pad;
      const y0 = Math.min(...ys) - pad;
      const y1 = Math.max(...ys) + pad;
      const w = Math.min(Math.max(Math.max(x1 - x0, (y1 - y0) * 1.2), 120), 760);
      setViewBox({
        x: (x0 + x1) / 2 - w / 2,
        y: (y0 + y1) / 2 - (w * 0.9) / 2,
        w,
        h: w * 0.9,
      });
    } else {
      setViewBox({ x: -8, y: -8, w: 564, h: 628 });
    }
  }, [mode, trips.length, selectedTripId]);

  // Pointer drag controls
  const handlePointerDown = (e: React.PointerEvent) => {
    setIsDragging(true);
    setDragStart({ x: e.clientX, y: e.clientY, vx: viewBox.x, vy: viewBox.y });
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!isDragging || !containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    const scale = viewBox.w / rect.width;
    const dx = (e.clientX - dragStart.x) * scale;
    const dy = (e.clientY - dragStart.y) * scale;
    setViewBox(prev => ({
      ...prev,
      x: dragStart.vx - dx,
      y: dragStart.vy - dy,
    }));
  };

  const handlePointerUp = () => setIsDragging(false);

  const handleZoom = (factor: number) => {
    setViewBox(prev => {
      const nw = Math.min(760, Math.max(60, prev.w * factor));
      const nh = prev.h * (nw / prev.w);
      const mx = prev.x + prev.w / 2;
      const my = prev.y + prev.h / 2;
      return {
        x: mx - nw / 2,
        y: my - nh / 2,
        w: nw,
        h: nh,
      };
    });
  };

  const u = viewBox.w / 620;

  // Active routes set
  const onRoute = new Set<string>();
  const selT = selectedTripId ? trips.find(t => t.id === selectedTripId) : null;
  if (selT) {
    route(selT.from_city, selT.to_city).nodes.forEach(n => onRoute.add(n));
  } else {
    trips.forEach(t => {
      onRoute.add(t.from_city);
      onRoute.add(t.to_city);
    });
  }

  const getTruckPosition = (t: TmsTrip): [number, number, number] => {
    const r = route(t.from_city, t.to_city);
    const f = Math.min(1, (+t.progress_km || 0) / (+t.distance_km || 1));
    const [px, py, ang] = posAt(r, f);
    if (t.last_lat != null && t.last_lon != null && t.status !== 'delivered') {
      const [x, y] = proj(t.last_lat, t.last_lon);
      return [x, y, ang];
    }
    return [px, py, ang];
  };

  return (
    <div
      ref={containerRef}
      style={{
        position: 'relative',
        width: '100%',
        height,
        background: 'var(--tms-sea, #efefef)',
        overflow: 'hidden',
        userSelect: 'none',
        touchAction: 'none',
        cursor: isDragging ? 'grabbing' : 'grab',
      }}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onWheel={(e) => {
        e.preventDefault();
        handleZoom(e.deltaY > 0 ? 1.15 : 0.88);
      }}
    >
      <svg
        viewBox={`${viewBox.x.toFixed(1)} ${viewBox.y.toFixed(1)} ${viewBox.w.toFixed(1)} ${viewBox.h.toFixed(1)}`}
        preserveAspectRatio="xMidYMid meet"
        style={{ width: '100%', height: '100%' }}
      >
        {/* India country boundary */}
        <path
          d={IND_PATH}
          fill="var(--tms-land, #fafafa)"
          stroke="var(--tms-coast, #c9ccd1)"
          strokeWidth={1.1}
          strokeLinejoin="round"
          vectorEffect="non-scaling-stroke"
        />

        {/* National highway planned & covered lines */}
        {trips.map(t => {
          const r = route(t.from_city, t.to_city);
          const f = pct(t) / 100;
          const isSelected = t.id === selectedTripId;
          const trail = locationsMap[t.id];

          return (
            <g key={`trip-route-${t.id}`}>
              <polyline
                points={pl(r.pts)}
                fill="none"
                stroke="var(--tms-brand, #111)"
                strokeOpacity={isSelected ? 0.45 : 0.22}
                strokeWidth={3}
                strokeDasharray="2 6"
                strokeLinecap="round"
                vectorEffect="non-scaling-stroke"
              />
              {f > 0 && (
                <polyline
                  points={pl(partial(r, f))}
                  fill="none"
                  stroke="var(--tms-brand, #111)"
                  strokeOpacity={isSelected ? 1 : 0.55}
                  strokeWidth={isSelected ? 4.5 : 2.6}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  vectorEffect="non-scaling-stroke"
                />
              )}
              {isSelected && trail && trail.length > 1 && (
                <polyline
                  points={trail.map(p => proj(p.lat, p.lon).map(n => n.toFixed(1)).join(',')).join(' ')}
                  fill="none"
                  stroke="var(--tms-ok, #2f7a55)"
                  strokeWidth={2.5}
                  strokeLinejoin="round"
                  vectorEffect="non-scaling-stroke"
                />
              )}
            </g>
          );
        })}

        {/* Highway nodes (cities) */}
        {Object.entries(NODES).map(([k, n]) => {
          const isHub = n[3] === 1;
          const isRt = onRoute.has(k);
          if (!isRt && mode !== 'overview') return null;

          const r = (isHub ? 4 : 3) * u;
          const isRight = n[0] > 440;

          return (
            <g key={`node-${k}`}>
              <circle
                cx={n[0]}
                cy={n[1]}
                r={r}
                fill="var(--tms-card, #fff)"
                stroke={isHub || isRt ? 'var(--tms-ink, #111)' : 'var(--tms-mute, #666)'}
                strokeWidth={1.4 * u}
              />
              <text
                x={isRight ? n[0] - r - 4 * u : n[0] + r + 4 * u}
                y={n[1] + 4 * u}
                textAnchor={isRight ? 'end' : 'start'}
                fontSize={(isHub ? 12.5 : 11) * u}
                fontWeight={isHub ? 600 : 500}
                fill={isHub || isRt ? 'var(--tms-ink, #111)' : 'var(--tms-mute, #666)'}
                fontFamily="Inter, sans-serif"
                paintOrder="stroke"
                stroke="var(--tms-land, #fafafa)"
                strokeWidth={3.5 * u}
                strokeLinejoin="round"
              >
                {n[2]}
              </text>
            </g>
          );
        })}

        {/* Pickup & drop markers */}
        {mode !== 'overview' &&
          trips.map(t => {
            const isSelected = t.id === selectedTripId;
            if (!isSelected && mode !== 'live') return null;
            const r = route(t.from_city, t.to_city);
            const A = r.pts[0];
            const B = r.pts[r.pts.length - 1];
            const k = (isSelected ? 7 : 5.5) * u;

            return (
              <g key={`pins-${t.id}`}>
                <rect
                  x={A[0] - k}
                  y={A[1] - k}
                  width={2 * k}
                  height={2 * k}
                  rx={2 * u}
                  fill="var(--tms-ok, #2f7a55)"
                  stroke="#fff"
                  strokeWidth={1.6 * u}
                >
                  <title>Pickup</title>
                </rect>
                <path
                  d={`M${B[0]} ${B[1]} l${-k} ${-2.2 * k} a${k} ${k} 0 1 1 ${2 * k} 0z`}
                  fill="var(--tms-brand, #111)"
                  stroke="#fff"
                  strokeWidth={1.5 * u}
                >
                  <title>Drop</title>
                </path>
              </g>
            );
          })}

        {/* Live truck markers */}
        {trips.map(t => {
          const fresh = t.last_ping_at && Date.now() - new Date(t.last_ping_at).getTime() < 30 * 60000;
          const waitLive = t.status === 'scheduled' && fresh;
          const [x, y, ang] = getTruckPosition(t);
          const [, statusCls] = tstatus(t);
          const color = waitLive
            ? 'var(--tms-tintink, #244a85)'
            : statusCls.includes('ok')
            ? 'var(--tms-ok, #2f7a55)'
            : statusCls.includes('warn')
            ? 'var(--tms-warn, #a8650a)'
            : 'var(--tms-bad, #7a7a7a)';
          const isSelected = t.id === selectedTripId;
          const isLive = (t.status === 'in_transit' && t.live_status !== 'no_signal') || waitLive;
          const R = (isSelected ? 11 : 9) * u;

          return (
            <g
              key={`truck-${t.id}`}
              style={{ cursor: 'pointer' }}
              onClick={() => onSelectTrip && onSelectTrip(t.id)}
            >
              {isSelected && isLive && (
                <circle cx={x} cy={y} r={20 * u} fill={color} opacity={0.15} />
              )}
              {isLive && (
                <circle
                  cx={x}
                  cy={y}
                  r={10 * u}
                  fill="none"
                  stroke={color}
                  strokeWidth={1.5 * u}
                />
              )}
              <circle cx={x} cy={y} r={R + 6 * u} fill="transparent" />
              <circle
                cx={x}
                cy={y}
                r={R}
                fill={
                  (t.status === 'scheduled' && !waitLive) || t.status === 'awaiting_vehicle'
                    ? 'var(--tms-card, #fff)'
                    : color
                }
                stroke={
                  (t.status === 'scheduled' && !waitLive) || t.status === 'awaiting_vehicle'
                    ? 'var(--tms-ink, #111)'
                    : '#fff'
                }
                strokeWidth={2.2 * u}
              />
              {t.status === 'in_transit' && (
                <path
                  d={`M${-R * 0.42} ${-R * 0.45} L${R * 0.55} 0 L${-R * 0.42} ${R * 0.45} L${-R * 0.18} 0Z`}
                  fill="#fff"
                  transform={`translate(${x} ${y}) rotate(${ang.toFixed(0)})`}
                />
              )}
              {(mode === 'live' || mode === 'focus') && (
                <g>
                  <rect
                    x={x + R + 4 * u}
                    y={y - 9 * u}
                    width={((t.vehicle_no || t.ref).length * 6.5 + 14) * u}
                    height={18 * u}
                    rx={5 * u}
                    fill={isSelected ? 'var(--tms-ink, #111)' : 'var(--tms-card, #fff)'}
                    stroke={isSelected ? 'var(--tms-ink, #111)' : 'var(--tms-line, #e9e9eb)'}
                    strokeWidth={u}
                  />
                  <text
                    x={x + R + 4 * u + (((t.vehicle_no || t.ref).length * 6.5 + 14) * u) / 2}
                    y={y + 4 * u}
                    textAnchor="middle"
                    fontSize={11 * u}
                    fontWeight={600}
                    fill={isSelected ? '#fff' : 'var(--tms-ink, #111)'}
                    fontFamily="Inter, sans-serif"
                  >
                    {t.vehicle_no || t.ref}
                  </text>
                </g>
              )}
            </g>
          );
        })}
      </svg>

      {/* Map zoom controls */}
      <div
        style={{
          position: 'absolute',
          top: 16,
          left: 16,
          display: 'flex',
          flexDirection: 'column',
          background: '#fff',
          border: '1px solid #e9e9eb',
          borderRadius: 8,
          overflow: 'hidden',
          boxShadow: '0 1px 3px rgba(0,0,0,0.1)',
        }}
      >
        <button
          style={{ width: 34, height: 34, border: 'none', borderBottom: '1px solid #f1f1f3', background: '#fff', cursor: 'pointer', fontSize: 16 }}
          onClick={() => handleZoom(0.75)}
          title="Zoom in"
        >
          +
        </button>
        <button
          style={{ width: 34, height: 34, border: 'none', borderBottom: '1px solid #f1f1f3', background: '#fff', cursor: 'pointer', fontSize: 16 }}
          onClick={() => handleZoom(1.35)}
          title="Zoom out"
        >
          −
        </button>
        <button
          style={{ width: 34, height: 34, border: 'none', background: '#fff', cursor: 'pointer', fontSize: 11, fontWeight: 600 }}
          onClick={() => setViewBox({ x: -8, y: -8, w: 564, h: 628 })}
          title="Reset"
        >
          All
        </button>
      </div>
    </div>
  );
};

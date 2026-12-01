import React, { useState, useEffect } from 'react';
import { useTms } from '@/context/TmsContext';
import { IndiaOrangeNetworkMap } from '@/components/tracking/IndiaOrangeNetworkMap';
import { LiveTruckRouteMap } from '@/components/tracking/LiveTruckRouteMap';
import { tstatus, pct, tm, ago, fetchTmsLocations, TmsLocation } from '@/api/tmsData';
import { Compass, Map as MapIcon, Layers } from 'lucide-react';

export const TmsLiveTracking: React.FC<{ onOpenTripDetail?: (id: number) => void }> = ({
  onOpenTripDetail: _onOpenTripDetail,
}) => {
  const { data, refresh } = useTms();
  const [filter, setFilter] = useState<'all' | 'moving' | 'alert' | 'yard'>('all');
  const [selectedTripId, setSelectedTripId] = useState<number | null>(null);
  const [mapMode, setMapMode] = useState<'corridor' | 'network' | 'split'>('corridor');
  const [locationsMap, setLocationsMap] = useState<Record<number, TmsLocation[]>>({});

  const activeTrips = data.trips.filter((t) => ['scheduled', 'in_transit', 'arrived'].includes(t.status));

  // Select first trip by default if available and none selected
  useEffect(() => {
    if (!selectedTripId && activeTrips.length > 0) {
      setSelectedTripId(activeTrips[0].id);
    }
  }, [activeTrips.length]);

  // Load locations trail for selected trip
  useEffect(() => {
    if (selectedTripId && !locationsMap[selectedTripId]) {
      fetchTmsLocations(selectedTripId).then((locs) => {
        setLocationsMap((prev) => ({ ...prev, [selectedTripId]: locs }));
      });
    }
  }, [selectedTripId]);

  const movingTrips = activeTrips.filter((t) => t.status === 'in_transit');
  const alertTrips = activeTrips.filter((t) => ['late', 'no_signal'].includes(t.live_status || ''));
  const waitingTrips = activeTrips.filter((t) => t.status !== 'in_transit');

  const filteredList =
    filter === 'moving'
      ? movingTrips
      : filter === 'alert'
      ? alertTrips
      : filter === 'yard'
      ? waitingTrips
      : activeTrips;

  const selectedTrip = selectedTripId ? activeTrips.find((t) => t.id === selectedTripId) || data.trips.find((t) => t.id === selectedTripId) : null;

  return (
    <div className="tms-trk" style={{ margin: '-24px -28px -80px', display: 'flex', minHeight: 'calc(100vh - 120px)' }}>
      {/* Left Column: Truck List & Filter Chips */}
      <div className="tms-trk-list" style={{ width: 340, flexShrink: 0, borderRight: '1px solid var(--tms-line, #E2DED5)', display: 'flex', flexDirection: 'column' }}>
        <div className="tms-trk-h" style={{ padding: '16px', borderBottom: '1px solid var(--tms-line, #E2DED5)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
            <h1 style={{ fontSize: 18, margin: 0, fontWeight: 800 }}>Live Fleet Tracking</h1>
            <span className="tms-pill tms-p-ok">{activeTrips.length} active</span>
          </div>

          {/* Map Mode Buttons */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 4, marginBottom: 10, backgroundColor: 'var(--ch-surface-2, #F4F1EA)', padding: 3, borderRadius: 8 }}>
            <button
              type="button"
              onClick={() => setMapMode('corridor')}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 4,
                padding: '5px 4px',
                borderRadius: 6,
                border: 'none',
                backgroundColor: mapMode === 'corridor' ? '#FFFFFF' : 'transparent',
                color: mapMode === 'corridor' ? '#D9531E' : '#625E58',
                fontWeight: 700,
                fontSize: 11,
                cursor: 'pointer',
                boxShadow: mapMode === 'corridor' ? '0 1px 3px rgba(0,0,0,0.1)' : 'none',
              }}
            >
              <Compass size={12} /> Corridor
            </button>
            <button
              type="button"
              onClick={() => setMapMode('network')}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 4,
                padding: '5px 4px',
                borderRadius: 6,
                border: 'none',
                backgroundColor: mapMode === 'network' ? '#141412' : 'transparent',
                color: mapMode === 'network' ? '#D9531E' : '#625E58',
                fontWeight: 700,
                fontSize: 11,
                cursor: 'pointer',
                boxShadow: mapMode === 'network' ? '0 1px 3px rgba(0,0,0,0.15)' : 'none',
              }}
            >
              <MapIcon size={12} /> Orange Map
            </button>
            <button
              type="button"
              onClick={() => setMapMode('split')}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 4,
                padding: '5px 4px',
                borderRadius: 6,
                border: 'none',
                backgroundColor: mapMode === 'split' ? '#FFFFFF' : 'transparent',
                color: mapMode === 'split' ? '#151515' : '#625E58',
                fontWeight: 700,
                fontSize: 11,
                cursor: 'pointer',
                boxShadow: mapMode === 'split' ? '0 1px 3px rgba(0,0,0,0.1)' : 'none',
              }}
            >
              <Layers size={12} /> Dual
            </button>
          </div>

          {/* Status Filter Chips */}
          <div className="tms-chips" style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 0, border: '1px solid var(--tms-line, #E2DED5)', borderRadius: 8, overflow: 'hidden' }}>
            <button
              className={`tms-chip ${filter === 'all' ? 'on' : ''}`}
              style={{ borderRadius: 0, height: 28, padding: '0 4px', justifyContent: 'center', fontSize: 11, border: 'none', borderRight: '1px solid var(--tms-line, #E2DED5)' }}
              onClick={() => setFilter('all')}
            >
              All <span>({activeTrips.length})</span>
            </button>
            <button
              className={`tms-chip ${filter === 'moving' ? 'on' : ''}`}
              style={{ borderRadius: 0, height: 28, padding: '0 4px', justifyContent: 'center', fontSize: 11, border: 'none', borderRight: '1px solid var(--tms-line, #E2DED5)' }}
              onClick={() => setFilter('moving')}
            >
              Live <span>({movingTrips.length})</span>
            </button>
            <button
              className={`tms-chip ${filter === 'alert' ? 'on' : ''}`}
              style={{ borderRadius: 0, height: 28, padding: '0 4px', justifyContent: 'center', fontSize: 11, border: 'none', borderRight: '1px solid var(--tms-line, #E2DED5)' }}
              onClick={() => setFilter('alert')}
            >
              Alerts <span>({alertTrips.length})</span>
            </button>
            <button
              className={`tms-chip ${filter === 'yard' ? 'on' : ''}`}
              style={{ borderRadius: 0, height: 28, padding: '0 4px', justifyContent: 'center', fontSize: 11, border: 'none' }}
              onClick={() => setFilter('yard')}
            >
              Wait <span>({waitingTrips.length})</span>
            </button>
          </div>
        </div>

        <div className="tms-trk-items" style={{ flex: 1, overflowY: 'auto' }}>
          {filteredList.length ? (
            filteredList.map((t) => {
              const [statusLabel, statusCls] = tstatus(t);
              const isSelected = t.id === selectedTripId;
              return (
                <div
                  key={`trk-item-${t.id}`}
                  className={`tms-trow ${isSelected ? 'on' : ''}`}
                  onClick={() => setSelectedTripId(t.id)}
                  style={{
                    padding: '12px 16px',
                    borderBottom: '1px solid var(--tms-line, #E2DED5)',
                    cursor: 'pointer',
                    backgroundColor: isSelected ? 'rgba(217,83,30,0.06)' : 'transparent',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <strong style={{ fontSize: 14 }}>{t.vehicle_no || t.ref}</strong>
                    <span className={`tms-pill ${statusCls}`}>{statusLabel}</span>
                  </div>
                  <div style={{ fontSize: 12.5, color: 'var(--tms-ink, #151515)', marginTop: 2 }}>
                    {t.from_name} → {t.to_name}
                  </div>
                  <div
                    className={`tms-bar ${statusCls.includes('ok') ? 'ok' : statusCls.includes('warn') ? 'warn' : ''}`}
                    style={{ margin: '8px 0 6px' }}
                  >
                    <i style={{ width: `${pct(t)}%` }} />
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11.5, color: 'var(--tms-mute, #625E58)' }}>
                    <span>{t.ref} · {t.driver_name || 'Driver pending'}</span>
                    <span style={{ fontWeight: 600 }}>
                      {t.status === 'in_transit' ? `ETA ${tm(t.eta)}` : ago(t.last_ping_at)}
                    </span>
                  </div>
                </div>
              );
            })
          ) : (
            <div className="tms-empty" style={{ margin: 16 }}>
              No trucks currently matching filter.
            </div>
          )}
        </div>
      </div>

      {/* Center & Right: Live Map Canvas Area */}
      <div className="tms-trk-map" style={{ flex: 1, minWidth: 0, position: 'relative', overflow: 'hidden' }}>
        {mapMode === 'corridor' && (
          <LiveTruckRouteMap
            trip={selectedTrip}
            onRefresh={refresh}
            height="100%"
            showDetailsCard={true}
          />
        )}

        {mapMode === 'network' && (
          <IndiaOrangeNetworkMap
            selectedTrip={selectedTrip}
            onSelectTrip={(t) => setSelectedTripId(t.id)}
            showCorridors={true}
            height="100%"
          />
        )}

        {mapMode === 'split' && (
          <div style={{ display: 'grid', gridTemplateColumns: '1.2fr 1fr', height: '100%', gap: 8 }}>
            <LiveTruckRouteMap
              trip={selectedTrip}
              onRefresh={refresh}
              height="100%"
              showDetailsCard={true}
            />
            <IndiaOrangeNetworkMap
              selectedTrip={selectedTrip}
              onSelectTrip={(t) => setSelectedTripId(t.id)}
              showCorridors={true}
              height="100%"
            />
          </div>
        )}
      </div>
    </div>
  );
};

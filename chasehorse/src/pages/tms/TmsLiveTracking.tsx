import React, { useState, useEffect } from 'react';
import { useTms } from '@/context/TmsContext';
import { IndiaMap } from '@/components/tms/IndiaMap';
import { tstatus, pct, tm, ago, fetchTmsLocations, TmsLocation } from '@/api/tmsData';
import { route, NODES } from '@/utils/tmsMap';
import { X, ArrowRight } from 'lucide-react';

export const TmsLiveTracking: React.FC<{ onOpenTripDetail?: (id: number) => void }> = ({
  onOpenTripDetail,
}) => {
  const { data } = useTms();
  const [filter, setFilter] = useState<'all' | 'moving' | 'alert' | 'yard'>('all');
  const [selectedTripId, setSelectedTripId] = useState<number | null>(null);
  const [locationsMap, setLocationsMap] = useState<Record<number, TmsLocation[]>>({});

  const activeTrips = data.trips.filter(t => ['scheduled', 'in_transit', 'arrived'].includes(t.status));

  // Select first trip by default if available and none selected
  useEffect(() => {
    if (!selectedTripId && activeTrips.length > 0) {
      setSelectedTripId(activeTrips[0].id);
    }
  }, [activeTrips.length]);

  // Load locations trail for selected trip
  useEffect(() => {
    if (selectedTripId && !locationsMap[selectedTripId]) {
      fetchTmsLocations(selectedTripId).then(locs => {
        setLocationsMap(prev => ({ ...prev, [selectedTripId]: locs }));
      });
    }
  }, [selectedTripId]);

  const movingTrips = activeTrips.filter(t => t.status === 'in_transit');
  const alertTrips = activeTrips.filter(t => ['late', 'no_signal'].includes(t.live_status || ''));
  const waitingTrips = activeTrips.filter(t => t.status !== 'in_transit');

  const filteredList =
    filter === 'moving'
      ? movingTrips
      : filter === 'alert'
      ? alertTrips
      : filter === 'yard'
      ? waitingTrips
      : activeTrips;

  const selectedTrip = selectedTripId ? activeTrips.find(t => t.id === selectedTripId) : null;

  return (
    <div className="tms-trk" style={{ margin: '-24px -28px -80px' }}>
      {/* Left Column: Truck List & Filter Chips */}
      <div className="tms-trk-list">
        <div className="tms-trk-h">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <h1 style={{ fontSize: 18, margin: 0, fontWeight: 700 }}>Live Fleet Tracking</h1>
            <span className="tms-pill tms-p-ok">{activeTrips.length} active</span>
          </div>
          <div className="tms-chips" style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 0, border: '1px solid var(--tms-line)', borderRadius: 8, overflow: 'hidden' }}>
            <button
              className={`tms-chip ${filter === 'all' ? 'on' : ''}`}
              style={{ borderRadius: 0, height: 32, padding: '0 4px', justifyContent: 'center', fontSize: 12, border: 'none', borderRight: '1px solid var(--tms-line)' }}
              onClick={() => setFilter('all')}
            >
              All <span>({activeTrips.length})</span>
            </button>
            <button
              className={`tms-chip ${filter === 'moving' ? 'on' : ''}`}
              style={{ borderRadius: 0, height: 32, padding: '0 4px', justifyContent: 'center', fontSize: 12, border: 'none', borderRight: '1px solid var(--tms-line)' }}
              onClick={() => setFilter('moving')}
            >
              Moving <span>({movingTrips.length})</span>
            </button>
            <button
              className={`tms-chip ${filter === 'alert' ? 'on' : ''}`}
              style={{ borderRadius: 0, height: 32, padding: '0 4px', justifyContent: 'center', fontSize: 12, border: 'none', borderRight: '1px solid var(--tms-line)' }}
              onClick={() => setFilter('alert')}
            >
              Alerts <span>({alertTrips.length})</span>
            </button>
            <button
              className={`tms-chip ${filter === 'yard' ? 'on' : ''}`}
              style={{ borderRadius: 0, height: 32, padding: '0 4px', justifyContent: 'center', fontSize: 12, border: 'none' }}
              onClick={() => setFilter('yard')}
            >
              Wait <span>({waitingTrips.length})</span>
            </button>
          </div>
        </div>

        <div className="tms-trk-items">
          {filteredList.length ? (
            filteredList.map(t => {
              const [statusLabel, statusCls] = tstatus(t);
              const isSelected = t.id === selectedTripId;
              return (
                <div
                  key={`trk-item-${t.id}`}
                  className={`tms-trow ${isSelected ? 'on' : ''}`}
                  onClick={() => setSelectedTripId(t.id)}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <strong>{t.vehicle_no || t.ref}</strong>
                    <span className={`tms-pill ${statusCls}`}>{statusLabel}</span>
                  </div>
                  <div style={{ fontSize: 13, color: 'var(--tms-ink)', marginTop: 2 }}>
                    {t.from_name} → {t.to_name}
                  </div>
                  <div
                    className={`tms-bar ${
                      statusCls.includes('ok')
                        ? 'ok'
                        : statusCls.includes('warn')
                        ? 'warn'
                        : ''
                    }`}
                    style={{ margin: '8px 0 6px' }}
                  >
                    <i style={{ width: `${pct(t)}%` }} />
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, color: 'var(--tms-mute)' }}>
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

      {/* Center & Right: Live Map with overlay telemetry controls */}
      <div className="tms-trk-map">
        <IndiaMap
          trips={activeTrips}
          selectedTripId={selectedTripId}
          onSelectTrip={id => setSelectedTripId(id)}
          mode="live"
          locationsMap={locationsMap}
        />

        {/* Legend */}
        <div
          style={{
            position: 'absolute',
            left: 70,
            top: 16,
            display: 'flex',
            flexWrap: 'wrap',
            gap: '6px 14px',
            alignItems: 'center',
            background: '#fff',
            border: '1px solid var(--tms-line)',
            borderRadius: 8,
            padding: '6px 12px',
            fontSize: 12,
            boxShadow: 'var(--tms-sh)',
            zIndex: 4,
          }}
        >
          <span>
            <span style={{ display: 'inline-block', width: 8, height: 8, borderRadius: '50%', background: 'var(--tms-ok)', marginRight: 5 }} />
            On time
          </span>
          <span>
            <span style={{ display: 'inline-block', width: 8, height: 8, borderRadius: '50%', background: 'var(--tms-warn)', marginRight: 5 }} />
            Late
          </span>
          <span>
            <span style={{ display: 'inline-block', width: 8, height: 8, borderRadius: '50%', background: 'var(--tms-bad)', marginRight: 5 }} />
            No signal
          </span>
          <span>
            <span style={{ display: 'inline-block', width: 8, height: 8, borderRadius: 2, background: 'var(--tms-ok)', marginRight: 5 }} />
            Pickup
          </span>
          <span>
            <span style={{ display: 'inline-block', width: 8, height: 8, borderRadius: 2, background: 'var(--tms-brand)', marginRight: 5 }} />
            Drop
          </span>
        </div>

        {/* Right side floating Vehicle Details Panel */}
        {selectedTrip && (
          <div className="tms-vpanel">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', padding: '14px 16px', borderBottom: '1px solid var(--tms-line2)', position: 'sticky', top: 0, background: '#fff', zIndex: 2 }}>
              <div>
                <b style={{ fontSize: 16 }}>{selectedTrip.vehicle_no || selectedTrip.ref}</b>
                <div style={{ fontSize: 12, color: 'var(--tms-mute)' }}>
                  {selectedTrip.ref} · {selectedTrip.client_name}
                </div>
              </div>
              <button
                className="tms-btn s"
                style={{ minHeight: 28, width: 28, padding: 0 }}
                onClick={() => setSelectedTripId(null)}
                aria-label="Close"
              >
                <X size={14} />
              </button>
            </div>

            <div style={{ padding: '16px' }}>
              {/* Telemetry Stats Grid */}
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(3, 1fr)',
                  border: '1px solid var(--tms-line2)',
                  borderRadius: 8,
                  overflow: 'hidden',
                  marginBottom: 16,
                  textAlign: 'center',
                }}
              >
                <div style={{ padding: '8px', borderRight: '1px solid var(--tms-line2)' }}>
                  <div style={{ fontSize: 11, color: 'var(--tms-mute)' }}>Speed</div>
                  <div style={{ fontSize: 18, fontWeight: 700 }}>
                    {selectedTrip.last_speed_kmh != null ? Math.round(selectedTrip.last_speed_kmh) : '—'}
                  </div>
                  <div style={{ fontSize: 10, color: 'var(--tms-mute)' }}>km/h</div>
                </div>
                <div style={{ padding: '8px', borderRight: '1px solid var(--tms-line2)' }}>
                  <div style={{ fontSize: 11, color: 'var(--tms-mute)' }}>Left</div>
                  <div style={{ fontSize: 18, fontWeight: 700 }}>{Math.round(selectedTrip.remaining_km)}</div>
                  <div style={{ fontSize: 10, color: 'var(--tms-mute)' }}>km</div>
                </div>
                <div style={{ padding: '8px' }}>
                  <div style={{ fontSize: 11, color: 'var(--tms-mute)' }}>ETA</div>
                  <div style={{ fontSize: 18, fontWeight: 700 }}>
                    {selectedTrip.status === 'in_transit' ? tm(selectedTrip.eta) : '—'}
                  </div>
                  <div style={{ fontSize: 10, color: 'var(--tms-mute)' }}>
                    {selectedTrip.status === 'in_transit' ? 'today' : ''}
                  </div>
                </div>
              </div>

              {/* Consignment Metadata */}
              <div style={{ fontSize: 13, display: 'grid', gridTemplateColumns: '90px 1fr', gap: '6px 10px', marginBottom: 16 }}>
                <span style={{ color: 'var(--tms-mute)' }}>Driver:</span>
                <span>
                  {selectedTrip.driver_name
                    ? `${selectedTrip.driver_name} (${selectedTrip.driver_phone})`
                    : 'Unassigned'}
                </span>
                <span style={{ color: 'var(--tms-mute)' }}>Vendor:</span>
                <span>{selectedTrip.vendor_name}</span>
                <span style={{ color: 'var(--tms-mute)' }}>Last Ping:</span>
                <span>{selectedTrip.last_ping_at ? ago(selectedTrip.last_ping_at) : 'Waiting'}</span>
              </div>

              {/* Waypoints progression */}
              {(() => {
                const r = route(selectedTrip.from_city, selectedTrip.to_city);
                const doneKm = +selectedTrip.progress_km || 0;
                const totalKm = +selectedTrip.distance_km || 1;
                const wps = r.nodes.map((n, i) => {
                  const nodeKm = (r.kms[i] * totalKm) / (r.km || 1);
                  return {
                    name: NODES[n]?.[2] || n,
                    km: Math.round(nodeKm),
                    passed: nodeKm <= doneKm + 1,
                  };
                });
                const nextWp = wps.find(w => !w.passed);

                return (
                  <div>
                    {nextWp && (
                      <div
                        style={{
                          padding: '10px 12px',
                          background: 'var(--tms-panel)',
                          borderRadius: 8,
                          fontSize: 13,
                          marginBottom: 14,
                        }}
                      >
                        Next milestone: <strong>{nextWp.name}</strong> ({Math.max(0, nextWp.km - Math.round(doneKm))} km away)
                      </div>
                    )}

                    <h4 style={{ margin: '0 0 10px', fontSize: 13, fontWeight: 600 }}>Corridor Waypoints</h4>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 6, maxHeight: 180, overflowY: 'auto' }}>
                      {wps.map((w, idx) => (
                        <div
                          key={`wp-${idx}`}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            fontSize: 12.5,
                            color: w.passed ? 'var(--tms-mute)' : 'var(--tms-ink)',
                          }}
                        >
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                            <span
                              style={{
                                width: 8,
                                height: 8,
                                borderRadius: '50%',
                                background: w.passed ? 'var(--tms-brand)' : 'var(--tms-line)',
                              }}
                            />
                            <span style={{ fontWeight: w === nextWp ? 700 : 'normal' }}>{w.name}</span>
                          </div>
                          <span>{w.km} km</span>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })()}

              <div style={{ marginTop: 16 }}>
                <button
                  className="tms-btn s"
                  style={{ width: '100%' }}
                  onClick={() => onOpenTripDetail && onOpenTripDetail(selectedTrip.id)}
                >
                  Open Full Shipment Desk <ArrowRight size={14} />
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

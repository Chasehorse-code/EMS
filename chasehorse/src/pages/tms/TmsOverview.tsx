import React from 'react';
import { useTms } from '@/context/TmsContext';
import { fmtT, tstatus, pct } from '@/api/tmsData';
import { IndiaOrangeNetworkMap } from '@/components/tracking/IndiaOrangeNetworkMap';
import { ArrowUpRight, Clock } from 'lucide-react';

interface TmsOverviewProps {
  onNavigate: (view: string) => void;
  onOpenTrip: (tripId: number) => void;
}

export const TmsOverview: React.FC<TmsOverviewProps> = ({ onNavigate, onOpenTrip }) => {
  const { data } = useTms();
  const activeTrips = data.trips.filter(t => ['scheduled', 'in_transit', 'arrived'].includes(t.status));
  const inTransitTrips = data.trips.filter(t => t.status === 'in_transit');
  const onTimeCount = inTransitTrips.filter(t => t.live_status === 'on_time').length;

  // Build exceptions list
  const exceptions: Array<{ tripId: number; ref: string; message: string; action: string; badge: string }> = [];
  data.trips.forEach(t => {
    if (t.status === 'in_transit' && t.live_status === 'no_signal') {
      exceptions.push({
        tripId: t.id,
        ref: t.ref,
        message: 'No GPS received recently',
        action: `Call driver: ${t.driver_phone || 'N/A'}`,
        badge: 'tms-p-bad',
      });
    } else if (t.status === 'in_transit' && t.live_status === 'late') {
      exceptions.push({
        tripId: t.id,
        ref: t.ref,
        message: `Running late · ETA ${fmtT(t.eta)}`,
        action: 'Inform client ops team',
        badge: 'tms-p-warn',
      });
    } else if (t.status === 'awaiting_vehicle') {
      exceptions.push({
        tripId: t.id,
        ref: t.ref,
        message: 'Vendor has not assigned a truck',
        action: `Follow up with ${t.vendor_name}`,
        badge: 'tms-p-ac',
      });
    } else if (t.status === 'arrived') {
      const hasPod = data.docs.some(d => d.trip_id === t.id && d.kind === 'pod');
      exceptions.push({
        tripId: t.id,
        ref: t.ref,
        message: hasPod ? 'POD uploaded, verify to close' : 'Reached destination, POD pending',
        action: 'Open shipment desk',
        badge: 'tms-p-ac',
      });
    }
  });

  return (
    <div>
      <div className="tms-head">
        <div>
          <h1>Transport Dashboard</h1>
          <p>Every shipment, load and document in one place, updated live.</p>
        </div>
        <div>
          <button className="tms-btn" onClick={() => onNavigate('tracking')}>
            Open Live Tracking Console <ArrowUpRight size={16} />
          </button>
        </div>
      </div>

      <div className="tms-kpis">
        <div className="tms-kpi">
          <span>On the road</span>
          <b>{inTransitTrips.length}</b>
          <small>{onTimeCount} on time</small>
        </div>
        <div className="tms-kpi">
          <span>Needs attention</span>
          <b style={{ color: exceptions.length ? 'var(--tms-warn)' : 'inherit' }}>
            {exceptions.length}
          </b>
          <small>operational alerts</small>
        </div>
        <div className="tms-kpi">
          <span>Open requests</span>
          <b>{data.requests.filter(r => r.status === 'pending').length}</b>
          <small>waiting approval</small>
        </div>
        <div className="tms-kpi">
          <span>Loads in bidding</span>
          <b>{data.loads.filter(l => l.status === 'bidding').length}</b>
          <small>{data.bids.length} quotes received</small>
        </div>
        <div className="tms-kpi">
          <span>Delivered</span>
          <b>{data.trips.filter(t => t.status === 'delivered').length}</b>
          <small>closed shipments</small>
        </div>
      </div>

      <div className="tms-grid2">
        <div>
          {/* Actionable alerts */}
          <div className="tms-card">
            <div className="tms-ch">
              <h2>Exceptions & Urgent Attention</h2>
              <span>{exceptions.length} items</span>
            </div>
            {exceptions.length ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {exceptions.map((ex, i) => (
                  <div
                    key={`ex-${i}`}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      padding: '10px 12px',
                      borderRadius: 8,
                      border: '1px solid var(--tms-line2)',
                      cursor: 'pointer',
                    }}
                    onClick={() => onOpenTrip(ex.tripId)}
                  >
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <span className={`tms-pill ${ex.badge}`}>{ex.ref}</span>
                        <strong style={{ fontSize: 13.5 }}>{ex.message}</strong>
                      </div>
                      <div style={{ fontSize: 12, color: 'var(--tms-mute)', marginTop: 4 }}>
                        {ex.action}
                      </div>
                    </div>
                    <button className="tms-btn s" style={{ minHeight: 30, fontSize: 12 }}>
                      Inspect
                    </button>
                  </div>
                ))}
              </div>
            ) : (
              <div className="tms-empty">No active operational alerts. All trucks operating normally.</div>
            )}
          </div>

          {/* Active Trips table */}
          <div className="tms-card">
            <div className="tms-ch">
              <h2>Active Shipments</h2>
              <button
                className="tms-btn s"
                style={{ minHeight: 28, fontSize: 12 }}
                onClick={() => onNavigate('trips')}
              >
                All {data.trips.length} Shipments
              </button>
            </div>
            {data.trips.length ? (
              <div className="tms-scroll">
                <table className="tms-table">
                  <thead>
                    <tr>
                      <th>Trip Ref</th>
                      <th>Lane</th>
                      <th>Status</th>
                      <th>Progress</th>
                      <th style={{ textAlign: 'right' }}>ETA</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.trips.slice(0, 8).map(t => {
                      const [statusText, statusCls] = tstatus(t);
                      return (
                        <tr
                          key={`trip-row-${t.id}`}
                          className="click"
                          onClick={() => onOpenTrip(t.id)}
                        >
                          <td>
                            <strong>{t.ref}</strong>
                            <div style={{ fontSize: 12, color: 'var(--tms-mute)' }}>
                              {t.client_name}
                            </div>
                          </td>
                          <td>
                            {t.from_name} → {t.to_name}
                            <div style={{ fontSize: 12, color: 'var(--tms-mute)' }}>
                              {t.vehicle_no || 'Truck pending'}
                            </div>
                          </td>
                          <td>
                            <span className={`tms-pill ${statusCls}`}>{statusText}</span>
                          </td>
                          <td style={{ minWidth: 100 }}>
                            <div
                              className={`tms-bar ${
                                statusCls.includes('ok')
                                  ? 'ok'
                                  : statusCls.includes('warn')
                                  ? 'warn'
                                  : ''
                              }`}
                            >
                              <i style={{ width: `${pct(t)}%` }} />
                            </div>
                            <div style={{ fontSize: 11, color: 'var(--tms-mute)', marginTop: 2 }}>
                              {pct(t)}% of {Math.round(t.distance_km)} km
                            </div>
                          </td>
                          <td style={{ textAlign: 'right' }}>
                            {t.status === 'in_transit' ? (
                              fmtT(t.eta)
                            ) : ['arrived', 'delivered'].includes(t.status) ? (
                              <span style={{ color: 'var(--tms-ok)', fontWeight: 600 }}>Reached</span>
                            ) : (
                              fmtT(t.planned_arrival)
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="tms-empty">No shipments created yet.</div>
            )}
          </div>
        </div>

        {/* Right side: Interactive Map & Event Stream */}
        <div>
          <div className="tms-card">
            <div className="tms-ch">
              <h2>National Corridors Map</h2>
              <span>{activeTrips.length} active trucks</span>
            </div>
            <div style={{ height: 380, borderRadius: 12, overflow: 'hidden' }}>
              <IndiaOrangeNetworkMap
                onSelectTrip={(t) => onOpenTrip(t.id)}
                showCorridors={true}
                height={380}
              />
            </div>
          </div>

          <div className="tms-card">
            <div className="tms-ch">
              <h2>Recent Audit Events</h2>
            </div>
            {data.events.length ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10, maxHeight: 300, overflowY: 'auto' }}>
                {data.events.slice(0, 10).map((ev, i) => (
                  <div
                    key={`ev-${i}`}
                    style={{
                      display: 'flex',
                      gap: 12,
                      fontSize: 13,
                      paddingBottom: 8,
                      borderBottom: '1px solid var(--tms-line2)',
                    }}
                  >
                    <div style={{ color: 'var(--tms-mute)', fontSize: 11.5, whiteSpace: 'nowrap' }}>
                      <Clock size={12} style={{ display: 'inline', marginRight: 4 }} />
                      {fmtT(ev.created_at)}
                    </div>
                    <div style={{ flex: 1 }}>{ev.text}</div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="tms-empty">No activity events recorded.</div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

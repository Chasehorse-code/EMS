import React from 'react';
import { useTms } from '@/context/TmsContext';
import { inrShort } from '@/api/tmsData';

export const TmsAnalytics: React.FC = () => {
  const { data } = useTms();

  const totalTrips = data.trips.length;
  const deliveredTrips = data.trips.filter(t => t.status === 'delivered');
  const onTimeTrips = deliveredTrips.filter(
    t => t.delivered_at && t.planned_arrival && new Date(t.delivered_at) <= new Date(t.planned_arrival)
  );

  const totalBilled = data.trips.reduce((s, t) => s + (t.freight_amount ?? 0), 0);
  const totalCost = data.trips.reduce((s, t) => s + (t.vendor_amount ?? 0), 0);
  const grossMargin = totalBilled - totalCost;

  // Lane volume aggregation
  const laneCounts: Record<string, number> = {};
  data.trips.forEach(t => {
    const key = `${t.from_name} → ${t.to_name}`;
    laneCounts[key] = (laneCounts[key] || 0) + 1;
  });
  const topLanes = Object.entries(laneCounts)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6);

  return (
    <div>
      <div className="tms-head">
        <div>
          <h1>Transport Network Analytics</h1>
          <p>Corridor shipment volumes, freight expenditure, gross margin, and delivery reliability KPIs.</p>
        </div>
      </div>

      <div className="tms-kpis">
        <div className="tms-kpi">
          <span>Total Shipments</span>
          <b>{totalTrips}</b>
          <small>{deliveredTrips.length} delivered</small>
        </div>
        <div className="tms-kpi">
          <span>Gross Billed Value</span>
          <b>{inrShort(totalBilled)}</b>
          <small>including service margin</small>
        </div>
        <div className="tms-kpi">
          <span>Net Gross Margin</span>
          <b style={{ color: 'var(--tms-ok)' }}>{inrShort(grossMargin)}</b>
          <small>{totalBilled ? Math.round((grossMargin * 100) / totalBilled) : 0}% margin</small>
        </div>
        <div className="tms-kpi">
          <span>On-Time Performance</span>
          <b>{deliveredTrips.length ? Math.round((onTimeTrips.length * 100) / deliveredTrips.length) : 100}%</b>
          <small>against promised SLA</small>
        </div>
      </div>

      <div className="tms-grid2">
        <div className="tms-card">
          <div className="tms-ch">
            <h2>Top Freight Corridors</h2>
            <span>by shipment frequency</span>
          </div>
          {topLanes.length ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              {topLanes.map(([lane, count], idx) => {
                const max = topLanes[0][1] || 1;
                return (
                  <div key={`lane-${idx}`}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, marginBottom: 4 }}>
                      <strong>{lane}</strong>
                      <span style={{ color: 'var(--tms-mute)' }}>{count} movements</span>
                    </div>
                    <div className="tms-bar" style={{ height: 8 }}>
                      <i style={{ width: `${(count / max) * 100}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="tms-empty">No shipment data recorded.</div>
          )}
        </div>

        <div className="tms-card">
          <div className="tms-ch">
            <h2>Fleet Mix by Cargo Type</h2>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12, marginTop: 10 }}>
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, marginBottom: 4 }}>
                <span>Freight Logistics Movements</span>
                <strong>{data.trips.filter(t => t.trip_type !== 'material').length} trips</strong>
              </div>
              <div className="tms-bar ok" style={{ height: 8 }}>
                <i
                  style={{
                    width: `${
                      totalTrips ? (data.trips.filter(t => t.trip_type !== 'material').length / totalTrips) * 100 : 50
                    }%`,
                  }}
                />
              </div>
            </div>
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, marginBottom: 4 }}>
                <span>Raw Material Deliveries</span>
                <strong>{data.trips.filter(t => t.trip_type === 'material').length} trips</strong>
              </div>
              <div className="tms-bar warn" style={{ height: 8 }}>
                <i
                  style={{
                    width: `${
                      totalTrips ? (data.trips.filter(t => t.trip_type === 'material').length / totalTrips) * 100 : 50
                    }%`,
                  }}
                />
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

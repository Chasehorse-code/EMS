import React from 'react';
import { useTms } from '@/context/TmsContext';
import { fmtT } from '@/api/tmsData';

export const TmsEwaybills: React.FC<{ onOpenTrip: (id: number) => void }> = ({ onOpenTrip }) => {
  const { data } = useTms();

  return (
    <div>
      <div className="tms-head">
        <div>
          <h1>E-Way Bill Compliance Desk</h1>
          <p>Government E-Way Bills monitored against real-time vehicle GPS distance and validity deadlines.</p>
        </div>
      </div>

      <div className="tms-card">
        {data.ewb.length ? (
          <div className="tms-scroll">
            <table className="tms-table">
              <thead>
                <tr>
                  <th>Shipment Ref</th>
                  <th>EWB Number</th>
                  <th>Valid Until</th>
                  <th style={{ textAlign: 'right' }}>Hours Left</th>
                  <th style={{ textAlign: 'right' }}>Distance Remaining</th>
                  <th>Compliance Status</th>
                </tr>
              </thead>
              <tbody>
                {data.ewb.map(e => {
                  const isClosed = ['delivered', 'cancelled'].includes(e.trip_status);
                  const statusCls = isClosed
                    ? ''
                    : e.needs_extension
                    ? 'tms-p-warn'
                    : e.hours_left < 0
                    ? 'tms-p-bad'
                    : 'tms-p-ok';
                  const statusText = isClosed
                    ? 'Closed'
                    : e.needs_extension
                    ? 'Extension Needed'
                    : e.hours_left < 0
                    ? 'Expired'
                    : 'Valid';

                  return (
                    <tr
                      key={`ewb-${e.id}`}
                      className="click"
                      onClick={() => onOpenTrip(e.trip_id)}
                    >
                      <td>
                        <strong>{e.trip_ref}</strong>
                      </td>
                      <td style={{ fontFamily: 'monospace', fontWeight: 600 }}>{e.ewb_no}</td>
                      <td>{fmtT(e.valid_until)}</td>
                      <td style={{ textAlign: 'right' }}>{isClosed ? '—' : `${e.hours_left} h`}</td>
                      <td style={{ textAlign: 'right' }}>{Math.round(e.remaining_km)} km</td>
                      <td>
                        <span className={`tms-pill ${statusCls}`}>{statusText}</span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="tms-empty">No E-Way bills registered. Add an EWB from any active shipment desk.</div>
        )}
      </div>
    </div>
  );
};

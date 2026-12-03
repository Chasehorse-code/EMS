import React, { useState } from 'react';
import { useTms } from '@/context/TmsContext';
import { useToast } from '@/context/ToastContext';
import { inr, fmtT } from '@/api/tmsData';
import { cityName, km } from '@/utils/tmsMap';
import { Award } from 'lucide-react';

export const TmsProcurement: React.FC = () => {
  const { data, refresh } = useTms();
  const { notify } = useToast();
  const [filterType, setFilterType] = useState<'freight' | 'material'>('freight');
  const [awarding, setAwarding] = useState<number | null>(null);

  const loads = data.loads.filter(l => (l.load_type || 'freight') === filterType);
  const orgName = (id?: string | null) => (id ? data.orgs.find(o => o.id === id)?.name : undefined);

  const handleAward = async (loadId: number, vendorId: string) => {
    if (!window.confirm('Award this load? A shipment trip will be created immediately.')) return;
    try {
      setAwarding(loadId);
      const { tmsRpc } = await import('@/api/tmsData');
      const tripId = await tmsRpc('award_load', { p_load: loadId, p_vendor: vendorId });
      notify(`Load awarded successfully! Shipment TRP-${tripId} created.`, 'success');
      await refresh();
    } catch (err: any) {
      notify(err.message || 'Awarding failed', 'danger');
    } finally {
      setAwarding(null);
    }
  };

  return (
    <div>
      <div className="tms-head">
        <div>
          <h1>Loads & Bids</h1>
          <p>Real-time quotes from invited vendors. Compare vendor prices, performance, and award loads.</p>
        </div>
      </div>

      <div className="tms-chips" style={{ marginBottom: 16 }}>
        <button
          className={`tms-chip ${filterType === 'freight' ? 'on' : ''}`}
          onClick={() => setFilterType('freight')}
        >
          Freight Procurement <span>({data.loads.filter(l => l.load_type === 'freight' && l.status === 'bidding').length})</span>
        </button>
        <button
          className={`tms-chip ${filterType === 'material' ? 'on' : ''}`}
          onClick={() => setFilterType('material')}
        >
          Raw Material Procurement <span>({data.loads.filter(l => l.load_type === 'material' && l.status === 'bidding').length})</span>
        </button>
      </div>

      {loads.length ? (
        loads.map(load => {
          const quotes = data.quotes.filter(q => q.load_id === load.id);
          const isBiddingOpen = load.status === 'bidding';
          const distance = km(load.from_city || '', load.to_city);

          return (
            <div key={`load-${load.id}`} className="tms-card">
              <div className="tms-ch">
                <div>
                  <h2>
                    {load.ref}:{' '}
                    {filterType === 'material'
                      ? `${load.material}, ${load.quantity} ${load.unit || 'MT'} to ${cityName(load.to_city)}`
                      : `${cityName(load.from_city || '')} → ${cityName(load.to_city)}`}
                  </h2>
                  <span>
                    {load.material}
                    {load.weight_t ? `, ${load.weight_t} t` : ''}
                    {load.vehicle_type ? `, ${load.vehicle_type}` : ''}
                    {distance ? ` (${distance} km)` : ''} · Pickup {fmtT(load.pickup_at)}
                  </span>
                </div>
                <div>
                  <span
                    className={`tms-pill ${
                      isBiddingOpen
                        ? 'tms-p-ac'
                        : load.status === 'awarded'
                        ? 'tms-p-ok'
                        : 'tms-p-bad'
                    }`}
                  >
                    {isBiddingOpen
                      ? `Bidding active (closes ${fmtT(load.closes_at)})`
                      : load.status === 'awarded'
                      ? `Awarded to ${orgName(load.awarded_vendor_id) ?? 'transporter'}`
                      : `Bidding ${load.status}`}
                  </span>
                </div>
              </div>

              {quotes.length ? (
                <div className="tms-scroll">
                  <table className="tms-table">
                    <thead>
                      <tr>
                        <th>Transporter / Vendor</th>
                        <th style={{ textAlign: 'right' }}>Vendor Price</th>
                        <th style={{ textAlign: 'right' }}>Service Fee</th>
                        <th style={{ textAlign: 'right' }}>Client Billed</th>
                        {filterType === 'freight' ? (
                          <th style={{ textAlign: 'right' }}>Rate / km</th>
                        ) : (
                          <th style={{ textAlign: 'right' }}>Rate / unit</th>
                        )}
                        <th style={{ textAlign: 'right' }}>Transit Days</th>
                        <th style={{ textAlign: 'right' }}>On-Time</th>
                        {isBiddingOpen && <th style={{ textAlign: 'right' }}>Action</th>}
                      </tr>
                    </thead>
                    <tbody>
                      {quotes.map((q, idx) => (
                        <tr key={`quote-${q.id}`}>
                          <td>
                            <strong>{q.vendor_name || orgName(q.vendor_id) || 'Transporter'}</strong>
                            {idx === 0 && (
                              <span className="tms-pill tms-p-ok" style={{ marginLeft: 8 }}>
                                Lowest
                              </span>
                            )}
                            {q.accepted && (
                              <span className="tms-pill tms-p-ok" style={{ marginLeft: 8 }}>
                                Confirmed
                              </span>
                            )}
                          </td>
                          <td style={{ textAlign: 'right', fontWeight: 600 }}>{inr(q.vendor_amount)}</td>
                          <td style={{ textAlign: 'right', color: 'var(--tms-mute)' }}>{inr(q.fee_amount)}</td>
                          <td style={{ textAlign: 'right', fontWeight: 700, color: 'var(--tms-tintink)' }}>
                            {inr(q.client_price)}
                          </td>
                          <td style={{ textAlign: 'right' }}>
                            {filterType === 'freight'
                              ? `₹${Math.round(q.vendor_amount / Math.max(1, distance))}`
                              : `₹${q.vendor_unit_price || '—'}`}
                          </td>
                          <td style={{ textAlign: 'right' }}>{q.days != null ? `${q.days} d` : '—'}</td>
                          <td style={{ textAlign: 'right' }}>{q.on_time_pct ? `${q.on_time_pct}%` : '—'}</td>
                          {isBiddingOpen && (
                            <td style={{ textAlign: 'right' }}>
                              <button
                                className="tms-btn"
                                style={{ minHeight: 30, fontSize: 12, padding: '3px 10px' }}
                                onClick={() => handleAward(load.id, q.vendor_id)}
                                disabled={awarding === load.id}
                              >
                                <Award size={13} /> Award Load
                              </button>
                            </td>
                          )}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="tms-empty">No bids received yet. Invited vendors have been notified via WhatsApp & portal.</div>
              )}
            </div>
          );
        })
      ) : (
        <div className="tms-card">
          <div className="tms-empty">No active loads in procurement. Approve a client requirement to open bidding.</div>
        </div>
      )}
    </div>
  );
};

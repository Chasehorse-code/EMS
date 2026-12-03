import React, { useState } from 'react';
import { useTms } from '@/context/TmsContext';
import { useToast } from '@/context/ToastContext';
import { fmtT } from '@/api/tmsData';
import { km, cityName } from '@/utils/tmsMap';
import { Check, X } from 'lucide-react';

export const TmsRequests: React.FC = () => {
  const { data, refresh } = useTms();
  const { notify } = useToast();
  const [filterType, setFilterType] = useState<'freight' | 'material'>('freight');
  const [biddingHours, setBiddingHours] = useState<Record<number, number>>({});
  const [processingId, setProcessingId] = useState<number | null>(null);

  const pending = data.requests.filter(r => r.req_type === filterType && r.status === 'pending');
  const earlier = data.requests.filter(r => r.req_type === filterType && r.status !== 'pending');

  const handleApprove = async (id: number) => {
    try {
      setProcessingId(id);
      const hours = biddingHours[id] || (filterType === 'material' ? 24 : 4);
      const { tmsRpc } = await import('@/api/tmsData');
      await tmsRpc('approve_request', { p_request: id, p_bid_hours: hours });
      notify(`Requirement accepted! Open for bidding for ${hours} hours.`, 'success');
      await refresh();
    } catch (err: any) {
      notify(err.message || 'Approval failed', 'danger');
    } finally {
      setProcessingId(null);
    }
  };

  const handleReject = async (id: number) => {
    const reason = prompt('Reason for rejecting (optional):');
    if (reason === null) return;
    try {
      setProcessingId(id);
      const { tmsRpc } = await import('@/api/tmsData');
      await tmsRpc('reject_request', { p_request: id, p_reason: reason || null });
      await refresh();
    } catch (err: any) {
      notify(err.message || 'Rejection failed', 'danger');
    } finally {
      setProcessingId(null);
    }
  };

  return (
    <div>
      <div className="tms-head">
        <div>
          <h1>Transport Requests</h1>
          <p>Review incoming requirements. Approving opens bidding window and notifies qualified transporters.</p>
        </div>
      </div>

      <div className="tms-chips" style={{ marginBottom: 16 }}>
        <button
          className={`tms-chip ${filterType === 'freight' ? 'on' : ''}`}
          onClick={() => setFilterType('freight')}
        >
          Freight Movements <span>({data.requests.filter(r => r.req_type === 'freight' && r.status === 'pending').length})</span>
        </button>
        <button
          className={`tms-chip ${filterType === 'material' ? 'on' : ''}`}
          onClick={() => setFilterType('material')}
        >
          Raw Material Procurement <span>({data.requests.filter(r => r.req_type === 'material' && r.status === 'pending').length})</span>
        </button>
      </div>

      {/* Waiting Approval Card */}
      <div className="tms-card">
        <div className="tms-ch">
          <h2>Pending Review & Approval</h2>
          <span>{pending.length} waiting</span>
        </div>

        {pending.length ? (
          <div className="tms-scroll">
            <table className="tms-table">
              <thead>
                <tr>
                  <th>Request Ref</th>
                  <th>{filterType === 'material' ? 'Material' : 'Lane'}</th>
                  <th>{filterType === 'material' ? 'Quantity' : 'Load Details'}</th>
                  <th>{filterType === 'material' ? 'Required By' : 'Pickup Time'}</th>
                  <th>Deploy Supervision</th>
                  <th style={{ textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {pending.map(r => (
                  <tr key={`req-${r.id}`}>
                    <td>
                      <strong>{r.ref}</strong>
                      <div style={{ fontSize: 12, color: 'var(--tms-mute)' }}>
                        {data.orgs.find(o => o.id === r.client_id)?.name ?? 'Client company not found'}
                      </div>
                    </td>
                    <td>
                      {filterType === 'material' ? (
                        <div>
                          <strong>{r.material}</strong>
                          <div style={{ fontSize: 12, color: 'var(--tms-mute)' }}>
                            Grade: {r.details?.grade || 'Standard'}
                          </div>
                        </div>
                      ) : (
                        <div>
                          <strong>
                            {cityName(r.from_city || '')} → {cityName(r.to_city)}
                          </strong>
                          <div style={{ fontSize: 12, color: 'var(--tms-mute)' }}>
                            {Math.round(km(r.from_city || '', r.to_city))} km
                          </div>
                        </div>
                      )}
                    </td>
                    <td>
                      {filterType === 'material' ? (
                        `${r.quantity} ${r.unit || 'MT'}`
                      ) : (
                        <div>
                          {r.material}, {r.weight_t} t
                          <div style={{ fontSize: 12, color: 'var(--tms-mute)' }}>
                            {r.vehicle_type || 'Any truck'}
                          </div>
                        </div>
                      )}
                    </td>
                    <td>{fmtT(r.pickup_at)}</td>
                    <td>
                      <span className={`tms-pill ${r.deploy_needed ? 'tms-p-ok' : ''}`}>
                        {r.deploy_needed ? 'Supervised' : 'Standard'}
                      </span>
                    </td>
                    <td style={{ textAlign: 'right' }}>
                      <div style={{ display: 'inline-flex', gap: 6, alignItems: 'center' }}>
                        <select
                          style={{ minHeight: 32, fontSize: 12, padding: '4px 6px', width: 'auto' }}
                          value={biddingHours[r.id] || (filterType === 'material' ? 24 : 4)}
                          onChange={e =>
                            setBiddingHours({ ...biddingHours, [r.id]: Number(e.target.value) })
                          }
                          aria-label="Bidding duration"
                        >
                          <option value={2}>2 hrs</option>
                          <option value={4}>4 hrs</option>
                          <option value={8}>8 hrs</option>
                          <option value={24}>24 hrs</option>
                          <option value={48}>48 hrs</option>
                        </select>
                        <button
                          className="tms-btn s"
                          style={{ minHeight: 32, padding: '4px 8px' }}
                          onClick={() => handleReject(r.id)}
                          disabled={processingId === r.id}
                        >
                          <X size={14} /> Reject
                        </button>
                        <button
                          className="tms-btn"
                          style={{ minHeight: 32, padding: '4px 10px' }}
                          onClick={() => handleApprove(r.id)}
                          disabled={processingId === r.id}
                        >
                          <Check size={14} /> Approve & Share
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="tms-empty">No pending client requirements awaiting approval.</div>
        )}
      </div>

      {/* History */}
      <div className="tms-card">
        <div className="tms-ch">
          <h2>Earlier Requirements History</h2>
        </div>
        {earlier.length ? (
          <div className="tms-scroll">
            <table className="tms-table">
              <thead>
                <tr>
                  <th>Request Ref</th>
                  <th>{filterType === 'material' ? 'Material' : 'Lane'}</th>
                  <th>Load</th>
                  <th>Date</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {earlier.slice(0, 15).map(r => (
                  <tr key={`earlier-${r.id}`}>
                    <td>
                      <strong>{r.ref}</strong>
                    </td>
                    <td>
                      {filterType === 'material'
                        ? r.material
                        : `${cityName(r.from_city || '')} → ${cityName(r.to_city)}`}
                    </td>
                    <td>{r.weight_t ? `${r.weight_t} t` : `${r.quantity} ${r.unit}`}</td>
                    <td>{fmtT(r.pickup_at)}</td>
                    <td>
                      <span
                        className={`tms-pill ${
                          r.status === 'confirmed'
                            ? 'tms-p-ok'
                            : r.status === 'rejected'
                            ? 'tms-p-bad'
                            : 'tms-p-ac'
                        }`}
                      >
                        {r.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="tms-empty">No previous requirements found.</div>
        )}
      </div>
    </div>
  );
};

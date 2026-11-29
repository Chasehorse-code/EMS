import React, { useState } from 'react';
import { useTms } from '@/context/TmsContext';
import { useToast } from '@/context/ToastContext';
import { inr, fmtT } from '@/api/tmsData';
import { cityName, km } from '@/utils/tmsMap';

export const TmsVendorLoads: React.FC = () => {
  const { data, placeQuote } = useTms();
  const { notify } = useToast();
  const [biddingId, setBiddingId] = useState<number | null>(null);
  const [showTerms, setShowTerms] = useState(false);
  const vendorTerms = data.terms.find(t => t.kind === 'vendor');
  const now = Date.now();
  const openLoads = data.loads.filter(l => l.status === 'bidding');
  const cities = [...data.cities].sort((a, b) => a.name.localeCompare(b.name));
  const defaultValid = new Date(now + 3 * 86400000).toISOString().slice(0, 16);

  const handlePlaceBid = async (e: React.FormEvent<HTMLFormElement>, loadId: number, material: boolean) => {
    e.preventDefault();
    const f = e.currentTarget;
    const v = (n: string) => ((f.elements.namedItem(n) as HTMLInputElement | null)?.value ?? '').trim();
    if (!(f.elements.namedItem('terms') as HTMLInputElement).checked) return notify('Please accept the vendor terms', 'danger');
    setBiddingId(loadId);
    try {
      await placeQuote({
        p_load: loadId,
        p_amount: material ? null : Number(v('amount')),
        p_unit_price: material ? Number(v('unit_price')) : null,
        p_days: v('days') === '' ? null : Number(v('days')),
        p_dispatch_city: material ? v('dispatch') || null : null,
        p_notes: v('notes') || null,
        p_valid_until: v('valid') ? new Date(v('valid')).toISOString() : null,
        p_terms: true,
      });
      notify('Quote sent. You can update it until bidding closes.', 'success');
    } catch (err: any) {
      notify(err.message || 'Could not send the quote', 'danger');
    } finally {
      setBiddingId(null);
    }
  };

  return (
    <div>
      <div className="tms-head">
        <div>
          <h1>Open loads</h1>
          <p>Loads on your lanes. Quote your all-inclusive price; Chasehorse adds its service fee for the client.</p>
        </div>
      </div>

      {openLoads.length ? (
        openLoads.map(load => {
          const myBid = data.bids.find(b => b.load_id === load.id);
          const material = load.load_type === 'material';
          const closed = new Date(load.closes_at).getTime() < now;
          const distance = load.from_city ? km(load.from_city, load.to_city) : null;
          return (
            <div key={`load-${load.id}`} className="tms-card">
              <div className="tms-ch">
                <div>
                  <h2>
                    {load.ref}: {load.from_city ? `${cityName(load.from_city)} → ` : 'Deliver to '}{cityName(load.to_city)}
                  </h2>
                  <span>
                    {material ? 'Raw material' : 'Freight'} · {load.material}
                    {material && load.quantity ? `, ${load.quantity} ${load.unit ?? ''}` : ''}
                    {load.weight_t ? `, ${load.weight_t} t` : ''}
                    {load.vehicle_type ? ` · ${load.vehicle_type}` : ''}
                    {distance ? ` · ~${distance} km` : ''}
                    {' · needed '}{fmtT(load.pickup_at)}
                  </span>
                </div>
                <span className={`tms-pill ${closed ? '' : 'tms-p-ac'}`}>{closed ? 'Bidding closed' : `Closes ${fmtT(load.closes_at)}`}</span>
              </div>

              {myBid && (
                <p style={{ margin: '8px 0 0', fontSize: 13 }}>
                  Your current quote: <b>{inr(myBid.amount)}</b>
                  {myBid.unit_price ? ` (${inr(myBid.unit_price)} per ${load.unit ?? 'unit'})` : ''}
                  {myBid.valid_until ? ` · valid until ${fmtT(myBid.valid_until)}` : ''}
                </p>
              )}

              {!closed && (
                <form onSubmit={e => handlePlaceBid(e, load.id, material)} className="tms-quote-form">
                  {material ? (
                    <>
                      <label className="tms-field"><span>Price per {load.unit || 'unit'} (₹) *</span>
                        <input name="unit_price" type="number" min="0.01" step="0.01" required defaultValue={myBid?.unit_price ?? ''} />
                      </label>
                      <label className="tms-field"><span>Dispatch city</span>
                        <select name="dispatch" defaultValue={myBid?.dispatch_city ?? ''}>
                          <option value="">—</option>
                          {cities.map(c => <option key={c.code} value={c.code}>{c.name}</option>)}
                        </select>
                      </label>
                    </>
                  ) : (
                    <label className="tms-field"><span>All-inclusive freight (₹) *</span>
                      <input name="amount" type="number" min="1" step="100" required defaultValue={myBid?.amount ?? ''} />
                    </label>
                  )}
                  <label className="tms-field"><span>{material ? 'Delivery in (days)' : 'Transit days'}</span>
                    <input name="days" type="number" min="0" max="365" defaultValue={myBid?.days ?? ''} />
                  </label>
                  <label className="tms-field"><span>Quote valid until</span>
                    <input name="valid" type="datetime-local" defaultValue={myBid?.valid_until ? myBid.valid_until.slice(0, 16) : defaultValid} />
                  </label>
                  <label className="tms-field tms-quote-form__wide"><span>Notes</span>
                    <input name="notes" maxLength={300} defaultValue={myBid?.notes ?? ''} placeholder={material ? 'Ex-stock, test certificate included' : 'Body type, GPS, insurance'} />
                  </label>
                  <label className="tms-check tms-quote-form__wide">
                    <input type="checkbox" name="terms" required />
                    I accept the {vendorTerms?.title ?? 'vendor terms'}{' '}
                    <button type="button" className="tms-link" onClick={() => setShowTerms(s => !s)}>{showTerms ? 'hide' : 'read'}</button>
                  </label>
                  {showTerms && <pre className="tms-terms__body tms-quote-form__wide">{vendorTerms?.body}</pre>}
                  <div className="tms-quote-form__wide">
                    <button type="submit" className="tms-btn" disabled={biddingId === load.id}>
                      {biddingId === load.id ? 'Sending…' : myBid ? 'Update quote' : 'Send quote'}
                    </button>
                  </div>
                </form>
              )}
            </div>
          );
        })
      ) : (
        <div className="tms-card">
          <div className="tms-empty">No loads are open on your lanes right now. You'll get a notification when one opens.</div>
        </div>
      )}
    </div>
  );
};

export const TmsVendorTrips: React.FC<{ onOpenTrip: (id: number) => void }> = ({ onOpenTrip }) => {
  const { data } = useTms();
  const pendingTruckTrips = data.trips.filter(t => t.status === 'awaiting_vehicle');

  return (
    <div>
      <div className="tms-head">
        <div>
          <h1>My Awarded Shipments</h1>
          <p>Trips awarded to your fleet. Assign truck registration and driver contact to enable live tracking.</p>
        </div>
      </div>

      {pendingTruckTrips.length > 0 && (
        <div className="tms-card" style={{ borderColor: 'var(--tms-tintink)' }}>
          <div className="tms-ch">
            <h2 style={{ color: 'var(--tms-tintink)' }}>Action Required: Assign Truck & Driver</h2>
            <span>{pendingTruckTrips.length} awaiting vehicle</span>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {pendingTruckTrips.map(t => (
              <div
                key={`pen-${t.id}`}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  padding: 12,
                  background: 'var(--tms-panel)',
                  borderRadius: 6,
                }}
              >
                <div>
                  <strong>{t.ref}</strong> · {t.from_name} → {t.to_name}
                  <div style={{ fontSize: 12, color: 'var(--tms-mute)' }}>
                    Pickup: {fmtT(t.pickup_at)} · Agreed Rate: {inr(t.vendor_amount)}
                  </div>
                </div>
                <button className="tms-btn" onClick={() => onOpenTrip(t.id)}>
                  Assign Truck & Driver
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="tms-card">
        <div className="tms-ch">
          <h2>All Active & Delivered Shipments</h2>
        </div>
        {data.trips.length ? (
          <div className="tms-scroll">
            <table className="tms-table">
              <thead>
                <tr>
                  <th>Shipment</th>
                  <th>Lane</th>
                  <th>Vehicle No</th>
                  <th>Driver</th>
                  <th>Freight Value</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {data.trips.map(t => (
                  <tr key={`v-trp-${t.id}`} className="click" onClick={() => onOpenTrip(t.id)}>
                    <td>
                      <strong>{t.ref}</strong>
                    </td>
                    <td>
                      {t.from_name} → {t.to_name}
                    </td>
                    <td>{t.vehicle_no || 'Pending'}</td>
                    <td>{t.driver_name || 'Pending'}</td>
                    <td style={{ fontWeight: 600 }}>{inr(t.vendor_amount)}</td>
                    <td>
                      <span className="tms-pill tms-p-ac">{t.status}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="tms-empty">No awarded shipments. Submit quotes on open loads to win business.</div>
        )}
      </div>
    </div>
  );
};

export const TmsVendorPayments: React.FC = () => {
  const { data } = useTms();

  return (
    <div>
      <div className="tms-head">
        <div>
          <h1>Vendor Payments & Settlements</h1>
          <p>Disbursements processed upon verified proof of delivery (POD).</p>
        </div>
      </div>

      <div className="tms-card">
        {data.payables.length ? (
          <div className="tms-scroll">
            <table className="tms-table">
              <thead>
                <tr>
                  <th>Disbursement Ref</th>
                  <th style={{ textAlign: 'right' }}>Amount</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {data.payables.map(p => (
                  <tr key={`p-${p.id}`}>
                    <td>
                      <strong>{p.ref}</strong>
                    </td>
                    <td style={{ textAlign: 'right', fontWeight: 600 }}>{inr(p.amount)}</td>
                    <td>
                      <span className={`tms-pill ${p.status === 'paid' ? 'tms-p-ok' : 'tms-p-ac'}`}>
                        {p.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="tms-empty">No settlements recorded. Delivered shipments with verified POD appear here.</div>
        )}
      </div>
    </div>
  );
};

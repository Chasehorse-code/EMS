import React, { useState } from 'react';
import { useTms } from '@/context/TmsContext';
import { useToast } from '@/context/ToastContext';
import { inr, fmtT, pct } from '@/api/tmsData';
import { CITIES, VEHICLES, cityName } from '@/utils/tmsMap';
import { Plus } from 'lucide-react';

export const TmsClientDashboard: React.FC<{ onNavigate: (v: string) => void; onOpenTrip: (id: number) => void }> = ({
  onNavigate,
  onOpenTrip,
}) => {
  const { data } = useTms();
  const movingTrips = data.trips.filter(t => t.status === 'in_transit');
  const deliveredTrips = data.trips.filter(t => t.status === 'delivered');

  return (
    <div>
      <div className="tms-head">
        <div>
          <h1>Transport Dashboard</h1>
          <p>Monitor your active dispatches, view vendor quotes, and raise new transport requirements.</p>
        </div>
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          <button className="tms-btn" onClick={() => onNavigate('c-new')}>
            <Plus size={16} /> Logistics procurement
          </button>
          <button className="tms-btn tms-btn-sec" onClick={() => onNavigate('c-material')}>
            <Plus size={16} /> Raw material procurement
          </button>
        </div>
      </div>

      <div className="tms-kpis">
        <div className="tms-kpi">
          <span>On the road</span>
          <b>{movingTrips.length}</b>
          <small>en route to destination</small>
        </div>
        <div className="tms-kpi">
          <span>Active Requirements</span>
          <b>{data.requests.filter(r => r.status === 'pending').length}</b>
          <small>bidding in progress</small>
        </div>
        <div className="tms-kpi">
          <span>Completed Deliveries</span>
          <b>{deliveredTrips.length}</b>
          <small>all-time shipments</small>
        </div>
      </div>

      <div className="tms-card">
        <div className="tms-ch">
          <h2>Active Consignments</h2>
          <button className="tms-btn s" onClick={() => onNavigate('c-ship')} style={{ minHeight: 28, fontSize: 12 }}>
            View All
          </button>
        </div>

        {data.trips.length ? (
          <div className="tms-scroll">
            <table className="tms-table">
              <thead>
                <tr>
                  <th>Ref</th>
                  <th>Route</th>
                  <th>Assigned Truck</th>
                  <th>Progress</th>
                  <th>Status</th>
                  <th style={{ textAlign: 'right' }}>Action</th>
                </tr>
              </thead>
              <tbody>
                {data.trips.slice(0, 8).map(t => (
                  <tr key={`t-${t.id}`} className="click" onClick={() => onOpenTrip(t.id)}>
                    <td>
                      <strong>{t.ref}</strong>
                    </td>
                    <td>
                      {t.from_name} → {t.to_name}
                    </td>
                    <td>{t.vehicle_no || 'Truck assignment pending'}</td>
                    <td style={{ minWidth: 100 }}>
                      <div className="tms-bar" style={{ height: 6 }}>
                        <i style={{ width: `${pct(t)}%` }} />
                      </div>
                      <span style={{ fontSize: 11, color: 'var(--tms-mute)' }}>{pct(t)}%</span>
                    </td>
                    <td>
                      <span className="tms-pill tms-p-ac">{t.status}</span>
                    </td>
                    <td style={{ textAlign: 'right' }}>
                      <button className="tms-btn s" style={{ minHeight: 28, fontSize: 12 }}>
                        Track
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="tms-empty">No active dispatches. Raise a requirement to get quotes from verified transporters.</div>
        )}
      </div>
    </div>
  );
};

export const TmsClientNewReq: React.FC<{ onSuccess: () => void; mode?: 'freight' | 'material' }> = ({
  onSuccess,
  mode,
}) => {
  const { data, createRequirement, activeRole, serverRole } = useTms();
  const { notify } = useToast();
  const [selectedType, setSelectedType] = useState<'freight' | 'material'>(mode ?? 'freight');
  const reqType = mode ?? selectedType;
  const [submitting, setSubmitting] = useState(false);
  const [accepted, setAccepted] = useState(false);
  const [showTerms, setShowTerms] = useState(false);

  React.useEffect(() => {
    setAccepted(false);
  }, [mode]);

  const isStaff = activeRole === 'admin' || activeRole === 'ops' || serverRole === 'admin' || serverRole === 'ops';
  const clientOrgs = data.orgs.filter(o => o.kind === 'client');

  const cities = data.cities.length
    ? [...data.cities].sort((a, b) => a.name.localeCompare(b.name))
    : CITIES.map(c => ({ code: c, name: cityName(c) }));
  const terms = data.terms.find(t => t.kind === (reqType === 'material' ? 'client_material' : 'client_freight'));
  const minWhen = new Date(Date.now() + 60 * 60000).toISOString().slice(0, 16);

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = e.currentTarget;
    const v = (n: string) => ((f.elements.namedItem(n) as HTMLInputElement | null)?.value ?? '').trim();
    if (!accepted) return notify('Please read and accept the terms', 'danger');
    const from = v('fromCity');
    const to = v('toCity');
    if (reqType === 'freight' && from === to) return notify('Pick-up and delivery cities must be different', 'danger');
    const details: Record<string, string> = {};
    for (const k of ['pickup_address', 'delivery_address', 'contact_person', 'packing', 'grade']) if (v(k)) details[k] = v(k);
    const clientOrgId = v('clientOrgId');
    if (clientOrgId) details.client_id = clientOrgId;

    setSubmitting(true);
    try {
      await createRequirement({
        p_type: reqType,
        p_from: from || null,
        p_to: to,
        p_material: v('material'),
        p_quantity: reqType === 'material' ? Number(v('qty')) : null,
        p_unit: reqType === 'material' ? v('unit') : null,
        p_weight: v('wt') ? Number(v('wt')) : null,
        p_vehicle: reqType === 'freight' ? v('veh') || null : null,
        p_when: new Date(v('when')).toISOString(),
        p_details: details,
        p_deploy: (f.elements.namedItem('deploy') as HTMLInputElement).checked,
        p_notes: v('notes') || null,
        p_terms_version: terms?.version ?? 'v1',
      });
      notify('Requirement sent. Chasehorse will confirm it and collect quotes.', 'success');
      onSuccess();
    } catch (err: any) {
      notify(err.message || 'Could not send the requirement', 'danger');
    } finally {
      setSubmitting(false);
    }
  };

  const field = (label: string, el: React.ReactNode) => (
    <label className="tms-field">
      <span>{label}</span>
      {el}
    </label>
  );

  return (
    <div>
      <div className="tms-head">
        <div>
          <h1>{reqType === 'material' ? 'Raw material procurement' : 'Logistics procurement'}</h1>
          <p>
            {reqType === 'material'
              ? 'Request delivered raw material. Chasehorse checks your specification and invites verified suppliers to quote.'
              : 'Request a truck (freight) movement. Chasehorse checks it and invites verified transporters to quote.'}
          </p>
        </div>
      </div>

      <div className="tms-card" style={{ maxWidth: 860 }}>
        {!mode && (
          <div className="tms-chips" style={{ marginBottom: 20 }} role="tablist" aria-label="Requirement type">
            <button
              type="button"
              role="tab"
              aria-selected={reqType === 'freight'}
              className={`tms-chip ${reqType === 'freight' ? 'on' : ''}`}
              onClick={() => { setSelectedType('freight'); setAccepted(false); }}
            >
              Truck (freight)
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={reqType === 'material'}
              className={`tms-chip ${reqType === 'material' ? 'on' : ''}`}
              onClick={() => { setSelectedType('material'); setAccepted(false); }}
            >
              Raw material, delivered
            </button>
          </div>
        )}

        <form onSubmit={handleSubmit} className="tms-req-form" key={reqType}>
          <div className="tms-form-grid">
            {isStaff && clientOrgs.length > 0 && (
              <div style={{ gridColumn: '1 / -1' }}>
                {field('Customer / Client Account *', (
                  <select name="clientOrgId" defaultValue={clientOrgs[0]?.id}>
                    {clientOrgs.map(o => (
                      <option key={o.id} value={o.id}>
                        {o.name} {o.contact_name ? `(${o.contact_name})` : ''}
                      </option>
                    ))}
                  </select>
                ))}
              </div>
            )}
            {field(reqType === 'freight' ? 'Pick-up city *' : 'Preferred dispatch city', (
              <select name="fromCity" required={reqType === 'freight'} defaultValue="">
                <option value="">{reqType === 'freight' ? 'Choose…' : 'Any (vendor decides)'}</option>
                {cities.map(c => <option key={c.code} value={c.code}>{c.name}</option>)}
              </select>
            ))}
            {field('Delivery city *', (
              <select name="toCity" required defaultValue="">
                <option value="">Choose…</option>
                {cities.map(c => <option key={c.code} value={c.code}>{c.name}</option>)}
              </select>
            ))}
            {field(reqType === 'freight' ? 'Pick-up date and time *' : 'Needed by *', (
              <input name="when" type="datetime-local" required min={minWhen} />
            ))}
            {field(reqType === 'freight' ? 'What is being moved *' : 'Material *', (
              <input name="material" required maxLength={200} placeholder={reqType === 'freight' ? 'e.g. Paint drums, 40 x 200 L' : 'e.g. Titanium dioxide'} />
            ))}
            {reqType === 'freight' ? (
              <>
                {field('Weight (tonnes) *', <input name="wt" type="number" min="0.1" step="0.1" required />)}
                {field('Truck type', (
                  <select name="veh" defaultValue="">
                    <option value="">Any suitable</option>
                    {VEHICLES.map(t => <option key={t} value={t}>{t}</option>)}
                  </select>
                ))}
              </>
            ) : (
              <>
                {field('Quantity *', <input name="qty" type="number" min="0.01" step="0.01" required />)}
                {field('Unit *', <input name="unit" required maxLength={30} placeholder="MT, bags (25 kg), drums" />)}
                {field('Grade / specification', <input name="grade" maxLength={120} placeholder="e.g. Rutile R-902 or equivalent" />)}
                {field('Approx. weight (tonnes)', <input name="wt" type="number" min="0.1" step="0.1" />)}
              </>
            )}
            {field('Pick-up address', <input name="pickup_address" maxLength={200} placeholder="Gate / warehouse, street" />)}
            {field('Delivery address', <input name="delivery_address" maxLength={200} placeholder="Plant / warehouse, street" />)}
            {field('Site contact', <input name="contact_person" maxLength={80} placeholder="Name and mobile" />)}
            {field('Packing', <input name="packing" maxLength={80} placeholder="Drums, bags, pallets" />)}
          </div>

          {field('Notes for Chasehorse', <textarea name="notes" rows={2} maxLength={1000} placeholder="Anything the transporter should know" />)}

          <label className="tms-check">
            <input type="checkbox" name="deploy" defaultChecked={reqType === 'freight'} />
            Add CH Deploy: a Chasehorse field officer supervises loading and unloading and records photos
          </label>

          <div className="tms-terms">
            <label className="tms-check">
              <input type="checkbox" checked={accepted} onChange={e => setAccepted(e.target.checked)} />
              I have read and accept the {terms?.title ?? 'Chasehorse terms'}
            </label>
            <button type="button" className="tms-link" onClick={() => setShowTerms(s => !s)}>
              {showTerms ? 'Hide terms' : 'Read terms'}
            </button>
            {showTerms && <pre className="tms-terms__body">{terms?.body ?? 'Terms are loading…'}</pre>}
          </div>

          <div>
            <button type="submit" className="tms-btn lg" disabled={submitting || !accepted}>
              {submitting ? 'Sending…' : 'Send requirement'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export const TmsClientReqs: React.FC = () => {
  const { data, refresh } = useTms();
  const { notify } = useToast();

  const handleAcceptQuote = async (quoteId: number, clientPrice: number) => {
    if (!window.confirm(`Accept this quote at ${inr(clientPrice)}? The shipment order will be confirmed immediately.`)) return;
    try {
      const { tmsRpc } = await import('@/api/tmsData');
      const tripId = await tmsRpc('accept_quote', { p_bid: quoteId });
      notify(`Order confirmed! Shipment TRP-${tripId} created.`, 'success');
      await refresh();
    } catch (err: any) {
      notify(err.message || 'Failed to accept quote', 'danger');
    }
  };

  return (
    <div>
      <div className="tms-head">
        <div>
          <h1>My Requests</h1>
          <p>Review quotes received from verified transporters for each of your posted requirements.</p>
        </div>
      </div>

      {data.requests.length ? (
        data.requests.map(r => {
          const load = data.loads.find(l => l.request_id === r.id);
          const quotes = load ? data.quotes.filter(q => q.load_id === load.id) : [];

          return (
            <div key={`req-${r.id}`} className="tms-card">
              <div className="tms-ch">
                <div>
                  <h2>
                    {r.ref} · {cityName(r.from_city || '')} → {cityName(r.to_city)}
                  </h2>
                  <span>
                    {r.material} ({r.weight_t} tonnes) · Required: {fmtT(r.pickup_at)}
                  </span>
                </div>
                <div>
                  <span className="tms-pill tms-p-ac">{r.status}</span>
                </div>
              </div>

              {quotes.length ? (
                <div className="tms-scroll" style={{ marginTop: 12 }}>
                  <table className="tms-table">
                    <thead>
                      <tr>
                        <th>Transporter</th>
                        <th style={{ textAlign: 'right' }}>Total All-Inclusive Price</th>
                        <th style={{ textAlign: 'right' }}>Transit Duration</th>
                        <th style={{ textAlign: 'right' }}>On-Time Rating</th>
                        <th style={{ textAlign: 'right' }}>Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {quotes.map((q, idx) => (
                        <tr key={`q-${q.id}`}>
                          <td>
                            <strong>{q.vendor_name || `Quote #${q.quote_no}`}</strong>
                            {idx === 0 && <span className="tms-pill tms-p-ok" style={{ marginLeft: 6 }}>Best Price</span>}
                          </td>
                          <td style={{ textAlign: 'right', fontWeight: 700, color: 'var(--tms-tintink)' }}>
                            {inr(q.client_price)}
                          </td>
                          <td style={{ textAlign: 'right' }}>{q.days != null ? `${q.days} days` : '—'}</td>
                          <td style={{ textAlign: 'right' }}>{q.on_time_pct ? `${q.on_time_pct}%` : '—'}</td>
                          <td style={{ textAlign: 'right' }}>
                            {q.accepted ? (
                              <span className="tms-pill tms-p-ok">Accepted</span>
                            ) : (
                              <button
                                className="tms-btn"
                                style={{ minHeight: 28, fontSize: 12, padding: '3px 12px' }}
                                onClick={() => handleAcceptQuote(q.id, q.client_price)}
                              >
                                Accept Quote
                              </button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div style={{ fontSize: 13, color: 'var(--tms-mute)', marginTop: 8 }}>
                  Awaiting transporter quotes. You will be alerted as quotes arrive.
                </div>
              )}
            </div>
          );
        })
      ) : (
        <div className="tms-card">
          <div className="tms-empty">No active requirements posted yet.</div>
        </div>
      )}
    </div>
  );
};

import React, { useState, useEffect } from 'react';
import { useTms } from '@/context/TmsContext';
import { useToast } from '@/context/ToastContext';
import { inr, fmtT, pct, localInput } from '@/api/tmsData';
import { CITIES, VEHICLES, cityName } from '@/utils/tmsMap';
import { formatMobile10Input, isValidMobile10, MOBILE_10_ERROR } from '@/website/lib/enquiries';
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

interface TmsReqDraft {
  clientOrgId: string;
  fromCity: string;
  toCity: string;
  when: string;
  material: string;
  qty: string;
  unit: string;
  grade: string;
  wt: string;
  veh: string;
  pickup_address: string;
  delivery_address: string;
  contact_person: string;
  contact_phone: string;
  packing: string;
  notes: string;
  deploy: boolean;
}

const emptyDraft = (type: 'freight' | 'material'): TmsReqDraft => ({
  clientOrgId: '',
  fromCity: '',
  toCity: '',
  when: '',
  material: '',
  qty: '',
  unit: '',
  grade: '',
  wt: '',
  veh: '',
  pickup_address: '',
  delivery_address: '',
  contact_person: '',
  contact_phone: '',
  packing: '',
  notes: '',
  deploy: type === 'freight',
});

const draftStorageKey = (type: 'freight' | 'material') => `chasehorse.tms.draft.${type}`;

const loadDraft = (type: 'freight' | 'material'): TmsReqDraft => {
  const base = emptyDraft(type);
  try {
    const raw = window.sessionStorage.getItem(draftStorageKey(type));
    if (!raw) return base;
    return { ...base, ...JSON.parse(raw) };
  } catch {
    return base;
  }
};

export const TmsClientNewReq: React.FC<{ onSuccess: () => void; mode?: 'freight' | 'material' }> = ({
  onSuccess,
  mode,
}) => {
  const { data, createRequirement, activeRole, serverRole } = useTms();
  const { notify } = useToast();
  const [selectedType, setSelectedType] = useState<'freight' | 'material'>(mode ?? 'freight');
  const reqType = mode ?? selectedType;
  const [draft, setDraft] = useState<TmsReqDraft>(() => loadDraft(mode ?? 'freight'));
  const [submitting, setSubmitting] = useState(false);
  const [accepted, setAccepted] = useState(false);
  const [showTerms, setShowTerms] = useState(false);

  useEffect(() => {
    setAccepted(false);
  }, [mode]);

  useEffect(() => {
    setDraft(loadDraft(reqType));
  }, [reqType]);

  const updateDraft = <K extends keyof TmsReqDraft>(key: K, value: TmsReqDraft[K]) => {
    setDraft(prev => {
      const next = { ...prev, [key]: value };
      try {
        window.sessionStorage.setItem(draftStorageKey(reqType), JSON.stringify(next));
      } catch {}
      return next;
    });
  };

  const isStaff = activeRole === 'admin' || activeRole === 'ops' || serverRole === 'admin' || serverRole === 'ops';
  const clientOrgs = data.orgs.filter(o => o.kind === 'client');

  const cities = data.cities.length
    ? [...data.cities].sort((a, b) => a.name.localeCompare(b.name))
    : CITIES.map(c => ({ code: c, name: cityName(c) }));
  const terms = data.terms.find(t => t.kind === (reqType === 'material' ? 'client_material' : 'client_freight'));
  const minWhen = localInput(new Date(Date.now() + 60 * 60000));

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!accepted) return notify('Please read and accept the terms', 'danger');
    const from = draft.fromCity.trim();
    const to = draft.toCity.trim();
    if (reqType === 'freight' && from === to) return notify('Pick-up and delivery cities must be different', 'danger');
    const contactPhone = draft.contact_phone.trim();
    if (contactPhone && !isValidMobile10(contactPhone)) {
      return notify(MOBILE_10_ERROR, 'danger');
    }
    const details: Record<string, string> = {};
    for (const k of ['pickup_address', 'delivery_address', 'contact_person', 'contact_phone', 'packing', 'grade'] as const) {
      if (k === 'pickup_address' && reqType === 'material') continue;
      const val = draft[k].trim();
      if (val) details[k] = val;
    }
    const clientOrgId = (draft.clientOrgId || (isStaff ? clientOrgs[0]?.id ?? '' : '')).trim();
    if (clientOrgId) details.client_id = clientOrgId;

    setSubmitting(true);
    try {
      await createRequirement({
        p_type: reqType,
        p_from: from || null,
        p_to: to,
        p_material: draft.material.trim(),
        p_quantity: reqType === 'material' ? Number(draft.qty.trim()) : null,
        p_unit: reqType === 'material' ? draft.unit.trim() : null,
        p_weight: draft.wt.trim() ? Number(draft.wt.trim()) : null,
        p_vehicle: reqType === 'freight' ? draft.veh.trim() || null : null,
        p_when: new Date(draft.when.trim()).toISOString(),
        p_details: details,
        p_deploy: draft.deploy,
        p_notes: draft.notes.trim() || null,
        p_terms_version: terms?.version ?? 'v1',
      });
      try {
        window.sessionStorage.removeItem(draftStorageKey(reqType));
      } catch {}
      setDraft(emptyDraft(reqType));
      setAccepted(false);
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
                  <select
                    name="clientOrgId"
                    value={draft.clientOrgId || clientOrgs[0]?.id || ''}
                    onChange={e => updateDraft('clientOrgId', e.target.value)}
                  >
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
              <select
                name="fromCity"
                required={reqType === 'freight'}
                value={draft.fromCity}
                onChange={e => updateDraft('fromCity', e.target.value)}
              >
                <option value="">{reqType === 'freight' ? 'Choose…' : 'Any (vendor decides)'}</option>
                {cities.map(c => <option key={c.code} value={c.code}>{c.name}</option>)}
              </select>
            ))}
            {field('Delivery city *', (
              <select
                name="toCity"
                required
                value={draft.toCity}
                onChange={e => updateDraft('toCity', e.target.value)}
              >
                <option value="">Choose…</option>
                {cities.map(c => <option key={c.code} value={c.code}>{c.name}</option>)}
              </select>
            ))}
            {field(reqType === 'freight' ? 'Pick-up date and time *' : 'Needed by *', (
              <input
                name="when"
                type="datetime-local"
                required
                min={minWhen}
                value={draft.when}
                onChange={e => updateDraft('when', e.target.value)}
              />
            ))}
            {field(reqType === 'freight' ? 'What is being moved *' : 'Material *', (
              <input
                name="material"
                required
                maxLength={200}
                value={draft.material}
                onChange={e => updateDraft('material', e.target.value)}
                placeholder={reqType === 'freight' ? 'e.g. Paint drums, 40 x 200 L' : 'e.g. Titanium dioxide'}
              />
            ))}
            {reqType === 'freight' ? (
              <>
                {field('Weight (tonnes) *', (
                  <input
                    name="wt"
                    type="number"
                    min="0.1"
                    step="0.1"
                    required
                    value={draft.wt}
                    onChange={e => updateDraft('wt', e.target.value)}
                  />
                ))}
                {field('Truck type', (
                  <select
                    name="veh"
                    value={draft.veh}
                    onChange={e => updateDraft('veh', e.target.value)}
                  >
                    <option value="">Any suitable</option>
                    {VEHICLES.map(t => <option key={t} value={t}>{t}</option>)}
                  </select>
                ))}
                {field('Pick-up address', (
                  <input
                    name="pickup_address"
                    maxLength={200}
                    value={draft.pickup_address}
                    onChange={e => updateDraft('pickup_address', e.target.value)}
                    placeholder="Gate / warehouse, street"
                  />
                ))}
                {field('Delivery address', (
                  <input
                    name="delivery_address"
                    maxLength={200}
                    value={draft.delivery_address}
                    onChange={e => updateDraft('delivery_address', e.target.value)}
                    placeholder="Plant / warehouse, street"
                  />
                ))}
                {field('Contact name', (
                  <input
                    name="contact_person"
                    maxLength={80}
                    value={draft.contact_person}
                    onChange={e => updateDraft('contact_person', e.target.value)}
                    placeholder="Site contact name"
                  />
                ))}
                {field('Contact number', (
                  <input
                    name="contact_phone"
                    type="tel"
                    inputMode="numeric"
                    maxLength={10}
                    pattern="[0-9]{10}"
                    title={MOBILE_10_ERROR}
                    value={draft.contact_phone}
                    onChange={e => updateDraft('contact_phone', formatMobile10Input(e.target.value))}
                    placeholder="10-digit mobile number"
                  />
                ))}
                {field('Packing', (
                  <input
                    name="packing"
                    maxLength={80}
                    value={draft.packing}
                    onChange={e => updateDraft('packing', e.target.value)}
                    placeholder="Drums, bags, pallets"
                  />
                ))}
              </>
            ) : (
              <>
                {field('Quantity *', (
                  <input
                    name="qty"
                    type="number"
                    min="0.01"
                    step="0.01"
                    required
                    value={draft.qty}
                    onChange={e => updateDraft('qty', e.target.value)}
                  />
                ))}
                {field('Unit *', (
                  <input
                    name="unit"
                    required
                    maxLength={30}
                    value={draft.unit}
                    onChange={e => updateDraft('unit', e.target.value)}
                    placeholder="MT, bags (25 kg), drums"
                  />
                ))}
                {field('Grade / specification', (
                  <input
                    name="grade"
                    maxLength={120}
                    value={draft.grade}
                    onChange={e => updateDraft('grade', e.target.value)}
                    placeholder="e.g. Rutile R-902 or equivalent"
                  />
                ))}
                {field('Approx. weight (tonnes)', (
                  <input
                    name="wt"
                    type="number"
                    min="0.1"
                    step="0.1"
                    value={draft.wt}
                    onChange={e => updateDraft('wt', e.target.value)}
                  />
                ))}
                {field('Packing', (
                  <input
                    name="packing"
                    maxLength={80}
                    value={draft.packing}
                    onChange={e => updateDraft('packing', e.target.value)}
                    placeholder="Drums, bags, pallets"
                  />
                ))}
                {field('Delivery address', (
                  <input
                    name="delivery_address"
                    maxLength={200}
                    value={draft.delivery_address}
                    onChange={e => updateDraft('delivery_address', e.target.value)}
                    placeholder="Plant / warehouse, street"
                  />
                ))}
                {field('Contact name', (
                  <input
                    name="contact_person"
                    maxLength={80}
                    value={draft.contact_person}
                    onChange={e => updateDraft('contact_person', e.target.value)}
                    placeholder="Site / receiving contact name"
                  />
                ))}
                {field('Contact number', (
                  <input
                    name="contact_phone"
                    type="tel"
                    inputMode="numeric"
                    maxLength={10}
                    pattern="[0-9]{10}"
                    title={MOBILE_10_ERROR}
                    value={draft.contact_phone}
                    onChange={e => updateDraft('contact_phone', formatMobile10Input(e.target.value))}
                    placeholder="10-digit mobile number"
                  />
                ))}
              </>
            )}
          </div>

          {field('Notes for Chasehorse', (
            <textarea
              name="notes"
              rows={2}
              maxLength={1000}
              value={draft.notes}
              onChange={e => updateDraft('notes', e.target.value)}
              placeholder="Anything the transporter should know"
            />
          ))}

          <label className="tms-check">
            <input
              type="checkbox"
              name="deploy"
              checked={draft.deploy}
              onChange={e => updateDraft('deploy', e.target.checked)}
            />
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
    if (!window.confirm(`Select this transporter at ${inr(clientPrice)}? The shipment is confirmed immediately and the transporter is told to assign a truck and driver.`)) return;
    try {
      const { tmsRpc } = await import('@/api/tmsData');
      const tripId = await tmsRpc('accept_quote', { p_bid: quoteId });
      notify(`Transporter selected. Shipment TRP-${tripId} created; you can follow it under My Shipments.`, 'success');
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
                              <span className="tms-pill tms-p-ok">Selected</span>
                            ) : load?.status !== 'bidding' || quotes.some(o => o.accepted) ? (
                              <span style={{ fontSize: 12, color: 'var(--tms-mute)' }}>Not selected</span>
                            ) : q.valid_until && new Date(q.valid_until).getTime() < Date.now() ? (
                              <span style={{ fontSize: 12, color: 'var(--tms-mute)' }}>Quote expired</span>
                            ) : (
                              <button
                                className="tms-btn"
                                style={{ minHeight: 28, fontSize: 12, padding: '3px 12px' }}
                                onClick={() => handleAcceptQuote(q.id, q.client_price)}
                              >
                                Select transporter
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

import { useState } from 'react';
import { Building2, Plus, X } from 'lucide-react';
import { useTms } from '@/context/TmsContext';
import { useToast } from '@/context/ToastContext';
import { tmsRpc } from '@/api/tmsData';

const VEHICLES = ['32 ft MXL', '32 ft SXL', '22 ft', '20 ft', '17 ft', '14 ft', 'Trailer 40 ft', 'Tanker'];
const EMPTY = { kind: 'vendor' as 'vendor' | 'client', name: '', gstin: '', contact: '', email: '', phone: '', address: '', city: '',
  freight: true, material: false, lanes: [] as string[], vehicles: [] as string[], materials: '' };

/** Staff: register a client company or a transporter / supplier, with the lanes they serve. */
export function TmsCompanyForm({ defaultKind }: { defaultKind: 'vendor' | 'client' }) {
  const { data, refresh, serverRole } = useTms();
  const { notify } = useToast();
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({ ...EMPTY, kind: defaultKind });
  const [busy, setBusy] = useState(false);
  if (serverRole !== 'admin' && serverRole !== 'ops') return null;

  const set = (patch: Partial<typeof EMPTY>) => setF(x => ({ ...x, ...patch }));
  const toggle = (key: 'lanes' | 'vehicles', v: string) =>
    set({ [key]: f[key].includes(v) ? f[key].filter(x => x !== v) : [...f[key], v] } as Partial<typeof EMPTY>);

  async function save() {
    setBusy(true);
    try {
      await tmsRpc('admin_save_company', {
        p_id: null, p_kind: f.kind, p_name: f.name,
        p_services: f.kind === 'vendor' ? [f.freight && 'freight', f.material && 'material'].filter(Boolean) : [],
        p_lanes: f.kind === 'vendor' ? f.lanes : [], p_vehicle_types: f.kind === 'vendor' ? f.vehicles : [],
        p_materials: f.materials.split(',').map(s => s.trim().toLowerCase()).filter(Boolean),
        p_city: f.city || null, p_gstin: f.gstin || null, p_contact: f.contact || null, p_email: f.email || null,
        p_phone: f.phone || null, p_address: f.address || null,
      });
      notify(`${f.name} added. Link its people in Users & access.`, 'success');
      setF({ ...EMPTY, kind: defaultKind });
      setOpen(false);
      await refresh();
    } catch (e) {
      notify(e instanceof Error ? e.message : 'Could not save the company', 'danger');
    } finally {
      setBusy(false);
    }
  }

  if (!open) {
    return (
      <button className="tms-btn" onClick={() => { set({ kind: defaultKind }); setOpen(true); }}>
        <Plus size={15} aria-hidden /> Add company
      </button>
    );
  }

  return (
    <div className="tms-card tms-company-form">
      <div className="tms-ch">
        <h2><Building2 size={16} aria-hidden /> New company</h2>
        <button className="tms-btn s" onClick={() => setOpen(false)} aria-label="Close"><X size={14} /></button>
      </div>
      <div className="tms-form-grid">
        <label>Type
          <select value={f.kind} onChange={e => set({ kind: e.target.value as 'vendor' | 'client' })}>
            <option value="vendor">Vendor (transporter / supplier)</option>
            <option value="client">Client (customer company)</option>
          </select>
        </label>
        <label>Company name *<input value={f.name} onChange={e => set({ name: e.target.value })} maxLength={120} /></label>
        <label>GSTIN<input value={f.gstin} onChange={e => set({ gstin: e.target.value.toUpperCase() })} maxLength={15} placeholder="15 characters" /></label>
        <label>Base city
          <select value={f.city} onChange={e => set({ city: e.target.value })}>
            <option value="">—</option>
            {data.cities.map(c => <option key={c.code} value={c.code}>{c.name}</option>)}
          </select>
        </label>
        <label>Contact person<input value={f.contact} onChange={e => set({ contact: e.target.value })} maxLength={80} /></label>
        <label>Email<input type="email" value={f.email} onChange={e => set({ email: e.target.value })} maxLength={120} /></label>
        <label>Phone<input value={f.phone} onChange={e => set({ phone: e.target.value })} maxLength={15} inputMode="tel" /></label>
        <label>Address<input value={f.address} onChange={e => set({ address: e.target.value })} maxLength={200} /></label>
      </div>
      {f.kind === 'vendor' && (
        <>
          <div className="tms-form-row">
            <b>Services</b>
            <label className="tms-check"><input type="checkbox" checked={f.freight} onChange={e => set({ freight: e.target.checked })} /> Freight (trucks)</label>
            <label className="tms-check"><input type="checkbox" checked={f.material} onChange={e => set({ material: e.target.checked })} /> Raw material supply</label>
          </div>
          <div className="tms-form-row">
            <b>Lanes (cities served)</b>
            <select value="" onChange={e => e.target.value && toggle('lanes', e.target.value)} aria-label="Add a lane city">
              <option value="">Add a city…</option>
              {data.cities.filter(c => !f.lanes.includes(c.code)).map(c => <option key={c.code} value={c.code}>{c.name}</option>)}
            </select>
            <div className="tms-chips">
              {f.lanes.map(code => (
                <button key={code} type="button" className="tms-chip on" onClick={() => toggle('lanes', code)}>
                  {data.cities.find(c => c.code === code)?.name ?? code} ✕
                </button>
              ))}
            </div>
          </div>
          <div className="tms-form-row">
            <b>Truck types</b>
            <div className="tms-chips">
              {VEHICLES.map(v => (
                <button key={v} type="button" className={`tms-chip ${f.vehicles.includes(v) ? 'on' : ''}`} onClick={() => toggle('vehicles', v)}>{v}</button>
              ))}
            </div>
          </div>
          {f.material && (
            <label className="tms-form-row">Materials supplied (comma separated)
              <input value={f.materials} onChange={e => set({ materials: e.target.value })} placeholder="resin, pigment, cement" />
            </label>
          )}
        </>
      )}
      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 12 }}>
        <button className="tms-btn s" onClick={() => setOpen(false)} disabled={busy}>Cancel</button>
        <button className="tms-btn" onClick={save} disabled={busy || f.name.trim().length < 2}>{busy ? 'Saving…' : 'Save company'}</button>
      </div>
    </div>
  );
}

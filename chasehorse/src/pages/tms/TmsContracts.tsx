import React, { useState } from 'react';
import { useTms } from '@/context/TmsContext';
import { useToast } from '@/context/ToastContext';
import { inr } from '@/api/tmsData';
import { Plus } from 'lucide-react';

export const TmsContracts: React.FC = () => {
  const { data, saveContract } = useTms();
  const { notify } = useToast();
  const [showForm, setShowForm] = useState(false);

  return (
    <div>
      <div className="tms-head">
        <div>
          <h1>Service Level Agreements & Rate Contracts</h1>
          <p>Annual freight rate contracts, lane agreements, and validity schedules.</p>
        </div>
        <div>
          <button className="tms-btn" onClick={() => setShowForm(!showForm)}>
            <Plus size={16} /> {showForm ? 'Cancel' : 'Add Rate Contract'}
          </button>
        </div>
      </div>

      {showForm && (
        <div className="tms-card" style={{ marginBottom: 20 }}>
          <div className="tms-ch">
            <h2>New Rate Contract Agreement</h2>
          </div>
          <form
            onSubmit={async e => {
              e.preventDefault();
              const form = e.currentTarget;
              const title = (form.elements.namedItem('title') as HTMLInputElement).value;
              const org = (form.elements.namedItem('org') as HTMLSelectElement).value;
              const scope = (form.elements.namedItem('scope') as HTMLSelectElement).value;
              const rate = (form.elements.namedItem('rate') as HTMLInputElement).value;
              const from = (form.elements.namedItem('from') as HTMLInputElement).value;
              const to = (form.elements.namedItem('to') as HTMLInputElement).value;

              await saveContract({
                p_id: null,
                p_org: org,
                p_title: title,
                p_scope: scope,
                p_coverage: 'National Corridors',
                p_rate_basis: 'Per Trip',
                p_rate: rate ? Number(rate) : null,
                p_from: from,
                p_to: to,
                p_payment_terms: '30 Days',
                p_notes: 'Standard SLA',
                p_file_path: null,
                p_status: 'active',
              });
              setShowForm(false);
              notify('Rate contract saved!', 'success');
            }}
            style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 12 }}
          >
            <div>
              <label style={{ fontSize: 12, fontWeight: 500, color: 'var(--tms-mute)' }}>Contract Title</label>
              <input name="title" required placeholder="e.g. Annual South Corridors Rate 2026-27" />
            </div>
            <div>
              <label style={{ fontSize: 12, fontWeight: 500, color: 'var(--tms-mute)' }}>Organization</label>
              <select name="org" required>
                <option value="">Select party...</option>
                {data.orgs.map(o => (
                  <option key={o.id} value={o.id}>
                    {o.name} ({o.kind})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label style={{ fontSize: 12, fontWeight: 500, color: 'var(--tms-mute)' }}>Scope</label>
              <select name="scope">
                <option value="freight">Freight Movement</option>
                <option value="material">Raw Material Supply</option>
                <option value="both">Both</option>
              </select>
            </div>
            <div>
              <label style={{ fontSize: 12, fontWeight: 500, color: 'var(--tms-mute)' }}>Agreed Base Rate (₹)</label>
              <input name="rate" type="number" placeholder="Optional" />
            </div>
            <div>
              <label style={{ fontSize: 12, fontWeight: 500, color: 'var(--tms-mute)' }}>Valid From</label>
              <input name="from" type="date" required defaultValue={new Date().toISOString().slice(0, 10)} />
            </div>
            <div>
              <label style={{ fontSize: 12, fontWeight: 500, color: 'var(--tms-mute)' }}>Valid To</label>
              <input
                name="to"
                type="date"
                required
                defaultValue={new Date(Date.now() + 365 * 86400000).toISOString().slice(0, 10)}
              />
            </div>
            <div style={{ alignSelf: 'end' }}>
              <button type="submit" className="tms-btn" style={{ width: '100%' }}>
                Save Contract
              </button>
            </div>
          </form>
        </div>
      )}

      <div className="tms-card">
        {data.contracts.length ? (
          <div className="tms-scroll">
            <table className="tms-table">
              <thead>
                <tr>
                  <th>Contract Ref</th>
                  <th>Counterparty</th>
                  <th>Scope</th>
                  <th>Agreed Rate</th>
                  <th>Validity Period</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {data.contracts.map(c => (
                  <tr key={`con-${c.id}`}>
                    <td>
                      <strong>{c.ref}</strong>
                      <div style={{ fontSize: 12, color: 'var(--tms-mute)' }}>{c.title}</div>
                    </td>
                    <td>
                      {c.org_name}
                      <div style={{ fontSize: 11, color: 'var(--tms-mute)' }}>{c.party_kind}</div>
                    </td>
                    <td>{c.scope}</td>
                    <td>{c.rate != null ? inr(c.rate) : 'Variable'}</td>
                    <td>
                      {c.valid_from} → {c.valid_to}
                    </td>
                    <td>
                      <span
                        className={`tms-pill ${
                          c.state === 'active'
                            ? 'tms-p-ok'
                            : c.state === 'expiring'
                            ? 'tms-p-warn'
                            : 'tms-p-bad'
                        }`}
                      >
                        {c.state}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="tms-empty">No rate contracts logged. Create your first agreement above.</div>
        )}
      </div>
    </div>
  );
};

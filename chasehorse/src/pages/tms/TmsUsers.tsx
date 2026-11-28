import React, { useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import { useTms } from '@/context/TmsContext';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { tmsRpc } from '@/api/tmsData';
import { cityName } from '@/utils/tmsMap';

type Role = 'pending' | 'admin' | 'ops' | 'client' | 'vendor' | 'field';
const ROLES: Array<{ value: Role; label: string }> = [
  { value: 'client', label: 'Client (customer company)' },
  { value: 'vendor', label: 'Vendor (transporter / supplier)' },
  { value: 'field', label: 'Field (CH Deploy / driver)' },
  { value: 'ops', label: 'ChaseHorse operations' },
  { value: 'admin', label: 'ChaseHorse admin' },
  { value: 'pending', label: 'No access' },
];
const roleTone: Record<string, string> = { admin: 'tms-p-ac', ops: 'tms-p-ac', client: 'tms-p-ok', vendor: 'tms-p-warn', field: 'tms-p-ok', pending: '' };

/**
 * One place to give people access to the platform: the role also sets their EMS role, so the
 * same login works across EMS and TMS. Clients and vendors must belong to a company.
 */
export const TmsUsers: React.FC = () => {
  const { data, refresh, serverRole } = useTms();
  const { user } = useAuth();
  const { notify } = useToast();
  const isAdmin = serverRole === 'admin';
  const [query, setQuery] = useState('');
  const [edits, setEdits] = useState<Record<string, { role: Role; org: string; city: string }>>({});
  const [saving, setSaving] = useState<string | null>(null);

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return data.profiles.filter(p => !q || [p.full_name, p.email, p.role].some(v => v && v.toLowerCase().includes(q)));
  }, [data.profiles, query]);

  const edit = (id: string, base: { role: Role; org: string; city: string }, patch: Partial<{ role: Role; org: string; city: string }>) =>
    setEdits(e => ({ ...e, [id]: { ...(e[id] ?? base), ...patch } }));

  async function save(id: string, name: string | null) {
    const e = edits[id];
    if (!e) return;
    if ((e.role === 'client' || e.role === 'vendor') && !e.org) return notify(`Choose the ${e.role}'s company`, 'danger');
    setSaving(id);
    try {
      await tmsRpc('admin_set_user', {
        p_user: id, p_role: e.role, p_org: e.role === 'client' || e.role === 'vendor' ? e.org : null,
        p_name: name, p_phone: null, p_base_city: e.city || null,
      });
      notify('Access updated. The person has been notified.', 'success');
      setEdits(x => { const n = { ...x }; delete n[id]; return n; });
      await refresh();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not update the user', 'danger');
    } finally {
      setSaving(null);
    }
  }

  return (
    <div>
      <div className="tms-head">
        <div>
          <h1>Users & access</h1>
          <p>
            Everyone signs in with one ChaseHorse account. {isAdmin ? 'Set each person’s role and company here.' : 'Only admins can change access.'}
          </p>
        </div>
        <div className="tms-search">
          <Search size={15} aria-hidden />
          <input value={query} onChange={e => setQuery(e.target.value)} placeholder="Search name, email or role" aria-label="Search users" />
        </div>
      </div>

      <div className="tms-card">
        {rows.length ? (
          <div className="tms-scroll">
            <table className="tms-table">
              <thead>
                <tr>
                  <th>Person</th>
                  <th>Access</th>
                  <th>Company</th>
                  <th>Base city</th>
                  <th>Status</th>
                  {isAdmin && <th />}
                </tr>
              </thead>
              <tbody>
                {rows.map(p => {
                  const base = { role: p.role as Role, org: p.org_id ?? '', city: p.base_city ?? '' };
                  const cur = edits[p.id] ?? base;
                  const self = p.id === user?.id;
                  const needsOrg = cur.role === 'client' || cur.role === 'vendor';
                  const orgs = data.orgs.filter(o => o.kind === cur.role);
                  const org = data.orgs.find(o => o.id === p.org_id);
                  return (
                    <tr key={p.id}>
                      <td>
                        <strong>{p.full_name || '—'}</strong>
                        <div style={{ fontSize: 12, color: 'var(--tms-mute)' }}>{p.email}{self ? ' (you)' : ''}</div>
                      </td>
                      <td>
                        {isAdmin && !self ? (
                          <select value={cur.role} onChange={e => edit(p.id, base, { role: e.target.value as Role, org: '' })} aria-label="Role">
                            {ROLES.map(r => <option key={r.value} value={r.value}>{r.label}</option>)}
                          </select>
                        ) : (
                          <span className={`tms-pill ${roleTone[p.role] ?? ''}`}>{p.role}</span>
                        )}
                      </td>
                      <td>
                        {isAdmin && !self && needsOrg ? (
                          <select value={cur.org} onChange={e => edit(p.id, base, { org: e.target.value })} aria-label="Company">
                            <option value="">Choose a {cur.role} company…</option>
                            {orgs.map(o => <option key={o.id} value={o.id}>{o.name}</option>)}
                          </select>
                        ) : (
                          org?.name || (needsOrg ? '—' : 'ChaseHorse')
                        )}
                      </td>
                      <td>
                        {isAdmin && !self ? (
                          <select value={cur.city} onChange={e => edit(p.id, base, { city: e.target.value })} aria-label="Base city">
                            <option value="">—</option>
                            {data.cities.map(c => <option key={c.code} value={c.code}>{c.name}</option>)}
                          </select>
                        ) : (
                          p.base_city ? cityName(p.base_city) : '—'
                        )}
                      </td>
                      <td>
                        <span className={`tms-pill ${p.status === 'hold' ? 'tms-p-warn' : 'tms-p-ok'}`}>{p.status === 'hold' ? 'on hold' : 'active'}</span>
                      </td>
                      {isAdmin && (
                        <td style={{ textAlign: 'right' }}>
                          {edits[p.id] && (
                            <button className="tms-btn s" disabled={saving === p.id} onClick={() => save(p.id, p.full_name)}>
                              {saving === p.id ? 'Saving…' : 'Save'}
                            </button>
                          )}
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="tms-empty">{data.profiles.length ? 'Nobody matches that search.' : 'No users to show.'}</div>
        )}
      </div>
    </div>
  );
};

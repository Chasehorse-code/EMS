import { useEffect, useMemo, useState } from 'react';
import { KeyRound, Search, Users, Truck, ClipboardList } from 'lucide-react';
import { platformApi, type ModuleName, type UserModules } from '@/api/platformApi';
import { useToast } from '@/context/ToastContext';
import { PageHeader, Card, StatCard } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/States';
import { ReasonDialog } from '@/components/platform/ReasonDialog';

type Pending = { user: UserModules; module: ModuleName; enabled: boolean } | null;

/**
 * Admin: switch EMS (field workforce) and TMS (transport) on or off for each person.
 * Takes effect on their very next action; every change needs a reason and is audited.
 */
export function AdminModuleAccessPage() {
  const { notify } = useToast();
  const [rows, setRows] = useState<UserModules[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [pending, setPending] = useState<Pending>(null);
  const [saving, setSaving] = useState(false);

  const load = async () => {
    try {
      setLoading(true);
      setError(null);
      setRows(await platformApi.listModuleAccess());
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load users');
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => {
    load();
  }, []);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter((r) => [r.name, r.email, r.displayId, ...r.roles].some((v) => v?.toLowerCase().includes(q)));
  }, [rows, query]);

  const stats = useMemo(() => ({
    total: rows.length,
    emsOff: rows.filter((r) => !r.ems).length,
    tmsOff: rows.filter((r) => !r.tms).length,
  }), [rows]);

  const confirm = async (reason: string) => {
    if (!pending) return;
    setSaving(true);
    try {
      await platformApi.setModule(pending.user.userId, pending.module, pending.enabled, reason);
      notify(`${pending.module} ${pending.enabled ? 'enabled' : 'switched off'} for ${pending.user.name || pending.user.email}`, 'success');
      setPending(null);
      await load();
    } catch (e) {
      notify(e instanceof Error ? e.message : 'Could not save', 'danger');
    } finally {
      setSaving(false);
    }
  };

  const isAdmin = (r: UserModules) => r.roles.some((x) => x.toUpperCase() === 'ADMIN');

  const toggle = (r: UserModules, module: ModuleName) => {
    const on = module === 'EMS' ? r.ems : r.tms;
    return (
      <label className="field-inline" style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}>
        <input
          type="checkbox"
          checked={on}
          disabled={isAdmin(r)}
          aria-label={`${module} access for ${r.name || r.email}`}
          onChange={() => setPending({ user: r, module, enabled: !on })}
        />
        <Badge tone={on ? 'success' : 'danger'}>{on ? 'On' : 'Off'}</Badge>
      </label>
    );
  };

  return (
    <>
      <PageHeader
        title="Module Access"
        description="Choose who can use the field workforce (EMS) and transport (TMS) modules. Changes apply on the person's next action."
      />

      <div className="grid grid--stats" style={{ marginBottom: '1.25rem' }}>
        <StatCard label="People" value={stats.total} icon={Users} />
        <StatCard label="EMS switched off" value={stats.emsOff} icon={ClipboardList} tone={stats.emsOff ? 'warning' : 'neutral'} />
        <StatCard label="TMS switched off" value={stats.tmsOff} icon={Truck} tone={stats.tmsOff ? 'warning' : 'neutral'} />
      </div>

      <Card>
        <div className="toolbar" style={{ marginBottom: '1rem' }}>
          <div className="search" style={{ flex: 1, maxWidth: 420 }}>
            <Search size={16} aria-hidden />
            <input
              type="search"
              className="input input--search"
              placeholder="Search name, e-mail, ID or role…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
        </div>

        {loading ? (
          <Skeleton lines={6} />
        ) : error ? (
          <ErrorState message={error} onRetry={load} />
        ) : visible.length === 0 ? (
          <EmptyState title="No matching people" />
        ) : (
          <div className="table-wrap">
            <table className="table" aria-label="Module access per person">
              <thead>
                <tr>
                  <th scope="col">Person</th>
                  <th scope="col">Roles</th>
                  <th scope="col">Account</th>
                  <th scope="col">EMS</th>
                  <th scope="col">TMS</th>
                  <th scope="col">Last change</th>
                </tr>
              </thead>
              <tbody>
                {visible.map((r) => (
                  <tr key={r.userId}>
                    <td>
                      <p className="cell-title">{r.name || '—'} {r.displayId && <span className="muted">· {r.displayId}</span>}</p>
                      <p className="cell-sub">{r.email}</p>
                    </td>
                    <td>{r.roles.length ? r.roles.map((x) => <span key={x} className="zone-chip" style={{ marginRight: 4 }}>{x}</span>) : <span className="muted">none</span>}</td>
                    <td><Badge tone={r.accountStatus === 'ACTIVE' ? 'success' : 'warning'}>{r.accountStatus}</Badge></td>
                    <td>{toggle(r, 'EMS')}</td>
                    <td>{toggle(r, 'TMS')}</td>
                    <td>
                      {isAdmin(r) ? <span className="muted">Admins keep both</span> : r.lastReason ? (
                        <>
                          <p className="cell-sub">{r.lastReason}</p>
                          <p className="cell-sub muted">{r.lastChangedAt ? new Date(r.lastChangedAt).toLocaleString() : ''}</p>
                        </>
                      ) : <span className="muted">Default</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <ReasonDialog
        open={pending !== null}
        title={pending ? `${pending.enabled ? 'Enable' : 'Switch off'} ${pending.module} for ${pending.user.name || pending.user.email}` : ''}
        intro={pending && !pending.enabled ? (
          <p className="muted"><KeyRound size={14} aria-hidden /> They will lose access to {pending.module === 'EMS' ? 'field tasks, approvals and wallets' : 'transport screens and trips'} on their next action.</p>
        ) : undefined}
        confirmLabel={pending?.enabled ? 'Enable' : 'Switch off'}
        danger={pending ? !pending.enabled : false}
        suggestions={pending?.enabled ? ['Joined the team', 'Role changed', 'Access restored after review'] : ['Left the team', 'Role changed', 'Security review']}
        busy={saving}
        onCancel={() => setPending(null)}
        onConfirm={confirm}
      />
    </>
  );
}

export default AdminModuleAccessPage;

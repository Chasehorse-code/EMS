import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Mail, Search, Send, ShieldCheck, UserPlus } from 'lucide-react';
import { api } from '@/api';
import { useToast } from '@/context/ToastContext';
import { PageHeader, Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { EmptyState, Skeleton } from '@/components/ui/States';
import { ZonePicker } from '@/components/auth/ZonePicker';
import type { IndiaPlace } from '@/utils/indiaPlaces';
import type {
  AccountTypeCode,
  AccountTypeOption,
  CreatedAccount,
  CreateAccountInput,
  ManagerAccountPermission,
} from '@/types';

/** Types Admin may let an operations manager create (staff and admin accounts are Admin-only). */
const DELEGABLE: { type: AccountTypeCode; label: string }[] = [
  { type: 'FIELD_WORKER', label: 'On-field staff' },
  { type: 'PARTNER', label: 'Partners' },
  { type: 'CUSTOMER', label: 'Customers' },
  { type: 'DRIVER', label: 'Drivers' },
];

const needsCompany = (t: AccountTypeCode) => t === 'PARTNER' || t === 'CUSTOMER';
const needsZone = (t: AccountTypeCode) => t === 'FIELD_WORKER';
const showsZone = (t: AccountTypeCode) => t === 'FIELD_WORKER' || t === 'PARTNER' || t === 'DRIVER';

const fmt = (iso?: string | null) =>
  iso ? new Date(iso).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) : '—';

function StatusBadge({ status }: { status: string }) {
  if (status === 'INVITED') return <Badge tone="warning">Invite sent</Badge>;
  if (status === 'ACTIVE') return <Badge tone="success">Active</Badge>;
  return <Badge tone="danger">{status.charAt(0) + status.slice(1).toLowerCase()}</Badge>;
}

/**
 * Accounts: every account is created here, by Admin, or by an operations manager for the types
 * Admin allowed them. The person receives an e-mail with a one-time link to set their password.
 */
export function AccountsPage() {
  const { notify } = useToast();
  const [loading, setLoading] = useState(true);
  const [types, setTypes] = useState<AccountTypeOption[]>([]);
  const [accounts, setAccounts] = useState<CreatedAccount[]>([]);
  const [permissions, setPermissions] = useState<ManagerAccountPermission[] | null>(null);
  const [query, setQuery] = useState('');
  const [creating, setCreating] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);

  const isAdmin = types.some((t) => t.type === 'ADMIN');

  const load = async () => {
    setLoading(true);
    try {
      const allowed = await api.getAccountTypes();
      setTypes(allowed);
      setAccounts(allowed.length > 0 ? await api.listAccounts() : []);
      setPermissions(allowed.some((t) => t.type === 'ADMIN') ? await api.getAccountPermissions() : null);
    } catch (e: any) {
      notify(e?.message || 'Could not load accounts', 'danger');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return accounts;
    return accounts.filter((a) =>
      [a.name, a.email, a.company, a.displayId, a.typeLabel].some((v) => v && v.toLowerCase().includes(q)),
    );
  }, [accounts, query]);

  const resend = async (a: CreatedAccount) => {
    setBusy(a.userId);
    try {
      await api.resendAccountInvite(a.userId);
      notify(`A new set-password link was e-mailed to ${a.email}.`);
      await load();
    } catch (e: any) {
      notify(e?.message || 'Could not resend the invite', 'danger');
    } finally {
      setBusy(null);
    }
  };

  const togglePermission = async (p: ManagerAccountPermission, type: AccountTypeCode) => {
    const next = p.allowedTypes.includes(type) ? p.allowedTypes.filter((t) => t !== type) : [...p.allowedTypes, type];
    setBusy(p.managerId);
    try {
      const saved = await api.setAccountPermission(p.managerId, next);
      setPermissions((prev) => (prev ?? []).map((x) => (x.managerId === saved.managerId ? saved : x)));
      notify(
        saved.allowedTypes.length === 0
          ? `${p.name} can no longer create accounts.`
          : `${p.name} can now create: ${DELEGABLE.filter((d) => saved.allowedTypes.includes(d.type)).map((d) => d.label.toLowerCase()).join(', ')}.`,
      );
    } catch (e: any) {
      notify(e?.message || 'Could not save the permission', 'danger');
    } finally {
      setBusy(null);
    }
  };

  return (
    <>
      <PageHeader
        title="Accounts"
        description="Create accounts for on-field staff, partners, customers and staff. Each person gets an e-mail with a link to set their password; nobody can sign up on their own."
        actions={
          types.length > 0 ? (
            <Button variant="primary" onClick={() => setCreating(true)}>
              <UserPlus size={16} aria-hidden /> Create account
            </Button>
          ) : undefined
        }
      />

      {loading ? (
        <Card><Skeleton lines={5} /></Card>
      ) : types.length === 0 ? (
        <Card>
          <EmptyState
            title="Account creation is not enabled for you"
            description="An admin decides which operations managers can create accounts. Ask an admin to allow it in Accounts → Ops manager permissions."
          />
        </Card>
      ) : (
        <Card>
          <div className="toolbar" style={{ marginBottom: '1rem', gap: '1rem', flexWrap: 'wrap' }}>
            <div className="search" style={{ flex: 1, maxWidth: 380 }}>
              <Search size={16} aria-hidden />
              <input
                id="accounts-search"
                type="search"
                className="input input--search"
                placeholder="Search name, e-mail, company…"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </div>
            <span className="muted">{accounts.length} account{accounts.length === 1 ? '' : 's'} {isAdmin ? 'created' : 'created by you'}</span>
          </div>
          {visible.length === 0 ? (
            <EmptyState
              title={accounts.length === 0 ? 'No accounts created yet' : 'No accounts match'}
              description={accounts.length === 0 ? 'Use “Create account” to add the first person.' : 'Change the search.'}
            />
          ) : (
            <div className="table-wrap">
              <table className="table" aria-label="Created accounts">
                <thead>
                  <tr>
                    <th>Person</th>
                    <th>Type</th>
                    <th>Status</th>
                    {isAdmin && <th>Created by</th>}
                    <th>Invite sent</th>
                    <th className="table__action-col" />
                  </tr>
                </thead>
                <tbody>
                  {visible.map((a) => (
                    <tr key={a.userId}>
                      <td>
                        <p className="cell-title">{a.name}{a.displayId ? <span className="muted"> · {a.displayId}</span> : null}</p>
                        <p className="cell-sub">{a.email}{a.company ? ` · ${a.company}` : ''}</p>
                      </td>
                      <td>{a.typeLabel}</td>
                      <td><StatusBadge status={a.status} /></td>
                      {isAdmin && <td>{a.invitedByName ?? '—'}</td>}
                      <td>
                        {fmt(a.lastSentAt)}
                        {a.sendCount > 1 && <span className="cell-sub"> · sent {a.sendCount}×</span>}
                      </td>
                      <td className="table__action-col">
                        {a.status === 'INVITED' && (
                          <Button variant="secondary" size="sm" disabled={busy === a.userId} onClick={() => resend(a)}>
                            <Send size={14} aria-hidden /> {busy === a.userId ? 'Sending…' : 'Resend invite'}
                          </Button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}

      {isAdmin && permissions && (
        <Card>
          <div className="card__header" style={{ marginBottom: '1rem' }}>
            <div>
              <h2 className="card__title"><ShieldCheck size={18} aria-hidden /> Ops manager permissions</h2>
              <p className="card__subtitle">
                Choose which accounts each operations manager may create. On-field staff they create join their own team.
                Staff and admin accounts are always created by admins only.
              </p>
            </div>
          </div>
          {permissions.length === 0 ? (
            <EmptyState title="No operations managers yet" description="Create an Operations manager account first." />
          ) : (
            <div className="table-wrap">
              <table className="table" aria-label="Ops manager permissions">
                <thead>
                  <tr>
                    <th>Operations manager</th>
                    {DELEGABLE.map((d) => <th key={d.type}>{d.label}</th>)}
                  </tr>
                </thead>
                <tbody>
                  {permissions.map((p) => (
                    <tr key={p.managerId}>
                      <td>
                        <p className="cell-title">{p.name}</p>
                        <p className="cell-sub">{p.email}</p>
                      </td>
                      {DELEGABLE.map((d) => (
                        <td key={d.type}>
                          <input
                            id={`perm-${p.managerId}-${d.type}`}
                            type="checkbox"
                            aria-label={`${p.name} can create ${d.label.toLowerCase()}`}
                            checked={p.allowedTypes.includes(d.type)}
                            disabled={busy === p.managerId}
                            onChange={() => togglePermission(p, d.type)}
                          />
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}

      <CreateAccountDialog
        open={creating}
        types={types}
        onClose={() => setCreating(false)}
        onCreated={async (a) => {
          setCreating(false);
          notify(`Account created for ${a.name}. An e-mail to ${a.email} has a link to set their password.`);
          await load();
        }}
      />
    </>
  );
}

function CreateAccountDialog({
  open,
  types,
  onClose,
  onCreated,
}: {
  open: boolean;
  types: AccountTypeOption[];
  onClose: () => void;
  onCreated: (a: CreatedAccount) => void;
}) {
  const [type, setType] = useState<AccountTypeCode>('FIELD_WORKER');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [company, setCompany] = useState('');
  const [zone, setZone] = useState<IndiaPlace | null>(null);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setType(types.find((t) => t.type === 'FIELD_WORKER')?.type ?? types[0]?.type ?? 'FIELD_WORKER');
    setName(''); setEmail(''); setPhone(''); setCompany(''); setZone(null); setError('');
  }, [open, types]);

  const submit = async (e?: FormEvent) => {
    e?.preventDefault();
    setError('');
    if (needsCompany(type) && !company.trim()) return setError('Enter the company name.');
    if (needsZone(type) && !zone) return setError('Choose the work zone: it decides which tasks and manager they get.');
    const input: CreateAccountInput = {
      accountType: type,
      name: name.trim(),
      email: email.trim(),
      phone: phone.trim() || undefined,
      company: company.trim() || undefined,
      ...(zone && showsZone(type)
        ? { stateCode: zone.stateCode, zonePlace: zone.name, zoneDistrict: zone.district, zoneLat: zone.lat, zoneLng: zone.lng }
        : {}),
    };
    setSaving(true);
    try {
      onCreated(await api.createAccount(input));
    } catch (err: any) {
      setError(err?.message || 'Could not create the account');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog
      open={open}
      onClose={() => !saving && onClose()}
      title="Create account"
      footer={
        <div className="btn-row btn-row--end" style={{ width: '100%' }}>
          <Button variant="ghost" onClick={onClose} disabled={saving}>Cancel</Button>
          <Button variant="primary" disabled={saving || !name.trim() || !email.trim()} onClick={() => submit()}>
            <Mail size={16} aria-hidden /> {saving ? 'Creating…' : 'Create and send invite'}
          </Button>
        </div>
      }
    >
      <form className="stack" style={{ gap: '1rem' }} onSubmit={submit}>
        <label className="field">
          <span className="field__label">Account type</span>
          <select id="account-type" className="input" value={type} onChange={(e) => setType(e.target.value as AccountTypeCode)}>
            {types.map((t) => <option key={t.type} value={t.type}>{t.label}</option>)}
          </select>
        </label>
        <label className="field">
          <span className="field__label">Full name</span>
          <input id="account-name" className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Sita Devi" required />
        </label>
        <label className="field">
          <span className="field__label">E-mail (the invite goes here)</span>
          <input id="account-email" className="input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="name@example.com" required />
        </label>
        <label className="field">
          <span className="field__label">Mobile (optional)</span>
          <input id="account-phone" className="input" type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+91 98765 43210" />
        </label>
        {(needsCompany(type) || type === 'DRIVER') && (
          <label className="field">
            <span className="field__label">Company{needsCompany(type) ? '' : ' (optional)'}</span>
            <input id="account-company" className="input" value={company} onChange={(e) => setCompany(e.target.value)} placeholder="e.g. Raju Transport" />
          </label>
        )}
        {showsZone(type) && (
          <div className="field">
            <span className="field__label">Work zone{needsZone(type) ? '' : ' (optional)'}</span>
            <ZonePicker value={zone} onChange={setZone} invalid={Boolean(error) && needsZone(type) && !zone} />
            {type === 'FIELD_WORKER' && (
              <span className="muted" style={{ fontSize: '.85rem' }}>
                They see open tasks within 100 km of this zone, from their operations manager.
              </span>
            )}
          </div>
        )}
        {error && <p className="field__error" role="alert" style={{ margin: 0 }}>{error}</p>}
        <p className="muted" style={{ margin: 0, fontSize: '.85rem' }}>
          The account is active straight away. They receive an e-mail with a one-time link to set their password.
        </p>
      </form>
    </Dialog>
  );
}

export default AccountsPage;

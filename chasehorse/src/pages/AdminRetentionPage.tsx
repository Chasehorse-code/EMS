import { useEffect, useState } from 'react';
import { Archive, Lock } from 'lucide-react';
import { platformApi, type RetentionPolicy } from '@/api/platformApi';
import { useToast } from '@/context/ToastContext';
import { PageHeader, Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { ErrorState, Skeleton, Notice } from '@/components/ui/States';

const LABELS: Record<string, string> = {
  GPS_RAW: 'Phone GPS history',
  TMS_TRIP_LOCATIONS: 'Trip breadcrumbs (delivered trips)',
  EVIDENCE: 'Task photos & checklists',
  HANDOVERS: 'Driver handover history',
  FINANCIAL: 'Wallets, invoices & payments',
  AUDIT: 'Audit log',
};

const years = (days: number) => (days >= 365 ? `${(days / 365).toFixed(days % 365 === 0 ? 0 : 1)} years` : `${days} days`);

/** Admin: how long each kind of record is kept. Only GPS history is ever deleted automatically. */
export function AdminRetentionPage() {
  const { notify } = useToast();
  const [rows, setRows] = useState<RetentionPolicy[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [edit, setEdit] = useState<RetentionPolicy | null>(null);
  const [form, setForm] = useState({ days: 0, legalHold: false, autoPurge: false, reason: '' });
  const [busy, setBusy] = useState(false);

  const load = async () => {
    try {
      setLoading(true);
      setError(null);
      setRows(await platformApi.retention());
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load');
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => {
    load();
  }, []);

  const open = (p: RetentionPolicy) => {
    setEdit(p);
    setForm({ days: p.retentionDays, legalHold: p.legalHold, autoPurge: p.autoPurge, reason: '' });
  };

  const save = async () => {
    if (!edit) return;
    setBusy(true);
    try {
      await platformApi.updateRetention(edit.recordType, {
        retentionDays: form.days, legalHold: form.legalHold, autoPurge: form.autoPurge, reason: form.reason,
      });
      notify('Retention policy saved', 'success');
      setEdit(null);
      await load();
    } catch (e) {
      notify(e instanceof Error ? e.message : 'Could not save', 'danger');
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <PageHeader title="Data Retention" description="How long Chasehorse keeps each kind of record. Every change is versioned and audited." />
      <div style={{ marginBottom: '1rem' }}>
        <Notice tone="warning" title="Check with legal before shortening">
          Financial and audit records follow GST and Companies Act record-keeping (8 years by default) and are never deleted
          automatically. A legal hold stops all deletion for that record type.
        </Notice>
      </div>
      <Card>
        {loading ? <Skeleton lines={6} /> : error ? <ErrorState message={error} onRetry={load} /> : (
          <div className="table-wrap">
            <table className="table" aria-label="Retention policies">
              <thead>
                <tr><th scope="col">Records</th><th scope="col">Kept for</th><th scope="col">Deletion</th><th scope="col">Version</th><th scope="col" className="table__action-col">Action</th></tr>
              </thead>
              <tbody>
                {rows.map((p) => (
                  <tr key={p.recordType}>
                    <td><p className="cell-title">{LABELS[p.recordType] ?? p.recordType}</p><p className="cell-sub">{p.note}</p></td>
                    <td>{years(p.retentionDays)}</td>
                    <td>
                      {p.legalHold ? <Badge tone="warning"><Lock size={12} aria-hidden /> Legal hold</Badge>
                        : p.autoPurge ? <Badge tone="info">Automatic, nightly</Badge> : <Badge tone="neutral">Manual only</Badge>}
                    </td>
                    <td>v{p.policyVersion}<p className="cell-sub">{p.updatedByName ? `by ${p.updatedByName}` : 'default'}</p></td>
                    <td className="table__action-col"><Button size="sm" variant="ghost" icon={<Archive size={14} />} onClick={() => open(p)}>Change</Button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Dialog
        open={edit !== null}
        onClose={() => setEdit(null)}
        title={edit ? `Retention: ${LABELS[edit.recordType] ?? edit.recordType}` : ''}
        footer={
          <>
            <Button variant="ghost" onClick={() => setEdit(null)} disabled={busy}>Cancel</Button>
            <Button variant="primary" onClick={save} disabled={busy || form.reason.trim().length < 5 || form.days < 30 || form.days > 7300}>
              {busy ? 'Saving…' : 'Save'}
            </Button>
          </>
        }
      >
        <label className="field" style={{ display: 'block', marginBottom: '0.6rem' }}>
          <span className="field__label">Keep for (days, 30 – 7300)</span>
          <input className="input" type="number" min={30} max={7300} value={form.days} onChange={(e) => setForm({ ...form, days: Number(e.target.value) })} />
          <span className="cell-sub">{form.days >= 30 ? years(form.days) : ''}</span>
        </label>
        <label className="field-inline" style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', marginBottom: '0.5rem' }}>
          <input type="checkbox" checked={form.legalHold} onChange={(e) => setForm({ ...form, legalHold: e.target.checked })} />
          Legal hold (nothing is deleted while this is on)
        </label>
        {edit?.purgeable && (
          <label className="field-inline" style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', marginBottom: '0.5rem' }}>
            <input type="checkbox" checked={form.autoPurge} onChange={(e) => setForm({ ...form, autoPurge: e.target.checked })} />
            Delete older records automatically every night
          </label>
        )}
        <label className="field" style={{ display: 'block' }}>
          <span className="field__label">Reason — kept in the audit log</span>
          <textarea className="input input--area" rows={2} value={form.reason} maxLength={300} onChange={(e) => setForm({ ...form, reason: e.target.value })} />
        </label>
      </Dialog>
    </>
  );
}

export default AdminRetentionPage;

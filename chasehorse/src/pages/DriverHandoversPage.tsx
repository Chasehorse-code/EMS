import { useEffect, useState } from 'react';
import { UserCheck, Repeat, CheckCircle2, XCircle, Send, AlertTriangle } from 'lucide-react';
import { platformApi, timeAgo, type DriverLinkRequest, type Handover } from '@/api/platformApi';
import { useToast } from '@/context/ToastContext';
import { PageHeader, Card, CardHeader, StatCard } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { EmptyState, ErrorState, Skeleton, Notice } from '@/components/ui/States';
import { ReasonDialog } from '@/components/platform/ReasonDialog';

type Pending =
  | { kind: 'link'; item: DriverLinkRequest; approve: boolean }
  | { kind: 'handover'; item: Handover; approve: boolean }
  | { kind: 'cancel'; item: Handover }
  | null;

const handoverTone = {
  REQUESTED: 'warning', APPROVED: 'info', COMPLETED: 'success', REJECTED: 'danger', CANCELLED: 'neutral', EXPIRED: 'neutral',
} as const;

/**
 * Transporters and ops: confirm drivers who want to use the app, approve driver handovers, and
 * start a handover when the current driver cannot (e.g. unwell, phone lost).
 */
export function DriverHandoversPage() {
  const { notify } = useToast();
  const [links, setLinks] = useState<DriverLinkRequest[]>([]);
  const [pending, setPending] = useState<Handover[]>([]);
  const [recent, setRecent] = useState<Handover[]>([]);
  const [smsEnabled, setSmsEnabled] = useState(true);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [action, setAction] = useState<Pending>(null);
  const [busy, setBusy] = useState(false);
  const [startOpen, setStartOpen] = useState(false);
  const [form, setForm] = useState({ trip: '', phone: '', reason: '' });

  const load = async () => {
    try {
      setLoading(true);
      setError(null);
      const [l, p, r, cfg] = await Promise.all([
        platformApi.pendingDriverLinks(), platformApi.pendingHandovers(), platformApi.recentHandovers(), platformApi.handoverConfig(),
      ]);
      setLinks(l);
      setPending(p);
      setRecent(r);
      setSmsEnabled(cfg.smsEnabled);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load');
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => {
    load();
  }, []);

  const run = async (reason: string) => {
    if (!action) return;
    setBusy(true);
    try {
      if (action.kind === 'link') await platformApi.decideDriverLink(action.item.id, action.approve, reason || undefined);
      else if (action.kind === 'handover') await platformApi.decideHandover(action.item.id, action.approve, reason || undefined);
      else await platformApi.cancelHandover(action.item.id, reason);
      notify('Saved', 'success');
      setAction(null);
      await load();
    } catch (e) {
      notify(e instanceof Error ? e.message : 'Could not save', 'danger');
    } finally {
      setBusy(false);
    }
  };

  const resend = async (h: Handover) => {
    try {
      await platformApi.resendHandoverCode(h.id);
      notify('A new code was sent to the incoming driver', 'success');
      await load();
    } catch (e) {
      notify(e instanceof Error ? e.message : 'Could not resend', 'danger');
    }
  };

  const start = async () => {
    const tripId = Number(form.trip.replace(/\D/g, ''));
    if (!tripId) return notify('Enter the trip number, e.g. TRP-1052', 'danger');
    setBusy(true);
    try {
      await platformApi.startHandover(tripId, form.phone, form.reason);
      notify('Handover approved. The incoming driver has been sent a code.', 'success');
      setStartOpen(false);
      setForm({ trip: '', phone: '', reason: '' });
      await load();
    } catch (e) {
      notify(e instanceof Error ? e.message : 'Could not start the handover', 'danger');
    } finally {
      setBusy(false);
    }
  };

  const handoverRow = (h: Handover, actions: boolean) => (
    <tr key={h.id}>
      <td><span className="zone-chip">{h.tripRef}</span>{h.vehicleNo && <p className="cell-sub">{h.vehicleNo}</p>}</td>
      <td>
        <p className="cell-title">{h.fromDriverName || '—'} → {h.toDriverName}</p>
        <p className="cell-sub">to {h.toDriverPhoneMasked} · by {h.requestedByName || '—'}</p>
      </td>
      <td><p className="cell-sub">{h.reason}</p>{h.decisionReason && <p className="cell-sub muted">{h.decisionReason}</p>}</td>
      <td>
        <Badge tone={handoverTone[h.status]}>{h.status === 'APPROVED' ? 'waiting for code' : h.status.toLowerCase()}</Badge>
        <p className="cell-sub">{timeAgo(h.completedAt || h.approvedAt || h.createdAt)}</p>
      </td>
      {actions && (
        <td className="table__action-col">
          <div style={{ display: 'flex', gap: '0.4rem', justifyContent: 'flex-end', flexWrap: 'wrap' }}>
            {h.status === 'REQUESTED' && (
              <>
                <Button size="sm" variant="success" icon={<CheckCircle2 size={14} />} disabled={!smsEnabled}
                  onClick={() => setAction({ kind: 'handover', item: h, approve: true })}>Approve</Button>
                <Button size="sm" variant="danger" icon={<XCircle size={14} />}
                  onClick={() => setAction({ kind: 'handover', item: h, approve: false })}>Reject</Button>
              </>
            )}
            {h.status === 'APPROVED' && (
              <Button size="sm" variant="ghost" icon={<Send size={14} />} onClick={() => resend(h)}>Resend code</Button>
            )}
            <Button size="sm" variant="ghost" onClick={() => setAction({ kind: 'cancel', item: h })}>Cancel</Button>
          </div>
        </td>
      )}
    </tr>
  );

  return (
    <>
      <PageHeader
        title="Drivers & Handovers"
        description="Confirm drivers who sign up in the app and approve truck handovers between drivers."
        actions={<Button variant="primary" icon={<Repeat size={16} />} onClick={() => setStartOpen(true)} disabled={!smsEnabled}>Start a handover</Button>}
      />
      {!smsEnabled && (
        <div style={{ marginBottom: '1rem' }}>
          <Notice tone="warning" title="SMS is not set up">
            Handovers need a one-time code sent to the incoming driver's phone. Ask a platform admin to configure the SMS
            provider (SMS_PROVIDER) on the server.
          </Notice>
        </div>
      )}
      <div className="grid grid--stats" style={{ marginBottom: '1.25rem' }}>
        <StatCard label="Drivers to confirm" value={links.length} icon={UserCheck} tone={links.length ? 'warning' : 'neutral'} />
        <StatCard label="Handovers in progress" value={pending.length} icon={Repeat} tone={pending.length ? 'warning' : 'neutral'} />
      </div>

      {loading ? <Skeleton lines={6} /> : error ? <ErrorState message={error} onRetry={load} /> : (
        <>
          <Card>
            <CardHeader title="Drivers asking to use the app" subtitle="Confirm only after checking it is really your driver (e.g. call the number on file)." />
            {links.length === 0 ? <EmptyState title="No requests" /> : (
              <div className="table-wrap">
                <table className="table" aria-label="Driver link requests">
                  <thead><tr><th scope="col">App account</th><th scope="col">Driver on file</th><th scope="col">Asked</th><th scope="col" className="table__action-col">Action</th></tr></thead>
                  <tbody>
                    {links.map((l) => (
                      <tr key={l.id}>
                        <td><p className="cell-title">{l.userName || '—'}</p><p className="cell-sub">{l.userEmail}</p></td>
                        <td><p className="cell-title">{l.driverName}</p><p className="cell-sub">{l.driverPhoneMasked}{l.vendorName ? ` · ${l.vendorName}` : ''}</p></td>
                        <td>{timeAgo(l.createdAt)}</td>
                        <td className="table__action-col">
                          <div style={{ display: 'flex', gap: '0.4rem', justifyContent: 'flex-end' }}>
                            <Button size="sm" variant="success" onClick={() => setAction({ kind: 'link', item: l, approve: true })}>Confirm</Button>
                            <Button size="sm" variant="danger" onClick={() => setAction({ kind: 'link', item: l, approve: false })}>Reject</Button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>

          <div style={{ height: '1.25rem' }} />
          <Card>
            <CardHeader title="Handovers in progress" subtitle="After approval the incoming driver gets an SMS code and enters it in the app to take over." />
            {pending.length === 0 ? <EmptyState title="No handovers in progress" /> : (
              <div className="table-wrap">
                <table className="table" aria-label="Handovers in progress">
                  <thead><tr><th scope="col">Trip</th><th scope="col">Drivers</th><th scope="col">Reason</th><th scope="col">Status</th><th scope="col" className="table__action-col">Action</th></tr></thead>
                  <tbody>{pending.map((h) => handoverRow(h, true))}</tbody>
                </table>
              </div>
            )}
          </Card>

          <div style={{ height: '1.25rem' }} />
          <Card>
            <CardHeader title="History (30 days)" subtitle="Completed handovers are permanent and cannot be edited." />
            {recent.length === 0 ? <EmptyState title="No handovers yet" /> : (
              <div className="table-wrap">
                <table className="table" aria-label="Handover history">
                  <thead><tr><th scope="col">Trip</th><th scope="col">Drivers</th><th scope="col">Reason</th><th scope="col">Status</th></tr></thead>
                  <tbody>{recent.map((h) => handoverRow(h, false))}</tbody>
                </table>
              </div>
            )}
          </Card>
        </>
      )}

      <ReasonDialog
        open={action !== null}
        title={!action ? '' : action.kind === 'link' ? `${action.approve ? 'Confirm' : 'Reject'} ${action.item.userName || 'driver'}`
          : action.kind === 'handover' ? `${action.approve ? 'Approve' : 'Reject'} handover on ${action.item.tripRef}` : `Cancel handover on ${action.item.tripRef}`}
        intro={action?.kind === 'handover' && action.approve
          ? <p className="muted">{action.item.toDriverName} will get a code by SMS at {action.item.toDriverPhoneMasked}.</p>
          : action?.kind === 'link' && action.approve
            ? <p className="muted">They will see this driver's trips in the app and can share location while driving.</p>
            : undefined}
        confirmLabel={!action ? '' : action.kind === 'cancel' ? 'Cancel handover' : (action.approve ? (action.kind === 'link' ? 'Confirm driver' : 'Approve') : 'Reject')}
        danger={!!action && (action.kind === 'cancel' || !action.approve)}
        optional={!!action && action.kind !== 'cancel' && action.approve}
        minLength={3}
        suggestions={action?.kind === 'cancel' ? ['Driver continues', 'Wrong driver chosen'] : action && !action.approve ? ['Could not verify', 'Not our driver'] : ['Verified by phone call']}
        busy={busy}
        onCancel={() => setAction(null)}
        onConfirm={run}
      />

      <Dialog
        open={startOpen}
        onClose={() => setStartOpen(false)}
        title="Start a handover"
        footer={
          <>
            <Button variant="ghost" onClick={() => setStartOpen(false)} disabled={busy}>Cancel</Button>
            <Button variant="primary" onClick={start} disabled={busy || form.reason.trim().length < 3 || !form.trip || !form.phone}>
              {busy ? 'Starting…' : 'Approve & send code'}
            </Button>
          </>
        }
      >
        <p className="muted" style={{ marginBottom: '0.75rem' }}>
          <AlertTriangle size={14} aria-hidden /> Use this when the current driver cannot start it from their phone. The incoming driver must
          already use the app; they will receive an SMS code to take over.
        </p>
        <label className="field" style={{ display: 'block', marginBottom: '0.6rem' }}>
          <span className="field__label">Trip number</span>
          <input className="input" placeholder="TRP-1052" value={form.trip} onChange={(e) => setForm({ ...form, trip: e.target.value })} />
        </label>
        <label className="field" style={{ display: 'block', marginBottom: '0.6rem' }}>
          <span className="field__label">Incoming driver's mobile</span>
          <input className="input" inputMode="tel" placeholder="98765 43210" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
        </label>
        <label className="field" style={{ display: 'block' }}>
          <span className="field__label">Reason</span>
          <textarea className="input input--area" rows={2} value={form.reason} maxLength={300} onChange={(e) => setForm({ ...form, reason: e.target.value })} />
        </label>
      </Dialog>
    </>
  );
}

export default DriverHandoversPage;

import { useEffect, useState } from 'react';
import { Smartphone, CheckCircle2, XCircle, ShieldOff } from 'lucide-react';
import { platformApi, timeAgo, type DeviceView } from '@/api/platformApi';
import { useToast } from '@/context/ToastContext';
import { PageHeader, Card, CardHeader, StatCard } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { EmptyState, ErrorState, Skeleton, Notice } from '@/components/ui/States';
import { ReasonDialog } from '@/components/platform/ReasonDialog';

type Action = { device: DeviceView; kind: 'approve' | 'reject' | 'revoke' } | null;

const statusTone = { PENDING: 'warning', APPROVED: 'success', REJECTED: 'danger', REVOKED: 'neutral' } as const;

/**
 * Phones waiting for approval. A person's first phone is approved automatically; a new phone
 * (lost, replaced) must be approved here before it can share location or upload evidence.
 * Approving it switches off the old phone.
 */
export function DevicesPage() {
  const { notify } = useToast();
  const [pending, setPending] = useState<DeviceView[]>([]);
  const [recent, setRecent] = useState<DeviceView[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [action, setAction] = useState<Action>(null);
  const [busy, setBusy] = useState(false);

  const load = async () => {
    try {
      setLoading(true);
      setError(null);
      const [p, r] = await Promise.all([platformApi.pendingDevices(), platformApi.recentDevices()]);
      setPending(p);
      setRecent(r);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load devices');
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
      if (action.kind === 'revoke') await platformApi.revokeDevice(action.device.id, reason);
      else await platformApi.decideDevice(action.device.id, action.kind === 'approve', reason || undefined);
      notify(action.kind === 'approve' ? 'Phone approved' : action.kind === 'reject' ? 'Phone rejected' : 'Phone revoked', 'success');
      setAction(null);
      await load();
    } catch (e) {
      notify(e instanceof Error ? e.message : 'Could not save', 'danger');
    } finally {
      setBusy(false);
    }
  };

  const who = (d: DeviceView) => (
    <>
      <p className="cell-title">{d.userName || '—'} {d.userDisplayId && <span className="muted">· {d.userDisplayId}</span>}</p>
      <p className="cell-sub">{d.userState ? `Zone ${d.userState}` : 'No zone'}</p>
    </>
  );
  const phone = (d: DeviceView) => (
    <>
      <p className="cell-title">{d.model || 'Unknown model'}</p>
      <p className="cell-sub">{[d.platform, d.osVersion && `OS ${d.osVersion}`, d.appVersion && `app ${d.appVersion}`].filter(Boolean).join(' · ')}</p>
    </>
  );

  return (
    <>
      <PageHeader
        title="Devices"
        description="Approve new phones before they can share location, upload evidence or take part in a driver handover."
      />
      <div className="grid grid--stats" style={{ marginBottom: '1.25rem' }}>
        <StatCard label="Waiting for approval" value={pending.length} icon={Smartphone} tone={pending.length ? 'warning' : 'neutral'} />
        <StatCard label="Approved phones" value={recent.filter((d) => d.status === 'APPROVED').length} icon={CheckCircle2} tone="success" />
      </div>

      {loading ? <Skeleton lines={6} /> : error ? <ErrorState message={error} onRetry={load} /> : (
        <>
          <Card>
            <CardHeader title="Waiting for approval" subtitle="Check with the person (call them) before approving a phone you did not expect." />
            {pending.length === 0 ? (
              <EmptyState title="No phones waiting" description="New requests appear here and as a notification." />
            ) : (
              <div className="table-wrap">
                <table className="table" aria-label="Phones waiting for approval">
                  <thead>
                    <tr><th scope="col">Person</th><th scope="col">Phone</th><th scope="col">Requested</th><th scope="col" className="table__action-col">Action</th></tr>
                  </thead>
                  <tbody>
                    {pending.map((d) => (
                      <tr key={d.id}>
                        <td>{who(d)}</td>
                        <td>{phone(d)}</td>
                        <td>{timeAgo(d.createdAt)}{d.requestReason && <p className="cell-sub">“{d.requestReason}”</p>}</td>
                        <td className="table__action-col">
                          <div style={{ display: 'flex', gap: '0.4rem', justifyContent: 'flex-end' }}>
                            <Button size="sm" variant="success" icon={<CheckCircle2 size={14} />} onClick={() => setAction({ device: d, kind: 'approve' })}>Approve</Button>
                            <Button size="sm" variant="danger" icon={<XCircle size={14} />} onClick={() => setAction({ device: d, kind: 'reject' })}>Reject</Button>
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
            <CardHeader title="Recent decisions" subtitle="Revoke a phone that was lost, stolen or belongs to someone who left." />
            {recent.length === 0 ? <EmptyState title="Nothing yet" /> : (
              <div className="table-wrap">
                <table className="table" aria-label="Recent phone decisions">
                  <thead>
                    <tr><th scope="col">Person</th><th scope="col">Phone</th><th scope="col">Status</th><th scope="col">Last seen</th><th scope="col" className="table__action-col">Action</th></tr>
                  </thead>
                  <tbody>
                    {recent.map((d) => (
                      <tr key={d.id}>
                        <td>{who(d)}</td>
                        <td>{phone(d)}</td>
                        <td>
                          <Badge tone={statusTone[d.status]}>{d.status.toLowerCase()}</Badge>
                          {d.decidedReason && <p className="cell-sub">{d.decidedReason}</p>}
                        </td>
                        <td>{timeAgo(d.lastSeenAt)}</td>
                        <td className="table__action-col">
                          {d.status === 'APPROVED' && (
                            <Button size="sm" variant="ghost" icon={<ShieldOff size={14} />} onClick={() => setAction({ device: d, kind: 'revoke' })}>Revoke</Button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
          <div style={{ marginTop: '1rem' }}>
            <Notice title="How phones are protected">
              Each phone creates its own security key the first time someone signs in. Location and evidence uploads are signed
              with that key, so a stolen password alone cannot pretend to be someone's phone.
            </Notice>
          </div>
        </>
      )}

      <ReasonDialog
        open={action !== null}
        title={action ? `${action.kind === 'approve' ? 'Approve' : action.kind === 'reject' ? 'Reject' : 'Revoke'} ${action.device.userName || 'this'}'s phone` : ''}
        intro={action?.kind === 'approve' ? <p className="muted">Their previous phone will stop working for location and evidence.</p> : undefined}
        confirmLabel={action?.kind === 'approve' ? 'Approve phone' : action?.kind === 'reject' ? 'Reject' : 'Revoke'}
        danger={action?.kind !== 'approve'}
        optional={action?.kind === 'approve'}
        minLength={3}
        suggestions={action?.kind === 'approve' ? ['Confirmed by phone call', 'Old phone broken', 'Old phone lost']
          : action?.kind === 'reject' ? ['Not requested by the person', 'Could not verify identity']
          : ['Phone lost or stolen', 'Left the company']}
        busy={busy}
        onCancel={() => setAction(null)}
        onConfirm={run}
      />
    </>
  );
}

export default DevicesPage;

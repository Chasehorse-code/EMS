import React, { useState } from 'react';
import { useTms } from '@/context/TmsContext';
import { fmtT, tmsRpc } from '@/api/tmsData';
import { useToast } from '@/context/ToastContext';
import { Plus } from 'lucide-react';

export const TmsAutomations: React.FC = () => {
  const { data, requestAutomation, serverRole, refresh } = useTms();
  const { notify } = useToast();
  const [showForm, setShowForm] = useState(false);
  const isStaff = serverRole === 'admin' || serverRole === 'ops';
  const canRequest = serverRole === 'client' || serverRole === 'vendor';
  const [review, setReview] = useState<Record<number, { status: string; note: string }>>({});
  const [busy, setBusy] = useState<number | 'new' | null>(null);

  return (
    <div>
      <div className="tms-head">
        <div>
          <h1>Workflow Automations & Integration Desk</h1>
          <p>Automate repetitive dispatch, ERP synchronization (Tally, SAP), and WhatsApp bot alerts.</p>
        </div>
        {canRequest && (
          <div>
            <button className="tms-btn" onClick={() => setShowForm(!showForm)}>
              <Plus size={16} /> {showForm ? 'Cancel' : 'Request New Automation'}
            </button>
          </div>
        )}
      </div>

      {showForm && (
        <div className="tms-card" style={{ marginBottom: 20 }}>
          <div className="tms-ch">
            <h2>Describe a Manual Operational Workflow to Automate</h2>
          </div>
          <form
            onSubmit={async e => {
              e.preventDefault();
              const form = e.currentTarget;
              const title = (form.elements.namedItem('title') as HTMLInputElement).value;
              const process = (form.elements.namedItem('process') as HTMLTextAreaElement).value;
              const freq = (form.elements.namedItem('freq') as HTMLSelectElement).value;
              const tools = (form.elements.namedItem('tools') as HTMLInputElement).value;
              const outcome = (form.elements.namedItem('outcome') as HTMLInputElement).value;

              setBusy('new');
              try {
                await requestAutomation({
                  p_title: title,
                  p_process: process,
                  p_frequency: freq,
                  p_tools: tools,
                  p_outcome: outcome,
                  p_priority: 'normal',
                });
                setShowForm(false);
                notify('Request sent. ChaseHorse will get in touch.', 'success');
              } catch (err) {
                notify(err instanceof Error ? err.message : 'Could not send the request', 'danger');
              } finally {
                setBusy(null);
              }
            }}
            style={{ display: 'flex', flexDirection: 'column', gap: 12 }}
          >
            <div>
              <label style={{ fontSize: 12, fontWeight: 500, color: 'var(--tms-mute)' }}>What should be automated?</label>
              <input name="title" required placeholder="e.g. Daily dispatch and POD export to Tally ERP" />
            </div>
            <div>
              <label style={{ fontSize: 12, fontWeight: 500, color: 'var(--tms-mute)' }}>Current manual process</label>
              <textarea name="process" required rows={3} placeholder="Describe step-by-step how your team does this today" />
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
              <div>
                <label style={{ fontSize: 12, fontWeight: 500, color: 'var(--tms-mute)' }}>Frequency</label>
                <select name="freq">
                  <option>Daily</option>
                  <option>Per Shipment</option>
                  <option>Weekly</option>
                  <option>Monthly</option>
                </select>
              </div>
              <div>
                <label style={{ fontSize: 12, fontWeight: 500, color: 'var(--tms-mute)' }}>Tools / ERP used</label>
                <input name="tools" placeholder="e.g. Tally Prime, Excel, WhatsApp" />
              </div>
            </div>
            <div>
              <label style={{ fontSize: 12, fontWeight: 500, color: 'var(--tms-mute)' }}>Desired outcome</label>
              <input name="outcome" placeholder="e.g. Automated PDF receipt generated and sent to warehouse head" />
            </div>
            <div>
              <button type="submit" className="tms-btn" disabled={busy === 'new'}>
                {busy === 'new' ? 'Sending…' : 'Submit Automation Request'}
              </button>
            </div>
          </form>
        </div>
      )}

      <div className="tms-card">
        {data.automations.length ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {data.automations.map(a => (
              <div
                key={`aut-${a.id}`}
                style={{
                  padding: 14,
                  border: '1px solid var(--tms-line2)',
                  borderRadius: 8,
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <strong>{a.title}</strong>
                  <span className="tms-pill tms-p-ac">{a.status.replace('_', ' ')}</span>
                </div>
                <div style={{ fontSize: 13, color: 'var(--tms-mute)', marginTop: 4 }}>
                  {a.process}
                </div>
                <div style={{ fontSize: 12, color: 'var(--tms-mute)', marginTop: 6 }}>
                  Frequency: {a.frequency} · Tools: {a.tools || 'None'} · Submitted {fmtT(a.created_at)}
                </div>
                {a.staff_note && (
                  <div style={{ fontSize: 13, marginTop: 8, padding: '8px 10px', background: 'var(--tms-tint)', borderRadius: 8 }}>
                    <b>ChaseHorse:</b> {a.staff_note}
                  </div>
                )}
                {isStaff && (
                  <form
                    className="tms-action-row"
                    style={{ marginTop: 10 }}
                    onSubmit={async e => {
                      e.preventDefault();
                      const r = review[a.id] ?? { status: a.status, note: '' };
                      setBusy(a.id);
                      try {
                        await tmsRpc('update_automation', { p_id: a.id, p_status: r.status, p_note: r.note || null });
                        notify('Updated. The requester has been told.', 'success');
                        setReview(x => { const n = { ...x }; delete n[a.id]; return n; });
                        await refresh();
                      } catch (err) {
                        notify(err instanceof Error ? err.message : 'Could not update', 'danger');
                      } finally {
                        setBusy(null);
                      }
                    }}
                  >
                    <select
                      value={(review[a.id] ?? { status: a.status }).status}
                      onChange={e => setReview(x => ({ ...x, [a.id]: { note: x[a.id]?.note ?? '', status: e.target.value } }))}
                      aria-label="Status"
                    >
                      {['new', 'reviewing', 'in_progress', 'delivered', 'closed'].map(st => <option key={st} value={st}>{st.replace('_', ' ')}</option>)}
                    </select>
                    <input
                      value={review[a.id]?.note ?? ''}
                      onChange={e => setReview(x => ({ ...x, [a.id]: { status: x[a.id]?.status ?? a.status, note: e.target.value } }))}
                      placeholder="Note to the requester (optional)"
                      aria-label="Note"
                    />
                    <button type="submit" className="tms-btn s" disabled={busy === a.id}>{busy === a.id ? 'Saving…' : 'Update'}</button>
                  </form>
                )}
              </div>
            ))}
          </div>
        ) : (
          <div className="tms-empty">No active automation workflows requested.</div>
        )}
      </div>
    </div>
  );
};

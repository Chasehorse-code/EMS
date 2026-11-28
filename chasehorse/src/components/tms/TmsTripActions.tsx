import { useState } from 'react';
import { FileUp, ReceiptText, MapPinCheck } from 'lucide-react';
import { tmsRpc, tmsUploadForMe, type TmsTrip } from '@/api/tmsData';
import { useToast } from '@/context/ToastContext';

type Role = 'admin' | 'ops' | 'client' | 'vendor' | 'field';

const DOC_KINDS: Array<{ value: string; label: string }> = [
  { value: 'pod', label: 'POD (proof of delivery)' },
  { value: 'invoice', label: 'Tax invoice' },
  { value: 'lr', label: 'LR / consignment note' },
  { value: 'ewaybill', label: 'E-way bill copy' },
  { value: 'photo', label: 'Photo' },
  { value: 'other', label: 'Other' },
];

const errMsg = (e: unknown) => (e instanceof Error ? e.message : 'Something went wrong');

/**
 * Trip actions each party may take (the server checks again):
 * documents — everyone on the trip; e-way bill and "arrived" — the vendor and ChaseHorse staff.
 */
export function TmsTripActions({ trip, role, onChanged }: { trip: TmsTrip; role: Role; onChanged: () => Promise<void> | void }) {
  const { notify } = useToast();
  const staff = role === 'admin' || role === 'ops';
  const canTransport = staff || role === 'vendor';
  const open = !['delivered', 'cancelled'].includes(trip.status);

  const [kind, setKind] = useState(role === 'client' ? 'invoice' : 'pod');
  const [file, setFile] = useState<File | null>(null);
  const [ewbNo, setEwbNo] = useState('');
  const [ewbUntil, setEwbUntil] = useState('');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState<string | null>(null);

  async function run(key: string, action: () => Promise<unknown>, done: string) {
    setBusy(key);
    try {
      await action();
      notify(done, 'success');
      await onChanged();
      return true;
    } catch (e) {
      notify(errMsg(e), 'danger');
      return false;
    } finally {
      setBusy(null);
    }
  }

  return (
    <>
      <div className="tms-card">
        <div className="tms-ch">
          <h2><FileUp size={16} aria-hidden /> Attach a document</h2>
          <span>PDF or photo, up to 10 MB</span>
        </div>
        <form
          className="tms-action-row"
          onSubmit={async e => {
            e.preventDefault();
            if (!file) return notify('Choose a file first', 'danger');
            const ok = await run('doc', async () => {
              const path = await tmsUploadForMe(file);
              await tmsRpc('add_document', { p_trip: trip.id, p_kind: kind, p_path: path });
            }, kind === 'pod' ? 'POD uploaded. ChaseHorse will verify it.' : 'Document attached to the trip.');
            if (ok) {
              setFile(null);
              (e.currentTarget as HTMLFormElement).reset();
            }
          }}
        >
          <select value={kind} onChange={e => setKind(e.target.value)} aria-label="Document type">
            {DOC_KINDS.map(k => <option key={k.value} value={k.value}>{k.label}</option>)}
          </select>
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp,image/heic,application/pdf"
            onChange={e => setFile(e.target.files?.[0] ?? null)}
            aria-label="File"
          />
          <button type="submit" className="tms-btn" disabled={!file || busy === 'doc'}>
            {busy === 'doc' ? 'Uploading…' : 'Upload'}
          </button>
        </form>
      </div>

      {canTransport && open && (
        <div className="tms-card">
          <div className="tms-ch">
            <h2><ReceiptText size={16} aria-hidden /> E-way bill</h2>
            <span>12-digit number and validity</span>
          </div>
          <form
            className="tms-action-row"
            onSubmit={async e => {
              e.preventDefault();
              await run('ewb', () => tmsRpc('set_ewaybill', {
                p_trip: trip.id, p_ewb_no: ewbNo, p_valid_until: new Date(ewbUntil).toISOString(),
              }), 'E-way bill saved.');
            }}
          >
            <input value={ewbNo} onChange={e => setEwbNo(e.target.value)} inputMode="numeric" placeholder="3410 2289 7716" required aria-label="E-way bill number" />
            <input type="datetime-local" value={ewbUntil} onChange={e => setEwbUntil(e.target.value)} required aria-label="Valid until" />
            <button type="submit" className="tms-btn s" disabled={busy === 'ewb'}>{busy === 'ewb' ? 'Saving…' : 'Save'}</button>
          </form>
        </div>
      )}

      {canTransport && ['scheduled', 'in_transit'].includes(trip.status) && (
        <div className="tms-card">
          <div className="tms-ch">
            <h2><MapPinCheck size={16} aria-hidden /> Mark arrived</h2>
            <span>When the driver's phone could not report it</span>
          </div>
          <form
            className="tms-action-row"
            onSubmit={async e => {
              e.preventDefault();
              await run('arrived', () => tmsRpc('mark_arrived', { p_trip: trip.id, p_reason: reason || null }), 'Trip marked arrived. The client has been told.');
            }}
          >
            <input value={reason} onChange={e => setReason(e.target.value)} placeholder="Reason (e.g. driver phone off)" aria-label="Reason" />
            <button type="submit" className="tms-btn ok" disabled={busy === 'arrived'}>{busy === 'arrived' ? 'Saving…' : 'Mark arrived'}</button>
          </form>
        </div>
      )}
    </>
  );
}

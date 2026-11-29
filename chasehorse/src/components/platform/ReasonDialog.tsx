import { useEffect, useState, type ReactNode } from 'react';
import { Dialog } from '@/components/ui/Dialog';
import { Button } from '@/components/ui/Button';

/**
 * Asks for the short written reason that every sensitive change needs (it is stored in the
 * audit log). Common reasons are one tap away; free text is always allowed.
 */
export function ReasonDialog({
  open,
  title,
  intro,
  confirmLabel,
  danger = false,
  minLength = 5,
  optional = false,
  suggestions = [],
  busy = false,
  onCancel,
  onConfirm,
}: {
  open: boolean;
  title: string;
  intro?: ReactNode;
  confirmLabel: string;
  danger?: boolean;
  minLength?: number;
  optional?: boolean;
  suggestions?: string[];
  busy?: boolean;
  onCancel: () => void;
  onConfirm: (reason: string) => void;
}) {
  const [reason, setReason] = useState('');
  useEffect(() => {
    if (open) setReason('');
  }, [open]);
  const trimmed = reason.trim();
  const valid = optional ? trimmed.length === 0 || trimmed.length >= minLength : trimmed.length >= minLength;

  return (
    <Dialog
      open={open}
      onClose={onCancel}
      title={title}
      footer={
        <>
          <Button variant="ghost" onClick={onCancel} disabled={busy}>Cancel</Button>
          <Button variant={danger ? 'danger' : 'primary'} disabled={!valid || busy} onClick={() => onConfirm(trimmed)}>
            {busy ? 'Saving…' : confirmLabel}
          </Button>
        </>
      }
    >
      {intro && <div style={{ marginBottom: '0.75rem' }}>{intro}</div>}
      {suggestions.length > 0 && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem', marginBottom: '0.6rem' }}>
          {suggestions.map((s) => (
            <button key={s} type="button" className="zone-chip" onClick={() => setReason(s)}>{s}</button>
          ))}
        </div>
      )}
      <label className="field" style={{ display: 'block' }}>
        <span className="field__label">Reason{optional ? ' (optional)' : ''} — kept in the audit log</span>
        <textarea
          className="input input--area"
          rows={3}
          value={reason}
          maxLength={300}
          onChange={(e) => setReason(e.target.value)}
          placeholder={optional ? 'Optional note' : `At least ${minLength} characters`}
        />
      </label>
    </Dialog>
  );
}

import { useState } from 'react';
import { ExternalLink } from 'lucide-react';
import { tmsFileUrl } from '@/api/tmsData';

/** Opens a private TMS file through a 5-minute signed link (files are never public). */
export function TmsFileButton({ path, label, compact }: { path: string; label: string; compact?: boolean }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <button
      type="button"
      className="tms-btn s"
      style={{ minHeight: compact ? 28 : 32, fontSize: compact ? 12 : 13 }}
      disabled={busy}
      title={error ?? undefined}
      onClick={async () => {
        setBusy(true);
        setError(null);
        // Open the tab first (pop-up blockers allow it inside the click), then point it at the file.
        const tab = window.open('', '_blank', 'noopener');
        try {
          const url = await tmsFileUrl(path);
          if (tab) tab.location.href = url;
          else window.open(url, '_blank', 'noopener');
        } catch (e) {
          tab?.close();
          setError(e instanceof Error ? e.message : 'Could not open the file');
        } finally {
          setBusy(false);
        }
      }}
    >
      <ExternalLink size={compact ? 12 : 14} aria-hidden /> {busy ? 'Opening…' : error ? 'Try again' : label}
    </button>
  );
}

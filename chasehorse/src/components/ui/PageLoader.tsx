import { RefreshCw } from 'lucide-react';

/** Shown for a moment while a page's code downloads. */
export function PageLoader({ fullScreen = false }: { fullScreen?: boolean }) {
  return (
    <div
      role="status"
      aria-live="polite"
      style={{
        minHeight: fullScreen ? '100vh' : '40vh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 10,
        color: 'var(--text-muted, #5E5B53)',
        fontSize: 14,
      }}
    >
      <RefreshCw size={18} className="animate-spin" style={{ color: '#D9531E' }} aria-hidden />
      <span>Loading…</span>
    </div>
  );
}

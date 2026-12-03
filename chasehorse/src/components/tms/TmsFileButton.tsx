import React, { useEffect, useId, useRef, useState } from 'react';
import { Download, ExternalLink, Eye, FileText, X } from 'lucide-react';
import { tmsFileUrl } from '@/api/tmsData';

function cleanExt(path: string): string {
  const clean = path.split('?')[0].split('#')[0];
  const dot = clean.lastIndexOf('.');
  return dot >= 0 ? clean.slice(dot + 1).toLowerCase() : '';
}

function fileNameFromPath(path: string): string {
  const clean = path.split('?')[0].split('#')[0];
  const parts = clean.split('/').filter(Boolean);
  return parts[parts.length - 1] || 'document';
}

const IMAGE_EXTS = new Set(['png', 'jpg', 'jpeg', 'webp', 'gif', 'bmp', 'avif', 'svg']);

/** Opens a private TMS file through a 5-minute signed link in an in-app preview modal. */
export function TmsFileButton({ path, label, compact, caption }: { path: string; label: string; compact?: boolean; caption?: React.ReactNode }) {
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(false);
  const [signedUrl, setSignedUrl] = useState<string | null>(null);
  const [imgFailed, setImgFailed] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const el = dialogRef.current;
    if (!el) return;
    if (open && !el.open) el.showModal();
    if (!open && el.open) el.close();
  }, [open]);

  const ext = cleanExt(path);
  const isImage = IMAGE_EXTS.has(ext);
  const isPdf = ext === 'pdf';
  const fileName = fileNameFromPath(path);

  async function loadAndOpen() {
    setBusy(true);
    setError(null);
    setImgFailed(false);
    try {
      const url = await tmsFileUrl(path);
      setSignedUrl(url);
      setOpen(true);
    } catch (e) {
      setSignedUrl(null);
      setError(e instanceof Error ? e.message : 'Could not open the file');
      setOpen(true);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <button
        type="button"
        className="tms-btn s"
        style={{ minHeight: compact ? 28 : 32, fontSize: compact ? 12 : 13 }}
        disabled={busy}
        title={error ?? undefined}
        onClick={loadAndOpen}
      >
        <Eye size={compact ? 12 : 14} aria-hidden /> {busy ? 'Loading…' : error ? 'Try again' : label}
      </button>

      <dialog
        ref={dialogRef}
        className="dialog"
        style={{ width: 'min(820px, calc(100vw - 24px))', background: 'var(--surface, #fff)' }}
        aria-labelledby={titleId}
        onClose={() => setOpen(false)}
        onClick={(e) => {
          if (e.target === dialogRef.current) setOpen(false);
        }}
      >
        {open && (
          <div className="dialog__panel">
            <div className="dialog__head">
              <h2 id={titleId} className="dialog__title" style={{ display: 'flex', alignItems: 'center', gap: 8, wordBreak: 'break-all' }}>
                <FileText size={18} aria-hidden />
                <span>{label}</span>
              </h2>
              <button type="button" className="icon-btn" onClick={() => setOpen(false)} aria-label="Close preview">
                <X size={18} aria-hidden />
              </button>
            </div>

            <div className="dialog__body" style={{ display: 'grid', gap: 12 }}>
              {error ? (
                <div
                  role="alert"
                  style={{
                    padding: '12px 14px',
                    borderRadius: 8,
                    background: '#fef2f2',
                    border: '1px solid #fecaca',
                    color: '#991b1b',
                    fontSize: 13,
                  }}
                >
                  Unable to load this document: {error}
                </div>
              ) : signedUrl && isImage && !imgFailed ? (
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'center',
                    alignItems: 'center',
                    background: '#f8fafc',
                    border: '1px solid var(--border, #e2e8f0)',
                    borderRadius: 10,
                    padding: 12,
                    minHeight: 220,
                  }}
                >
                  <img
                    src={signedUrl}
                    alt={label}
                    onError={() => setImgFailed(true)}
                    style={{ maxWidth: '100%', maxHeight: '65vh', objectFit: 'contain', borderRadius: 6 }}
                  />
                </div>
              ) : signedUrl && isPdf ? (
                <iframe
                  src={signedUrl}
                  title={label}
                  style={{
                    width: '100%',
                    height: '68vh',
                    border: '1px solid var(--border, #e2e8f0)',
                    borderRadius: 10,
                    background: '#fff',
                  }}
                />
              ) : signedUrl ? (
                <div
                  style={{
                    padding: '20px 16px',
                    borderRadius: 10,
                    background: '#f8fafc',
                    border: '1px solid var(--border, #e2e8f0)',
                    fontSize: 13,
                    color: '#475569',
                  }}
                >
                  Preview is unavailable in this view for <strong>{fileName}</strong>. Use <strong>Open in new tab</strong> or <strong>Download</strong> below.
                </div>
              ) : null}
              {caption && !error ? <div>{caption}</div> : null}
            </div>

            <div className="dialog__foot">
              {error && (
                <button type="button" className="tms-btn" disabled={busy} onClick={loadAndOpen}>
                  {busy ? 'Retrying…' : 'Retry'}
                </button>
              )}
              {signedUrl && (
                <>
                  <a
                    href={signedUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="tms-btn s"
                    style={{ textDecoration: 'none' }}
                  >
                    <ExternalLink size={14} aria-hidden /> Open in new tab
                  </a>
                  <a
                    href={signedUrl}
                    download={fileName}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="tms-btn"
                    style={{ textDecoration: 'none' }}
                  >
                    <Download size={14} aria-hidden /> Download
                  </a>
                </>
              )}
              <button type="button" className="tms-btn s" onClick={() => setOpen(false)}>
                Close
              </button>
            </div>
          </div>
        )}
      </dialog>
    </>
  );
}

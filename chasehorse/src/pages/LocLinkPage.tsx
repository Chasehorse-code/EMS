import { useEffect, useState } from 'react';
import { isNativeApp, postToApp } from '@/utils/nativeApp';
import { useParams, useSearchParams } from 'react-router-dom';
import { AlertTriangle, CheckCircle2, Download, MapPin, Navigation, Smartphone } from 'lucide-react';
import { supabase } from '@/config/supabase';
import { ChaseHorseLogo } from '@/components/ui/ChaseHorseLogo';
import { APP_PACKAGE, APP_SCHEME, useLocApkUrl } from '@/utils/locApp';
import '@/styles/tms.css';

interface LocAssignment {
  kind: 'trip' | 'field_task';
  status: 'pending' | 'active' | 'completed' | 'cancelled';
  assignee_name: string | null;
  completed_at: string | null;
  details: {
    ref?: string; title?: string; description?: string; address?: string; vehicle_no?: string;
    from_name?: string; to_name?: string; pickup_at?: string; planned_arrival?: string; due_at?: string;
  };
}

const linkBtn = { textDecoration: 'none', gap: 8 } as const;
const fmt = (iso?: string | null) =>
  iso ? new Date(iso).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) : '—';

/**
 * Landing page of a tracking link (trip or field task) (/l/<token>), shared from Shipments on WhatsApp.
 * When the ChaseHorse app is installed and App Links are verified, Android opens the app and this page is never
 * seen. Otherwise it offers "Open in app" (an Android intent that falls back to ?install=1 here when
 * the app is missing) and the APK download, which first copies the link so the freshly installed
 * app can pick it up from the clipboard.
 */
export function LocLinkPage() {
  const { token = '' } = useParams();
  const [params] = useSearchParams();
  const notInstalled = params.get('install') === '1';
  const validToken = /^[0-9a-f-]{36}$/i.test(token);
  const isAndroid = typeof navigator !== 'undefined' && /Android/i.test(navigator.userAgent);
  const [assignment, setAssignment] = useState<LocAssignment | null | undefined>(undefined);
  const [copied, setCopied] = useState(false);
  const APK_URL = useLocApkUrl();

  const link = `${window.location.origin}/l/${token}`;
  const fallback = `${window.location.origin}/l/${token}?install=1`;
  const intentUrl = `intent://l/${token}#Intent;scheme=${APP_SCHEME};package=${APP_PACKAGE};S.browser_fallback_url=${encodeURIComponent(fallback)};end`;

  // Already inside the ChaseHorse app: hand the link straight to Driver mode.
  useEffect(() => {
    if (validToken && isNativeApp()) postToApp({ type: 'open-driver', token: token.toLowerCase() });
  }, [token, validToken]);

  useEffect(() => {
    if (!validToken) { setAssignment(null); return; }
    supabase.rpc('loc_assignment', { p_token: token })
      .then(({ data, error }) => setAssignment(error ? null : ((data as LocAssignment | null) ?? null)))
      .then(undefined, () => setAssignment(null));
  }, [token, validToken]);

  const copyLink = () => {
    navigator.clipboard?.writeText(link).then(() => setCopied(true), () => setCopied(false));
  };

  const d = assignment?.details;
  const open = assignment && (assignment.status === 'pending' || assignment.status === 'active');

  return (
    <div className="drv">
      <header className="drv__top">
        <ChaseHorseLogo size="sm" theme="light" />
        <span className="drv__tag">{assignment?.kind === 'field_task' ? 'Field task' : 'Driver'}</span>
      </header>

      {assignment === undefined ? (
        <p className="drv__muted">Loading your assignment…</p>
      ) : assignment === null ? (
        <section className="drv__card">
          <AlertTriangle size={28} aria-hidden />
          <h1>This link is not valid</h1>
          <p className="drv__muted">Check that you opened the full link, or ask your dispatcher to send it again.</p>
        </section>
      ) : (
        <>
          <section className="drv__card">
            <div className="drv__row">
              <b className="drv__ref">{d?.ref}</b>
              <span className={`drv__status ${open ? 'drv__status--in_transit' : 'drv__status--arrived'}`}>
                {assignment.status === 'pending' ? 'Not started' : assignment.status === 'active' ? 'Tracking' : assignment.status === 'completed' ? 'Completed' : 'Cancelled'}
              </span>
            </div>
            {assignment.kind === 'trip' ? (
              <h1 className="drv__route">
                <span><MapPin size={18} aria-hidden /> {d?.from_name}</span>
                <span><Navigation size={18} aria-hidden /> {d?.to_name}</span>
              </h1>
            ) : (
              <>
                <h1>{d?.title}</h1>
                {d?.address && <p className="drv__muted"><MapPin size={14} aria-hidden /> {d.address}</p>}
              </>
            )}
            <dl className="drv__facts">
              {assignment.assignee_name && <div><dt>Assigned to</dt><dd>{assignment.assignee_name}</dd></div>}
              {d?.vehicle_no && <div><dt>Truck</dt><dd>{d.vehicle_no}</dd></div>}
              {d?.pickup_at && <div><dt>Pick-up</dt><dd>{fmt(d.pickup_at)}</dd></div>}
              {d?.planned_arrival && <div><dt>Arrive by</dt><dd>{fmt(d.planned_arrival)}</dd></div>}
              {d?.due_at && <div><dt>Due</dt><dd>{fmt(d.due_at)}</dd></div>}
            </dl>
          </section>

          {!open ? (
            <section className="drv__card">
              <p className="drv__ok"><CheckCircle2 size={18} aria-hidden /> This assignment is {assignment.status}. Nothing more to do.</p>
            </section>
          ) : isAndroid ? (
            <>
              {!notInstalled && (
                <section className="drv__card">
                  <h2>Already have the ChaseHorse app?</h2>
                  <p className="drv__muted">Open this assignment in the app. Location is shared from the app until you complete the assignment.</p>
                  <a className="drv__btn" style={linkBtn} href={intentUrl}><Smartphone size={18} aria-hidden /> Open in ChaseHorse</a>
                </section>
              )}
              <section className="drv__card">
                <h2>{notInstalled ? 'Install the ChaseHorse app to continue' : 'First time? Install the app'}</h2>
                <p className="drv__muted">You install it once. Every new assignment link then opens the app directly.</p>
                <a className="drv__btn" style={linkBtn} href={APK_URL} download onClick={copyLink}>
                  <Download size={18} aria-hidden /> Download ChaseHorse (Android)
                </a>
                <ol className="drv__muted" style={{ paddingLeft: 20, lineHeight: 1.6, listStyle: 'decimal', marginTop: 14 }}>
                  <li>Tap <b>Download</b>, then open the downloaded file.</li>
                  <li>If Android asks, allow <b>Install unknown apps</b> for your browser, then tap <b>Install</b>.</li>
                  <li>Open ChaseHorse, tap <b>Driver mode</b> on the sign-in screen, then <b>Open this assignment</b>. {copied ? 'Your link is copied, the app will find it.' : 'Or tap this link again.'}</li>
                </ol>
              </section>
            </>
          ) : (
            <section className="drv__card">
              <h2>Open this link on your Android phone</h2>
              <p className="drv__muted">
                Location for this assignment is shared from the ChaseHorse app, which runs on Android. Open this link on
                the phone you will carry during the assignment.
              </p>
              <button type="button" className="drv__btn drv__btn--ghost" onClick={copyLink}>
                {copied ? 'Link copied' : 'Copy link'}
              </button>
            </section>
          )}
        </>
      )}
    </div>
  );
}

export default LocLinkPage;

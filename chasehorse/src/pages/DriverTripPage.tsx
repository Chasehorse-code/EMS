import { useCallback, useEffect, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import { Camera, MapPin, Navigation, Pause, Play, CheckCircle2, AlertTriangle, Smartphone, Download } from 'lucide-react';
import { supabase } from '@/config/supabase';
import { tmsRpc } from '@/api/tmsData';
import { ChaseHorseLogo } from '@/components/ui/ChaseHorseLogo';
import '@/styles/tms.css';

interface DriverTrip {
  id: number;
  ref: string;
  status: 'scheduled' | 'in_transit' | 'arrived';
  vehicle_no: string | null;
  material: string | null;
  from_name: string;
  to_name: string;
  distance_km: number;
  progress_km: number;
  pickup_at: string | null;
  planned_arrival: string | null;
  last_ping_at: string | null;
  pod_uploaded: boolean;
  driver_name: string | null;
}

const SEND_EVERY_MS = 30_000;
const STATUS_TEXT: Record<DriverTrip['status'], string> = {
  scheduled: 'Ready to start',
  in_transit: 'On the way',
  arrived: 'Arrived',
};
const fmt = (iso: string | null) =>
  iso ? new Date(iso).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) : '—';

/**
 * The driver's phone page (no login): opened from the link the transporter shares on WhatsApp.
 * While open it sends the phone's location every 30 s; the trip starts and arrives on its own.
 * The driver can also photograph the signed POD here.
 */
export function DriverTripPage() {
  const { token = '' } = useParams();
  const isAndroid = typeof navigator !== 'undefined' && /Android/i.test(navigator.userAgent);
  const androidApkUrl = import.meta.env.VITE_ANDROID_APK_URL || '/downloads/chasehorse.apk';
  const validToken = /^[0-9a-f-]{36}$/i.test(token);
  const [trip, setTrip] = useState<DriverTrip | null | undefined>(undefined);
  const [sharing, setSharing] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [sent, setSent] = useState(0);
  const [uploading, setUploading] = useState(false);
  const watchId = useRef<number | null>(null);
  const lastSent = useRef(0);
  const wakeLock = useRef<{ release: () => Promise<void> } | null>(null);

  const load = useCallback(async () => {
    if (!validToken) return setTrip(null);
    try {
      setTrip((await tmsRpc<DriverTrip | null>('driver_trip', { p_token: token })) ?? null);
    } catch {
      setTrip(null);
    }
  }, [token, validToken]);

  useEffect(() => {
    load();
  }, [load]);

  const stop = useCallback(() => {
    if (watchId.current != null) navigator.geolocation.clearWatch(watchId.current);
    watchId.current = null;
    wakeLock.current?.release().catch(() => {});
    wakeLock.current = null;
    setSharing(false);
  }, []);

  useEffect(() => stop, [stop]);

  const start = async () => {
    if (!('geolocation' in navigator)) return setMessage('This phone cannot share location.');
    setMessage('Waiting for GPS…');
    // Keep the screen on while sharing, where the phone allows it.
    try {
      wakeLock.current = await (navigator as unknown as { wakeLock?: { request: (t: string) => Promise<{ release: () => Promise<void> }> } })
        .wakeLock?.request('screen') ?? null;
    } catch {
      /* not supported */
    }
    setSharing(true);
    watchId.current = navigator.geolocation.watchPosition(
      async pos => {
        const now = Date.now();
        if (now - lastSent.current < SEND_EVERY_MS) return;
        lastSent.current = now;
        try {
          const res = await tmsRpc<string>('driver_ping', {
            p_token: token,
            p_lat: pos.coords.latitude,
            p_lon: pos.coords.longitude,
            p_speed_kmh: pos.coords.speed != null ? Math.round(pos.coords.speed * 3.6) : null,
            p_acc: Math.round(pos.coords.accuracy),
          });
          setSent(n => n + 1);
          setMessage(
            res === 'started' ? 'Trip started. Safe journey!'
              : res === 'arrived' ? 'You have arrived. Please upload the signed POD.'
              : `Location sent at ${new Date().toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })}`,
          );
          if (res === 'started' || res === 'arrived') load();
        } catch (e) {
          setMessage('Could not send: ' + (e instanceof Error ? e.message : 'network error'));
        }
      },
      err => {
        setMessage(err.code === err.PERMISSION_DENIED ? 'Location permission was denied. Allow location for this site.' : 'GPS not available right now.');
        stop();
      },
      { enableHighAccuracy: true, maximumAge: 15_000, timeout: 30_000 },
    );
  };

  const uploadPod = async (file: File) => {
    if (file.size > 10 * 1048576) return setMessage('The photo is larger than 10 MB.');
    setUploading(true);
    try {
      const clean = (file.name || 'pod.jpg').replace(/[^A-Za-z0-9._-]+/g, '_').slice(-60);
      const path = `drv/${token}/${Date.now()}-${clean}`;
      const { error } = await supabase.storage.from('tms-documents').upload(path, file, { contentType: file.type || 'image/jpeg' });
      if (error) throw new Error(error.message);
      await tmsRpc('driver_add_pod', { p_token: token, p_path: path });
      setMessage('POD uploaded. Thank you!');
      await load();
    } catch (e) {
      setMessage('Upload failed: ' + (e instanceof Error ? e.message : 'try again'));
    } finally {
      setUploading(false);
    }
  };

  const pct = trip ? Math.min(100, Math.round((trip.progress_km / Math.max(trip.distance_km, 1)) * 100)) : 0;

  return (
    <div className="drv">
      <header className="drv__top">
        <ChaseHorseLogo size="sm" theme="light" />
        <span className="drv__tag">Driver</span>
      </header>

      {trip === undefined ? (
        <p className="drv__muted">Loading your trip…</p>
      ) : trip === null ? (
        <section className="drv__card">
          <AlertTriangle size={28} aria-hidden />
          <h1>No active trip on this link</h1>
          <p className="drv__muted">The trip may be finished, or the link is wrong. Ask your transporter for a new link.</p>
        </section>
      ) : (
        <>
          {isAndroid && (
            <section className="drv__card">
              <h2>Use the Chasehorse driver app</h2>
              <p className="drv__muted">Open this trip in the app for background location sharing, or install it first.</p>
              <a className="drv__btn" href={`chasehorse://driver/${encodeURIComponent(token)}`}>
                <Smartphone size={18} aria-hidden /> Open in app
              </a>
              <a className="drv__btn drv__btn--ghost" href={androidApkUrl} download>
                <Download size={18} aria-hidden /> Download Android app
              </a>
            </section>
          )}
          <section className="drv__card">
            <div className="drv__row">
              <b className="drv__ref">{trip.ref}</b>
              <span className={`drv__status drv__status--${trip.status}`}>{STATUS_TEXT[trip.status]}</span>
            </div>
            <h1 className="drv__route">
              <span><MapPin size={18} aria-hidden /> {trip.from_name}</span>
              <span><Navigation size={18} aria-hidden /> {trip.to_name}</span>
            </h1>
            <div className="drv__bar" aria-label={`${pct}% of the route`}><span style={{ width: `${pct}%` }} /></div>
            <dl className="drv__facts">
              <div><dt>Truck</dt><dd>{trip.vehicle_no || '—'}</dd></div>
              <div><dt>Distance</dt><dd>{Math.round(trip.progress_km)} / {Math.round(trip.distance_km)} km</dd></div>
              <div><dt>Pick-up</dt><dd>{fmt(trip.pickup_at)}</dd></div>
              <div><dt>Arrive by</dt><dd>{fmt(trip.planned_arrival)}</dd></div>
            </dl>
          </section>

          {trip.status !== 'arrived' && (
            <section className="drv__card">
              <h2>Share live location</h2>
              <p className="drv__muted">Keep this page open while driving. Your location is shared only for this trip.</p>
              {sharing ? (
                <button type="button" className="drv__btn drv__btn--stop" onClick={stop}>
                  <Pause size={18} aria-hidden /> Stop sharing
                </button>
              ) : (
                <button type="button" className="drv__btn" onClick={start}>
                  <Play size={18} aria-hidden /> Start sharing location
                </button>
              )}
              {sharing && <p className="drv__muted">{sent} update{sent === 1 ? '' : 's'} sent</p>}
            </section>
          )}

          <section className="drv__card">
            <h2>Proof of delivery</h2>
            {trip.pod_uploaded ? (
              <p className="drv__ok"><CheckCircle2 size={18} aria-hidden /> POD received</p>
            ) : (
              <p className="drv__muted">At delivery, photograph the signed POD / LR copy.</p>
            )}
            <label className={`drv__btn drv__btn--ghost ${uploading ? 'is-busy' : ''}`}>
              <Camera size={18} aria-hidden /> {uploading ? 'Uploading…' : trip.pod_uploaded ? 'Add another photo' : 'Take POD photo'}
              <input
                type="file"
                accept="image/*,application/pdf"
                capture="environment"
                hidden
                disabled={uploading}
                onChange={e => {
                  const f = e.target.files?.[0];
                  if (f) uploadPod(f);
                  e.target.value = '';
                }}
              />
            </label>
          </section>

          {message && <p className="drv__msg" role="status">{message}</p>}
        </>
      )}
    </div>
  );
}

export default DriverTripPage;

import { useEffect, useState } from 'react';
import { Download, MapPin, Truck } from 'lucide-react';
import { PageHeader, Card, CardHeader } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { EmptyState, Skeleton } from '@/components/ui/States';
import { useAuth } from '@/context/AuthContext';
import { driverApi, type DriverMe, type DriverTrip } from '@/api/platformApi';
import { useLocApkUrl } from '@/utils/locApp';

const when = (iso: string | null) =>
  iso ? new Date(iso).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }) : '—';

/** Driver portal: the driver's own trips, their transporter link and the driver app. Nothing else. */
export function DriverDashboardPage() {
  const { profile } = useAuth();
  const apkUrl = useLocApkUrl();
  const [me, setMe] = useState<DriverMe | null>(null);
  const [trips, setTrips] = useState<DriverTrip[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    driverApi.me().then((m) => { if (alive) setMe(m); }).catch(() => { if (alive) setMe({ driver: null, vendorName: null, pendingRequest: null }); });
    driverApi.trips()
      .then((t) => { if (alive) setTrips(t); })
      .catch((e: unknown) => {
        if (!alive) return;
        setTrips([]);
        setError(e instanceof Error ? e.message : 'Could not load your trips.');
      });
    return () => { alive = false; };
  }, []);

  const current = (trips ?? []).filter((t) => t.current);
  const past = (trips ?? []).filter((t) => !t.current);

  return (
    <>
      <PageHeader
        title={`Hello, ${profile?.displayName || 'Driver'}`}
        description="Your trips and the Chasehorse driver app"
      />

      <Card>
        <CardHeader title="Transporter" subtitle="The transport partner whose trucks you drive" />
        {me === null ? (
          <Skeleton lines={2} />
        ) : me.driver ? (
          <p><Badge tone="success">Linked</Badge> {me.vendorName || 'Your transporter'}</p>
        ) : me.pendingRequest ? (
          <p><Badge tone="warning">Waiting</Badge> Link request sent to {me.pendingRequest.vendorName || 'your transporter'}; they will approve it.</p>
        ) : (
          <p><Badge tone="neutral">Not linked yet</Badge> Your transporter adds you as a driver. Open the driver app and sign in with this account to link your phone.</p>
        )}
      </Card>

      <Card>
        <CardHeader
          title="Driver app"
          subtitle="Share your truck's location on trips and hand over trips from your phone"
          actions={
            <a className="btn btn--primary btn--md" href={apkUrl} rel="noopener">
              <Download size={16} aria-hidden /> Download app (Android)
            </a>
          }
        />
      </Card>

      <Card>
        <CardHeader title="Current trips" />
        {trips === null ? (
          <Skeleton lines={3} />
        ) : current.length === 0 ? (
          <EmptyState title="No trip right now" description={error ?? 'When a trip is assigned to you it shows here and in the driver app.'} />
        ) : (
          <TripList trips={current} />
        )}
      </Card>

      {past.length > 0 && (
        <Card>
          <CardHeader title="Last 7 days" />
          <TripList trips={past} />
        </Card>
      )}
    </>
  );
}

function TripList({ trips }: { trips: DriverTrip[] }) {
  return (
    <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: 12 }}>
      {trips.map((t) => (
        <li key={t.id} style={{ border: '1px solid var(--border, #e5e7eb)', borderRadius: 10, padding: 12 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
            <strong><Truck size={14} aria-hidden /> {t.ref} {t.vehicleNo ? `· ${t.vehicleNo}` : ''}</strong>
            <Badge tone={t.current ? 'info' : 'neutral'}>{t.status}</Badge>
          </div>
          <p style={{ margin: '6px 0 0' }}>
            <MapPin size={14} aria-hidden /> {t.fromCity || t.fromName || '—'} → {t.toCity || t.toName || '—'}
            {t.material ? ` · ${t.material}` : ''}
          </p>
          <p style={{ margin: '4px 0 0', opacity: 0.75, fontSize: 13 }}>
            Pickup {when(t.pickupAt)} · Planned arrival {when(t.plannedArrival)}
          </p>
        </li>
      ))}
    </ul>
  );
}

export default DriverDashboardPage;

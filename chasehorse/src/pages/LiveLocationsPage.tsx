import { useEffect, useMemo, useState } from 'react';
import { Radio, MapPin, Battery, RefreshCw, Search, Map as MapIcon, List } from 'lucide-react';
import { IndiaOrangeNetworkMap } from '@/components/tracking/IndiaOrangeNetworkMap';
import { platformApi, timeAgo, freshnessLabel, freshnessTone, type Freshness, type LiveResponse, type ModuleName } from '@/api/platformApi';
import { PageHeader, Card, StatCard } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { EmptyState, ErrorState, Skeleton, Notice } from '@/components/ui/States';

const REFRESH_MS = 60_000;

/**
 * Field workers who are available and truck drivers on trips, with how fresh each position is.
 * A position older than the "live" window is never shown as live. Managers see their zones.
 */
export function LiveLocationsPage() {
  const [data, setData] = useState<LiveResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [module, setModule] = useState<ModuleName | ''>('');
  const [filter, setFilter] = useState<Freshness | 'ALL'>('ALL');
  const [query, setQuery] = useState('');
  const [showMap, setShowMap] = useState(true);

  const load = async () => {
    try {
      setError(null);
      setData(await platformApi.live(undefined, module || undefined));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load locations');
    }
  };
  useEffect(() => {
    load();
    const t = window.setInterval(load, REFRESH_MS);
    return () => window.clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [module]);

  const counts = useMemo(() => {
    const c: Record<Freshness, number> = { FRESH: 0, STALE: 0, OFFLINE: 0, UNKNOWN: 0 };
    data?.positions.forEach((p) => { c[p.freshness]++; });
    return c;
  }, [data]);

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (data?.positions ?? []).filter((p) =>
      (filter === 'ALL' || p.freshness === filter)
      && (!q || [p.name, p.displayId, p.stateCode, p.tripId ? `TRP-${p.tripId}` : ''].some((v) => v?.toLowerCase().includes(q))));
  }, [data, filter, query]);

  return (
    <>
      <PageHeader
        title="Live Locations"
        description="Who is sharing location right now: field workers who are available and drivers on active trips."
        actions={<Button variant="ghost" icon={<RefreshCw size={16} />} onClick={load}>Refresh</Button>}
      />
      <div className="grid grid--stats grid--stats-4" style={{ marginBottom: '1.25rem' }}>
        <StatCard label="Live" value={counts.FRESH} icon={Radio} tone="success" hint={data ? `Updated in the last ${data.freshMinutes} min` : undefined} />
        <StatCard label="Stale" value={counts.STALE} tone={counts.STALE ? 'warning' : 'neutral'} hint={data ? `${data.freshMinutes}–${data.offlineMinutes} min old` : undefined} />
        <StatCard label="Offline" value={counts.OFFLINE} tone={counts.OFFLINE ? 'danger' : 'neutral'} hint="Stopped sharing or no signal" />
        <StatCard label="Waiting" value={counts.UNKNOWN} hint="Started, no location yet" />
      </div>

      <Card>
        <div className="toolbar" style={{ marginBottom: '1rem', gap: '1rem', flexWrap: 'wrap' }}>
          <div className="segmented" role="group" aria-label="Filter by status">
            {(['ALL', 'FRESH', 'STALE', 'OFFLINE', 'UNKNOWN'] as const).map((k) => (
              <button key={k} type="button" className={`segmented__btn ${filter === k ? 'segmented__btn--on' : ''}`} onClick={() => setFilter(k)}>
                {k === 'ALL' ? 'All' : freshnessLabel[k]}
              </button>
            ))}
          </div>
          <div className="segmented" role="group" aria-label="Filter by module">
            {([['', 'Everyone'], ['EMS', 'Field workers'], ['TMS', 'Drivers']] as const).map(([k, label]) => (
              <button key={k || 'all'} type="button" className={`segmented__btn ${module === k ? 'segmented__btn--on' : ''}`} onClick={() => setModule(k)}>
                {label}
              </button>
            ))}
          </div>
          <div className="search" style={{ flex: 1, maxWidth: 320 }}>
            <Search size={16} aria-hidden />
            <input type="search" className="input input--search" placeholder="Name, ID, zone or trip…" value={query} onChange={(e) => setQuery(e.target.value)} />
          </div>
          <button
            type="button"
            className="segmented__btn"
            style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontWeight: 700 }}
            onClick={() => setShowMap(!showMap)}
          >
            {showMap ? <List size={14} /> : <MapIcon size={14} />}
            {showMap ? 'Hide Map' : 'Show Map'}
          </button>
        </div>

        {showMap && (
          <div style={{ marginBottom: '1.25rem', height: 480, borderRadius: 12, overflow: 'hidden' }}>
            <IndiaOrangeNetworkMap height={480} showCorridors={true} />
          </div>
        )}

        {!data && !error ? <Skeleton lines={6} /> : error ? <ErrorState message={error} onRetry={load} /> : rows.length === 0 ? (
          <EmptyState title="Nobody is sharing location" description="Field workers appear when they tap “Go available” in the app; drivers when they start a trip." />
        ) : (
          <div className="table-wrap">
            <table className="table" aria-label="Live locations">
              <thead>
                <tr>
                  <th scope="col">Person</th>
                  <th scope="col">Doing</th>
                  <th scope="col">Status</th>
                  <th scope="col">Last position</th>
                  <th scope="col">Phone</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((p) => (
                  <tr key={p.userId} className={p.freshness === 'OFFLINE' && p.sessionOpen ? 'row--alert' : undefined}>
                    <td>
                      <p className="cell-title">{p.name || '—'} {p.displayId && <span className="muted">· {p.displayId}</span>}</p>
                      <p className="cell-sub">{p.roles.includes('DRIVER') ? 'Truck driver' : 'Field worker'}{p.stateCode ? ` · ${p.stateCode}` : ''}</p>
                    </td>
                    <td>
                      {p.tripId ? <span className="zone-chip">TRP-{p.tripId}</span> : p.sessionOpen ? 'Available for tasks' : <span className="muted">Not sharing</span>}
                      {p.sessionStartedAt && p.sessionOpen && <p className="cell-sub">since {new Date(p.sessionStartedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</p>}
                    </td>
                    <td><Badge tone={freshnessTone[p.freshness]}>{freshnessLabel[p.freshness]}</Badge></td>
                    <td>
                      {p.lat != null && p.lon != null ? (
                        <>
                          <a href={`https://www.google.com/maps?q=${p.lat},${p.lon}`} target="_blank" rel="noopener noreferrer" className="inline-metric">
                            <MapPin size={14} aria-hidden /> {p.lat.toFixed(4)}, {p.lon.toFixed(4)}
                          </a>
                          <p className="cell-sub">{p.freshness === 'FRESH' ? '' : 'Last known · '}{timeAgo(p.recordedAt)}{p.accuracyM != null ? ` · ±${Math.round(p.accuracyM)} m` : ''}</p>
                        </>
                      ) : <span className="muted">No location yet</span>}
                    </td>
                    <td>{p.batteryPct != null ? <span className="inline-metric"><Battery size={14} aria-hidden /> {p.batteryPct}%</span> : <span className="muted">—</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
      <div style={{ marginTop: '1rem' }}>
        <Notice title="Privacy">
          Location is shared only while someone is available for tasks or driving a trip, and the app shows a notification
          the whole time. It refreshes here every minute.
        </Notice>
      </div>
    </>
  );
}

export default LiveLocationsPage;

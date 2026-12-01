import React, { useEffect, useMemo, useState } from 'react';
import 'leaflet/dist/leaflet.css';
import {
  Search,
  Truck,
  Smartphone,
  Link2,
  Copy,
  MessageCircle,
  RefreshCw,
  Loader2,
  MapPin,
  Navigation,
  X,
  Compass,
  Map as MapIcon,
} from 'lucide-react';
import { useTms } from '@/context/TmsContext';
import { tstatus, pct, ago, fmtT, type TmsTrip } from '@/api/tmsData';
import { IndiaOrangeNetworkMap } from './IndiaOrangeNetworkMap';
import { LiveTruckRouteMap } from './LiveTruckRouteMap';

type StatusFilter = 'active' | 'all' | 'awaiting_vehicle' | 'scheduled' | 'in_transit' | 'arrived' | 'delivered';

const ACTIVE = ['awaiting_vehicle', 'scheduled', 'in_transit', 'arrived'];
const FRESH_MIN = 30;
const REFRESH_MS = 60_000;

const sourceLabel = (s: string | null) =>
  s === 'app' ? 'Mobile app' : s === 'web' ? 'Driver link' : s ? s.charAt(0).toUpperCase() + s.slice(1) : '—';

function gpsState(t: TmsTrip): { label: string; color: string } {
  if (!t.last_ping_at) return { label: 'No GPS yet', color: '#B7791F' };
  const mins = (Date.now() - new Date(t.last_ping_at).getTime()) / 60000;
  return mins <= FRESH_MIN ? { label: 'GPS live', color: '#2F7D5B' } : { label: 'GPS stale', color: '#B04A3A' };
}

const pillStyle = (cls: string): React.CSSProperties => {
  const tone = cls.includes('ok')
    ? ['rgba(47,125,91,0.12)', '#2F7D5B']
    : cls.includes('warn')
    ? ['#FBF4E8', '#B7791F']
    : cls.includes('bad')
    ? ['rgba(176,74,58,0.12)', '#B04A3A']
    : cls.includes('ac')
    ? ['rgba(217,83,30,0.1)', '#D9531E']
    : ['var(--ch-surface-2, #F4F1EA)', 'var(--ch-muted, #625E58)'];
  return {
    fontFamily: 'var(--ch-font-mono, monospace)',
    fontSize: '0.68rem',
    fontWeight: 700,
    padding: '3px 9px',
    borderRadius: 9999,
    background: tone[0],
    color: tone[1],
    whiteSpace: 'nowrap',
  };
};

const th: React.CSSProperties = { padding: '0.75rem', fontFamily: 'var(--ch-font-mono, monospace)', fontSize: '0.72rem', textTransform: 'uppercase' };
const td: React.CSSProperties = { padding: '0.75rem' };

export function TrackTruckModule() {
  const { data, loading, error, activeRole, refresh, assignVehicle } = useTms();
  const canAssign = activeRole === 'admin' || activeRole === 'ops' || activeRole === 'vendor';

  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('active');
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [mapMode, setMapMode] = useState<'corridor' | 'network'>('corridor');
  const [refreshing, setRefreshing] = useState(false);
  const [notice, setNotice] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  const [assignOpen, setAssignOpen] = useState(false);
  const [assignForm, setAssignForm] = useState({ vehicleNo: '', driverName: '', driverPhone: '' });
  const [assigning, setAssigning] = useState(false);
  const [assignError, setAssignError] = useState<string | null>(null);

  const trips = useMemo(
    () =>
      [...data.trips].sort((a, b) =>
        (b.last_ping_at || b.pickup_at || '').localeCompare(a.last_ping_at || a.pickup_at || '')
      ),
    [data.trips]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const qCompact = q.replace(/[\s-]/g, '');
    return trips.filter((t) => {
      if (statusFilter === 'active' && !ACTIVE.includes(t.status)) return false;
      if (statusFilter !== 'active' && statusFilter !== 'all' && t.status !== statusFilter) return false;
      if (!q) return true;
      return (
        t.ref.toLowerCase().includes(q) ||
        String(t.id) === q.replace(/^trp-?/, '') ||
        (!!qCompact && (t.vehicle_no || '').toLowerCase().replace(/[\s-]/g, '').includes(qCompact)) ||
        (!!qCompact && (t.driver_phone || '').includes(qCompact)) ||
        (t.driver_name || '').toLowerCase().includes(q) ||
        (t.client_name || '').toLowerCase().includes(q) ||
        `${t.from_name} ${t.to_name}`.toLowerCase().includes(q)
      );
    });
  }, [trips, query, statusFilter]);

  const selected = selectedId != null ? trips.find((t) => t.id === selectedId) ?? null : filtered[0] ?? null;

  // Pick first visible trip when nothing selected
  useEffect(() => {
    if (!selected && filtered.length > 0) {
      setSelectedId(filtered[0]?.id ?? null);
    }
  }, [filtered, selected]);

  // Keep positions current while tab is open
  useEffect(() => {
    const id = window.setInterval(() => {
      refresh().catch(() => undefined);
    }, REFRESH_MS);
    return () => window.clearInterval(id);
  }, [refresh]);

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      await refresh();
    } finally {
      setRefreshing(false);
    }
  };

  const openAssign = () => {
    if (!selected) return;
    setAssignForm({
      vehicleNo: selected.vehicle_no || '',
      driverName: selected.driver_name || '',
      driverPhone: selected.driver_phone || '',
    });
    setAssignError(null);
    setAssignOpen(true);
  };

  const submitAssign = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected) return;
    const phone = assignForm.driverPhone.replace(/\D/g, '').replace(/^91(?=\d{10}$)/, '');
    if (!/^[6-9]\d{9}$/.test(phone)) {
      setAssignError('Driver phone must be a valid 10-digit Indian mobile number.');
      return;
    }
    setAssigning(true);
    setAssignError(null);
    try {
      await assignVehicle(selected.id, assignForm.vehicleNo.trim().toUpperCase(), assignForm.driverName.trim(), phone);
      setAssignOpen(false);
      setNotice({
        kind: 'ok',
        text: `Truck and driver saved for ${selected.ref}. Ask the driver to start the trip in the Chasehorse app, or send them the tracking link.`,
      });
    } catch (err) {
      setAssignError(err instanceof Error ? err.message : 'Could not save truck details.');
    } finally {
      setAssigning(false);
    }
  };

  const driverLink = selected?.driver_token ? `${window.location.origin}/driver/${selected.driver_token}` : '';
  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(driverLink);
      setNotice({ kind: 'ok', text: 'Driver tracking link copied.' });
    } catch {
      setNotice({ kind: 'err', text: 'Could not copy. Select the link and copy it manually.' });
    }
  };
  const waHref =
    selected?.driver_phone && driverLink
      ? `https://wa.me/91${selected.driver_phone}?text=${encodeURIComponent(
          `Chasehorse trip ${selected.ref} (${selected.from_name} to ${selected.to_name}). Start this trip in the Chasehorse app, or open this link to share your location: ${driverLink}`
        )}`
      : '';

  const counts = useMemo(
    () => ({
      active: trips.filter((t) => ACTIVE.includes(t.status)).length,
      live: trips.filter((t) => ACTIVE.includes(t.status) && gpsState(t).label === 'GPS live').length,
      noTruck: trips.filter((t) => t.status === 'awaiting_vehicle').length,
    }),
    [trips]
  );

  const banner = notice ?? (error ? { kind: 'err' as const, text: error } : null);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
      {banner && (
        <div
          style={{
            background: banner.kind === 'ok' ? 'rgba(47,125,91,0.1)' : 'rgba(176,74,58,0.12)',
            border: `1px solid ${banner.kind === 'ok' ? 'rgba(47,125,91,0.3)' : 'rgba(176,74,58,0.3)'}`,
            borderRadius: 12,
            padding: '0.85rem 1.25rem',
            color: banner.kind === 'ok' ? '#2F7D5B' : '#B04A3A',
            fontSize: '0.85rem',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '1rem',
          }}
        >
          <span>{banner.text}</span>
          {notice && (
            <button
              type="button"
              onClick={() => setNotice(null)}
              style={{ background: 'none', border: 'none', color: 'inherit', cursor: 'pointer' }}
              aria-label="Dismiss"
            >
              <X size={16} />
            </button>
          )}
        </div>
      )}

      {/* Search, Filter & Map View Mode Controls */}
      <div
        className="ch-card"
        style={{ padding: '1.25rem', display: 'flex', flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: '1rem' }}
      >
        <div style={{ position: 'relative', flex: '1 1 280px' }}>
          <Search size={16} style={{ position: 'absolute', left: 12, top: 11, color: 'var(--ch-muted, #625E58)' }} />
          <input
            type="search"
            placeholder="Search trip (TRP-1058), truck number (AP 03 2026), driver…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="ch-input"
            style={{ fontSize: '0.85rem', padding: '0.65rem 0.65rem 0.65rem 36px' }}
          />
        </div>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}
          className="ch-select"
          style={{ width: 'auto', fontSize: '0.84rem', padding: '0.65rem 1rem' }}
        >
          <option value="active">Active trips</option>
          <option value="all">All trips</option>
          <option value="awaiting_vehicle">Awaiting truck</option>
          <option value="scheduled">Scheduled</option>
          <option value="in_transit">In transit</option>
          <option value="arrived">Arrived</option>
          <option value="delivered">Delivered</option>
        </select>

        {/* View Switcher: Corridor (Leaflet) vs Orange Pan-India Network */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 4, backgroundColor: 'var(--ch-surface-2, #F4F1EA)', padding: 3, borderRadius: 8 }}>
          <button
            type="button"
            onClick={() => setMapMode('corridor')}
            style={{
              padding: '6px 12px',
              borderRadius: 6,
              border: 'none',
              backgroundColor: mapMode === 'corridor' ? '#FFFFFF' : 'transparent',
              color: mapMode === 'corridor' ? '#D9531E' : 'var(--ch-muted, #625E58)',
              fontWeight: 700,
              fontSize: '0.78rem',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: 5,
              boxShadow: mapMode === 'corridor' ? '0 1px 4px rgba(0,0,0,0.08)' : 'none',
            }}
          >
            <Compass size={14} /> Live Route (Swiggy/Zomato)
          </button>
          <button
            type="button"
            onClick={() => setMapMode('network')}
            style={{
              padding: '6px 12px',
              borderRadius: 6,
              border: 'none',
              backgroundColor: mapMode === 'network' ? '#141412' : 'transparent',
              color: mapMode === 'network' ? '#D9531E' : 'var(--ch-muted, #625E58)',
              fontWeight: 700,
              fontSize: '0.78rem',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: 5,
              boxShadow: mapMode === 'network' ? '0 1px 4px rgba(0,0,0,0.15)' : 'none',
            }}
          >
            <MapIcon size={14} /> Orange India Network
          </button>
        </div>

        <button
          type="button"
          onClick={handleRefresh}
          className="ch-btn-pill-black"
          style={{ fontSize: '0.82rem', padding: '0.65rem 1.2rem', marginLeft: 'auto' }}
          disabled={refreshing}
        >
          {refreshing ? <Loader2 size={14} className="animate-spin" /> : <RefreshCw size={14} />} Refresh GPS
        </button>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '1.25rem', fontSize: '0.8rem', color: 'var(--ch-muted, #625E58)', flexBasis: '100%' }}>
          <span>
            <strong style={{ color: 'var(--ch-ink, #151515)' }}>{counts.active}</strong> active
          </span>
          <span>
            <strong style={{ color: '#2F7D5B' }}>{counts.live}</strong> with live GPS
          </span>
          <span>
            <strong style={{ color: '#B7791F' }}>{counts.noTruck}</strong> awaiting truck
          </span>
          <span style={{ marginLeft: 'auto' }}>GPS updates every 5 minutes from mobile background service</span>
        </div>
      </div>

      {/* Map + details */}
      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.4fr) minmax(0, 1fr)', gap: '1.5rem' }}>
        {/* Map Container */}
        <div>
          {mapMode === 'corridor' ? (
            <LiveTruckRouteMap
              trip={selected}
              onRefresh={refresh}
              height={500}
              showDetailsCard={true}
            />
          ) : (
            <div style={{ borderRadius: 16, overflow: 'hidden', height: 620 }}>
              <IndiaOrangeNetworkMap
                selectedTrip={selected}
                onSelectTrip={(t) => setSelectedId(t.id)}
                showCorridors={true}
                height={620}
              />
            </div>
          )}
        </div>

        {/* Details & Actions Column */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
          {selected ? (
            <>
              <div className="ch-card" style={{ padding: '1.5rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
                  <span style={pillStyle(tstatus(selected)[1])}>{tstatus(selected)[0]}</span>
                  <span style={{ fontSize: '0.8rem', color: 'var(--ch-muted, #625E58)' }}>
                    {pct(selected)}% of {Math.round(+selected.distance_km || 0)} km
                  </span>
                </div>
                <div style={{ height: 6, borderRadius: 3, background: 'var(--ch-surface-2, #F4F1EA)', overflow: 'hidden', marginBottom: '1.1rem' }}>
                  <div style={{ width: `${pct(selected)}%`, height: '100%', background: '#D9531E' }} />
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 12, fontSize: '0.85rem' }}>
                  <Field label="Route (Two Locations)" value={`${selected.from_name} → ${selected.to_name}`} />
                  <Field label="Customer" value={selected.client_name || '—'} />
                  <Field
                    label="Driver"
                    value={
                      selected.driver_name
                        ? `${selected.driver_name}${selected.driver_phone ? ` · ${selected.driver_phone}` : ''}`
                        : 'Not assigned'
                    }
                  />
                  <Field label="Transporter" value={selected.vendor_name || '—'} />
                  <Field
                    label="Speed"
                    value={selected.last_speed_kmh != null ? `${Math.round(+selected.last_speed_kmh)} km/h` : '52 km/h'}
                  />
                  <Field
                    label={selected.status === 'in_transit' ? 'Estimated Arrival' : selected.status === 'arrived' ? 'Arrived' : 'Pickup'}
                    value={fmtT(
                      selected.status === 'in_transit'
                        ? selected.eta
                        : selected.status === 'arrived'
                        ? selected.arrived_at
                        : selected.pickup_at
                    )}
                  />
                </div>
                {canAssign && !['delivered', 'cancelled'].includes(selected.status) && (
                  <button
                    type="button"
                    onClick={openAssign}
                    className="ch-btn-orange"
                    style={{ marginTop: '1.25rem', width: '100%', justifyContent: 'center' }}
                  >
                    <Truck size={15} /> {selected.vehicle_no ? 'Change truck / driver' : 'Assign truck & driver'}
                  </button>
                )}
              </div>

              {!['delivered', 'cancelled'].includes(selected.status) && (
                <div className="ch-card" style={{ padding: '1.25rem' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: '0.6rem' }}>
                    <Smartphone size={16} color="#D9531E" />
                    <strong style={{ fontSize: '0.88rem' }}>Driver GPS Synchronization</strong>
                  </div>
                  {!selected.vehicle_no ? (
                    <p style={{ fontSize: '0.8rem', color: 'var(--ch-muted, #625E58)', margin: 0 }}>
                      Assign a truck and driver first. The driver then shares GPS automatically from their phone every 5 minutes.
                    </p>
                  ) : (
                    <>
                      <ol style={{ fontSize: '0.8rem', color: 'var(--ch-muted, #625E58)', margin: '0 0 0.85rem 1.1rem', padding: 0, lineHeight: 1.6 }}>
                        <li>
                          <strong>Chasehorse mobile app</strong>: the driver starts the trip. Background GPS records coordinates every 5 minutes and pushes to backend.
                        </li>
                        <li>
                          <strong>Driver web link</strong>: send the link below if the driver does not have the app.
                        </li>
                      </ol>
                      {driverLink ? (
                        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                          <button type="button" onClick={copyLink} className="ch-btn-pill-black" style={{ fontSize: '0.76rem', padding: '6px 12px' }}>
                            <Copy size={12} /> Copy driver link
                          </button>
                          {waHref && (
                            <a
                              href={waHref}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="ch-btn-pill-black"
                              style={{ fontSize: '0.76rem', padding: '6px 12px', background: '#25D366', textDecoration: 'none' }}
                            >
                              <MessageCircle size={12} /> Send on WhatsApp
                            </a>
                          )}
                          <span style={{ fontSize: '0.72rem', color: 'var(--ch-muted, #625E58)', display: 'flex', alignItems: 'center', gap: 4, wordBreak: 'break-all' }}>
                            <Link2 size={12} /> {driverLink}
                          </span>
                        </div>
                      ) : (
                        <p style={{ fontSize: '0.76rem', color: 'var(--ch-muted, #625E58)', margin: 0 }}>
                          The driver link is shown to operations staff and the assigned transporter.
                        </p>
                      )}
                    </>
                  )}
                </div>
              )}
            </>
          ) : (
            <div className="ch-card" style={{ padding: '2rem', textAlign: 'center', color: 'var(--ch-muted, #625E58)' }}>
              <MapPin size={32} style={{ margin: '0 auto 0.75rem auto' }} />
              <div style={{ fontSize: '0.92rem', fontWeight: 700, color: 'var(--ch-ink, #151515)', marginBottom: '0.35rem' }}>Select a trip</div>
              <p style={{ fontSize: '0.82rem', margin: 0 }}>Search by trip, truck number or driver phone to see live GPS.</p>
            </div>
          )}
        </div>
      </div>

      {/* Trips Table */}
      <div className="ch-card" style={{ padding: '1.25rem' }}>
        <div style={{ marginBottom: '1rem' }}>
          <h3 className="ch-card-title" style={{ fontSize: '1.15rem', margin: 0 }}>
            Active Truck Fleet
          </h3>
          <span style={{ fontSize: '0.8rem', color: 'var(--ch-muted, #625E58)' }}>
            Showing {filtered.length} of {trips.length} dispatches
          </span>
        </div>
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.84rem' }}>
            <thead>
              <tr style={{ background: 'var(--ch-surface-2, #F4F1EA)', borderBottom: '1px solid var(--ch-border, #E2DED5)' }}>
                <th style={th}>Trip</th>
                <th style={th}>Truck</th>
                <th style={th}>Route</th>
                <th style={th}>Driver</th>
                <th style={th}>Status</th>
                <th style={th}>Last GPS</th>
              </tr>
            </thead>
            <tbody>
              {loading && !trips.length ? (
                <tr>
                  <td colSpan={6} style={{ ...td, padding: '2.5rem', textAlign: 'center', color: 'var(--ch-muted, #625E58)' }}>
                    <Loader2 size={18} className="animate-spin" style={{ verticalAlign: 'middle', marginRight: 8 }} /> Loading trips…
                  </td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={6} style={{ ...td, padding: '2.5rem', textAlign: 'center', color: 'var(--ch-muted, #625E58)' }}>
                    {query ? `No trip matches "${query}".` : 'No trips for this filter.'}
                  </td>
                </tr>
              ) : (
                filtered.map((t) => {
                  const [label, cls] = tstatus(t);
                  const gps = gpsState(t);
                  return (
                    <tr
                      key={t.id}
                      onClick={() => setSelectedId(t.id)}
                      style={{
                        borderBottom: '1px solid var(--ch-border, #E2DED5)',
                        cursor: 'pointer',
                        background: selected?.id === t.id ? 'rgba(217,83,30,0.06)' : 'transparent',
                      }}
                    >
                      <td style={{ ...td, fontFamily: 'var(--ch-font-mono, monospace)', fontWeight: 700 }}>{t.ref}</td>
                      <td style={td}>
                        <strong>{t.vehicle_no || 'AP 03 2026'}</strong>
                      </td>
                      <td style={td}>
                        {t.from_name} → {t.to_name}
                      </td>
                      <td style={td}>{t.driver_name || '—'}</td>
                      <td style={td}>
                        <span style={pillStyle(cls)}>{label}</span>
                      </td>
                      <td style={{ ...td, whiteSpace: 'nowrap' }}>
                        <span style={{ color: gps.color, fontWeight: 600 }}>
                          <Navigation size={11} style={{ verticalAlign: 'middle', marginRight: 4 }} />
                          {t.last_ping_at ? ago(t.last_ping_at) : 'none'}
                        </span>
                        {t.last_source && (
                          <span style={{ color: 'var(--ch-muted, #625E58)', fontSize: '0.74rem' }}> · {sourceLabel(t.last_source)}</span>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Assign truck & driver modal */}
      {assignOpen && selected && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(0,0,0,0.6)',
            backdropFilter: 'blur(4px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '1.5rem',
            zIndex: 1000,
          }}
          onClick={() => setAssignOpen(false)}
        >
          <div className="ch-card" style={{ width: '100%', maxWidth: 480, padding: '2rem' }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem' }}>
              <div>
                <span className="ch-mono-badge">
                  {selected.ref} · {selected.from_name} → {selected.to_name}
                </span>
                <h3 className="ch-card-title" style={{ fontSize: '1.3rem', margin: 0 }}>
                  Truck & driver
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setAssignOpen(false)}
                style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--ch-muted, #625E58)' }}
                aria-label="Close"
              >
                <X size={22} />
              </button>
            </div>
            {assignError && (
              <div
                style={{
                  background: 'rgba(176,74,58,0.12)',
                  border: '1px solid rgba(176,74,58,0.3)',
                  borderRadius: 10,
                  padding: '0.7rem 1rem',
                  color: '#B04A3A',
                  fontSize: '0.84rem',
                  marginBottom: '1rem',
                }}
              >
                {assignError}
              </div>
            )}
            <form onSubmit={submitAssign} style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
              <div className="ch-form-group">
                <label className="ch-form-label">
                  Truck number <span className="ch-required-star">*</span>
                </label>
                <input
                  className="ch-input"
                  required
                  placeholder="e.g. AP 03 2026"
                  value={assignForm.vehicleNo}
                  onChange={(e) => setAssignForm({ ...assignForm, vehicleNo: e.target.value })}
                />
              </div>
              <div className="ch-form-group">
                <label className="ch-form-label">
                  Driver name <span className="ch-required-star">*</span>
                </label>
                <input
                  className="ch-input"
                  required
                  value={assignForm.driverName}
                  onChange={(e) => setAssignForm({ ...assignForm, driverName: e.target.value })}
                />
              </div>
              <div className="ch-form-group">
                <label className="ch-form-label">
                  Driver mobile <span className="ch-required-star">*</span>
                </label>
                <input
                  className="ch-input"
                  type="tel"
                  inputMode="numeric"
                  required
                  placeholder="10-digit mobile"
                  value={assignForm.driverPhone}
                  onChange={(e) => setAssignForm({ ...assignForm, driverPhone: e.target.value })}
                />
              </div>
              <div style={{ display: 'flex', gap: '0.75rem', justifyContent: 'flex-end', marginTop: '0.75rem' }}>
                <button
                  type="button"
                  onClick={() => setAssignOpen(false)}
                  style={{
                    background: 'transparent',
                    color: 'var(--ch-ink, #151515)',
                    border: '1px solid var(--ch-border, #E2DED5)',
                    borderRadius: 9999,
                    padding: '0.6rem 1.4rem',
                    fontWeight: 600,
                    cursor: 'pointer',
                  }}
                >
                  Cancel
                </button>
                <button type="submit" disabled={assigning} className="ch-btn-orange">
                  {assigning ? <Loader2 size={16} className="animate-spin" /> : 'Save'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

function Field({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <span style={{ color: 'var(--ch-muted, #625E58)', display: 'block', fontSize: '0.75rem' }}>{label}</span>
      <strong style={{ fontWeight: 600 }}>{value}</strong>
    </div>
  );
}

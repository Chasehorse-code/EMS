import React, { useState, useEffect } from 'react';
import { TmsFileButton } from '@/components/tms/TmsFileButton';
import { TmsPhotoStamp } from '@/components/tms/TmsPhotoStamp';
import { TmsTripActions } from '@/components/tms/TmsTripActions';
import { useToast } from '@/context/ToastContext';
import { useTms } from '@/context/TmsContext';
import { supabase } from '@/config/supabase';
import { useLocApkUrl } from '@/utils/locApp';
import { inr, fmtT, tstatus, pct, ago, fetchTmsLocations, TmsLocation } from '@/api/tmsData';
import { LiveTruckRouteMap } from '@/components/tracking/LiveTruckRouteMap';
import { IndiaOrangeNetworkMap } from '@/components/tracking/IndiaOrangeNetworkMap';
import { tenMin, nearestCity } from '@/utils/tmsMap';
import { FileCheck, ArrowLeft, Compass, Map as MapIcon } from 'lucide-react';

interface LocLink {
  token: string;
  status: 'pending' | 'active' | 'completed' | 'cancelled';
  tracking_state: 'not_started' | 'tracking' | 'tracking_lost' | 'completed' | 'cancelled';
  last_ping_at: string | null;
}

const LOC_STATE: Record<LocLink['tracking_state'], [string, string]> = {
  not_started: ['Not started', 'var(--tms-mute)'],
  tracking: ['Tracking', '#2F7D5B'],
  tracking_lost: ['Tracking lost', '#B42318'],
  completed: ['Completed', '#2F7D5B'],
  cancelled: ['Cancelled', 'var(--tms-mute)'],
};

interface TmsTripsProps {
  selectedTripId?: number | null;
  onSelectTrip?: (tripId: number | null) => void;
}

export const TmsTrips: React.FC<TmsTripsProps> = ({
  selectedTripId: initialSelectedId,
  onSelectTrip,
}) => {
  const { data, assignVehicle, verifyPod, postUpdate, activeRole, refresh } = useTms();
  const { notify } = useToast();
  const isStaff = activeRole === 'admin' || activeRole === 'ops';
  const canTransport = isStaff || activeRole === 'vendor';
  const [busy, setBusy] = useState<string | null>(null);
  // Every action reports the server's answer instead of failing silently.
  const act = async (key: string, fn: () => Promise<unknown>, done: string) => {
    setBusy(key);
    try {
      await fn();
      notify(done, 'success');
      return true;
    } catch (e) {
      notify(e instanceof Error ? e.message : 'Action failed', 'danger');
      return false;
    } finally {
      setBusy(null);
    }
  };
  const [selectedId, setSelectedId] = useState<number | null>(initialSelectedId || null);
  const [locations, setLocations] = useState<Record<number, TmsLocation[]>>({});
  const [filterQuery, setFilterQuery] = useState('');
  const [shipmentMapMode, setShipmentMapMode] = useState<'corridor' | 'network'>('corridor');

  useEffect(() => {
    if (initialSelectedId) {
      setSelectedId(initialSelectedId);
    }
  }, [initialSelectedId]);

  // Load locations trail for selected trip
  useEffect(() => {
    if (selectedId && !locations[selectedId]) {
      fetchTmsLocations(selectedId).then(locs => {
        setLocations(prev => ({ ...prev, [selectedId]: locs }));
      });
    }
  }, [selectedId]);

  const selectedTrip = selectedId ? data.trips.find(t => t.id === selectedId) : null;

  // chasehorse-loc tracking link for the selected trip (created on first view), refreshed every
  // minute so the tracking status chip stays current.
  const [locLink, setLocLink] = useState<LocLink | null>(null);
  const LOC_APK_URL = useLocApkUrl();
  const locTripId = selectedTrip && canTransport && ['scheduled', 'in_transit', 'arrived'].includes(selectedTrip.status)
    ? selectedTrip.id : null;
  const locDriver = selectedTrip?.driver_phone ?? '';
  useEffect(() => {
    setLocLink(null);
    if (!locTripId) return;
    let alive = true;
    const load = () => supabase.rpc('loc_link_for_trip', { p_trip: locTripId }).then(({ data: link, error }) => {
      if (alive && !error && link) setLocLink(link as LocLink);
    });
    void load();
    const timer = setInterval(() => { void load(); }, 60_000);
    return () => { alive = false; clearInterval(timer); };
  }, [locTripId, locDriver]);

  // Filtered trips list
  const filteredTrips = data.trips.filter(t => {
    const q = filterQuery.toLowerCase();
    return (
      t.ref.toLowerCase().includes(q) ||
      t.from_name.toLowerCase().includes(q) ||
      t.to_name.toLowerCase().includes(q) ||
      (t.vehicle_no && t.vehicle_no.toLowerCase().includes(q)) ||
      (t.client_name && t.client_name.toLowerCase().includes(q))
    );
  });

  const handleOpenTrip = (id: number) => {
    setSelectedId(id);
    if (onSelectTrip) onSelectTrip(id);
  };

  const handleBackToList = () => {
    setSelectedId(null);
    if (onSelectTrip) onSelectTrip(null);
  };

  // If a trip is selected, show full trip detail console
  if (selectedTrip) {
    const [statusLabel, statusCls] = tstatus(selectedTrip);
    const docs = data.docs.filter(d => d.trip_id === selectedTrip.id);
    const podDoc = docs.find(d => d.kind === 'pod');
    const events = data.events.filter(e => e.trip_id === selectedTrip.id);
    const ewb = data.ewb.find(e => e.trip_id === selectedTrip.id);
    const tripLocs = locations[selectedTrip.id] || [];
    const tenMinLocs = tenMin(tripLocs).reverse();

    // The chasehorse-loc link replaces the old browser link; the old one stays as a fallback.
    const driverWebLink = locLink
      ? `${window.location.origin}/l/${locLink.token}`
      : selectedTrip.driver_token ? `${window.location.origin}/driver/${selectedTrip.driver_token}` : '';
    const apkLink = new URL(LOC_APK_URL, window.location.origin).toString();
    const waText = encodeURIComponent(
      `Chasehorse trip ${selectedTrip.ref} (${selectedTrip.from_name} to ${selectedTrip.to_name}).\n` +
      `Open this link to start the trip and share location: ${driverWebLink}\n` +
      `To verify, enter the last 4 digits of your mobile number.\n` +
      `First time? Install the ChaseHorse app (Android) and tap Driver mode: ${apkLink}`
    );
    const [locLabel, locColor] = locLink ? LOC_STATE[locLink.tracking_state] : ['', ''];

    return (
      <div>
        <div style={{ marginBottom: 12 }}>
          <button className="tms-btn s" onClick={handleBackToList} style={{ minHeight: 32, fontSize: 13 }}>
            <ArrowLeft size={14} /> Back to Shipments List
          </button>
        </div>

        <div className="tms-head">
          <div>
            <h1>
              {selectedTrip.ref} · {selectedTrip.from_name} → {selectedTrip.to_name}
            </h1>
            <p>
              {selectedTrip.trip_type === 'material' ? 'Raw Material' : 'Freight'} · Client: {selectedTrip.client_name} · Vendor: {selectedTrip.vendor_name}
            </p>
          </div>
          <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
            <span className={`tms-pill ${statusCls}`}>{statusLabel}</span>
          </div>
        </div>

        <div className="tms-kpis">
          <div className="tms-kpi">
            <span>Progress</span>
            <b>{pct(selectedTrip)}%</b>
            <small>
              {Math.round(selectedTrip.progress_km)} / {Math.round(selectedTrip.distance_km)} km
            </small>
          </div>
          <div className="tms-kpi">
            <span>{selectedTrip.status === 'in_transit' ? 'Estimated Arrival' : 'Planned Arrival'}</span>
            <b>{selectedTrip.status === 'in_transit' ? fmtT(selectedTrip.eta) : fmtT(selectedTrip.planned_arrival)}</b>
            <small>Promised {fmtT(selectedTrip.planned_arrival)}</small>
          </div>
          <div className="tms-kpi">
            <span>Last GPS Position</span>
            <b>{selectedTrip.last_ping_at ? ago(selectedTrip.last_ping_at) : 'Waiting'}</b>
            <small>{selectedTrip.last_source ? `via ${selectedTrip.last_source}` : 'no ping yet'}</small>
          </div>
          <div className="tms-kpi">
            <span>Billed Freight / Cost</span>
            <b>{inr(selectedTrip.freight_amount)}</b>
            <small>Transporter: {inr(selectedTrip.vendor_amount)}</small>
          </div>
        </div>

        <div className="tms-grid2">
          {/* Left Column: Focused Corridor Map & Management Actions */}
          <div>
            <div style={{ marginBottom: 14 }}>
              {/* Mode Switcher: Live Delivery Corridor (Swiggy/Zomato) vs Pan-India Orange Map */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                <div style={{ display: 'inline-flex', gap: 4, backgroundColor: 'var(--ch-surface-2, #F4F1EA)', padding: 3, borderRadius: 8 }}>
                  <button
                    type="button"
                    onClick={() => setShipmentMapMode('corridor')}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 5,
                      padding: '5px 12px',
                      borderRadius: 6,
                      border: 'none',
                      backgroundColor: shipmentMapMode === 'corridor' ? '#FFFFFF' : 'transparent',
                      color: shipmentMapMode === 'corridor' ? '#D9531E' : 'var(--ch-muted, #625E58)',
                      fontWeight: 700,
                      fontSize: '0.78rem',
                      cursor: 'pointer',
                      boxShadow: shipmentMapMode === 'corridor' ? '0 1px 3px rgba(0,0,0,0.1)' : 'none',
                    }}
                  >
                    <Compass size={13} /> Live Corridor (2 Locations)
                  </button>
                  <button
                    type="button"
                    onClick={() => setShipmentMapMode('network')}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 5,
                      padding: '5px 12px',
                      borderRadius: 6,
                      border: 'none',
                      backgroundColor: shipmentMapMode === 'network' ? '#141412' : 'transparent',
                      color: shipmentMapMode === 'network' ? '#D9531E' : 'var(--ch-muted, #625E58)',
                      fontWeight: 700,
                      fontSize: '0.78rem',
                      cursor: 'pointer',
                      boxShadow: shipmentMapMode === 'network' ? '0 1px 3px rgba(0,0,0,0.15)' : 'none',
                    }}
                  >
                    <MapIcon size={13} /> Orange India Network
                  </button>
                </div>

                <span style={{ fontSize: '0.74rem', color: 'var(--ch-muted, #625E58)', fontFamily: 'var(--ch-font-mono, monospace)' }}>
                  GPS syncs every 5 mins
                </span>
              </div>

              {shipmentMapMode === 'corridor' ? (
                <LiveTruckRouteMap
                  trip={selectedTrip}
                  onRefresh={refresh}
                  height={380}
                  showDetailsCard={true}
                />
              ) : (
                <div style={{ height: 440, borderRadius: 16, overflow: 'hidden' }}>
                  <IndiaOrangeNetworkMap
                    selectedTrip={selectedTrip}
                    showCorridors={true}
                    height={440}
                  />
                </div>
              )}
            </div>

            {/* Assign Truck & Driver */}
            {canTransport && ['awaiting_vehicle', 'scheduled', 'in_transit'].includes(selectedTrip.status) && (
              <div className="tms-card">
                <div className="tms-ch">
                  <h2>{selectedTrip.vehicle_no ? 'Change Truck / Driver' : 'Assign Truck & Driver'}</h2>
                </div>
                {selectedTrip.vehicle_no && (
                  <p style={{ fontSize: 13, color: 'var(--tms-mute)', margin: '0 0 10px' }}>
                    Changing the driver's mobile number stops the old driver's link. Send the new link to the new driver; they
                    verify with the last 4 digits of their mobile number before tracking starts.
                  </p>
                )}
                <form
                  onSubmit={async e => {
                    e.preventDefault();
                    const form = e.currentTarget;
                    const v = (form.elements.namedItem('v') as HTMLInputElement).value;
                    const n = (form.elements.namedItem('n') as HTMLInputElement).value;
                    const p = (form.elements.namedItem('p') as HTMLInputElement).value;
                    await act('assign', () => assignVehicle(selectedTrip.id, v, n, p),
                      'Truck and driver saved. Share the tracking link with the driver.');
                  }}
                  style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 12 }}
                >
                  <div>
                    <label style={{ fontSize: 12, fontWeight: 500, color: 'var(--tms-mute)' }}>Vehicle Reg No</label>
                    <input
                      name="v"
                      required
                      placeholder="e.g. AP 16 TX 4410"
                      defaultValue={selectedTrip.vehicle_no || ''}
                      style={{ padding: '6px 10px', fontSize: 13 }}
                    />
                  </div>
                  <div>
                    <label style={{ fontSize: 12, fontWeight: 500, color: 'var(--tms-mute)' }}>Driver Name</label>
                    <input
                      name="n"
                      required
                      placeholder="Driver name"
                      defaultValue={selectedTrip.driver_name || ''}
                      style={{ padding: '6px 10px', fontSize: 13 }}
                    />
                  </div>
                  <div>
                    <label style={{ fontSize: 12, fontWeight: 500, color: 'var(--tms-mute)' }}>Driver Mobile</label>
                    <input
                      name="p"
                      required
                      placeholder="10-digit mobile"
                      defaultValue={selectedTrip.driver_phone || ''}
                      style={{ padding: '6px 10px', fontSize: 13 }}
                    />
                  </div>
                  <div style={{ alignSelf: 'end' }}>
                    <button type="submit" className="tms-btn" style={{ width: '100%' }} disabled={busy === 'assign'}>
                      {busy === 'assign' ? 'Saving…' : 'Save Truck Details'}
                    </button>
                  </div>
                </form>
              </div>
            )}

            {/* Driver GPS link setup */}
            {canTransport && driverWebLink && !['delivered', 'cancelled'].includes(selectedTrip.status) && (
              <div className="tms-card">
                <div className="tms-ch">
                  <h2>Driver GPS Sharing Setup</h2>
                  {locLink ? (
                    <span style={{ color: locColor, fontWeight: 700 }}>
                      {locLabel}
                      {locLink.last_ping_at ? ` · last location ${ago(locLink.last_ping_at)}` : ''}
                    </span>
                  ) : (
                    <span>Mobile link for {selectedTrip.driver_name || 'driver'}</span>
                  )}
                </div>
                <p style={{ fontSize: 13, color: 'var(--tms-mute)', margin: '0 0 10px' }}>
                  Send the link to {selectedTrip.driver_name || 'the driver'}. It opens Driver mode in the ChaseHorse app (installed once),
                  which shares location every 5–10 minutes until the driver completes the trip with a POD photo.
                </p>
                <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                  <button
                    className="tms-btn s"
                    onClick={() => {
                      navigator.clipboard.writeText(driverWebLink).then(
                        () => notify('Driver tracking link copied', 'success'),
                        () => notify('Copy failed. Select and copy the link manually.', 'danger'),
                      );
                    }}
                  >
                    Copy Driver Link
                  </button>
                  <a
                    className="tms-btn ok"
                    href={`https://wa.me/91${selectedTrip.driver_phone}?text=${waText}`}
                    target="_blank"
                    rel="noreferrer"
                    style={{ textDecoration: 'none' }}
                  >
                    Share via WhatsApp
                  </a>
                  <a className="tms-btn s" href={LOC_APK_URL} download style={{ textDecoration: 'none' }}>
                    Download App (APK)
                  </a>
                </div>
              </div>
            )}

            {/* Close Trip & POD Verification */}
            {isStaff && selectedTrip.status === 'arrived' && (
              <div className="tms-card">
                <div className="tms-ch">
                  <h2>Verify Proof of Delivery (POD) & Close</h2>
                </div>
                {podDoc ? (
                  <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
                    <TmsFileButton path={podDoc.storage_path} label="View POD" caption={<TmsPhotoStamp doc={podDoc} />} />
                    <button
                      className="tms-btn ok"
                      onClick={async () => {
                        if (!window.confirm('Verify the POD and mark this trip delivered? The client invoice and vendor payable will be raised.')) return;
                        await act('pod', () => verifyPod(selectedTrip.id), 'Delivered. Client invoice and vendor payable raised.');
                      }}
                    >
                      <FileCheck size={16} /> Verify POD & Complete Trip
                    </button>
                  </div>
                ) : (
                  <p style={{ margin: 0, fontSize: 13, color: 'var(--tms-mute)' }}>
                    Awaiting POD upload before trip can be finalized.
                  </p>
                )}
              </div>
            )}

            <TmsTripActions trip={selectedTrip} role={activeRole} onChanged={refresh} />

            {/* Documents Card */}
            <div className="tms-card">
              <div className="tms-ch">
                <h2>Shipment Documents ({docs.length})</h2>
              </div>
              {docs.length ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {docs.map(doc => (
                    <div
                      key={`doc-${doc.id}`}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        padding: '8px 10px',
                        border: '1px solid var(--tms-line2)',
                        borderRadius: 6,
                      }}
                    >
                      <div>
                        <strong>{doc.kind.toUpperCase()}</strong>
                        {doc.verified && <span className="tms-pill tms-p-ok" style={{ marginLeft: 8 }}>Verified</span>}
                        <div style={{ fontSize: 12, color: 'var(--tms-mute)' }}>
                          {doc.storage_path.split('/').pop()} · {fmtT(doc.created_at)}
                        </div>
                        <TmsPhotoStamp doc={doc} compact />
                      </div>
                      <TmsFileButton path={doc.storage_path} label="View File" compact caption={<TmsPhotoStamp doc={doc} />} />
                    </div>
                  ))}
                </div>
              ) : (
                <div className="tms-empty">No documents uploaded yet.</div>
              )}
            </div>

            {/* 10-Minute GPS Breadcrumbs History */}
            <div className="tms-card">
              <div className="tms-ch">
                <h2>10-Minute Location History</h2>
                <span>{tenMinLocs.length} recorded waypoints</span>
              </div>
              {tenMinLocs.length ? (
                <div className="tms-scroll" style={{ maxHeight: 280 }}>
                  <table className="tms-table">
                    <thead>
                      <tr>
                        <th>Time</th>
                        <th>Coordinates / Landmark</th>
                        <th style={{ textAlign: 'right' }}>Speed</th>
                      </tr>
                    </thead>
                    <tbody>
                      {tenMinLocs.map((loc, i) => {
                        const near = nearestCity(loc.lat, loc.lon);
                        return (
                          <tr key={`loc-${i}`}>
                            <td>{fmtT(loc.recorded_at)}</td>
                            <td>
                              {near ? `${near.km} km from ${near.name}` : `${loc.lat.toFixed(3)}, ${loc.lon.toFixed(3)}`}
                            </td>
                            <td style={{ textAlign: 'right' }}>
                              {loc.speed_kmh != null ? `${Math.round(loc.speed_kmh)} km/h` : '—'}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="tms-empty">No GPS location pings recorded for this shipment yet.</div>
              )}
            </div>
          </div>

          {/* Right Column: Key Details & Activity Stream */}
          <div>
            <div className="tms-card">
              <div className="tms-ch">
                <h2>Consignment & Party Details</h2>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '120px 1fr', gap: '8px 12px', fontSize: 13.5 }}>
                <span style={{ color: 'var(--tms-mute)' }}>Client</span>
                <strong>{selectedTrip.client_name}</strong>
                <span style={{ color: 'var(--tms-mute)' }}>Vendor</span>
                <strong>{selectedTrip.vendor_name}</strong>
                <span style={{ color: 'var(--tms-mute)' }}>Assigned Truck</span>
                <strong>{selectedTrip.vehicle_no || 'Unassigned'}</strong>
                <span style={{ color: 'var(--tms-mute)' }}>Driver</span>
                <span>
                  {selectedTrip.driver_name
                    ? `${selectedTrip.driver_name} (${selectedTrip.driver_phone})`
                    : 'Pending'}
                </span>
                <span style={{ color: 'var(--tms-mute)' }}>Cargo</span>
                <span>
                  {selectedTrip.material}
                  {selectedTrip.weight_t ? `, ${selectedTrip.weight_t} tonnes` : ''}
                </span>
                <span style={{ color: 'var(--tms-mute)' }}>E-Way Bill</span>
                <span>{ewb ? `${ewb.ewb_no} (valid till ${fmtT(ewb.valid_until)})` : 'None registered'}</span>
                <span style={{ color: 'var(--tms-mute)' }}>Pickup Date</span>
                <span>{fmtT(selectedTrip.pickup_at)}</span>
              </div>
            </div>

            {/* Post Status Update */}
            {canTransport && (<div className="tms-card">
              <div className="tms-ch">
                <h2>Broadcast Status Update</h2>
              </div>
              <form
                onSubmit={async e => {
                  e.preventDefault();
                  const input = e.currentTarget.elements.namedItem('updateText') as HTMLInputElement;
                  if (!input.value.trim()) return;
                  const ok = await act('update', () => postUpdate(selectedTrip.id, input.value.trim()), 'Update posted. The client has been told.');
                  if (ok) input.value = '';
                }}
                style={{ display: 'flex', gap: 8 }}
              >
                <input
                  name="updateText"
                  placeholder="e.g. Loading started at gate 4..."
                  style={{ flex: 1, padding: '7px 10px', fontSize: 13 }}
                  required
                />
                <button type="submit" className="tms-btn s" style={{ minHeight: 34 }}>
                  Post
                </button>
              </form>
            </div>)}

            {/* Timeline Events */}
            <div className="tms-card">
              <div className="tms-ch">
                <h2>Shipment Timeline</h2>
              </div>
              {events.length ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  {events.map((ev, i) => (
                    <div
                      key={`ev-${i}`}
                      style={{
                        display: 'flex',
                        gap: 12,
                        paddingBottom: 8,
                        borderBottom: '1px solid var(--tms-line2)',
                        fontSize: 13,
                      }}
                    >
                      <div style={{ color: 'var(--tms-mute)', fontSize: 11.5, whiteSpace: 'nowrap' }}>
                        {fmtT(ev.created_at)}
                      </div>
                      <div>{ev.text}</div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="tms-empty">No status updates logged yet.</div>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Otherwise, render full table of shipments
  return (
    <div>
      <div className="tms-head">
        <div>
          <h1>Shipments</h1>
          <p>Active and delivered shipments across national corridors.</p>
        </div>
        <div>
          <input
            type="search"
            placeholder="Search ref, lane, truck, client..."
            value={filterQuery}
            onChange={e => setFilterQuery(e.target.value)}
            style={{ minHeight: 36, fontSize: 13, padding: '6px 12px', width: 280 }}
          />
        </div>
      </div>

      <div className="tms-card">
        {filteredTrips.length ? (
          <div className="tms-scroll">
            <table className="tms-table">
              <thead>
                <tr>
                  <th>Trip Ref</th>
                  <th>Lane</th>
                  <th>Client / Vendor</th>
                  <th>Status</th>
                  <th>Progress</th>
                  <th style={{ textAlign: 'right' }}>ETA</th>
                </tr>
              </thead>
              <tbody>
                {filteredTrips.map(t => {
                  const [statusLabel, statusCls] = tstatus(t);
                  return (
                    <tr key={`trow-${t.id}`} className="click" onClick={() => handleOpenTrip(t.id)}>
                      <td>
                        <strong>{t.ref}</strong>
                        <div style={{ fontSize: 12, color: 'var(--tms-mute)' }}>
                          {t.trip_type === 'material' ? 'Raw Material' : 'Freight'}
                        </div>
                      </td>
                      <td>
                        {t.from_name} → {t.to_name}
                        <div style={{ fontSize: 12, color: 'var(--tms-mute)' }}>
                          {t.vehicle_no || 'Truck pending'}
                        </div>
                      </td>
                      <td>
                        {t.client_name}
                        <div style={{ fontSize: 12, color: 'var(--tms-mute)' }}>{t.vendor_name}</div>
                      </td>
                      <td>
                        <span className={`tms-pill ${statusCls}`}>{statusLabel}</span>
                      </td>
                      <td style={{ minWidth: 100 }}>
                        <div
                          className={`tms-bar ${
                            statusCls.includes('ok')
                              ? 'ok'
                              : statusCls.includes('warn')
                              ? 'warn'
                              : ''
                          }`}
                        >
                          <i style={{ width: `${pct(t)}%` }} />
                        </div>
                        <div style={{ fontSize: 11, color: 'var(--tms-mute)', marginTop: 2 }}>
                          {pct(t)}% of {Math.round(t.distance_km)} km
                        </div>
                      </td>
                      <td style={{ textAlign: 'right' }}>
                        {t.status === 'in_transit' ? (
                          fmtT(t.eta)
                        ) : ['arrived', 'delivered'].includes(t.status) ? (
                          <span style={{ color: 'var(--tms-ok)', fontWeight: 600 }}>Reached</span>
                        ) : (
                          fmtT(t.planned_arrival)
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="tms-empty">No matching shipments found.</div>
        )}
      </div>
    </div>
  );
};

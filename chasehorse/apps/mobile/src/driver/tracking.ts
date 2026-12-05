import * as Location from 'expo-location';
import * as TaskManager from 'expo-task-manager';
import * as SecureStore from 'expo-secure-store';
import * as Battery from 'expo-battery';
import { completeAssignment, gpsEvent, pingBatch, startAssignment, uploadProof, type Assignment, type PhotoStamp, type PingPoint } from './api';
import * as queue from './queue';
import { SAMPLE_MS, shouldKeep, type Fix } from './policy';
import { BRAND } from '../config';

/*
 * Background location for one open assignment.
 *
 * - Android foreground service with a permanent notification, so the system does not kill it and
 *   it survives the app being swiped away (killServiceOnDestroy: false).
 * - GPS is read every 2 minutes; policy.shouldKeep keeps one point per 5 min while moving, one per
 *   10 min when standing still, and any 1 km jump. Kept points go to the offline queue first, then
 *   are sent in one batch; anything unsent is retried on the next point or when the app opens.
 * - There is no stop function for the user: tracking ends only through completeAndStop(), or when
 *   the server says the assignment is no longer active (completed/cancelled by dispatch).
 */

export const TASK = 'chasehorse-tracking';
const ACTIVE_TOKEN = 'loc.activeToken';
const LAST_KEPT = 'loc.lastKept';

export class UserFacingError extends Error {}

async function batteryPct(): Promise<number | null> {
  try {
    const level = await Battery.getBatteryLevelAsync();
    return level >= 0 ? Math.round(level * 100) : null;
  } catch { return null; }
}

async function readLastKept(): Promise<Fix | null> {
  try { const raw = await SecureStore.getItemAsync(LAST_KEPT); return raw ? (JSON.parse(raw) as Fix) : null; } catch { return null; }
}

function toPoint(loc: Location.LocationObject, battery: number | null): PingPoint {
  return {
    lat: loc.coords.latitude,
    lon: loc.coords.longitude,
    acc: loc.coords.accuracy != null ? Math.round(loc.coords.accuracy) : null,
    speed_kmh: loc.coords.speed != null && loc.coords.speed >= 0 ? Math.round(loc.coords.speed * 3.6) : null,
    battery,
    t: Math.round(loc.timestamp),
  };
}

// ---------------------------------------------------------------- background task
if (!TaskManager.isTaskDefined(TASK)) {
  TaskManager.defineTask(TASK, async ({ data, error }) => {
    const token = await SecureStore.getItemAsync(ACTIVE_TOKEN);
    if (!token) return;
    if (error) { await reportGps(token); return; }
    const locations = ((data as { locations?: Location.LocationObject[] } | undefined)?.locations ?? [])
      .slice().sort((a, b) => a.timestamp - b.timestamp);
    let last = await readLastKept();
    const kept: PingPoint[] = [];
    const battery = await batteryPct();
    for (const loc of locations) {
      const fix = { lat: loc.coords.latitude, lon: loc.coords.longitude, t: loc.timestamp };
      if (shouldKeep(last, fix)) { kept.push(toPoint(loc, battery)); last = fix; }
    }
    if (kept.length === 0) return;
    await queue.enqueue(token, kept);
    await SecureStore.setItemAsync(LAST_KEPT, JSON.stringify(last));
    await flush(token);
  });
}

// ---------------------------------------------------------------- sending
let flushing: Promise<boolean> | null = null;

/** Sends queued points. True when the queue is empty afterwards. Never throws. */
export function flush(token: string): Promise<boolean> {
  if (!flushing) {
    flushing = (async () => {
      try {
        for (let round = 0; round < 20; round++) {
          const batch = await queue.peek(token, 500);
          if (batch.length === 0) return true;
          const result = await pingBatch(token, batch.map(({ seq: _seq, ...p }) => p));
          await queue.acknowledge(token, batch[batch.length - 1].seq);
          if (result.status !== 'active') {
            // Closed or cancelled by dispatch, or the link was revoked: stop tracking on this phone.
            await stopLocal(token);
            return true;
          }
        }
        return false;
      } catch {
        return false; // offline or server busy: the points stay queued
      } finally {
        flushing = null;
      }
    })();
  }
  return flushing;
}

let lastGpsReport: string | null = null;

/** Tells dispatch when location is switched off or permission removed, and when it is back. */
export async function reportGps(token: string): Promise<'ok' | 'gps_off' | 'permission_revoked'> {
  let state: 'ok' | 'gps_off' | 'permission_revoked' = 'ok';
  try {
    const perm = await Location.getBackgroundPermissionsAsync();
    if (perm.status !== 'granted') state = 'permission_revoked';
    else if (!(await Location.hasServicesEnabledAsync())) state = 'gps_off';
  } catch { state = 'gps_off'; }
  if (state !== lastGpsReport) {
    try {
      await gpsEvent(token, state === 'ok' ? 'gps_on' : state);
      lastGpsReport = state;
    } catch { /* retried on the next check */ }
  }
  return state;
}

// ---------------------------------------------------------------- permissions and GPS
/** Asks for everything tracking needs. Throws a message the person can act on. */
export async function ensureLocationReady(): Promise<void> {
  const fg = await Location.requestForegroundPermissionsAsync();
  if (fg.status !== 'granted') throw new UserFacingError('Allow location access for ChaseHorse to start the assignment.');
  if (!(await Location.hasServicesEnabledAsync())) {
    try { await Location.enableNetworkProviderAsync(); } catch { /* person declined */ }
    if (!(await Location.hasServicesEnabledAsync())) throw new UserFacingError('Turn on location (GPS) on your phone to start.');
  }
  const bg = await Location.requestBackgroundPermissionsAsync();
  if (bg.status !== 'granted') {
    throw new UserFacingError('Choose "Allow all the time" for location, so tracking continues when the screen is off.');
  }
}

async function currentFix(): Promise<{ lat: number; lon: number; acc: number | null }> {
  let loc: Location.LocationObject | null = null;
  try {
    loc = await Promise.race([
      Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High }),
      new Promise<null>((resolve) => setTimeout(() => resolve(null), 20_000)),
    ]);
  } catch { loc = null; }
  if (!loc) loc = await Location.getLastKnownPositionAsync({ maxAge: 5 * 60_000, requiredAccuracy: 200 });
  if (!loc) throw new UserFacingError('Could not get your location. Go outdoors or near a window and try again.');
  return { lat: loc.coords.latitude, lon: loc.coords.longitude, acc: loc.coords.accuracy != null ? Math.round(loc.coords.accuracy) : null };
}

async function startUpdates(): Promise<void> {
  if (await Location.hasStartedLocationUpdatesAsync(TASK).catch(() => false)) return;
  await Location.startLocationUpdatesAsync(TASK, {
    accuracy: Location.Accuracy.High,
    timeInterval: SAMPLE_MS,
    distanceInterval: 0,
    deferredUpdatesInterval: SAMPLE_MS,
    pausesUpdatesAutomatically: false,
    showsBackgroundLocationIndicator: true,
    activityType: Location.ActivityType.AutomotiveNavigation,
    foregroundService: {
      notificationTitle: 'ChaseHorse: location sharing on',
      notificationBody: 'Sharing your location for the open trip or task. It stops when the trip or task is completed.',
      notificationColor: BRAND,
      killServiceOnDestroy: false,
    },
  });
}

// ---------------------------------------------------------------- public API for the screens
export async function activeToken(): Promise<string | null> {
  return SecureStore.getItemAsync(ACTIVE_TOKEN);
}

export async function isTrackingRunning(): Promise<boolean> {
  return Location.hasStartedLocationUpdatesAsync(TASK).catch(() => false);
}

/** Start button: permissions, GPS on, first fix, server start, then the background service. */
export async function startTracking(token: string): Promise<Assignment> {
  const current = await activeToken();
  if (current && current !== token) throw new UserFacingError('Another assignment is still open on this phone. Complete it first.');
  await ensureLocationReady();
  const fix = await currentFix();
  const assignment = await startAssignment(token, fix, await batteryPct());
  await SecureStore.setItemAsync(ACTIVE_TOKEN, token);
  await SecureStore.setItemAsync(LAST_KEPT, JSON.stringify({ lat: fix.lat, lon: fix.lon, t: Date.now() }));
  await startUpdates();
  lastGpsReport = 'ok';
  return assignment;
}

/**
 * Called whenever the app opens or returns to the foreground with an active assignment: restarts the
 * service if Android or the person stopped it, sends queued points and reports GPS state.
 */
export async function resumeTracking(token: string): Promise<'ok' | 'gps_off' | 'permission_revoked'> {
  await SecureStore.setItemAsync(ACTIVE_TOKEN, token);
  const gps = await reportGps(token);
  if (gps === 'ok') {
    try { await startUpdates(); } catch { /* reported as gps state on the next check */ }
  }
  void flush(token);
  return gps;
}

/** Complete button: final fix, proof photo upload, server close, then tracking stops. */
export async function completeAndStop(token: string, photoUri: string, note: string, stamp?: PhotoStamp): Promise<Assignment> {
  await ensureLocationReady();
  const fix = await currentFix();
  await flush(token);
  const proofPath = await uploadProof(token, photoUri);
  const assignment = await completeAssignment(token, fix, proofPath, note, stamp);
  await stopLocal(token);
  return assignment;
}

async function stopLocal(token: string): Promise<void> {
  await Location.stopLocationUpdatesAsync(TASK).catch(() => undefined);
  if ((await SecureStore.getItemAsync(ACTIVE_TOKEN)) === token) {
    await SecureStore.deleteItemAsync(ACTIVE_TOKEN);
    await SecureStore.deleteItemAsync(LAST_KEPT);
  }
  await queue.clear(token).catch(() => undefined);
}

/** Server says the assignment is closed: make sure this phone stops too. */
export async function syncClosed(token: string): Promise<void> {
  if ((await activeToken()) === token) await stopLocal(token);
}

/** Location for the proof photo: a fresh fix (max 15 s), else the last known one. Never throws. */
export async function photoStamp(): Promise<PhotoStamp> {
  const takenAt = Date.now();
  let loc: Location.LocationObject | null = null;
  try {
    loc = await Promise.race([
      Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High }),
      new Promise<null>((resolve) => setTimeout(() => resolve(null), 15_000)),
    ]);
  } catch { loc = null; }
  if (!loc) loc = await Location.getLastKnownPositionAsync({ maxAge: 10 * 60_000 }).catch(() => null);
  if (!loc) return { lat: null, lon: null, acc: null, takenAt, place: null };
  const { latitude: lat, longitude: lon, accuracy } = loc.coords;
  let place: string | null = null;
  try {
    const [g] = await Promise.race([
      Location.reverseGeocodeAsync({ latitude: lat, longitude: lon }),
      new Promise<Location.LocationGeocodedAddress[]>((resolve) => setTimeout(() => resolve([]), 5_000)),
    ]);
    if (g) place = [g.name !== g.street ? g.name : null, g.street, g.district ?? g.subregion, g.city, g.postalCode]
      .filter((x, i, all) => !!x && all.indexOf(x) === i).join(', ') || null;
  } catch { place = null; }
  return { lat, lon, acc: accuracy != null ? Math.round(accuracy) : null, takenAt, place };
}

/**
 * On-field leads: the server already started the assignment for the signed-in worker
 * (loc_my_task_link), so the phone only needs permissions, a first point and the service.
 */
export async function adoptTracking(token: string): Promise<void> {
  const current = await activeToken();
  if (current && current !== token) throw new UserFacingError('Another trip or task is still being tracked on this phone. Complete it first.');
  await ensureLocationReady();
  await SecureStore.setItemAsync(ACTIVE_TOKEN, token);
  const fix = await currentFix().catch(() => null);
  if (fix) {
    await queue.enqueue(token, [{ lat: fix.lat, lon: fix.lon, acc: fix.acc, speed_kmh: null, battery: await batteryPct(), t: Date.now() }]);
    await SecureStore.setItemAsync(LAST_KEPT, JSON.stringify({ lat: fix.lat, lon: fix.lon, t: Date.now() }));
  }
  await startUpdates();
  lastGpsReport = 'ok';
  await flush(token);
}

/**
 * "Sync now": takes a fresh point straight away (whatever the 5–10 minute schedule says) and sends
 * everything waiting. Returns how many points are still on the phone (0 = all sent).
 */
export async function syncNow(token: string): Promise<number> {
  const fix = await currentFix();
  await queue.enqueue(token, [{ lat: fix.lat, lon: fix.lon, acc: fix.acc, speed_kmh: null, battery: await batteryPct(), t: Date.now() }]);
  await SecureStore.setItemAsync(LAST_KEPT, JSON.stringify({ lat: fix.lat, lon: fix.lon, t: Date.now() }));
  await reportGps(token);
  await flush(token);
  return (await activeToken()) === token ? queue.pendingCount(token) : 0;
}

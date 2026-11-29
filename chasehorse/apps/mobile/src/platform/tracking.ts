import * as Location from 'expo-location';
import * as TaskManager from 'expo-task-manager';
import * as Battery from 'expo-battery';
import { Linking, Platform } from 'react-native';
import { platform, PlatformError, type WorkSession } from './platformClient';
import { acknowledge, discardOtherSessions, enqueue, getMeta, peek, pendingCount, setMeta } from './locationQueue';

/*
 * Location sharing during a work session only (EMS "available" or a TMS trip). Android runs
 * it as a foreground service with a visible notification; the person can stop it at any time.
 * Points go to the encrypted queue first and are uploaded when there is network.
 *
 * Android may still delay or stop updates (battery savers, force-stop, permission revoked);
 * the server marks the person stale/offline and tells their manager — the app never tries to
 * get around those controls.
 */

export const LOCATION_TASK = 'chasehorse-location-task';
const SESSION_KEY = 'session';

/** TMS: the agreed 5-minute target. EMS: every 2 minutes while available (fresh enough for discovery). */
const INTERVAL_MS = { EMS: 2 * 60_000, TMS: 5 * 60_000 } as const;

TaskManager.defineTask(LOCATION_TASK, async ({ data, error }) => {
  if (error) return;
  const locations = (data as { locations?: Location.LocationObject[] } | undefined)?.locations ?? [];
  const raw = await getMeta(SESSION_KEY);
  if (!raw || locations.length === 0) return;
  const session = JSON.parse(raw) as WorkSession;
  let battery: number | null = null;
  try {
    battery = Math.round((await Battery.getBatteryLevelAsync()) * 100);
  } catch { /* unavailable */ }
  await enqueue(locations.map((l) => ({
    sessionId: session.id,
    lat: l.coords.latitude,
    lon: l.coords.longitude,
    accuracyM: l.coords.accuracy ?? null,
    speedKmh: l.coords.speed != null && l.coords.speed >= 0 ? Math.round(l.coords.speed * 3.6 * 10) / 10 : null,
    batteryPct: battery,
    recordedAtMs: l.timestamp,
    mock: Boolean((l as { mocked?: boolean }).mocked),
  })));
  await flush().catch(() => undefined);
});

export type PermissionResult = 'granted' | 'foreground-only' | 'denied' | 'services-off';

/** Asks in the right order: location services on, while-in-use, then "Allow all the time". */
export async function ensurePermissions(): Promise<PermissionResult> {
  if (!(await Location.hasServicesEnabledAsync())) return 'services-off';
  const fg = await Location.requestForegroundPermissionsAsync();
  if (fg.status !== 'granted') return 'denied';
  if (Platform.OS === 'web') return 'granted';
  const bg = await Location.requestBackgroundPermissionsAsync();
  return bg.status === 'granted' ? 'granted' : 'foreground-only';
}

export function openSettings(): void {
  Linking.openSettings().catch(() => undefined);
}

export async function currentSession(): Promise<WorkSession | null> {
  const raw = await getMeta(SESSION_KEY);
  return raw ? (JSON.parse(raw) as WorkSession) : null;
}

/** Starts the server session, then the phone's location service. */
export async function startSharing(module: 'EMS' | 'TMS', tripId?: number): Promise<WorkSession> {
  const session = await platform.startSession(module, tripId);
  await setMeta(SESSION_KEY, JSON.stringify(session));
  await discardOtherSessions(session.id);
  await startService(module, tripId);
  // A first fix straight away so the dashboard is not "waiting".
  try {
    const now = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
    await enqueue([{
      sessionId: session.id, lat: now.coords.latitude, lon: now.coords.longitude, accuracyM: now.coords.accuracy ?? null,
      speedKmh: null, batteryPct: null, recordedAtMs: now.timestamp, mock: Boolean((now as { mocked?: boolean }).mocked),
    }]);
    await flush();
  } catch { /* the service will report soon */ }
  return session;
}

async function startService(module: 'EMS' | 'TMS', tripId?: number | null): Promise<void> {
  const running = await Location.hasStartedLocationUpdatesAsync(LOCATION_TASK).catch(() => false);
  if (running) await Location.stopLocationUpdatesAsync(LOCATION_TASK);
  await Location.startLocationUpdatesAsync(LOCATION_TASK, {
    accuracy: Location.Accuracy.High,
    timeInterval: INTERVAL_MS[module],
    distanceInterval: module === 'TMS' ? 200 : 100,
    deferredUpdatesInterval: INTERVAL_MS[module],
    pausesUpdatesAutomatically: false,
    showsBackgroundLocationIndicator: true,
    foregroundService: {
      notificationTitle: module === 'TMS' ? `Sharing location for TRP-${tripId}` : 'You are available for tasks',
      notificationBody: 'Chasehorse is sharing your location. Open the app to stop.',
      notificationColor: '#D9531E',
      killServiceOnDestroy: false,
    },
  });
}

export async function stopSharing(reason?: string): Promise<void> {
  const session = await currentSession();
  if (session) await flush().catch(() => undefined);
  const running = await Location.hasStartedLocationUpdatesAsync(LOCATION_TASK).catch(() => false);
  if (running) await Location.stopLocationUpdatesAsync(LOCATION_TASK);
  await setMeta(SESSION_KEY, null);
  await platform.stopSession(reason).catch(() => undefined);
}

let flushing: Promise<void> | null = null;

/** Uploads queued points in batches; safe to call often (resends are de-duplicated). */
export function flush(): Promise<void> {
  if (flushing) return flushing;
  flushing = (async () => {
    try {
      const session = await currentSession();
      if (!session) return;
      for (let i = 0; i < 20; i++) {
        const batch = await peek(session.id, 500);
        if (batch.length === 0) return;
        try {
          const res = await platform.uploadBatch(session.id, batch);
          await acknowledge(session.id, Math.max(res.acceptedUpTo, batch[batch.length - 1].seq));
        } catch (e) {
          if (e instanceof PlatformError && e.status === 404) {
            // Session ended on the server (handover, phone revoked, timed out): stop sharing.
            await stopSharing('SERVER_ENDED');
          }
          // 403 (phone not approved, clock wrong) and network errors: keep the points, retry later.
          return;
        }
      }
    } finally {
      flushing = null;
    }
  })();
  return flushing;
}

/** Re-attaches to a session after the app restarts; stops the service if the server ended it. */
export async function reconcile(): Promise<WorkSession | null> {
  const local = await currentSession();
  let server: WorkSession | undefined;
  try {
    server = (await platform.currentSession()).session;
  } catch {
    return local; // offline: keep going, upload later
  }
  if (!server) {
    if (local) {
      const running = await Location.hasStartedLocationUpdatesAsync(LOCATION_TASK).catch(() => false);
      if (running) await Location.stopLocationUpdatesAsync(LOCATION_TASK);
      await setMeta(SESSION_KEY, null);
    }
    return null;
  }
  if (!local || local.id !== server.id) await setMeta(SESSION_KEY, JSON.stringify(server));
  // Phone restarted or the service was stopped: resume sharing for the open session.
  const running = await Location.hasStartedLocationUpdatesAsync(LOCATION_TASK).catch(() => false);
  if (!running) {
    const perm = await Location.getBackgroundPermissionsAsync().catch(() => null);
    if (perm?.status === 'granted') await startService(server.module, server.tripId).catch(() => undefined);
  }
  await flush().catch(() => undefined);
  return server;
}

export { pendingCount };

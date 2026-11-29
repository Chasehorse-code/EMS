import { Platform } from 'react-native';
import Constants from 'expo-constants';
import { supabase } from '../config/supabase';
import { getDeviceId, publicKeyBase64, setDeviceId, signRequest } from './deviceKey';

/* Calls for the platform features: phone registration, work sessions, GPS upload, driver
 * mode and handovers. Signed calls are sent one at a time so their timestamps always increase. */

const BASE_URL =
  process.env.EXPO_PUBLIC_API_BASE_URL ??
  (Platform.OS === 'android' ? 'http://10.0.2.2:8080/api/v1' : 'http://localhost:8080/api/v1');

export class PlatformError extends Error {
  constructor(public readonly status: number, message: string) {
    super(message);
    this.name = 'PlatformError';
  }
}

async function accessToken(): Promise<string> {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new PlatformError(401, 'Please sign in again');
  return token;
}

async function send<T>(method: string, path: string, body?: unknown, signed = false): Promise<T> {
  const url = `${BASE_URL}${path}`;
  const raw = body === undefined ? '' : JSON.stringify(body);
  const headers: Record<string, string> = {
    Accept: 'application/json',
    Authorization: `Bearer ${await accessToken()}`,
  };
  if (raw) headers['Content-Type'] = 'application/json';
  if (signed) Object.assign(headers, await signRequest(method, url.replace(/^https?:\/\/[^/]+/, ''), raw));

  const res = await fetch(url, { method, headers, body: raw || undefined });
  if (!res.ok) {
    let message = `Request failed (${res.status})`;
    try {
      const b = await res.json();
      message = b?.message || b?.error || message;
    } catch { /* not JSON */ }
    throw new PlatformError(res.status, message);
  }
  return (res.status === 204 ? undefined : await res.json()) as T;
}

let chain: Promise<unknown> = Promise.resolve();
/** Signed requests run strictly one after another. */
function signed<T>(method: string, path: string, body?: unknown): Promise<T> {
  const run = chain.then(() => send<T>(method, path, body, true));
  chain = run.catch(() => undefined);
  return run;
}

// ------------------------------------------------------------------ types

export type Freshness = 'FRESH' | 'STALE' | 'OFFLINE' | 'UNKNOWN';
export interface DeviceView { id: string; status: 'PENDING' | 'APPROVED' | 'REJECTED' | 'REVOKED'; decidedReason: string | null }
export interface WorkSession { id: string; module: 'EMS' | 'TMS'; tripId: number | null; startedAt: string; endedAt: string | null; interruptedAt: string | null }
export interface MyLocation { freshness: Freshness; recordedAt: string | null; sessionOpen: boolean; tripId: number | null; module: string | null }
export interface MyAccess { accountStatus: string; roles: string[]; modules: { EMS: boolean; TMS: boolean }; tmsRole: string }
export interface DriverTrip {
  id: number; ref: string; status: string; fromName: string | null; toName: string | null; material: string | null;
  vehicleNo: string | null; clientName: string | null; vendorName: string | null; pickupAt: string | null;
  plannedArrival: string | null; lastPingAt: string | null; podToken: string | null; current: boolean;
}
export interface DriverStatus {
  driver: { id: string; name: string; phone: string } | null;
  vendorName: string | null;
  pendingRequest: { id: string; driverName: string; vendorName: string | null; createdAt: string } | null;
}
export interface Handover {
  id: string; tripId: number; tripRef: string; vehicleNo: string | null; fromDriverName: string | null; toDriverName: string;
  toDriverPhoneMasked: string; status: string; reason: string; otpExpiresAt: string | null; createdAt: string;
}
export interface BatchPoint { seq: number; lat: number; lon: number; accuracyM: number | null; speedKmh: number | null; batteryPct: number | null; recordedAtMs: number; mock: boolean }
export interface BatchResult { acceptedUpTo: number; stored: number; duplicates: number; flagged: number; rejected: number; freshness: Freshness }

// ------------------------------------------------------------------ calls

export const platform = {
  /** Registers this phone (idempotent) and returns its approval status. */
  async registerDevice(): Promise<DeviceView> {
    const constants = Constants;
    const view = await send<DeviceView>('POST', '/devices', {
      publicKey: await publicKeyBase64(),
      label: constants?.deviceName ?? null,
      platform: Platform.OS,
      model: constants?.deviceName ?? null,
      osVersion: String(Platform.Version),
      appVersion: constants?.expoConfig?.version ?? null,
    });
    await setDeviceId(view.id);
    return view;
  },
  hasDeviceId: async () => Boolean(await getDeviceId()),

  myAccess: () => send<MyAccess>('GET', '/me/access'),
  myLocation: () => send<MyLocation>('GET', '/location/me'),
  currentSession: () => send<{ session?: WorkSession }>('GET', '/sessions/current'),
  startSession: (module: 'EMS' | 'TMS', tripId?: number) => signed<WorkSession>('POST', '/sessions', { module, tripId: tripId ?? null }),
  stopSession: (reason?: string) => send<{ stopped: boolean }>('POST', '/sessions/stop', { reason: reason ?? null }),
  uploadBatch: (sessionId: string, points: BatchPoint[]) => signed<BatchResult>('POST', '/location/batch', { sessionId, points }),

  driverStatus: () => send<DriverStatus>('GET', '/tms/driver/me'),
  requestDriverLink: (phone: string) => send<unknown>('POST', '/tms/driver/link', { phone }),
  driverTrips: () => send<DriverTrip[]>('GET', '/tms/driver/trips'),

  myHandovers: () => send<Handover[]>('GET', '/tms/handovers/mine'),
  startHandover: (tripId: number, incomingPhone: string, reason: string, lat?: number, lon?: number) =>
    signed<Handover>('POST', '/tms/handovers', { tripId, incomingPhone, reason, lat: lat ?? null, lon: lon ?? null }),
  verifyHandover: (id: string, otp: string) => signed<Handover>('POST', `/tms/handovers/${id}/verify`, { otp }),
  resendHandoverCode: (id: string) => send<Handover>('POST', `/tms/handovers/${id}/resend`),
  cancelHandover: (id: string, reason: string) => send<Handover>('POST', `/tms/handovers/${id}/cancel`, { reason }),
};

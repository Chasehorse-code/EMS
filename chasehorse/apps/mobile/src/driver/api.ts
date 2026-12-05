import { PROOF_BUCKET, SUPABASE_KEY, SUPABASE_URL, APP_VERSION } from '../config';

/*
 * Direct calls to the loc_* database functions (PostgREST RPC) and Supabase Storage. No SDK: one
 * HTTPS request per call keeps the app small and avoids the Render API's cold start.
 */

export type AssignmentStatus = 'pending' | 'active' | 'completed' | 'cancelled';
export type TrackingState = 'not_started' | 'tracking' | 'tracking_lost' | 'completed' | 'cancelled';

export interface Assignment {
  kind: 'trip' | 'field_task';
  status: AssignmentStatus;
  tracking_state: TrackingState;
  assignee_name: string | null;
  started_at: string | null;
  completed_at: string | null;
  last_ping_at: string | null;
  /** Trip links: the driver must enter the last 4 digits of the registered mobile number before starting. */
  needs_verification?: boolean;
  verify_locked?: boolean;
  /** Why dispatch closed the link (for example: the driver was changed). */
  cancel_reason?: string | null;
  proof_lat?: number | null;
  proof_lon?: number | null;
  proof_taken_at?: string | null;
  proof_place?: string | null;
  details: {
    ref?: string; title?: string; description?: string; address?: string;
    vehicle_no?: string; material?: string; from_name?: string; to_name?: string;
    to_lat?: number; to_lon?: number; distance_km?: number; progress_km?: number;
    pickup_at?: string; planned_arrival?: string; due_at?: string;
    trip_status?: string;
    /** Trips: finishing is allowed within this distance of the delivery location, or once arrived. */
    finish_radius_km?: number; km_to_destination?: number | null; can_finish?: boolean;
  };
}

export interface PingPoint { lat: number; lon: number; acc: number | null; speed_kmh: number | null; battery: number | null; t: number }
export interface BatchResult { status: AssignmentStatus | 'invalid'; stored: number; tracking_state?: TrackingState }

/** The server refused the request (as opposed to no network). */
export class ServerError extends Error {}

const headers = { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}` };

async function call<T>(path: string, init: RequestInit, timeoutMs = 15_000): Promise<T> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(`${SUPABASE_URL}${path}`, { ...init, signal: ctrl.signal });
    const text = await res.text();
    let body: unknown = null;
    try { body = text ? JSON.parse(text) : null; } catch { body = text; }
    if (!res.ok) {
      const message = (body as { message?: string } | null)?.message;
      throw new ServerError(message || `Server error ${res.status}`);
    }
    return body as T;
  } finally {
    clearTimeout(timer);
  }
}

function rpc<T>(fn: string, args: Record<string, unknown>): Promise<T> {
  return call<T>(`/rest/v1/rpc/${fn}`, {
    method: 'POST',
    headers: { ...headers, 'Content-Type': 'application/json' },
    body: JSON.stringify(args),
  });
}

export const getAssignment = (token: string) => rpc<Assignment | null>('loc_assignment', { p_token: token });

export const verifyAssignment = (token: string, code: string) =>
  rpc<Assignment>('loc_verify', { p_token: token, p_code: code });

export const startAssignment = (token: string, fix: { lat: number; lon: number; acc: number | null }, battery: number | null) =>
  rpc<Assignment>('loc_start', {
    p_token: token, p_lat: fix.lat, p_lon: fix.lon, p_acc: fix.acc, p_battery: battery, p_app_version: APP_VERSION,
  });

export const pingBatch = (token: string, points: PingPoint[]) =>
  rpc<BatchResult>('loc_ping_batch', { p_token: token, p_points: points });

export const gpsEvent = (token: string, event: 'gps_off' | 'gps_on' | 'permission_revoked') =>
  rpc<string>('loc_gps_event', { p_token: token, p_event: event });

/** Where and when the proof photo was taken (phone GPS and clock at the moment of the photo). */
export interface PhotoStamp { lat: number | null; lon: number | null; acc: number | null; takenAt: number; place: string | null }

export const completeAssignment = (token: string, fix: { lat: number; lon: number; acc: number | null }, proofPath: string, note: string, stamp?: PhotoStamp) =>
  rpc<Assignment>('loc_complete', {
    p_token: token, p_lat: fix.lat, p_lon: fix.lon, p_proof_path: proofPath, p_note: note, p_acc: fix.acc,
    p_photo_lat: stamp?.lat ?? null, p_photo_lon: stamp?.lon ?? null, p_photo_acc: stamp?.acc ?? null,
    p_photo_at: stamp ? new Date(stamp.takenAt).toISOString() : null, p_photo_place: stamp?.place ?? null,
  });

/** Uploads the proof photo to loc/<token>/ (the only folder the app may write) and returns its path. */
export async function uploadProof(token: string, uri: string): Promise<string> {
  const path = `loc/${token}/proof-${Date.now()}.jpg`;
  const form = new FormData();
  form.append('file', { uri, name: 'proof.jpg', type: 'image/jpeg' } as unknown as Blob);
  await call<unknown>(`/storage/v1/object/${PROOF_BUCKET}/${path}`, { method: 'POST', headers, body: form }, 60_000);
  return path;
}

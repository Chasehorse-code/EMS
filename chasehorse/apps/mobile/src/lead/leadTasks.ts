import * as Location from 'expo-location';
import { SUPABASE_KEY, SUPABASE_URL } from '../config';
import { distanceM } from '../driver/policy';
import { ServerError } from '../driver/api';

/*
 * On-field leads (signed-in field workers). The website session's access token, handed over by the
 * WebView bridge, is used for two signed-in calls:
 *   loc_my_tasks()        open tasks assigned to this person, with location and any running link
 *   loc_my_task_link(id)  start tracking one of them; returns the token background points use
 * Background points then go through the same token functions as Driver mode, so they keep working
 * when the website session expires or the app is closed.
 */

export interface MyTask {
  id: string;
  ref: string;
  title: string;
  status: 'ASSIGNED' | 'IN_PROGRESS';
  address: string | null;
  lat: number | null;
  lon: number | null;
  due_at: string | null;
  radius_m: number;
  token: string | null;
  tracking_status: 'pending' | 'active' | null;
}

export interface Here { lat: number; lon: number; acc: number | null }

/** A task counts as "you are here" within its geofence, but never less than this. */
export const AT_SITE_MIN_M = 300;

async function rpc<T>(fn: string, accessToken: string, args: Record<string, unknown> = {}): Promise<T> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 15_000);
  try {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/${fn}`, {
      method: 'POST',
      headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(args),
      signal: ctrl.signal,
    });
    const text = await res.text();
    const body = text ? JSON.parse(text) : null;
    if (!res.ok) throw new ServerError((body as { message?: string } | null)?.message || `Server error ${res.status}`);
    return body as T;
  } finally {
    clearTimeout(timer);
  }
}

export const myTasks = (accessToken: string) => rpc<MyTask[]>('loc_my_tasks', accessToken);

export const myTaskLink = (accessToken: string, taskId: string) =>
  rpc<{ token: string; status: string; task_id: string; ref: string; title: string }>('loc_my_task_link', accessToken, { p_task: taskId });

/** Where the phone is now (asks for "while using the app" permission first). Null if unavailable. */
export async function whereAmI(): Promise<Here | null> {
  try {
    const perm = await Location.requestForegroundPermissionsAsync();
    if (perm.status !== 'granted') return null;
    const loc = await Promise.race([
      Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }),
      new Promise<null>((resolve) => setTimeout(() => resolve(null), 15_000)),
    ]) ?? await Location.getLastKnownPositionAsync({ maxAge: 10 * 60_000 });
    return loc ? { lat: loc.coords.latitude, lon: loc.coords.longitude, acc: loc.coords.accuracy ?? null } : null;
  } catch {
    return null;
  }
}

/** Distance in metres from the phone to the task site, or null when either is unknown. */
export function distanceTo(task: MyTask, here: Here | null): number | null {
  if (!here || task.lat == null || task.lon == null) return null;
  return distanceM({ lat: here.lat, lon: here.lon, t: 0 }, { lat: Number(task.lat), lon: Number(task.lon), t: 0 });
}

/**
 * Which task to act on after sign-in: one already in progress first (tracking must run), otherwise
 * the assigned task whose site the person is standing at, otherwise the nearest one.
 */
export function pickTask(tasks: MyTask[], here: Here | null): { task: MyTask; metres: number | null; atSite: boolean } | null {
  if (tasks.length === 0) return null;
  const withDist = tasks.map((task) => {
    const metres = distanceTo(task, here);
    return { task, metres, atSite: metres != null && metres <= Math.max(task.radius_m || 0, AT_SITE_MIN_M) };
  });
  const running = withDist.find((x) => x.task.status === 'IN_PROGRESS' || x.task.tracking_status === 'active');
  if (running) return running;
  const sorted = withDist.slice().sort((a, b) => (a.metres ?? Infinity) - (b.metres ?? Infinity));
  return sorted[0];
}

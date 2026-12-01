import Constants from 'expo-constants';
import { SUPABASE_KEY, SUPABASE_URL } from './config';
import { updateState, type Release, type UpdateState } from './policy';

/*
 * "New version available" check. The APK is installed from the website, so Android never updates
 * it; the app asks the server for the latest build (app_latest_release) and offers the download.
 */

export const APP_ID = 'chasehorse-loc';
export const INSTALLED_CODE = Number(Constants.expoConfig?.android?.versionCode ?? 1);
const CHECK_EVERY_MS = 6 * 3600_000;

let lastCheck = 0;
let cached: { state: UpdateState; release: Release | null } = { state: 'current', release: null };

export async function checkForUpdate(force = false): Promise<{ state: UpdateState; release: Release | null }> {
  if (!force && Date.now() - lastCheck < CHECK_EVERY_MS) return cached;
  try {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/app_latest_release`, {
      method: 'POST',
      headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ p_app: APP_ID }),
    });
    if (!res.ok) return cached;
    const release = (await res.json()) as Release | null;
    lastCheck = Date.now();
    cached = { state: updateState(INSTALLED_CODE, release), release };
  } catch { /* offline: try again next time */ }
  return cached;
}

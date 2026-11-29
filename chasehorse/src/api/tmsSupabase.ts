import { supabase } from '@/config/supabase';

/**
 * The TMS now lives in the Chasehorse platform database (Chasehorse_db) next to EMS, so it
 * uses the same Supabase project and the same signed-in session as the rest of the portal.
 * TMS tables, views and actions carry a tms_ prefix there (see V13/V14 migrations).
 */
const url: string = import.meta.env.VITE_SUPABASE_URL || '';
const key: string = import.meta.env.VITE_SUPABASE_ANON_KEY || '';

export const tmsSupabase = supabase;

export const TMS_CFG = {
  url,
  key,
  bucket: 'tms-documents',
};

/** TMS screen names → database objects. */
const TABLE_MAP: Record<string, string> = {
  v_trips_live: 'tms_v_trips_live',
  v_quotes: 'tms_v_quotes',
  v_ewaybills: 'tms_v_ewaybills',
  v_contracts: 'tms_v_contracts',
  profiles: 'tms_v_profiles',
  notifications: 'tms_v_notifications',
  me: 'tms_v_me',
};

/** Maps "requests?select=…" to "tms_requests?select=…". */
export function tmsPath(path: string): string {
  const [name, ...rest] = path.split('?');
  const mapped = TABLE_MAP[name] ?? (name.startsWith('tms_') ? name : `tms_${name}`);
  return rest.length ? `${mapped}?${rest.join('?')}` : mapped;
}

export function tmsFn(fn: string): string {
  return fn.startsWith('tms_') ? fn : `tms_${fn}`;
}

export async function tmsAuthHeaders(): Promise<Record<string, string>> {
  const h: Record<string, string> = { apikey: key, 'content-type': 'application/json' };
  try {
    const { data } = await supabase.auth.getSession();
    if (data.session?.access_token) h.Authorization = `Bearer ${data.session.access_token}`;
  } catch {
    /* signed out: anonymous calls only reach the driver link functions */
  }
  return h;
}

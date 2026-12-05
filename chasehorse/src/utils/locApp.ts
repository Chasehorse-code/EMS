import { useEffect, useState } from 'react';
import { supabase } from '@/config/supabase';

/** The ChaseHorse app (com.chasehorse.mobile) replaced the separate chasehorse-loc app. */
export const APP_ID = 'chasehorse';
export const APP_PACKAGE = 'com.chasehorse.mobile';
export const APP_SCHEME = 'chasehorse';

/**
 * Download address of the ChaseHorse app APK. The release record (app_releases, read through
 * app_latest_release) is the single source, shared with the app's own update check; the constant
 * is only used until it loads or if it cannot be read.
 */
export const LOC_APK_FALLBACK =
  import.meta.env.VITE_LOC_APK_URL ||
  'https://phxybimufcrsnxfepiuz.supabase.co/storage/v1/object/public/app-downloads/chasehorse.apk';

export function useLocApkUrl(): string {
  const [url, setUrl] = useState<string>(LOC_APK_FALLBACK);
  useEffect(() => {
    let alive = true;
    supabase.rpc('app_latest_release', { p_app: APP_ID }).then(({ data }) => {
      const apk = (data as { apk_url?: string } | null)?.apk_url;
      if (alive && apk) setUrl(apk);
    });
    return () => { alive = false; };
  }, []);
  return url;
}

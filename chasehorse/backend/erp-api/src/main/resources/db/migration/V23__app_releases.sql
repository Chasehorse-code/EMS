-- Latest published build per sideloaded Android app, read by the app's "new version available" check.
-- To release: upload the APK to the public app-downloads bucket (V25), then raise version_code here. Raise
-- min_version_code only when older builds must stop working (they then show "Update required").

CREATE TABLE IF NOT EXISTS app_releases (
  app              text PRIMARY KEY,
  version          text NOT NULL,
  version_code     integer NOT NULL CHECK (version_code > 0),
  min_version_code integer NOT NULL DEFAULT 1 CHECK (min_version_code > 0),
  apk_url          text NOT NULL,
  notes            text,
  released_at      timestamptz NOT NULL DEFAULT now(),
  CHECK (min_version_code <= version_code)
);
ALTER TABLE app_releases ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON app_releases FROM anon, authenticated;

CREATE OR REPLACE FUNCTION public.app_latest_release(p_app text)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT jsonb_build_object('version', version, 'version_code', version_code, 'min_version_code', min_version_code,
                            'apk_url', apk_url, 'notes', notes, 'released_at', released_at)
  FROM app_releases WHERE app = p_app
$$;
GRANT EXECUTE ON FUNCTION public.app_latest_release(text) TO anon, authenticated;

INSERT INTO app_releases (app, version, version_code, min_version_code, apk_url, notes)
VALUES ('chasehorse-loc', '1.0.0', 1, 1, 'https://phxybimufcrsnxfepiuz.supabase.co/storage/v1/object/public/app-downloads/chasehorse-loc.apk', 'First release')
ON CONFLICT (app) DO NOTHING;

-- Public download folder for the sideloaded Android APKs (chasehorse-loc and later others).
-- Public read so a phone can download without signing in; no insert/update/delete policies, so
-- only the service role (Supabase dashboard / release tooling) can publish a file.
-- Served at: <SUPABASE_URL>/storage/v1/object/public/app-downloads/<file>
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('app-downloads', 'app-downloads', true, 52428800, ARRAY['application/vnd.android.package-archive'])
ON CONFLICT (id) DO UPDATE SET public = true, file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

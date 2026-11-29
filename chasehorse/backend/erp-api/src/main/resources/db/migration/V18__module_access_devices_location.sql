-- V18__module_access_devices_location.sql
-- Phases 1-3 of docs/SYSTEM_DESIGN.md: per-module access, approved devices, work sessions and
-- GPS location storage. Everything here is written by the Spring API (owner role); the browser
-- and app never write these tables directly, so RLS is on with no policies.

CREATE EXTENSION IF NOT EXISTS postgis WITH SCHEMA extensions;

-- ---------------------------------------------------------------- Phase 1: module access
-- Rows are explicit overrides; no row = module enabled (keeps today's behaviour for everyone).
CREATE TABLE IF NOT EXISTS user_module_access (
  user_id    uuid NOT NULL REFERENCES app_profiles(id) ON DELETE CASCADE,
  module     text NOT NULL CHECK (module IN ('EMS', 'TMS')),
  enabled    boolean NOT NULL,
  reason     text NOT NULL CHECK (length(trim(reason)) >= 5),
  updated_by uuid NOT NULL REFERENCES app_profiles(id),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, module)
);
ALTER TABLE user_module_access ENABLE ROW LEVEL SECURITY;

-- Truck drivers become app users (Phase 4 links them); the role is added here with the others.
ALTER TABLE app_role_assignments DROP CONSTRAINT IF EXISTS app_role_assignments_role_check;
ALTER TABLE app_role_assignments ADD CONSTRAINT app_role_assignments_role_check CHECK (role IN (
  'ADMIN', 'MANAGER', 'OPERATIONS', 'EMPLOYEE', 'CUSTOMER', 'PARTNER', 'FIELD_WORKER', 'ENQUIRY_MANAGER',
  'VENDOR', 'DRIVER'));

-- TMS access honours the module switch, and drivers get the 'driver' TMS role.
CREATE OR REPLACE FUNCTION public.tms_role(p_user uuid DEFAULT auth.uid())
RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT CASE WHEN p.id IS NULL OR p.account_status <> 'ACTIVE' THEN 'pending'
    WHEN bool_or(r.role = 'ADMIN') THEN 'admin'
    WHEN EXISTS (SELECT 1 FROM user_module_access m WHERE m.user_id = p.id AND m.module = 'TMS' AND NOT m.enabled) THEN 'pending'
    WHEN bool_or(r.role IN ('OPERATIONS','MANAGER')) THEN 'ops'
    WHEN bool_or(r.role = 'VENDOR') AND p.tms_org_id IS NOT NULL THEN 'vendor'
    WHEN bool_or(r.role = 'CUSTOMER') AND p.tms_org_id IS NOT NULL THEN 'client'
    WHEN bool_or(r.role = 'DRIVER') THEN 'driver'
    WHEN bool_or(r.role IN ('FIELD_WORKER','EMPLOYEE')) THEN 'field' ELSE 'pending' END
  FROM app_profiles p LEFT JOIN app_role_assignments r ON r.user_id = p.id
  WHERE p.id = p_user GROUP BY p.id, p.account_status, p.tms_org_id $$;

-- ---------------------------------------------------------------- Phase 2: devices
-- The phone generates an Ed25519 key pair; the private key never leaves the phone's secure storage.
CREATE TABLE IF NOT EXISTS devices (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id          uuid NOT NULL REFERENCES app_profiles(id) ON DELETE CASCADE,
  public_key       text NOT NULL,                  -- base64, raw 32-byte Ed25519 key
  label            text,
  platform         text,
  model            text,
  os_version       text,
  app_version      text,
  status           text NOT NULL DEFAULT 'PENDING'
                   CHECK (status IN ('PENDING', 'APPROVED', 'REJECTED', 'REVOKED')),
  request_reason   text,
  decided_by       uuid REFERENCES app_profiles(id),
  decided_reason   text,
  decided_at       timestamptz,
  last_request_ms  bigint NOT NULL DEFAULT 0,      -- signed requests must be strictly newer (replay guard)
  last_seen_at     timestamptz,
  created_at       timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_devices_public_key ON devices(public_key);
CREATE UNIQUE INDEX IF NOT EXISTS uq_one_approved_device ON devices(user_id) WHERE status = 'APPROVED';
CREATE INDEX IF NOT EXISTS ix_devices_pending ON devices(status, created_at) WHERE status = 'PENDING';
ALTER TABLE devices ENABLE ROW LEVEL SECURITY;

-- ---------------------------------------------------------------- Phase 2: work sessions
CREATE TABLE IF NOT EXISTS work_sessions (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id         uuid NOT NULL REFERENCES app_profiles(id) ON DELETE CASCADE,
  device_id       uuid NOT NULL REFERENCES devices(id),
  module          text NOT NULL CHECK (module IN ('EMS', 'TMS')),
  trip_id         bigint REFERENCES tms_trips(id),
  started_at      timestamptz NOT NULL DEFAULT now(),
  ended_at        timestamptz,
  end_reason      text,
  interrupted_at  timestamptz,                     -- set once when tracking went offline (notified)
  CHECK (module = 'TMS' OR trip_id IS NULL)
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_one_open_session ON work_sessions(user_id) WHERE ended_at IS NULL;
CREATE INDEX IF NOT EXISTS ix_work_sessions_open ON work_sessions(started_at) WHERE ended_at IS NULL;
ALTER TABLE work_sessions ENABLE ROW LEVEL SECURITY;

-- ---------------------------------------------------------------- Phase 3: location history
-- Append-only, partitioned by month; (device_id, seq) makes offline re-sends harmless.
CREATE TABLE IF NOT EXISTS location_points (
  device_id   uuid NOT NULL,
  seq         bigint NOT NULL,
  session_id  uuid NOT NULL,
  user_id     uuid NOT NULL,
  lat         double precision NOT NULL,
  lon         double precision NOT NULL,
  accuracy_m  real,
  speed_kmh   real,
  battery_pct smallint,
  flags       text,                                -- e.g. 'MOCK,LOW_ACCURACY,JUMP'
  recorded_at timestamptz NOT NULL,
  received_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (device_id, seq, recorded_at)
) PARTITION BY RANGE (recorded_at);
CREATE TABLE IF NOT EXISTS location_points_default PARTITION OF location_points DEFAULT;
CREATE INDEX IF NOT EXISTS ix_location_points_session ON location_points(session_id, recorded_at);
ALTER TABLE location_points ENABLE ROW LEVEL SECURITY;
ALTER TABLE location_points_default ENABLE ROW LEVEL SECURITY;

-- Creates the monthly partition holding p_month (idempotent). Called by the retention job.
CREATE OR REPLACE FUNCTION public.location_points_ensure_partition(p_month date)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_from date := date_trunc('month', p_month)::date; v_to date := (date_trunc('month', p_month) + interval '1 month')::date;
        v_name text := 'location_points_' || to_char(v_from, 'YYYY_MM');
BEGIN
  IF to_regclass('public.' || v_name) IS NULL THEN
    EXECUTE format('CREATE TABLE public.%I PARTITION OF public.location_points FOR VALUES FROM (%L) TO (%L)', v_name, v_from, v_to);
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', v_name);
  END IF;
  RETURN v_name;
END $$;
REVOKE EXECUTE ON FUNCTION public.location_points_ensure_partition(date) FROM PUBLIC, anon, authenticated;

SELECT location_points_ensure_partition((date_trunc('month', now()) + make_interval(months => m))::date)
FROM generate_series(0, 2) AS m;

-- Latest position per user: what dashboards and task discovery read.
CREATE TABLE IF NOT EXISTS location_latest (
  user_id     uuid PRIMARY KEY REFERENCES app_profiles(id) ON DELETE CASCADE,
  session_id  uuid,
  device_id   uuid,
  trip_id     bigint,
  module      text,
  lat         double precision NOT NULL,
  lon         double precision NOT NULL,
  accuracy_m  real,
  speed_kmh   real,
  battery_pct smallint,
  recorded_at timestamptz NOT NULL,
  received_at timestamptz NOT NULL DEFAULT now(),
  geom        extensions.geography(Point, 4326)
              GENERATED ALWAYS AS (extensions.st_setsrid(extensions.st_makepoint(lon, lat), 4326)::extensions.geography) STORED
);
CREATE INDEX IF NOT EXISTS ix_location_latest_geom ON location_latest USING gist (geom);
ALTER TABLE location_latest ENABLE ROW LEVEL SECURITY;

-- ---------------------------------------------------------------- Phase 3/4: TMS pings from the app
ALTER TABLE tms_locations DROP CONSTRAINT IF EXISTS tms_locations_source_check;
ALTER TABLE tms_locations ADD CONSTRAINT tms_locations_source_check
  CHECK (source IN ('traccar', 'web', 'fastag', 'sim', 'manual', 'app'));

-- Shared trip logic for a position (from the driver web link or the app): history row, live
-- position, auto start when the truck leaves the origin, auto arrival near the destination.
-- Backlogged points (older than the trip's last ping) are kept as history only.
CREATE OR REPLACE FUNCTION public.tms_apply_ping(p_trip bigint, p_lat double precision, p_lon double precision,
    p_speed_kmh numeric, p_acc numeric, p_recorded_at timestamptz, p_source text)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE t tms_trips; fc tms_cities; tc tms_cities; v_from_km double precision; v_to_km double precision; v_res text := 'stored';
BEGIN
  IF p_lat IS NULL OR p_lon IS NULL OR p_lat NOT BETWEEN 6 AND 38 OR p_lon NOT BETWEEN 68 AND 98 THEN
    RETURN 'ignored: position outside India'; END IF;
  SELECT * INTO t FROM tms_trips WHERE id = p_trip FOR UPDATE;
  IF NOT FOUND OR t.status NOT IN ('scheduled', 'in_transit', 'arrived') THEN RETURN 'no active trip'; END IF;

  INSERT INTO tms_locations (trip_id, driver_id, device_id, lat, lon, speed_kmh, accuracy_m, source, recorded_at)
  VALUES (t.id, t.driver_id, NULL, p_lat, p_lon, p_speed_kmh, p_acc, p_source, p_recorded_at);
  IF t.last_ping_at IS NOT NULL AND p_recorded_at <= t.last_ping_at THEN RETURN 'stored (history)'; END IF;

  SELECT * INTO fc FROM tms_cities WHERE code = t.from_city;
  SELECT * INTO tc FROM tms_cities WHERE code = t.to_city;
  v_from_km := tms_km(fc.lat, fc.lon, p_lat, p_lon);
  v_to_km := tms_km(tc.lat, tc.lon, p_lat, p_lon);

  UPDATE tms_trips SET last_lat = p_lat, last_lon = p_lon, last_speed_kmh = p_speed_kmh, last_ping_at = p_recorded_at,
         last_source = p_source,
         progress_km = least(distance_km, greatest(progress_km, round((greatest(distance_km - v_to_km * tms_setting('road_factor', 1.2), 0))::numeric)))
   WHERE id = t.id;

  IF t.status = 'scheduled' AND v_from_km > 3 AND v_to_km * tms_setting('road_factor', 1.2) < t.distance_km THEN
    UPDATE tms_trips SET status = 'in_transit', started_at = p_recorded_at WHERE id = t.id;
    INSERT INTO tms_trip_events (trip_id, text, actor) VALUES (t.id, 'Trip started (driver ' || p_source || ')', 'system');
    PERFORM tms_notify_org(t.client_id, 'TRP-' || t.id || ' is on the way', 'trip-' || t.id);
    v_res := 'started';
  END IF;
  IF t.status IN ('scheduled', 'in_transit') AND v_to_km <= tms_setting('arrival_radius_km', 2) THEN
    UPDATE tms_trips SET status = 'arrived', arrived_at = p_recorded_at, progress_km = distance_km WHERE id = t.id;
    INSERT INTO tms_trip_events (trip_id, text, actor) VALUES (t.id, 'Arrived at destination (driver ' || p_source || ')', 'system');
    PERFORM tms_notify_org(t.client_id, 'TRP-' || t.id || ' has arrived', 'trip-' || t.id);
    PERFORM tms_notify_staff('TRP-' || t.id || ' arrived: collect the POD', 'trip-' || t.id);
    v_res := 'arrived';
  END IF;
  RETURN v_res;
END $$;
REVOKE EXECUTE ON FUNCTION public.tms_apply_ping(bigint, double precision, double precision, numeric, numeric, timestamptz, text)
  FROM PUBLIC, anon, authenticated;

-- The web driver link keeps its 20 s rate limit and now shares the trip logic above.
CREATE OR REPLACE FUNCTION public.tms_driver_ping(p_token uuid, p_lat double precision, p_lon double precision,
    p_speed_kmh numeric DEFAULT NULL, p_acc numeric DEFAULT NULL)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE t tms_trips;
BEGIN
  t := tms_driver_current_trip(p_token);
  IF t.id IS NULL THEN RETURN 'no active trip'; END IF;
  IF t.last_ping_at IS NOT NULL AND t.last_ping_at > now() - interval '20 seconds' THEN RETURN 'stored (rate limited)'; END IF;
  RETURN tms_apply_ping(t.id, p_lat, p_lon, p_speed_kmh, p_acc, now(), 'web');
END $$;

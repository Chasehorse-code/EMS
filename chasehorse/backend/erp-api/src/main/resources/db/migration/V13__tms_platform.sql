-- =====================================================================================
-- V13: ChaseHorse TMS (transport + procurement) inside the ChaseHorse platform database.
--
-- Rebuilt from the GELP TMS sample (staging) so that EMS and TMS share ONE database and ONE
-- login. TMS tables carry a tms_ prefix (EMS already has public.tasks / public.notifications).
--
-- Roles come from the EMS role table (app_role_assignments):
--   ADMIN -> admin, OPERATIONS / MANAGER -> ops, CUSTOMER -> client, VENDOR -> vendor,
--   FIELD_WORKER / EMPLOYEE -> field. A client / vendor user belongs to a company through
--   app_profiles.tms_org_id.
--
-- Security model: every tms_ table has RLS. Reads are allowed per role (clients see their
-- company, vendors their invites / bids / trips, field staff their tasks, admin + ops all).
-- There are NO insert / update / delete policies: every change goes through a SECURITY
-- DEFINER function below that checks the caller's role and the business rules.
-- =====================================================================================

-- ------------------------------------------------------------------ reference data
CREATE TABLE IF NOT EXISTS tms_settings (
  key   text PRIMARY KEY,
  value text NOT NULL
);

CREATE TABLE IF NOT EXISTS tms_cities (
  code  text PRIMARY KEY,
  name  text NOT NULL,
  lat   double precision NOT NULL,
  lon   double precision NOT NULL,
  state text
);

CREATE TABLE IF NOT EXISTS tms_vehicle_mileage (
  vehicle_type text PRIMARY KEY,
  km_per_litre numeric NOT NULL CHECK (km_per_litre > 0)
);

CREATE TABLE IF NOT EXISTS tms_terms_docs (
  kind       text NOT NULL CHECK (kind IN ('client_freight', 'client_material', 'vendor')),
  version    text NOT NULL,
  title      text NOT NULL,
  body       text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (kind, version)
);

-- ------------------------------------------------------------------ companies & people
CREATE TABLE IF NOT EXISTS tms_organizations (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  kind          text NOT NULL CHECK (kind IN ('client', 'vendor')),
  name          text NOT NULL,
  gstin         text,
  contact_name  text,
  email         text,
  phone         text,
  address       text,
  lanes         text[] NOT NULL DEFAULT '{}',
  vehicle_types text[] NOT NULL DEFAULT '{}',
  fleet_size    integer,
  rating        numeric,
  on_time_pct   integer,
  active        boolean NOT NULL DEFAULT true,
  services      text[] NOT NULL DEFAULT '{freight}',
  materials     text[] NOT NULL DEFAULT '{}',
  city          text REFERENCES tms_cities(code),
  created_at    timestamptz NOT NULL DEFAULT now()
);

-- New platform role for transporters (TMS vendor portal).
ALTER TABLE app_role_assignments DROP CONSTRAINT IF EXISTS app_role_assignments_role_check;
ALTER TABLE app_role_assignments ADD CONSTRAINT app_role_assignments_role_check CHECK (role IN (
  'ADMIN', 'MANAGER', 'OPERATIONS', 'EMPLOYEE', 'CUSTOMER', 'PARTNER', 'FIELD_WORKER', 'ENQUIRY_MANAGER', 'VENDOR'));

ALTER TABLE app_profiles ADD COLUMN IF NOT EXISTS tms_org_id uuid REFERENCES tms_organizations(id);
ALTER TABLE app_profiles ADD COLUMN IF NOT EXISTS tms_base_city text REFERENCES tms_cities(code);
CREATE INDEX IF NOT EXISTS idx_app_profiles_tms_org ON app_profiles(tms_org_id);

CREATE TABLE IF NOT EXISTS tms_drivers (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  vendor_id  uuid NOT NULL REFERENCES tms_organizations(id),
  name       text NOT NULL,
  phone      text NOT NULL,
  device_id  text NOT NULL UNIQUE,
  web_token  uuid NOT NULL DEFAULT gen_random_uuid() UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- ------------------------------------------------------------------ requests -> loads -> bids
CREATE TABLE IF NOT EXISTS tms_requests (
  id                bigint GENERATED ALWAYS AS IDENTITY (START WITH 1001) PRIMARY KEY,
  ref               text GENERATED ALWAYS AS ('REQ-' || id) STORED,
  client_id         uuid NOT NULL REFERENCES tms_organizations(id),
  from_city         text REFERENCES tms_cities(code),
  to_city           text NOT NULL REFERENCES tms_cities(code),
  material          text NOT NULL,
  weight_t          numeric CHECK (weight_t > 0),
  vehicle_type      text,
  pickup_at         timestamptz NOT NULL,
  notes             text,
  status            text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected', 'confirmed')),
  created_by        uuid REFERENCES app_profiles(id),
  created_at        timestamptz NOT NULL DEFAULT now(),
  req_type          text NOT NULL DEFAULT 'freight' CHECK (req_type IN ('freight', 'material')),
  details           jsonb NOT NULL DEFAULT '{}',
  quantity          numeric,
  unit              text,
  deploy_needed     boolean NOT NULL DEFAULT true,
  terms_version     text,
  terms_accepted_at timestamptz,
  accepted_bid_id   bigint,
  reject_reason     text
);

CREATE TABLE IF NOT EXISTS tms_loads (
  id                bigint GENERATED ALWAYS AS IDENTITY (START WITH 2001) PRIMARY KEY,
  ref               text GENERATED ALWAYS AS ('LD-' || id) STORED,
  request_id        bigint REFERENCES tms_requests(id),
  client_id         uuid NOT NULL REFERENCES tms_organizations(id),
  from_city         text REFERENCES tms_cities(code),
  to_city           text NOT NULL REFERENCES tms_cities(code),
  material          text NOT NULL,
  weight_t          numeric,
  vehicle_type      text,
  pickup_at         timestamptz NOT NULL,
  status            text NOT NULL DEFAULT 'bidding' CHECK (status IN ('bidding', 'awarded', 'cancelled')),
  closes_at         timestamptz NOT NULL,
  awarded_vendor_id uuid REFERENCES tms_organizations(id),
  awarded_amount    numeric,
  created_at        timestamptz NOT NULL DEFAULT now(),
  load_type         text NOT NULL DEFAULT 'freight' CHECK (load_type IN ('freight', 'material')),
  details           jsonb NOT NULL DEFAULT '{}',
  quantity          numeric,
  unit              text
);

CREATE TABLE IF NOT EXISTS tms_load_invites (
  load_id    bigint NOT NULL REFERENCES tms_loads(id) ON DELETE CASCADE,
  vendor_id  uuid NOT NULL REFERENCES tms_organizations(id),
  invited_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (load_id, vendor_id)
);

CREATE TABLE IF NOT EXISTS tms_bids (
  id                bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  load_id           bigint NOT NULL REFERENCES tms_loads(id) ON DELETE CASCADE,
  vendor_id         uuid NOT NULL REFERENCES tms_organizations(id),
  amount            numeric NOT NULL CHECK (amount > 0),
  created_at        timestamptz NOT NULL DEFAULT now(),
  updated_at        timestamptz NOT NULL DEFAULT now(),
  unit_price        numeric,
  days              integer,
  dispatch_city     text REFERENCES tms_cities(code),
  notes             text,
  valid_until       timestamptz,
  terms_accepted_at timestamptz,
  UNIQUE (load_id, vendor_id)
);

-- ------------------------------------------------------------------ trips & tracking
CREATE TABLE IF NOT EXISTS tms_trips (
  id              bigint GENERATED ALWAYS AS IDENTITY (START WITH 1051) PRIMARY KEY,
  ref             text GENERATED ALWAYS AS ('TRP-' || id) STORED,
  load_id         bigint REFERENCES tms_loads(id),
  client_id       uuid NOT NULL REFERENCES tms_organizations(id),
  vendor_id       uuid NOT NULL REFERENCES tms_organizations(id),
  from_city       text NOT NULL REFERENCES tms_cities(code),
  to_city         text NOT NULL REFERENCES tms_cities(code),
  material        text,
  weight_t        numeric,
  distance_km     numeric NOT NULL,
  vendor_amount   numeric NOT NULL,
  freight_amount  numeric NOT NULL,
  vehicle_no      text,
  driver_id       uuid REFERENCES tms_drivers(id),
  status          text NOT NULL DEFAULT 'awaiting_vehicle'
                  CHECK (status IN ('awaiting_vehicle', 'scheduled', 'in_transit', 'arrived', 'delivered', 'cancelled')),
  pickup_at       timestamptz,
  planned_arrival timestamptz,
  started_at      timestamptz,
  arrived_at      timestamptz,
  delivered_at    timestamptz,
  last_lat        double precision,
  last_lon        double precision,
  last_speed_kmh  numeric,
  last_ping_at    timestamptz,
  last_source     text,
  progress_km     numeric NOT NULL DEFAULT 0,
  created_at      timestamptz NOT NULL DEFAULT now(),
  trip_type       text NOT NULL DEFAULT 'freight',
  deploy_needed   boolean NOT NULL DEFAULT true
);
CREATE INDEX IF NOT EXISTS idx_tms_trips_client ON tms_trips(client_id);
CREATE INDEX IF NOT EXISTS idx_tms_trips_vendor ON tms_trips(vendor_id);

CREATE TABLE IF NOT EXISTS tms_locations (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  trip_id     bigint REFERENCES tms_trips(id) ON DELETE CASCADE,
  driver_id   uuid REFERENCES tms_drivers(id),
  device_id   text,
  lat         double precision NOT NULL,
  lon         double precision NOT NULL,
  speed_kmh   numeric,
  accuracy_m  numeric,
  battery_pct numeric,
  source      text NOT NULL CHECK (source IN ('traccar', 'web', 'fastag', 'sim', 'manual')),
  recorded_at timestamptz NOT NULL,
  received_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_tms_locations_trip ON tms_locations(trip_id, recorded_at);

CREATE TABLE IF NOT EXISTS tms_ewaybills (
  trip_id        bigint PRIMARY KEY REFERENCES tms_trips(id) ON DELETE CASCADE,
  ewb_no         text NOT NULL,
  valid_until    timestamptz NOT NULL,
  extended_count integer NOT NULL DEFAULT 0,
  updated_at     timestamptz NOT NULL DEFAULT now()
);

-- CH Deploy: on-site loading / unloading / POD / inspection tasks done by EMS field staff.
CREATE TABLE IF NOT EXISTS tms_tasks (
  id           bigint GENERATED ALWAYS AS IDENTITY (START WITH 301) PRIMARY KEY,
  ref          text GENERATED ALWAYS AS ('DPL-' || id) STORED,
  trip_id      bigint REFERENCES tms_trips(id) ON DELETE CASCADE,
  type         text NOT NULL CHECK (type IN ('loading', 'unloading', 'pod', 'inspection', 'documents')),
  site         text,
  assignee_id  uuid REFERENCES app_profiles(id),
  status       text NOT NULL DEFAULT 'scheduled' CHECK (status IN ('scheduled', 'onsite', 'done')),
  checklist    jsonb NOT NULL DEFAULT '[]',
  created_at   timestamptz NOT NULL DEFAULT now(),
  completed_at timestamptz
);

CREATE TABLE IF NOT EXISTS tms_documents (
  id           bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  trip_id      bigint NOT NULL REFERENCES tms_trips(id) ON DELETE CASCADE,
  kind         text NOT NULL CHECK (kind IN ('invoice', 'lr', 'ewaybill', 'pod', 'photo', 'other')),
  storage_path text NOT NULL,
  uploaded_by  text NOT NULL,
  verified     boolean NOT NULL DEFAULT false,
  verified_by  uuid REFERENCES app_profiles(id),
  created_at   timestamptz NOT NULL DEFAULT now()
);

-- ------------------------------------------------------------------ money
CREATE TABLE IF NOT EXISTS tms_invoices (
  id         bigint GENERATED ALWAYS AS IDENTITY (START WITH 5021) PRIMARY KEY,
  ref        text GENERATED ALWAYS AS ('INV-' || id) STORED,
  trip_id    bigint NOT NULL UNIQUE REFERENCES tms_trips(id),
  client_id  uuid NOT NULL REFERENCES tms_organizations(id),
  amount     numeric NOT NULL,
  status     text NOT NULL DEFAULT 'sent' CHECK (status IN ('sent', 'paid')),
  created_at timestamptz NOT NULL DEFAULT now(),
  paid_at    timestamptz
);

CREATE TABLE IF NOT EXISTS tms_payables (
  id         bigint GENERATED ALWAYS AS IDENTITY (START WITH 801) PRIMARY KEY,
  ref        text GENERATED ALWAYS AS ('PAY-' || id) STORED,
  trip_id    bigint NOT NULL UNIQUE REFERENCES tms_trips(id),
  vendor_id  uuid NOT NULL REFERENCES tms_organizations(id),
  amount     numeric NOT NULL,
  status     text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'paid')),
  created_at timestamptz NOT NULL DEFAULT now(),
  paid_at    timestamptz
);

CREATE TABLE IF NOT EXISTS tms_trip_events (
  id         bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  trip_id    bigint NOT NULL REFERENCES tms_trips(id) ON DELETE CASCADE,
  text       text NOT NULL,
  actor      text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS tms_contracts (
  id            bigint GENERATED ALWAYS AS IDENTITY (START WITH 301) PRIMARY KEY,
  ref           text GENERATED ALWAYS AS ('CON-' || id) STORED,
  org_id        uuid NOT NULL REFERENCES tms_organizations(id),
  title         text NOT NULL,
  scope         text NOT NULL CHECK (scope IN ('freight', 'material', 'both', 'services')),
  coverage      text,
  rate_basis    text,
  rate          numeric,
  valid_from    date NOT NULL,
  valid_to      date NOT NULL,
  payment_terms text,
  notes         text,
  file_path     text,
  status        text NOT NULL DEFAULT 'active' CHECK (status IN ('draft', 'active', 'terminated')),
  created_by    uuid REFERENCES app_profiles(id),
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now(),
  CHECK (valid_to >= valid_from)
);

CREATE TABLE IF NOT EXISTS tms_automation_requests (
  id         bigint GENERATED ALWAYS AS IDENTITY (START WITH 501) PRIMARY KEY,
  ref        text GENERATED ALWAYS AS ('AUT-' || id) STORED,
  org_id     uuid NOT NULL REFERENCES tms_organizations(id),
  raised_by  uuid REFERENCES app_profiles(id),
  title      text NOT NULL,
  process    text NOT NULL,
  frequency  text,
  tools      text,
  outcome    text,
  priority   text NOT NULL DEFAULT 'normal' CHECK (priority IN ('low', 'normal', 'urgent')),
  status     text NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'reviewing', 'in_progress', 'delivered', 'closed')),
  staff_note text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- =====================================================================================
-- Helpers (who is calling, settings, distance, notifications)
-- =====================================================================================

-- TMS role of the signed-in user, from the EMS roles. Inactive accounts get 'pending'.
CREATE OR REPLACE FUNCTION tms_role(p_user uuid DEFAULT auth.uid()) RETURNS text
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT CASE
    WHEN p.id IS NULL OR p.account_status <> 'ACTIVE' THEN 'pending'
    WHEN bool_or(r.role = 'ADMIN') THEN 'admin'
    WHEN bool_or(r.role IN ('OPERATIONS', 'MANAGER')) THEN 'ops'
    WHEN bool_or(r.role = 'VENDOR') AND p.tms_org_id IS NOT NULL THEN 'vendor'
    WHEN bool_or(r.role = 'CUSTOMER') AND p.tms_org_id IS NOT NULL THEN 'client'
    WHEN bool_or(r.role IN ('FIELD_WORKER', 'EMPLOYEE')) THEN 'field'
    ELSE 'pending' END
  FROM app_profiles p LEFT JOIN app_role_assignments r ON r.user_id = p.id
  WHERE p.id = p_user
  GROUP BY p.id, p.account_status, p.tms_org_id
$$;

CREATE OR REPLACE FUNCTION tms_org() RETURNS uuid
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT tms_org_id FROM app_profiles WHERE id = auth.uid()
$$;

CREATE OR REPLACE FUNCTION tms_is_staff() RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT coalesce(tms_role() IN ('admin', 'ops'), false)
$$;

CREATE OR REPLACE FUNCTION tms_require(p_roles text[]) RETURNS text
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE r text := coalesce(tms_role(), 'pending');
BEGIN
  IF NOT (r = ANY (p_roles)) THEN
    RAISE EXCEPTION 'You are not allowed to do this (your access: %)', r USING ERRCODE = '42501';
  END IF;
  RETURN r;
END $$;

CREATE OR REPLACE FUNCTION tms_setting(p_key text, p_default numeric) RETURNS numeric
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT coalesce((SELECT value::numeric FROM tms_settings WHERE key = p_key), p_default)
$$;

CREATE OR REPLACE FUNCTION tms_km(lat1 double precision, lon1 double precision, lat2 double precision, lon2 double precision)
RETURNS double precision LANGUAGE sql IMMUTABLE AS $$
  SELECT 6371 * 2 * asin(sqrt(power(sin(radians(lat2 - lat1) / 2), 2)
    + cos(radians(lat1)) * cos(radians(lat2)) * power(sin(radians(lon2 - lon1) / 2), 2)))
$$;

-- Road distance between two cities: straight line x road factor (default 1.2), rounded.
CREATE OR REPLACE FUNCTION tms_city_km(p_from text, p_to text) RETURNS numeric
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT round((tms_km(a.lat, a.lon, b.lat, b.lon) * tms_setting('road_factor', 1.2))::numeric)
  FROM tms_cities a, tms_cities b WHERE a.code = p_from AND b.code = p_to
$$;

CREATE OR REPLACE FUNCTION tms_actor_name() RETURNS text
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT coalesce(display_name, email, 'ChaseHorse') FROM app_profiles WHERE id = auth.uid()
$$;

-- One bell for EMS and TMS: TMS notifications go into the platform notifications table.
CREATE OR REPLACE FUNCTION tms_notify(p_user uuid, p_title text, p_link text) RETURNS void
LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  INSERT INTO notifications (id, user_id, title, body, type, entity_type)
  SELECT gen_random_uuid(), p_user, left(p_title, 250), p_link, 'TMS', 'TMS_LINK'
  WHERE p_user IS NOT NULL AND p_user IS DISTINCT FROM auth.uid()
$$;

CREATE OR REPLACE FUNCTION tms_notify_staff(p_title text, p_link text) RETURNS void
LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  SELECT tms_notify(u.id, p_title, p_link) FROM (
    SELECT DISTINCT p.id FROM app_profiles p JOIN app_role_assignments r ON r.user_id = p.id
    WHERE p.account_status = 'ACTIVE' AND r.role IN ('ADMIN', 'OPERATIONS')) u
$$;

CREATE OR REPLACE FUNCTION tms_notify_org(p_org uuid, p_title text, p_link text) RETURNS void
LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  SELECT tms_notify(p.id, p_title, p_link) FROM app_profiles p
  WHERE p.tms_org_id = p_org AND p.account_status = 'ACTIVE'
$$;

CREATE OR REPLACE FUNCTION tms_event(p_trip bigint, p_text text) RETURNS void
LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  INSERT INTO tms_trip_events (trip_id, text, actor) VALUES (p_trip, p_text, auth.uid()::text)
$$;

-- Can the caller see this trip? (staff, the client, the vendor, or an assigned field person)
CREATE OR REPLACE FUNCTION tms_trip_visible(p_trip bigint) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT tms_is_staff()
      OR EXISTS (SELECT 1 FROM tms_trips t WHERE t.id = p_trip AND tms_org() IN (t.client_id, t.vendor_id))
      OR EXISTS (SELECT 1 FROM tms_tasks k WHERE k.trip_id = p_trip AND k.assignee_id = auth.uid())
$$;

-- =====================================================================================
-- Row level security: read access per role; no direct writes.
-- =====================================================================================
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['tms_settings','tms_cities','tms_vehicle_mileage','tms_terms_docs','tms_organizations',
    'tms_drivers','tms_requests','tms_loads','tms_load_invites','tms_bids','tms_trips','tms_locations','tms_ewaybills',
    'tms_tasks','tms_documents','tms_invoices','tms_payables','tms_trip_events','tms_contracts','tms_automation_requests']
  LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('REVOKE ALL ON %I FROM anon, authenticated', t);
    EXECUTE format('GRANT SELECT ON %I TO authenticated', t);
  END LOOP;
END $$;

DROP POLICY IF EXISTS tms_read ON tms_settings;          CREATE POLICY tms_read ON tms_settings          FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS tms_read ON tms_cities;            CREATE POLICY tms_read ON tms_cities            FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS tms_read ON tms_vehicle_mileage;   CREATE POLICY tms_read ON tms_vehicle_mileage   FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS tms_read ON tms_terms_docs;        CREATE POLICY tms_read ON tms_terms_docs        FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS tms_read ON tms_organizations;     CREATE POLICY tms_read ON tms_organizations     FOR SELECT TO authenticated USING (tms_is_staff() OR id = tms_org());
DROP POLICY IF EXISTS tms_read ON tms_drivers;           CREATE POLICY tms_read ON tms_drivers           FOR SELECT TO authenticated USING (tms_is_staff() OR vendor_id = tms_org());
DROP POLICY IF EXISTS tms_read ON tms_requests;          CREATE POLICY tms_read ON tms_requests          FOR SELECT TO authenticated USING (tms_is_staff() OR client_id = tms_org());
DROP POLICY IF EXISTS tms_read ON tms_loads;             CREATE POLICY tms_read ON tms_loads             FOR SELECT TO authenticated USING (
  tms_is_staff() OR client_id = tms_org() OR awarded_vendor_id = tms_org()
  OR EXISTS (SELECT 1 FROM tms_load_invites i WHERE i.load_id = id AND i.vendor_id = tms_org()));
DROP POLICY IF EXISTS tms_read ON tms_load_invites;      CREATE POLICY tms_read ON tms_load_invites      FOR SELECT TO authenticated USING (tms_is_staff() OR vendor_id = tms_org());
DROP POLICY IF EXISTS tms_read ON tms_bids;              CREATE POLICY tms_read ON tms_bids              FOR SELECT TO authenticated USING (tms_is_staff() OR vendor_id = tms_org());
DROP POLICY IF EXISTS tms_read ON tms_trips;             CREATE POLICY tms_read ON tms_trips             FOR SELECT TO authenticated USING (tms_trip_visible(id));
DROP POLICY IF EXISTS tms_read ON tms_locations;         CREATE POLICY tms_read ON tms_locations         FOR SELECT TO authenticated USING (tms_trip_visible(trip_id));
DROP POLICY IF EXISTS tms_read ON tms_ewaybills;         CREATE POLICY tms_read ON tms_ewaybills         FOR SELECT TO authenticated USING (tms_trip_visible(trip_id));
DROP POLICY IF EXISTS tms_read ON tms_tasks;             CREATE POLICY tms_read ON tms_tasks             FOR SELECT TO authenticated USING (tms_is_staff() OR assignee_id = auth.uid() OR tms_trip_visible(trip_id));
DROP POLICY IF EXISTS tms_read ON tms_documents;         CREATE POLICY tms_read ON tms_documents         FOR SELECT TO authenticated USING (tms_trip_visible(trip_id));
DROP POLICY IF EXISTS tms_read ON tms_invoices;          CREATE POLICY tms_read ON tms_invoices          FOR SELECT TO authenticated USING (tms_is_staff() OR client_id = tms_org());
DROP POLICY IF EXISTS tms_read ON tms_payables;          CREATE POLICY tms_read ON tms_payables          FOR SELECT TO authenticated USING (tms_is_staff() OR vendor_id = tms_org());
DROP POLICY IF EXISTS tms_read ON tms_trip_events;       CREATE POLICY tms_read ON tms_trip_events       FOR SELECT TO authenticated USING (tms_trip_visible(trip_id));
DROP POLICY IF EXISTS tms_read ON tms_contracts;         CREATE POLICY tms_read ON tms_contracts         FOR SELECT TO authenticated USING (tms_is_staff() OR (org_id = tms_org() AND status <> 'draft'));
DROP POLICY IF EXISTS tms_read ON tms_automation_requests; CREATE POLICY tms_read ON tms_automation_requests FOR SELECT TO authenticated USING (tms_is_staff() OR org_id = tms_org());

-- =====================================================================================
-- Views used by the TMS screens. They run as their owner and filter rows themselves by role,
-- and hide commercial fields the caller must not see (vendor price from clients, driver
-- tracking token from clients).
-- =====================================================================================
CREATE OR REPLACE VIEW tms_v_trips_live AS
WITH s AS (
  SELECT tms_setting('avg_speed_kmh', 42) AS speed, tms_setting('no_signal_minutes', 30) AS nosig,
         tms_setting('late_minutes', 60) AS late, tms_is_staff() AS staff, tms_org() AS org
), base AS (
  SELECT t.*, s.*, greatest(t.distance_km - t.progress_km, 0) AS remaining,
         l.vehicle_type AS load_vehicle_type
  FROM tms_trips t CROSS JOIN s LEFT JOIN tms_loads l ON l.id = t.load_id
  WHERE tms_trip_visible(t.id)
)
SELECT b.id, b.ref, b.load_id, b.client_id, b.vendor_id, b.from_city, b.to_city, b.material, b.weight_t,
       b.distance_km, b.vehicle_no, b.driver_id, b.status, b.pickup_at, b.planned_arrival, b.started_at,
       b.arrived_at, b.delivered_at, b.last_lat, b.last_lon, b.last_speed_kmh, b.last_ping_at, b.last_source,
       b.progress_km, b.created_at,
       CASE WHEN b.staff OR b.org = b.vendor_id THEN b.vendor_amount END AS vendor_amount,
       CASE WHEN b.staff OR b.org = b.client_id THEN b.freight_amount END AS freight_amount,
       c.name AS client_name, v.name AS vendor_name, d.name AS driver_name,
       CASE WHEN b.staff OR b.org = b.vendor_id THEN d.phone END AS driver_phone,
       CASE WHEN b.staff OR b.org = b.vendor_id THEN d.web_token END AS driver_token,
       fc.name AS from_name, tc.name AS to_name,
       b.remaining AS remaining_km,
       CASE WHEN b.status = 'in_transit'
            THEN coalesce(b.last_ping_at, now()) + make_interval(mins => (b.remaining / b.speed * 60)::int) END AS eta,
       CASE WHEN b.status <> 'in_transit' THEN b.status
            WHEN b.last_ping_at IS NULL OR b.last_ping_at < now() - make_interval(mins => b.nosig::int) THEN 'no_signal'
            WHEN coalesce(b.last_ping_at, now()) + make_interval(mins => (b.remaining / b.speed * 60)::int)
                 > b.planned_arrival + make_interval(mins => b.late::int) THEN 'late'
            ELSE 'on_time' END AS live_status,
       b.trip_type, b.deploy_needed, b.load_vehicle_type AS vehicle_type
FROM base b
JOIN tms_organizations c ON c.id = b.client_id
JOIN tms_organizations v ON v.id = b.vendor_id
LEFT JOIN tms_drivers d ON d.id = b.driver_id
LEFT JOIN tms_cities fc ON fc.code = b.from_city
LEFT JOIN tms_cities tc ON tc.code = b.to_city;

CREATE OR REPLACE VIEW tms_v_quotes AS
WITH s AS (SELECT tms_setting('service_fee_pct', 8) AS fee, tms_is_staff() AS staff, tms_org() AS org)
SELECT b.id, b.load_id, l.ref AS load_ref, l.request_id, l.load_type, l.client_id, l.material, l.quantity, l.unit,
       l.status AS load_status, l.closes_at,
       row_number() OVER (PARTITION BY b.load_id ORDER BY b.amount, b.id)::int AS quote_no,
       round(b.amount * (1 + s.fee / 100)) AS client_price,
       CASE WHEN b.unit_price IS NOT NULL THEN round(b.unit_price * (1 + s.fee / 100), 2) END AS client_unit_price,
       CASE WHEN s.staff OR s.org = b.vendor_id THEN b.amount END AS vendor_amount,
       CASE WHEN s.staff OR s.org = b.vendor_id THEN b.unit_price END AS vendor_unit_price,
       b.days, b.notes, b.valid_until, b.dispatch_city, dc.name AS dispatch_name, b.updated_at,
       v.name AS vendor_name, b.vendor_id, v.on_time_pct, v.rating,
       (r.accepted_bid_id = b.id OR (l.status = 'awarded' AND l.awarded_vendor_id = b.vendor_id)) AS accepted,
       s.fee AS fee_pct,
       CASE WHEN s.staff THEN round(b.amount * s.fee / 100) END AS fee_amount
FROM tms_bids b CROSS JOIN s
JOIN tms_loads l ON l.id = b.load_id
JOIN tms_organizations v ON v.id = b.vendor_id
LEFT JOIN tms_requests r ON r.id = l.request_id
LEFT JOIN tms_cities dc ON dc.code = b.dispatch_city
WHERE s.staff OR l.client_id = s.org OR b.vendor_id = s.org;

CREATE OR REPLACE VIEW tms_v_ewaybills AS
SELECT e.trip_id, e.ewb_no, e.valid_until, e.extended_count, e.updated_at, t.ref AS trip_ref, t.client_id,
       t.status AS trip_status,
       round((extract(epoch FROM (e.valid_until - now())) / 3600)::numeric, 1) AS hours_left,
       greatest(t.distance_km - t.progress_km, 0) AS remaining_km,
       (t.status IN ('scheduled', 'in_transit') AND e.valid_until < now()
          + make_interval(mins => (greatest(t.distance_km - t.progress_km, 0) / tms_setting('avg_speed_kmh', 42) * 60)::int)
          + interval '2 hours') AS needs_extension
FROM tms_ewaybills e JOIN tms_trips t ON t.id = e.trip_id
WHERE tms_trip_visible(e.trip_id);

CREATE OR REPLACE VIEW tms_v_contracts AS
SELECT c.*, o.name AS org_name, o.kind AS party_kind,
       CASE WHEN c.status = 'terminated' THEN 'terminated'
            WHEN c.status = 'draft' THEN 'draft'
            WHEN c.valid_to < current_date THEN 'expired'
            WHEN c.valid_to < current_date + 30 THEN 'expiring'
            WHEN c.valid_from > current_date THEN 'upcoming'
            ELSE 'active' END AS state,
       (c.valid_to - current_date) AS days_left
FROM tms_contracts c JOIN tms_organizations o ON o.id = c.org_id
WHERE tms_is_staff() OR (c.org_id = tms_org() AND c.status <> 'draft');

-- Users as the TMS sees them (staff only).
CREATE OR REPLACE VIEW tms_v_profiles AS
SELECT p.id, p.email, p.display_name AS full_name, p.phone, tms_role(p.id) AS role, p.tms_org_id AS org_id,
       p.tms_base_city AS base_city, p.created_at,
       CASE WHEN p.account_status = 'ACTIVE' THEN 'active' ELSE 'hold' END AS status,
       NULL::timestamptz AS status_changed_at
FROM app_profiles p
WHERE tms_is_staff();

-- The caller's TMS profile (any signed-in user).
CREATE OR REPLACE VIEW tms_v_me AS
SELECT p.id, p.email, p.display_name AS full_name, p.phone, tms_role(p.id) AS role, p.tms_org_id AS org_id,
       p.tms_base_city AS base_city, p.created_at,
       CASE WHEN p.account_status = 'ACTIVE' THEN 'active' ELSE 'hold' END AS status
FROM app_profiles p WHERE p.id = auth.uid();

-- TMS notifications in the TMS shape (title + link), from the shared bell.
CREATE OR REPLACE VIEW tms_v_notifications AS
SELECT n.id, n.user_id, n.title, n.body AS link, 'portal'::text AS channels,
       CASE WHEN n.read THEN n.created_at END AS read_at, n.created_at
FROM notifications n
WHERE n.user_id = auth.uid() AND n.type = 'TMS';

GRANT SELECT ON tms_v_trips_live, tms_v_quotes, tms_v_ewaybills, tms_v_contracts, tms_v_profiles, tms_v_me, tms_v_notifications TO authenticated;
REVOKE ALL ON tms_v_trips_live, tms_v_quotes, tms_v_ewaybills, tms_v_contracts, tms_v_profiles, tms_v_me, tms_v_notifications FROM anon;

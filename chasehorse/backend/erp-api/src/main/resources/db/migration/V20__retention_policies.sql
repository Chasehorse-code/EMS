-- V20__retention_policies.sql
-- Phase 6 of docs/SYSTEM_DESIGN.md: admin-configurable retention, one row per record type.
-- The nightly RetentionJob in the API applies them; every run writes an audit_events row.

CREATE TABLE IF NOT EXISTS retention_policies (
  record_type     text PRIMARY KEY CHECK (record_type IN
                    ('GPS_RAW', 'TMS_TRIP_LOCATIONS', 'EVIDENCE', 'HANDOVERS', 'FINANCIAL', 'AUDIT')),
  retention_days  int NOT NULL CHECK (retention_days BETWEEN 30 AND 7300),
  legal_hold      boolean NOT NULL DEFAULT false,   -- true = never delete while set
  auto_purge      boolean NOT NULL DEFAULT false,   -- only GPS types are purged automatically
  policy_version  int NOT NULL DEFAULT 1,
  updated_by      uuid REFERENCES app_profiles(id),
  updated_at      timestamptz NOT NULL DEFAULT now(),
  note            text
);
ALTER TABLE retention_policies ENABLE ROW LEVEL SECURITY;

-- Defaults are suggestions; financial and audit records follow Indian GST / Companies Act
-- record-keeping (8 years). Confirm with legal before shortening anything.
INSERT INTO retention_policies (record_type, retention_days, auto_purge, note) VALUES
  ('GPS_RAW',            180,  true,  'Raw phone GPS history (location_points). Purged by dropping monthly partitions.'),
  ('TMS_TRIP_LOCATIONS', 365,  true,  'Trip breadcrumbs (tms_locations) for delivered/cancelled trips.'),
  ('EVIDENCE',           2920, false, 'Task photos and checklists. Not purged automatically.'),
  ('HANDOVERS',          2920, false, 'Driver handover history. Not purged automatically.'),
  ('FINANCIAL',          2920, false, 'Wallet ledger, invoices, payables. Never purged automatically.'),
  ('AUDIT',              2920, false, 'audit_events. Never purged automatically.')
ON CONFLICT (record_type) DO NOTHING;

-- Drops whole monthly partitions of location_points that end before p_before (cheap, no row deletes).
CREATE OR REPLACE FUNCTION public.location_points_drop_before(p_before timestamptz)
RETURNS int LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE r record; v_dropped int := 0; v_upper timestamptz;
BEGIN
  FOR r IN
    SELECT c.relname, pg_get_expr(c.relpartbound, c.oid) AS bound
    FROM pg_inherits i JOIN pg_class c ON c.oid = i.inhrelid
    WHERE i.inhparent = 'public.location_points'::regclass AND c.relname ~ '^location_points_[0-9]{4}_[0-9]{2}$'
  LOOP
    v_upper := (regexp_match(r.bound, 'TO \(''([^'']+)''\)'))[1]::timestamptz;
    IF v_upper IS NOT NULL AND v_upper <= p_before THEN
      EXECUTE format('DROP TABLE public.%I', r.relname);
      v_dropped := v_dropped + 1;
    END IF;
  END LOOP;
  -- Points that landed in the default partition (clock skew, very old backlog) are deleted row-wise.
  DELETE FROM location_points_default WHERE recorded_at < p_before;
  RETURN v_dropped;
END $$;
REVOKE EXECUTE ON FUNCTION public.location_points_drop_before(timestamptz) FROM PUBLIC, anon, authenticated;

-- audit_events is append-only for everyone except the owner (the API).
REVOKE UPDATE, DELETE, TRUNCATE ON audit_events FROM anon, authenticated;

-- V19__tms_drivers_and_handover.sql
-- Phases 4-5 of docs/SYSTEM_DESIGN.md: truck drivers as app users, driver assignment history
-- and OTP-verified driver handover. Written only by the Spring API.

-- ---------------------------------------------------------------- Phase 4: drivers as users
ALTER TABLE tms_drivers ADD COLUMN IF NOT EXISTS user_id uuid UNIQUE REFERENCES app_profiles(id) ON DELETE SET NULL;
ALTER TABLE tms_drivers ADD COLUMN IF NOT EXISTS active boolean NOT NULL DEFAULT true;

-- A signed-in user asks to be linked to the driver record their transporter created for their
-- mobile number. The transporter (vendor) or ops confirms it is really them.
CREATE TABLE IF NOT EXISTS tms_driver_link_requests (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     uuid NOT NULL REFERENCES app_profiles(id) ON DELETE CASCADE,
  driver_id   uuid NOT NULL REFERENCES tms_drivers(id) ON DELETE CASCADE,
  status      text NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'APPROVED', 'REJECTED', 'CANCELLED')),
  decided_by  uuid REFERENCES app_profiles(id),
  reason      text,
  created_at  timestamptz NOT NULL DEFAULT now(),
  decided_at  timestamptz
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_one_pending_link_per_user ON tms_driver_link_requests(user_id) WHERE status = 'PENDING';
ALTER TABLE tms_driver_link_requests ENABLE ROW LEVEL SECURITY;

-- ---------------------------------------------------------------- Phase 5: assignments + handover
-- Who drove a trip and when. tms_trips.driver_id stays the "current driver" pointer so existing
-- views, RLS and screens keep working; this table is the history.
CREATE TABLE IF NOT EXISTS tms_trip_drivers (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  trip_id      bigint NOT NULL REFERENCES tms_trips(id) ON DELETE CASCADE,
  driver_id    uuid NOT NULL REFERENCES tms_drivers(id),
  active       boolean NOT NULL DEFAULT true,
  started_at   timestamptz NOT NULL DEFAULT now(),
  ended_at     timestamptz,
  handover_id  uuid
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_one_active_driver_per_trip ON tms_trip_drivers(trip_id) WHERE active;
CREATE INDEX IF NOT EXISTS ix_tms_trip_drivers_driver ON tms_trip_drivers(driver_id, active);
ALTER TABLE tms_trip_drivers ENABLE ROW LEVEL SECURITY;

INSERT INTO tms_trip_drivers (trip_id, driver_id, active, started_at)
SELECT t.id, t.driver_id, true, coalesce(t.started_at, t.created_at)
FROM tms_trips t
WHERE t.driver_id IS NOT NULL
  AND NOT EXISTS (SELECT 1 FROM tms_trip_drivers d WHERE d.trip_id = t.id AND d.active);

CREATE TABLE IF NOT EXISTS tms_handovers (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  trip_id          bigint NOT NULL REFERENCES tms_trips(id),
  from_driver_id   uuid REFERENCES tms_drivers(id),
  to_driver_id     uuid NOT NULL REFERENCES tms_drivers(id),
  requested_by     uuid NOT NULL REFERENCES app_profiles(id),
  approved_by      uuid REFERENCES app_profiles(id),
  status           text NOT NULL DEFAULT 'REQUESTED'
                   CHECK (status IN ('REQUESTED', 'APPROVED', 'COMPLETED', 'REJECTED', 'CANCELLED', 'EXPIRED')),
  reason           text NOT NULL,
  decision_reason  text,
  otp_hash         text,
  otp_expires_at   timestamptz,
  otp_attempts     int NOT NULL DEFAULT 0,
  otp_sends        int NOT NULL DEFAULT 0,
  otp_last_sent_at timestamptz,
  lat              double precision,
  lon              double precision,
  device_id        uuid REFERENCES devices(id),
  created_at       timestamptz NOT NULL DEFAULT now(),
  approved_at      timestamptz,
  completed_at     timestamptz
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_one_open_handover ON tms_handovers(trip_id) WHERE status IN ('REQUESTED', 'APPROVED');
CREATE INDEX IF NOT EXISTS ix_tms_handovers_trip ON tms_handovers(trip_id, created_at DESC);
ALTER TABLE tms_handovers ENABLE ROW LEVEL SECURITY;

ALTER TABLE tms_trip_drivers
  ADD CONSTRAINT fk_tms_trip_drivers_handover FOREIGN KEY (handover_id) REFERENCES tms_handovers(id);

-- Finished handovers are permanent history.
CREATE OR REPLACE FUNCTION public.tms_handovers_freeze() RETURNS trigger
LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'Handover history cannot be deleted';
  END IF;
  IF OLD.status IN ('COMPLETED', 'REJECTED', 'CANCELLED', 'EXPIRED') THEN
    RAISE EXCEPTION 'A finished handover cannot be changed';
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS trg_tms_handovers_freeze ON tms_handovers;
CREATE TRIGGER trg_tms_handovers_freeze BEFORE UPDATE OR DELETE ON tms_handovers
  FOR EACH ROW EXECUTE FUNCTION tms_handovers_freeze();
REVOKE EXECUTE ON FUNCTION public.tms_handovers_freeze() FROM PUBLIC, anon, authenticated;

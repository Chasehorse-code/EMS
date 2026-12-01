-- QA audit 2026-12-01: Supabase advisor fixes.
-- 1. Fixed search_path on a function (advisor 0011).
ALTER FUNCTION public.loc_tracking_state(loc_assignments) SET search_path = public;

-- 2. Indexes for the foreign keys the TMS screens join on every load (advisor 0001). The rest of the
--    unindexed foreign keys are audit/actor columns that are never filtered on.
CREATE INDEX IF NOT EXISTS idx_tms_trips_driver      ON tms_trips(driver_id);
CREATE INDEX IF NOT EXISTS idx_tms_trips_load        ON tms_trips(load_id);
CREATE INDEX IF NOT EXISTS idx_tms_trip_events_trip  ON tms_trip_events(trip_id);
CREATE INDEX IF NOT EXISTS idx_tms_documents_trip    ON tms_documents(trip_id);
CREATE INDEX IF NOT EXISTS idx_tms_bids_vendor       ON tms_bids(vendor_id);
CREATE INDEX IF NOT EXISTS idx_tms_loads_request     ON tms_loads(request_id);
CREATE INDEX IF NOT EXISTS idx_tms_drivers_vendor    ON tms_drivers(vendor_id);
CREATE INDEX IF NOT EXISTS idx_wallet_ledger_task    ON wallet_ledger(task_id);
CREATE INDEX IF NOT EXISTS idx_support_tickets_task  ON support_tickets(related_task_id);

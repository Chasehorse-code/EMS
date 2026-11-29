-- V17__security_hardening.sql
-- Phase 0 security fixes from docs/SYSTEM_DESIGN.md §0. (V15/V16 are already used in the
-- Supabase migration history for TMS reference/sample data, so this is V17.)
--
-- Rule from here on: a function callable from the browser/app derives the caller from
-- auth.uid(); it never takes the caller's identity as an argument.

-- S1: functions that trust a caller-supplied actor id are backend-only (the Spring API
-- connects as the owner, which keeps EXECUTE).
REVOKE EXECUTE ON FUNCTION
  public.decide_account(uuid, uuid, character varying, text),
  public.assign_task_to_worker(uuid, uuid, uuid),
  public.can_manage_employee(uuid, uuid),
  public.can_manage_task(uuid, uuid),
  public.can_manage_ticket(uuid, uuid),
  public.manager_covers_state(uuid, character varying)
FROM PUBLIC, anon, authenticated;

-- S2: trigger / maintenance functions are not API endpoints (triggers still fire:
-- EXECUTE is not checked when a trigger runs).
REVOKE EXECUTE ON FUNCTION
  public.handle_new_auth_user(),
  public.handle_auth_email_confirmed(),
  public.rls_auto_enable()
FROM PUBLIC, anon, authenticated;
-- Belt and braces: the auth service (inserts into auth.users) keeps the right explicitly.
GRANT EXECUTE ON FUNCTION public.handle_new_auth_user(), public.handle_auth_email_confirmed()
  TO supabase_auth_admin;

-- S4: internal TMS helpers; the tms_* business functions call them as owner.
REVOKE EXECUTE ON FUNCTION
  public.tms_notify(uuid, text, text),
  public.tms_notify_org(uuid, text, text),
  public.tms_notify_staff(text, text),
  public.tms_event(bigint, text)
FROM PUBLIC, anon, authenticated;

-- S3 (defence in depth): the tms_v_* views filter rows themselves (tms_is_staff(),
-- tms_org(), auth.uid(), tms_trip_visible()) and are intentionally owner-rights so clients
-- can see quotes on their loads. They are only read by signed-in pages, so anon gets nothing.
REVOKE ALL ON
  public.tms_v_profiles, public.tms_v_me, public.tms_v_notifications, public.tms_v_trips_live,
  public.tms_v_quotes, public.tms_v_ewaybills, public.tms_v_contracts
FROM anon;

-- S5: pin search_path.
ALTER FUNCTION public.update_updated_at_column() SET search_path = public;
ALTER FUNCTION public.manager_covers_state(uuid, character varying) SET search_path = public;
ALTER FUNCTION public.can_manage_employee(uuid, uuid) SET search_path = public;
ALTER FUNCTION public.can_manage_task(uuid, uuid) SET search_path = public;
ALTER FUNCTION public.can_manage_ticket(uuid, uuid) SET search_path = public;
ALTER FUNCTION public.decide_account(uuid, uuid, character varying, text) SET search_path = public;
ALTER FUNCTION public.assign_task_to_worker(uuid, uuid, uuid) SET search_path = public;
ALTER FUNCTION public.random_uuid() SET search_path = public;
ALTER FUNCTION public.tms_km(double precision, double precision, double precision, double precision) SET search_path = public;

-- S7: one in-progress task per field worker, enforced by the database.
CREATE UNIQUE INDEX IF NOT EXISTS uq_one_active_task_per_worker
  ON public.tasks (assigned_to) WHERE status = 'IN_PROGRESS';

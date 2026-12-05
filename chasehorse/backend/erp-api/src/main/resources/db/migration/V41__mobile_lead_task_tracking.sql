-- ChaseHorse mobile app: on-field leads share their location while they work a task.
--
-- loc_my_tasks()          the signed-in worker's open tasks (ASSIGNED / IN_PROGRESS) with the
--                         task location and any tracking link already running, so the app can
--                         find the task the worker is standing at when they log in.
-- loc_my_task_link(task)  starts (or resumes) tracking for one of the worker's own tasks and
--                         returns the token the phone's background service sends points with.
-- Trigger                 tracking ends when the task leaves ASSIGNED / IN_PROGRESS
--                         (submitted, approved, rejected, cancelled...).

CREATE OR REPLACE FUNCTION public.loc_my_tasks()
RETURNS jsonb
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $function$
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Sign in first' USING ERRCODE = '42501'; END IF;
  RETURN coalesce((
    SELECT jsonb_agg(jsonb_build_object(
      'id', k.id, 'ref', coalesce(k.display_id, left(k.id::text, 8)), 'title', k.title,
      'status', k.status, 'address', coalesce(k.location_address, k.location_area),
      'lat', k.location_lat, 'lon', k.location_lng, 'due_at', k.due_at,
      'radius_m', coalesce(k.geofence_radius_meters, 200),
      'token', a.token, 'tracking_status', a.status) ORDER BY k.due_at NULLS LAST, k.created_at)
      FROM tasks k
      LEFT JOIN loc_assignments a ON a.task_id = k.id AND a.status IN ('pending', 'active')
     WHERE k.assigned_to = auth.uid() AND k.status IN ('ASSIGNED', 'IN_PROGRESS')), '[]'::jsonb);
END $function$;

CREATE OR REPLACE FUNCTION public.loc_my_task_link(p_task uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE k tasks; a loc_assignments;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Sign in first' USING ERRCODE = '42501'; END IF;
  SELECT * INTO k FROM tasks WHERE id = p_task;
  IF k.id IS NULL OR k.assigned_to IS DISTINCT FROM auth.uid() THEN
    RAISE EXCEPTION 'This task is not assigned to you' USING ERRCODE = '42501'; END IF;
  IF k.status NOT IN ('ASSIGNED', 'IN_PROGRESS') THEN
    RAISE EXCEPTION 'This task is no longer open' USING ERRCODE = 'P0001'; END IF;

  SELECT * INTO a FROM loc_assignments WHERE task_id = p_task AND status IN ('pending', 'active') FOR UPDATE;
  IF a.id IS NULL THEN
    INSERT INTO loc_assignments (kind, task_id, assignee_name, assignee_phone, created_by)
    SELECT 'field_task', k.id, p.display_name, p.phone, auth.uid()
      FROM (SELECT 1) x LEFT JOIN app_profiles p ON p.id = auth.uid()
    RETURNING * INTO a;
  END IF;
  -- The worker is signed in, so no phone-digit check is needed.
  UPDATE loc_assignments SET status = 'active', started_at = coalesce(started_at, now()),
         verified_at = coalesce(verified_at, now())
   WHERE id = a.id RETURNING * INTO a;
  RETURN jsonb_build_object('token', a.token, 'status', a.status, 'task_id', k.id,
                            'ref', coalesce(k.display_id, left(k.id::text, 8)), 'title', k.title);
END $function$;

CREATE OR REPLACE FUNCTION public.loc_end_for_task()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
BEGIN
  IF NEW.status NOT IN ('ASSIGNED', 'IN_PROGRESS') THEN
    UPDATE loc_assignments
       SET status = CASE WHEN NEW.status IN ('CANCELLED', 'OPEN') THEN 'cancelled' ELSE 'completed' END,
           completed_at = now(), gps_off_at = NULL,
           cancel_reason = CASE WHEN NEW.status IN ('CANCELLED', 'OPEN') THEN 'Task ' || lower(NEW.status) END
     WHERE task_id = NEW.id AND status IN ('pending', 'active');
  ELSIF NEW.assigned_to IS DISTINCT FROM OLD.assigned_to THEN
    UPDATE loc_assignments SET status = 'cancelled', completed_at = now(), cancel_reason = 'Task reassigned'
     WHERE task_id = NEW.id AND status IN ('pending', 'active');
  END IF;
  RETURN NEW;
END $function$;

DROP TRIGGER IF EXISTS trg_loc_end_for_task ON public.tasks;
CREATE TRIGGER trg_loc_end_for_task
  AFTER UPDATE OF status, assigned_to ON public.tasks
  FOR EACH ROW
  WHEN (OLD.status IS DISTINCT FROM NEW.status OR OLD.assigned_to IS DISTINCT FROM NEW.assigned_to)
  EXECUTE FUNCTION public.loc_end_for_task();

REVOKE ALL ON FUNCTION public.loc_my_tasks() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.loc_my_task_link(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.loc_end_for_task() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.loc_my_tasks() TO authenticated;
GRANT EXECUTE ON FUNCTION public.loc_my_task_link(uuid) TO authenticated;

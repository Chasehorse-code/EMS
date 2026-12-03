-- POD photo: record where and when the driver took the photo (phone GPS + phone clock), so the
-- web POD pages can show "taken at <place> on <time>" next to the photo.

ALTER TABLE tms_documents
  ADD COLUMN IF NOT EXISTS photo_lat double precision,
  ADD COLUMN IF NOT EXISTS photo_lon double precision,
  ADD COLUMN IF NOT EXISTS photo_acc_m real,
  ADD COLUMN IF NOT EXISTS photo_taken_at timestamptz,
  ADD COLUMN IF NOT EXISTS photo_place text;

ALTER TABLE loc_assignments
  ADD COLUMN IF NOT EXISTS proof_lat double precision,
  ADD COLUMN IF NOT EXISTS proof_lon double precision,
  ADD COLUMN IF NOT EXISTS proof_taken_at timestamptz,
  ADD COLUMN IF NOT EXISTS proof_place text;

-- New optional photo parameters. Older app builds (6 arguments) keep working: the photo location
-- then falls back to the location sent on submit.
DROP FUNCTION IF EXISTS public.loc_complete(uuid, double precision, double precision, text, text, real);

CREATE OR REPLACE FUNCTION public.loc_complete(
  p_token uuid, p_lat double precision, p_lon double precision, p_proof_path text,
  p_note text DEFAULT NULL::text, p_acc real DEFAULT NULL::real,
  p_photo_lat double precision DEFAULT NULL, p_photo_lon double precision DEFAULT NULL,
  p_photo_acc real DEFAULT NULL, p_photo_at timestamptz DEFAULT NULL, p_photo_place text DEFAULT NULL)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE a loc_assignments; v_status text; v_km numeric; v_radius numeric := tms_setting('pod_radius_km', 30); v_to text;
        v_plat double precision; v_plon double precision; v_pacc real; v_pat timestamptz; v_place text;
BEGIN
  SELECT * INTO a FROM loc_assignments WHERE token = p_token FOR UPDATE;
  IF a.id IS NULL THEN RAISE EXCEPTION 'Link not valid' USING ERRCODE = 'P0002'; END IF;
  IF a.status <> 'active' THEN RAISE EXCEPTION 'Start the assignment first' USING ERRCODE = 'P0001'; END IF;
  IF p_lat IS NULL OR p_lon IS NULL THEN RAISE EXCEPTION 'Turn on location to complete' USING ERRCODE = 'P0001'; END IF;
  IF a.kind = 'trip' THEN
    SELECT t.status, c.name INTO v_status, v_to FROM tms_trips t JOIN tms_cities c ON c.code = t.to_city WHERE t.id = a.trip_id;
    v_km := loc_km_to_destination(a.trip_id, p_lat, p_lon);
    IF v_status <> 'arrived' AND (v_km IS NULL OR v_km > v_radius) THEN
      RAISE EXCEPTION 'You are % km from %. You can finish the trip within % km of the delivery location.',
        coalesce(round(v_km)::text, '?'), v_to, round(v_radius) USING ERRCODE = 'P0001';
    END IF;
  END IF;
  IF p_proof_path IS NULL OR p_proof_path NOT LIKE 'loc/' || p_token::text || '/%'
     OR NOT EXISTS (SELECT 1 FROM storage.objects WHERE bucket_id = 'tms-documents' AND name = p_proof_path) THEN
    RAISE EXCEPTION 'Add a proof photo to complete' USING ERRCODE = 'P0001'; END IF;

  -- Photo location: the GPS fix taken with the photo, else the submit location.
  IF p_photo_lat BETWEEN -90 AND 90 AND p_photo_lon BETWEEN -180 AND 180 THEN
    v_plat := p_photo_lat; v_plon := p_photo_lon; v_pacc := p_photo_acc;
  ELSE
    v_plat := p_lat; v_plon := p_lon; v_pacc := p_acc;
  END IF;
  -- Photo time from the phone clock; never in the future, never before the trip started.
  v_pat := least(coalesce(p_photo_at, now()), now());
  IF a.started_at IS NOT NULL AND v_pat < a.started_at THEN v_pat := now(); END IF;
  v_place := left(nullif(trim(p_photo_place), ''), 160);

  PERFORM loc_store_point(a, p_lat, p_lon, p_acc, NULL, NULL, now());
  UPDATE loc_assignments SET status = 'completed', completed_at = now(), proof_path = p_proof_path,
         completion_note = nullif(trim(p_note), ''), gps_off_at = NULL,
         proof_lat = v_plat, proof_lon = v_plon, proof_taken_at = v_pat, proof_place = v_place
   WHERE id = a.id;

  IF a.kind = 'trip' THEN
    INSERT INTO tms_documents (trip_id, kind, storage_path, uploaded_by, photo_lat, photo_lon, photo_acc_m, photo_taken_at, photo_place)
    VALUES (a.trip_id, 'pod', p_proof_path, 'driver (chasehorse-loc)', v_plat, v_plon, v_pacc, v_pat, v_place);
    UPDATE tms_trips SET status = 'arrived', arrived_at = coalesce(arrived_at, now()), progress_km = distance_km
     WHERE id = a.trip_id AND status IN ('scheduled', 'in_transit');
    INSERT INTO tms_trip_events (trip_id, text, actor) VALUES (a.trip_id,
      'Driver uploaded the POD photo (taken ' || to_char(v_pat AT TIME ZONE 'Asia/Kolkata', 'DD Mon HH24:MI') ||
      coalesce(' at ' || v_place, ' at ' || round(v_plat::numeric, 5) || ', ' || round(v_plon::numeric, 5)) || ')', 'driver');
    PERFORM tms_notify_staff((SELECT ref FROM tms_trips WHERE id = a.trip_id) || ': POD uploaded by driver, verify to close', 'trip-' || a.trip_id);
  END IF;
  RETURN loc_assignment(p_token);
END $function$;

REVOKE ALL ON FUNCTION public.loc_complete(uuid, double precision, double precision, text, text, real, double precision, double precision, real, timestamptz, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.loc_complete(uuid, double precision, double precision, text, text, real, double precision, double precision, real, timestamptz, text) TO anon, authenticated;

-- The app shows where and when the POD photo was taken on the "completed" screen.
CREATE OR REPLACE FUNCTION public.loc_assignment(p_token uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE a loc_assignments; t tms_trips; k tasks; v_details jsonb; v_radius numeric := tms_setting('pod_radius_km', 30);
        v_km numeric;
BEGIN
  a := loc_by_token(p_token);
  IF a.id IS NULL THEN RETURN NULL; END IF;
  IF a.kind = 'trip' THEN
    SELECT * INTO t FROM tms_trips WHERE id = a.trip_id;
    v_km := loc_km_to_destination(t.id, coalesce(a.last_lat, t.last_lat), coalesce(a.last_lon, t.last_lon));
    v_details := jsonb_build_object(
      'ref', t.ref, 'trip_status', t.status, 'vehicle_no', t.vehicle_no, 'material', t.material,
      'from_name', (SELECT name FROM tms_cities WHERE code = t.from_city),
      'to_name', (SELECT name FROM tms_cities WHERE code = t.to_city),
      'to_lat', (SELECT lat FROM tms_cities WHERE code = t.to_city),
      'to_lon', (SELECT lon FROM tms_cities WHERE code = t.to_city),
      'distance_km', t.distance_km, 'progress_km', t.progress_km,
      'pickup_at', t.pickup_at, 'planned_arrival', t.planned_arrival,
      'finish_radius_km', v_radius, 'km_to_destination', v_km,
      'can_finish', (t.status = 'arrived' OR (v_km IS NOT NULL AND v_km <= v_radius)));
  ELSE
    SELECT * INTO k FROM tasks WHERE id = a.task_id;
    v_details := jsonb_build_object(
      'ref', coalesce(k.display_id, left(k.id::text, 8)), 'title', k.title, 'description', k.description,
      'address', coalesce(k.location_address, k.location_area), 'to_lat', k.location_lat, 'to_lon', k.location_lng,
      'due_at', k.due_at, 'task_status', k.status, 'can_finish', true);
  END IF;
  RETURN jsonb_build_object(
    'kind', a.kind, 'status', a.status, 'tracking_state', loc_tracking_state(a),
    'assignee_name', a.assignee_name, 'started_at', a.started_at, 'completed_at', a.completed_at,
    'last_ping_at', a.last_ping_at, 'details', v_details,
    'needs_verification', loc_needs_verification(a),
    'verify_locked', (a.verified_at IS NULL AND a.verify_attempts >= 5),
    'cancel_reason', a.cancel_reason,
    'proof_lat', a.proof_lat, 'proof_lon', a.proof_lon,
    'proof_taken_at', a.proof_taken_at, 'proof_place', a.proof_place);
END $function$;

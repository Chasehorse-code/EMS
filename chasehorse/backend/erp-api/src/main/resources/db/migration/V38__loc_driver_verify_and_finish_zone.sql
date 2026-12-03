-- Chasehorse Loc (driver app) trip rules.
--
-- 1. Driver verification: before a trip link can be started, the driver enters the last 4 digits of the
--    mobile number the transporter registered for the trip. Five wrong tries lock the link; the
--    transporter re-saves the truck & driver to issue a new one. Links already running are not affected.
-- 2. Finish zone: a trip can be completed (POD photo + submit) only when the driver is within
--    pod_radius_km (default 30 km) of the delivery city, or after the trip was marked arrived.
-- 3. Driver change: when the transporter changes the driver's mobile number, the old driver's link is
--    cancelled (their app stops tracking) and the new driver gets a fresh link that must be verified.
--    The driver can now also be changed while the truck is on the way (breakdown, shift change).
-- Field-task links (kind = 'field_task') keep their old behaviour.

ALTER TABLE loc_assignments ADD COLUMN IF NOT EXISTS verified_at timestamptz;
ALTER TABLE loc_assignments ADD COLUMN IF NOT EXISTS verify_attempts integer NOT NULL DEFAULT 0;
ALTER TABLE loc_assignments ADD COLUMN IF NOT EXISTS cancel_reason text;

INSERT INTO tms_settings (key, value) VALUES ('pod_radius_km', '30') ON CONFLICT (key) DO NOTHING;

-- Whether a trip link must be verified before it can start.
CREATE OR REPLACE FUNCTION public.loc_needs_verification(a loc_assignments)
 RETURNS boolean
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
  SELECT a.kind = 'trip' AND a.status = 'pending' AND a.verified_at IS NULL
         AND coalesce(length(regexp_replace(a.assignee_phone, '\D', '', 'g')), 0) >= 4
$function$;

-- Distance (km) from a point to the trip's delivery city.
CREATE OR REPLACE FUNCTION public.loc_km_to_destination(p_trip bigint, p_lat double precision, p_lon double precision)
 RETURNS numeric
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT round(tms_km(c.lat, c.lon, p_lat, p_lon)::numeric, 1)
  FROM tms_trips t JOIN tms_cities c ON c.code = t.to_city
  WHERE t.id = p_trip AND p_lat IS NOT NULL AND p_lon IS NOT NULL
$function$;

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
    'cancel_reason', a.cancel_reason);
END $function$;

-- Driver enters the last 4 digits of their registered mobile number.
CREATE OR REPLACE FUNCTION public.loc_verify(p_token uuid, p_code text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE a loc_assignments; v_phone text; v_code text := regexp_replace(coalesce(p_code, ''), '\D', '', 'g');
BEGIN
  SELECT * INTO a FROM loc_assignments WHERE token = p_token FOR UPDATE;
  IF a.id IS NULL THEN RAISE EXCEPTION 'Link not valid' USING ERRCODE = 'P0002'; END IF;
  IF a.status IN ('completed', 'cancelled') THEN RAISE EXCEPTION 'This assignment is already %', a.status USING ERRCODE = 'P0001'; END IF;
  IF NOT loc_needs_verification(a) THEN RETURN loc_assignment(p_token); END IF;
  IF a.verify_attempts >= 5 THEN
    RAISE EXCEPTION 'Too many wrong tries. Ask your transporter to send the link again.' USING ERRCODE = 'P0001'; END IF;
  v_phone := regexp_replace(a.assignee_phone, '\D', '', 'g');
  IF length(v_code) <> 4 OR right(v_phone, 4) <> v_code THEN
    UPDATE loc_assignments SET verify_attempts = verify_attempts + 1 WHERE id = a.id;
    IF a.verify_attempts + 1 >= 5 THEN
      PERFORM tms_notify_staff('TRP-' || a.trip_id || ': driver link locked after 5 wrong verification tries', 'trip-' || a.trip_id);
      RAISE EXCEPTION 'Too many wrong tries. Ask your transporter to send the link again.' USING ERRCODE = 'P0001';
    END IF;
    RAISE EXCEPTION 'That does not match the mobile number registered for this trip (% tries left)', 5 - (a.verify_attempts + 1)
      USING ERRCODE = 'P0001';
  END IF;
  UPDATE loc_assignments SET verified_at = now() WHERE id = a.id;
  INSERT INTO tms_trip_events (trip_id, text, actor) VALUES (a.trip_id, 'Driver ' || coalesce(a.assignee_name, '') || ' verified the trip link', 'driver');
  RETURN loc_assignment(p_token);
END $function$;

CREATE OR REPLACE FUNCTION public.loc_start(p_token uuid, p_lat double precision, p_lon double precision, p_acc real DEFAULT NULL::real, p_battery smallint DEFAULT NULL::smallint, p_app_version text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE a loc_assignments;
BEGIN
  SELECT * INTO a FROM loc_assignments WHERE token = p_token FOR UPDATE;
  IF a.id IS NULL THEN RAISE EXCEPTION 'Link not valid' USING ERRCODE = 'P0002'; END IF;
  IF a.status = 'cancelled' AND a.cancel_reason IS NOT NULL THEN RAISE EXCEPTION '%', a.cancel_reason USING ERRCODE = 'P0001'; END IF;
  IF a.status IN ('completed', 'cancelled') THEN RAISE EXCEPTION 'This assignment is already %', a.status USING ERRCODE = 'P0001'; END IF;
  IF loc_needs_verification(a) THEN
    RAISE EXCEPTION 'Enter the last 4 digits of your mobile number first (update the app if you do not see the box)' USING ERRCODE = 'P0001'; END IF;
  IF p_lat IS NULL OR p_lon IS NULL THEN RAISE EXCEPTION 'Turn on location to start' USING ERRCODE = 'P0001'; END IF;
  IF a.status = 'pending' THEN
    UPDATE loc_assignments SET status = 'active', started_at = now(), app_version = p_app_version
     WHERE id = a.id RETURNING * INTO a;
    IF a.kind = 'trip' THEN
      INSERT INTO tms_trip_events (trip_id, text, actor) VALUES (a.trip_id, 'Driver started location sharing (chasehorse-loc)', 'driver');
    ELSE
      UPDATE tasks SET status = 'IN_PROGRESS', updated_at = now() WHERE id = a.task_id AND status = 'ASSIGNED';
    END IF;
  END IF;
  PERFORM loc_store_point(a, p_lat, p_lon, p_acc, NULL, p_battery, now());
  RETURN loc_assignment(p_token);
END $function$;

CREATE OR REPLACE FUNCTION public.loc_complete(p_token uuid, p_lat double precision, p_lon double precision, p_proof_path text, p_note text DEFAULT NULL::text, p_acc real DEFAULT NULL::real)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE a loc_assignments; v_status text; v_km numeric; v_radius numeric := tms_setting('pod_radius_km', 30); v_to text;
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

  PERFORM loc_store_point(a, p_lat, p_lon, p_acc, NULL, NULL, now());
  UPDATE loc_assignments SET status = 'completed', completed_at = now(), proof_path = p_proof_path,
         completion_note = nullif(trim(p_note), ''), gps_off_at = NULL
   WHERE id = a.id;

  IF a.kind = 'trip' THEN
    INSERT INTO tms_documents (trip_id, kind, storage_path, uploaded_by) VALUES (a.trip_id, 'pod', p_proof_path, 'driver (chasehorse-loc)');
    UPDATE tms_trips SET status = 'arrived', arrived_at = coalesce(arrived_at, now()), progress_km = distance_km
     WHERE id = a.trip_id AND status IN ('scheduled', 'in_transit');
    INSERT INTO tms_trip_events (trip_id, text, actor) VALUES (a.trip_id, 'Driver completed the assignment and uploaded the POD', 'driver');
    PERFORM tms_notify_staff((SELECT ref FROM tms_trips WHERE id = a.trip_id) || ': POD uploaded by driver, verify to close', 'trip-' || a.trip_id);
  END IF;
  RETURN loc_assignment(p_token);
END $function$;

-- Truck & driver: can also be changed while the truck is on the way. A new driver number cancels the
-- old driver's link so only the new (verified) driver shares location.
CREATE OR REPLACE FUNCTION public.tms_assign_vehicle(p_trip bigint, p_vehicle_no text, p_driver_name text, p_driver_phone text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE t tms_trips; v_phone text := regexp_replace(coalesce(p_driver_phone, ''), '\D', '', 'g'); v_driver tms_drivers;
        v_vehicle text := upper(regexp_replace(trim(coalesce(p_vehicle_no, '')), '\s+', ' ', 'g'));
        v_old_phone text; v_changed boolean;
BEGIN
  PERFORM tms_require(ARRAY['vendor', 'admin', 'ops']);
  SELECT * INTO t FROM tms_trips WHERE id = p_trip FOR UPDATE;
  IF NOT FOUND OR (NOT tms_is_staff() AND t.vendor_id IS DISTINCT FROM tms_org()) THEN RAISE EXCEPTION 'Trip not found'; END IF;
  IF t.status NOT IN ('awaiting_vehicle', 'scheduled', 'in_transit') THEN RAISE EXCEPTION 'The truck can no longer be changed (trip is %)', t.status; END IF;
  IF length(v_vehicle) < 6 THEN RAISE EXCEPTION 'Enter the vehicle number, e.g. AP 07 TB 1234'; END IF;
  IF length(v_phone) = 12 AND v_phone LIKE '91%' THEN v_phone := substr(v_phone, 3); END IF;
  IF v_phone !~ '^[6-9][0-9]{9}$' THEN RAISE EXCEPTION 'Enter the driver''s 10-digit mobile number'; END IF;
  IF coalesce(trim(p_driver_name), '') = '' THEN RAISE EXCEPTION 'Enter the driver''s name'; END IF;
  SELECT phone INTO v_old_phone FROM tms_drivers WHERE id = t.driver_id;
  v_changed := v_old_phone IS NOT NULL AND v_old_phone IS DISTINCT FROM v_phone;
  SELECT * INTO v_driver FROM tms_drivers WHERE device_id = v_phone;
  IF FOUND AND v_driver.vendor_id <> t.vendor_id THEN RAISE EXCEPTION 'This mobile number is registered with another transporter'; END IF;
  IF FOUND THEN
    UPDATE tms_drivers SET name = trim(p_driver_name), phone = v_phone WHERE id = v_driver.id RETURNING * INTO v_driver;
  ELSE
    INSERT INTO tms_drivers (vendor_id, name, phone, device_id) VALUES (t.vendor_id, trim(p_driver_name), v_phone, v_phone) RETURNING * INTO v_driver;
  END IF;
  UPDATE tms_trips SET vehicle_no = v_vehicle, driver_id = v_driver.id,
         status = CASE WHEN t.status = 'in_transit' THEN 'in_transit' ELSE 'scheduled' END
   WHERE id = t.id;
  IF v_changed THEN
    UPDATE loc_assignments SET status = 'cancelled', cancel_reason = 'The driver for this trip was changed. This link no longer works on this phone.'
     WHERE trip_id = t.id AND status IN ('pending', 'active');
    PERFORM tms_event(t.id, 'Driver changed to ' || v_driver.name || ' (' || v_vehicle || '). New driver must verify the link.');
  ELSE
    PERFORM tms_event(t.id, 'Truck ' || v_vehicle || ' and driver ' || v_driver.name || ' assigned');
  END IF;
  PERFORM tms_notify_org(t.client_id, CASE WHEN v_changed THEN 'Driver changed on TRP-' ELSE 'Truck ' || v_vehicle || ' assigned to TRP-' END || t.id, 'trip-' || t.id);
  PERFORM tms_notify_staff(CASE WHEN v_changed THEN 'Driver changed on TRP-' ELSE 'Truck assigned to TRP-' END || t.id, 'trip-' || t.id);
  RETURN v_driver.web_token;
END $function$;

-- A pending link whose driver number changed must be verified again.
CREATE OR REPLACE FUNCTION public.loc_link_for_trip(p_trip bigint)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE t tms_trips; a loc_assignments; d tms_drivers;
BEGIN
  SELECT * INTO t FROM tms_trips WHERE id = p_trip;
  IF t.id IS NULL THEN RAISE EXCEPTION 'Trip not found' USING ERRCODE = 'P0002'; END IF;
  IF NOT (tms_is_staff() OR (tms_org() IS NOT NULL AND tms_org() = t.vendor_id)) THEN
    RAISE EXCEPTION 'Not allowed' USING ERRCODE = '42501'; END IF;
  IF t.status NOT IN ('scheduled', 'in_transit', 'arrived') THEN RAISE EXCEPTION 'Trip is %', t.status USING ERRCODE = 'P0001'; END IF;
  SELECT * INTO d FROM tms_drivers WHERE id = t.driver_id;
  SELECT * INTO a FROM loc_assignments WHERE trip_id = p_trip AND status IN ('pending', 'active');
  IF a.id IS NULL THEN
    INSERT INTO loc_assignments (kind, trip_id, assignee_name, assignee_phone, created_by)
    VALUES ('trip', t.id, d.name, d.phone, auth.uid())
    RETURNING * INTO a;
  ELSIF a.status = 'pending' AND (a.assignee_phone IS DISTINCT FROM d.phone OR a.assignee_name IS DISTINCT FROM d.name) THEN
    UPDATE loc_assignments SET assignee_name = d.name, assignee_phone = d.phone,
           verified_at = CASE WHEN a.assignee_phone IS DISTINCT FROM d.phone THEN NULL ELSE a.verified_at END,
           verify_attempts = CASE WHEN a.assignee_phone IS DISTINCT FROM d.phone THEN 0 ELSE a.verify_attempts END
     WHERE id = a.id RETURNING * INTO a;
  END IF;
  RETURN jsonb_build_object('token', a.token, 'status', a.status, 'tracking_state', loc_tracking_state(a),
                            'last_ping_at', a.last_ping_at, 'assignee_phone', a.assignee_phone,
                            'needs_verification', loc_needs_verification(a));
END $function$;

GRANT EXECUTE ON FUNCTION public.loc_verify(uuid, text) TO anon, authenticated;
-- Internal helpers: only the functions above call them.
REVOKE ALL ON FUNCTION public.loc_needs_verification(loc_assignments) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.loc_km_to_destination(bigint, double precision, double precision) FROM PUBLIC, anon, authenticated;

-- The tracking link follows driver reassignment: until the driver starts, the open assignment
-- takes the trip's current driver name and phone (Shipments → Reassign Truck & Driver).
CREATE OR REPLACE FUNCTION public.loc_link_for_trip(p_trip bigint)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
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
    UPDATE loc_assignments SET assignee_name = d.name, assignee_phone = d.phone WHERE id = a.id RETURNING * INTO a;
  END IF;
  RETURN jsonb_build_object('token', a.token, 'status', a.status, 'tracking_state', loc_tracking_state(a),
                            'last_ping_at', a.last_ping_at, 'assignee_phone', a.assignee_phone);
END $$;

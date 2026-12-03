-- TMS company isolation fixes (transporter / partner / customer workflow).
--
-- 1. tms_org() used to fall back to the OLDEST company of the user's kind when an account was not linked
--    to one, so an unlinked partner quoted as another transporter and an unlinked customer saw another
--    customer's shipments. Now an unlinked partner or customer has no company (only an exact e-mail
--    match on the company record still counts). Staff keep their old behaviour.
-- 2. tms_create_requirement() accepted details.client_id from anyone, so a customer could post a
--    requirement in another company's name. Only staff may choose the client now.
-- 3. tms_do_award(): the CH Deploy loading task no longer gets a NULL site when the client has no name.
-- 4. Backfill: every unlinked partner / vendor account gets its own transporter company, so it can keep
--    quoting (new loads invite companies without lanes) without borrowing another company's identity.

CREATE OR REPLACE FUNCTION public.tms_org()
 RETURNS uuid
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_org uuid;
  v_role text;
  v_email text;
BEGIN
  IF auth.uid() IS NULL THEN RETURN NULL; END IF;

  SELECT tms_org_id, lower(email) INTO v_org, v_email FROM app_profiles WHERE id = auth.uid();
  IF v_org IS NOT NULL THEN RETURN v_org; END IF;

  v_role := coalesce(tms_role(), 'pending');

  IF v_role = 'client' THEN
    SELECT id INTO v_org FROM tms_organizations WHERE lower(email) = v_email AND kind = 'client' LIMIT 1;
    RETURN v_org;
  ELSIF v_role = 'vendor' THEN
    SELECT id INTO v_org FROM tms_organizations WHERE lower(email) = v_email AND kind = 'vendor' LIMIT 1;
    RETURN v_org;
  ELSIF v_role IN ('admin', 'ops') THEN
    -- Staff see every company; this is only the default client for staff-side bookings.
    SELECT id INTO v_org FROM tms_organizations WHERE kind = 'client' ORDER BY created_at LIMIT 1;
    RETURN v_org;
  END IF;

  RETURN NULL;
END $function$;

CREATE OR REPLACE FUNCTION public.tms_create_requirement(p_type text, p_from text, p_to text, p_material text, p_quantity numeric, p_unit text, p_weight numeric, p_vehicle text, p_when timestamp with time zone, p_details jsonb, p_deploy boolean, p_notes text, p_terms_version text)
 RETURNS bigint
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_role text := coalesce(tms_role(), 'pending');
  v_org uuid := NULL;
  v_id bigint;
  v_name text;
  v_type text := coalesce(p_type, 'freight');
BEGIN
  PERFORM tms_require(ARRAY['client', 'admin', 'ops']);

  -- Only staff may book for a chosen client company (admin / ops portal).
  IF v_role IN ('admin', 'ops') AND p_details IS NOT NULL AND coalesce(trim(p_details->>'client_id'), '') <> '' THEN
    BEGIN
      v_org := (p_details->>'client_id')::uuid;
    EXCEPTION WHEN OTHERS THEN
      v_org := NULL;
    END;
    IF v_org IS NOT NULL AND NOT EXISTS (SELECT 1 FROM tms_organizations WHERE id = v_org AND kind = 'client') THEN
      RAISE EXCEPTION 'Unknown client company';
    END IF;
  END IF;

  IF v_org IS NULL THEN
    v_org := tms_org();
  END IF;

  IF v_org IS NULL AND v_role = 'client' THEN
    -- A customer without a company yet gets its own (never someone else's).
    INSERT INTO tms_organizations (kind, name, contact_name, email, phone)
    SELECT 'client',
           coalesce(nullif(trim(company_name), ''), nullif(trim(display_name), ''), 'Client Organization'),
           coalesce(nullif(trim(display_name), ''), 'Client Contact'),
           email,
           phone
    FROM app_profiles WHERE id = auth.uid()
    RETURNING id INTO v_org;
    UPDATE app_profiles SET tms_org_id = v_org WHERE id = auth.uid();
  END IF;

  IF v_org IS NULL THEN
    -- Staff booking with no client company in the system at all.
    INSERT INTO tms_organizations (kind, name, contact_name, email, phone)
    VALUES ('client', 'Chasehorse Direct Logistics', 'Operations', 'ops@chasehorse.com', NULL)
    RETURNING id INTO v_org;
  END IF;

  IF v_type NOT IN ('freight', 'material') THEN RAISE EXCEPTION 'Unknown requirement type'; END IF;
  IF p_to IS NULL OR NOT EXISTS (SELECT 1 FROM tms_cities WHERE code = p_to) THEN RAISE EXCEPTION 'Choose a delivery city'; END IF;
  IF v_type = 'freight' AND (p_from IS NULL OR NOT EXISTS (SELECT 1 FROM tms_cities WHERE code = p_from)) THEN
    RAISE EXCEPTION 'Choose a pick-up city'; END IF;
  IF p_from = p_to THEN RAISE EXCEPTION 'From and To must be different cities'; END IF;
  IF coalesce(trim(p_material), '') = '' THEN RAISE EXCEPTION 'Describe the material'; END IF;
  IF p_when IS NULL OR p_when < now() - interval '1 hour' THEN RAISE EXCEPTION 'Pick a date and time in the future'; END IF;
  IF v_type = 'freight' AND (p_weight IS NULL OR p_weight <= 0) THEN RAISE EXCEPTION 'Enter the weight in tonnes'; END IF;
  IF v_type = 'material' AND (p_quantity IS NULL OR p_quantity <= 0) THEN RAISE EXCEPTION 'Enter the quantity'; END IF;
  IF coalesce(p_terms_version, '') = '' THEN RAISE EXCEPTION 'Please accept the terms'; END IF;

  INSERT INTO tms_requests (client_id, from_city, to_city, material, weight_t, vehicle_type, pickup_at, notes, created_by,
                            req_type, details, quantity, unit, deploy_needed, terms_version, terms_accepted_at)
  VALUES (v_org, p_from, p_to, trim(p_material), p_weight, p_vehicle, p_when, nullif(trim(p_notes), ''), auth.uid(),
          v_type, coalesce(p_details, '{}'), p_quantity, p_unit, coalesce(p_deploy, true), p_terms_version, now())
  RETURNING id INTO v_id;

  SELECT name INTO v_name FROM tms_organizations WHERE id = v_org;
  PERFORM tms_notify_staff('New ' || v_type || ' requirement REQ-' || v_id || ' from ' || coalesce(v_name, 'Client'), 'requests/' || v_id);
  RETURN v_id;
END $function$;

CREATE OR REPLACE FUNCTION public.tms_do_award(p_load bigint, p_vendor uuid)
 RETURNS bigint
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE l tms_loads; b tms_bids; r tms_requests; v_trip bigint; v_km numeric; v_fee numeric := tms_setting('service_fee_pct', 8);
        v_from text; v_client text;
BEGIN
  SELECT * INTO l FROM tms_loads WHERE id = p_load FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Load not found'; END IF;
  IF l.status <> 'bidding' THEN RAISE EXCEPTION 'LD-% is already %', p_load, l.status; END IF;
  SELECT * INTO b FROM tms_bids WHERE load_id = p_load AND vendor_id = p_vendor;
  IF NOT FOUND THEN RAISE EXCEPTION 'This vendor has not quoted on LD-%', p_load; END IF;
  IF b.valid_until IS NOT NULL AND b.valid_until < now() THEN RAISE EXCEPTION 'This quote has expired'; END IF;
  SELECT * INTO r FROM tms_requests WHERE id = l.request_id;
  v_from := coalesce(l.from_city, b.dispatch_city, l.to_city);
  v_km := coalesce(nullif(tms_city_km(v_from, l.to_city), 0), 1);
  UPDATE tms_loads SET status = 'awarded', awarded_vendor_id = p_vendor, awarded_amount = b.amount WHERE id = p_load;
  IF r.id IS NOT NULL THEN UPDATE tms_requests SET status = 'confirmed', accepted_bid_id = b.id WHERE id = r.id; END IF;
  INSERT INTO tms_trips (load_id, client_id, vendor_id, from_city, to_city, material, weight_t, distance_km,
                         vendor_amount, freight_amount, pickup_at, planned_arrival, trip_type, deploy_needed)
  VALUES (l.id, l.client_id, p_vendor, v_from, l.to_city, l.material, l.weight_t, v_km,
          b.amount, round(b.amount * (1 + v_fee / 100)), l.pickup_at,
          l.pickup_at + make_interval(mins => (v_km / tms_setting('avg_speed_kmh', 42) * 60)::int),
          l.load_type, coalesce(r.deploy_needed, true))
  RETURNING id INTO v_trip;
  IF coalesce(r.deploy_needed, true) THEN
    SELECT name INTO v_client FROM tms_organizations WHERE id = l.client_id;
    INSERT INTO tms_tasks (trip_id, type, site, checklist) VALUES
      (v_trip, 'loading', concat_ws(', ', v_client, (SELECT name FROM tms_cities WHERE code = v_from)),
       '[{"item":"Vehicle condition checked","done":false},{"item":"Seal number recorded","done":false},{"item":"Count matches invoice","done":false},{"item":"Loading photos taken","done":false}]'),
      (v_trip, 'unloading', (SELECT name FROM tms_cities WHERE code = l.to_city),
       '[{"item":"Seal intact on arrival","done":false},{"item":"Count matches invoice","done":false},{"item":"Damage checked","done":false},{"item":"POD signed and photographed","done":false}]');
    PERFORM tms_notify_staff('CH Deploy tasks created for TRP-' || v_trip || ': assign field staff', 'deploy');
  END IF;
  PERFORM tms_event(v_trip, 'Load LD-' || l.id || ' awarded. Trip created.');
  PERFORM tms_notify_org(p_vendor, 'You won LD-' || l.id || '. Assign a truck and driver for TRP-' || v_trip, 'trip-' || v_trip);
  PERFORM tms_notify_org(l.client_id, 'Transporter confirmed for ' || coalesce('REQ-' || r.id, 'LD-' || l.id) || ': TRP-' || v_trip, 'trip-' || v_trip);
  RETURN v_trip;
END $function$;

-- Backfill: each unlinked partner / vendor account gets its own transporter company.
DO $$
DECLARE p record; v_org uuid;
BEGIN
  FOR p IN
    SELECT pr.id, pr.email, pr.phone, pr.display_name, pr.company_name
    FROM app_profiles pr
    WHERE pr.tms_org_id IS NULL
      AND EXISTS (SELECT 1 FROM app_role_assignments r WHERE r.user_id = pr.id AND upper(r.role) IN ('PARTNER', 'VENDOR'))
      AND NOT EXISTS (SELECT 1 FROM app_role_assignments r WHERE r.user_id = pr.id AND upper(r.role) IN ('ADMIN', 'OPERATIONS', 'MANAGER'))
  LOOP
    SELECT id INTO v_org FROM tms_organizations WHERE kind = 'vendor' AND lower(email) = lower(p.email) LIMIT 1;
    IF v_org IS NULL THEN
      INSERT INTO tms_organizations (kind, name, contact_name, email, phone)
      VALUES ('vendor', coalesce(nullif(trim(p.company_name), ''), nullif(trim(p.display_name), ''), 'Transport Partner'),
              p.display_name, p.email, p.phone)
      RETURNING id INTO v_org;
    END IF;
    UPDATE app_profiles SET tms_org_id = v_org WHERE id = p.id;
  END LOOP;
END $$;

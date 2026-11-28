-- =====================================================================================
-- V14: TMS business actions. Every change to TMS data goes through one of these functions;
-- each checks who is calling and the business rules, then writes and notifies.
-- Names are tms_<action>; the screens call them as RPCs.
-- =====================================================================================

-- ------------------------------------------------------------------ client: requirements
CREATE OR REPLACE FUNCTION tms_create_requirement(
  p_type text, p_from text, p_to text, p_material text, p_quantity numeric, p_unit text,
  p_weight numeric, p_vehicle text, p_when timestamptz, p_details jsonb, p_deploy boolean,
  p_notes text, p_terms_version text
) RETURNS bigint
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_org uuid := tms_org(); v_id bigint; v_name text; v_type text := coalesce(p_type, 'freight');
BEGIN
  PERFORM tms_require(ARRAY['client']);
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
  PERFORM tms_notify_staff('New ' || v_type || ' requirement REQ-' || v_id || ' from ' || v_name, 'requests/' || v_id);
  RETURN v_id;
END $$;

-- Older freight-only form.
CREATE OR REPLACE FUNCTION tms_create_request(
  p_from text, p_to text, p_material text, p_weight numeric, p_vehicle text, p_pickup timestamptz, p_notes text
) RETURNS bigint
LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  SELECT tms_create_requirement('freight', p_from, p_to, p_material, NULL, NULL, p_weight, p_vehicle, p_pickup,
    '{}'::jsonb, true, p_notes, (SELECT value FROM tms_settings WHERE key = 'terms_version'))
$$;

-- ------------------------------------------------------------------ ops: approve / reject
CREATE OR REPLACE FUNCTION tms_approve_request(p_request bigint, p_bid_hours numeric DEFAULT 4) RETURNS bigint
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE r tms_requests; v_load bigint; v_hours numeric := least(greatest(coalesce(p_bid_hours, 4), 0.5), 168); v_vendor record; v_n int := 0;
BEGIN
  PERFORM tms_require(ARRAY['admin', 'ops']);
  SELECT * INTO r FROM tms_requests WHERE id = p_request FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Request not found'; END IF;
  IF r.status <> 'pending' THEN RAISE EXCEPTION 'This request is already %', r.status; END IF;

  INSERT INTO tms_loads (request_id, client_id, from_city, to_city, material, weight_t, vehicle_type, pickup_at, closes_at,
                         load_type, details, quantity, unit)
  VALUES (r.id, r.client_id, r.from_city, r.to_city, r.material, r.weight_t, r.vehicle_type, r.pickup_at,
          now() + make_interval(secs => (v_hours * 3600)::int), r.req_type, r.details, r.quantity, r.unit)
  RETURNING id INTO v_load;
  UPDATE tms_requests SET status = 'approved' WHERE id = r.id;

  -- Invite active vendors offering this service on the lane (pick-up or drop city); for
  -- material, vendors listing the material too. Nobody on the lane: all vendors with the service.
  FOR v_vendor IN
    SELECT o.id FROM tms_organizations o
    WHERE o.kind = 'vendor' AND o.active AND r.req_type = ANY (o.services)
      AND (o.lanes && ARRAY[r.from_city, r.to_city] OR cardinality(o.lanes) = 0)
      AND (r.req_type <> 'material' OR cardinality(o.materials) = 0
           OR EXISTS (SELECT 1 FROM unnest(o.materials) m WHERE lower(r.material) LIKE '%' || m || '%'))
  LOOP
    INSERT INTO tms_load_invites (load_id, vendor_id) VALUES (v_load, v_vendor.id) ON CONFLICT DO NOTHING;
    v_n := v_n + 1;
  END LOOP;
  IF v_n = 0 THEN
    INSERT INTO tms_load_invites (load_id, vendor_id)
    SELECT v_load, o.id FROM tms_organizations o WHERE o.kind = 'vendor' AND o.active AND r.req_type = ANY (o.services)
    ON CONFLICT DO NOTHING;
  END IF;

  PERFORM tms_notify_org(i.vendor_id, 'New load LD-' || v_load || ' open for ' ||
          CASE WHEN r.req_type = 'material' THEN 'quotes' ELSE 'bids' END, 'loads/' || v_load)
  FROM tms_load_invites i WHERE i.load_id = v_load;
  PERFORM tms_notify_org(r.client_id, 'REQ-' || r.id || ' approved. Transporters are now quoting.', 'requests/' || r.id);
  RETURN v_load;
END $$;

CREATE OR REPLACE FUNCTION tms_reject_request(p_request bigint, p_reason text DEFAULT NULL) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE r tms_requests;
BEGIN
  PERFORM tms_require(ARRAY['admin', 'ops']);
  SELECT * INTO r FROM tms_requests WHERE id = p_request FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Request not found'; END IF;
  IF r.status <> 'pending' THEN RAISE EXCEPTION 'This request is already %', r.status; END IF;
  UPDATE tms_requests SET status = 'rejected', reject_reason = nullif(trim(p_reason), '') WHERE id = r.id;
  PERFORM tms_notify_org(r.client_id, 'REQ-' || r.id || ' was not accepted' || coalesce(': ' || nullif(trim(p_reason), ''), ''),
          'requests/' || r.id);
END $$;

-- ------------------------------------------------------------------ vendor: bids and quotes
CREATE OR REPLACE FUNCTION tms_place_quote(
  p_load bigint, p_amount numeric, p_unit_price numeric, p_days integer, p_dispatch_city text,
  p_notes text, p_valid_until timestamptz, p_terms boolean
) RETURNS bigint
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE l tms_loads; v_org uuid := tms_org(); v_amount numeric; v_old tms_bids; v_id bigint;
BEGIN
  PERFORM tms_require(ARRAY['vendor']);
  SELECT * INTO l FROM tms_loads WHERE id = p_load FOR UPDATE;
  IF NOT FOUND OR NOT EXISTS (SELECT 1 FROM tms_load_invites WHERE load_id = p_load AND vendor_id = v_org) THEN
    RAISE EXCEPTION 'This load is not open to your company'; END IF;
  IF l.status <> 'bidding' OR l.closes_at < now() THEN RAISE EXCEPTION 'Bidding on LD-% has closed', p_load; END IF;
  IF NOT coalesce(p_terms, false) THEN RAISE EXCEPTION 'Please accept the vendor terms'; END IF;

  IF l.load_type = 'material' THEN
    IF p_unit_price IS NULL OR p_unit_price <= 0 THEN RAISE EXCEPTION 'Enter your price per unit'; END IF;
    IF p_dispatch_city IS NOT NULL AND NOT EXISTS (SELECT 1 FROM tms_cities WHERE code = p_dispatch_city) THEN
      RAISE EXCEPTION 'Unknown dispatch city'; END IF;
    v_amount := round(p_unit_price * coalesce(l.quantity, 1), 2);
  ELSE
    IF p_amount IS NULL OR p_amount <= 0 THEN RAISE EXCEPTION 'Enter your price'; END IF;
    v_amount := p_amount;
  END IF;
  IF p_days IS NOT NULL AND (p_days < 0 OR p_days > 365) THEN RAISE EXCEPTION 'Delivery days look wrong'; END IF;

  SELECT * INTO v_old FROM tms_bids WHERE load_id = p_load AND vendor_id = v_org;
  IF FOUND THEN
    UPDATE tms_bids SET amount = v_amount, unit_price = p_unit_price, days = p_days, dispatch_city = p_dispatch_city,
           notes = nullif(trim(p_notes), ''), valid_until = p_valid_until, terms_accepted_at = now(), updated_at = now()
     WHERE id = v_old.id RETURNING id INTO v_id;
  ELSE
    INSERT INTO tms_bids (load_id, vendor_id, amount, unit_price, days, dispatch_city, notes, valid_until, terms_accepted_at)
    VALUES (p_load, v_org, v_amount, p_unit_price, p_days, p_dispatch_city, nullif(trim(p_notes), ''), p_valid_until, now())
    RETURNING id INTO v_id;
  END IF;

  PERFORM tms_notify_staff('New ' || CASE WHEN l.load_type = 'material' THEN 'quote' ELSE 'bid' END || ' on LD-' || p_load, 'loads/' || p_load);
  IF l.load_type = 'material' THEN
    PERFORM tms_notify_org(l.client_id, 'New quote for your requirement on LD-' || p_load, 'loads/' || p_load);
  END IF;
  RETURN v_id;
END $$;

-- Freight bid: can only go down while bidding is open.
CREATE OR REPLACE FUNCTION tms_place_bid(p_load bigint, p_amount numeric) RETURNS bigint
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_old numeric;
BEGIN
  PERFORM tms_require(ARRAY['vendor']);
  SELECT amount INTO v_old FROM tms_bids WHERE load_id = p_load AND vendor_id = tms_org();
  IF v_old IS NOT NULL AND p_amount >= v_old THEN
    RAISE EXCEPTION 'You can only lower your bid (current ₹%)', v_old; END IF;
  RETURN tms_place_quote(p_load, p_amount, NULL, NULL, NULL, NULL, NULL, true);
END $$;

-- ------------------------------------------------------------------ award -> trip
CREATE OR REPLACE FUNCTION tms_do_award(p_load bigint, p_vendor uuid) RETURNS bigint
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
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

  -- CH Deploy: on-site loading and unloading checks by field staff.
  IF coalesce(r.deploy_needed, true) THEN
    SELECT name INTO v_client FROM tms_organizations WHERE id = l.client_id;
    INSERT INTO tms_tasks (trip_id, type, site, checklist) VALUES
      (v_trip, 'loading', v_client || ', ' || (SELECT name FROM tms_cities WHERE code = v_from),
       '[{"item":"Vehicle condition checked","done":false},{"item":"Seal number recorded","done":false},{"item":"Count matches invoice","done":false},{"item":"Loading photos taken","done":false}]'),
      (v_trip, 'unloading', (SELECT name FROM tms_cities WHERE code = l.to_city),
       '[{"item":"Seal intact on arrival","done":false},{"item":"Count matches invoice","done":false},{"item":"Damage checked","done":false},{"item":"POD signed and photographed","done":false}]');
    PERFORM tms_notify_staff('CH Deploy tasks created for TRP-' || v_trip || ': assign field staff', 'deploy');
  END IF;

  PERFORM tms_event(v_trip, 'Load LD-' || l.id || ' awarded. Trip created.');
  PERFORM tms_notify_org(p_vendor, 'You won LD-' || l.id || '. Assign a truck and driver for TRP-' || v_trip, 'trip-' || v_trip);
  PERFORM tms_notify_org(l.client_id, 'Transporter confirmed for ' || coalesce('REQ-' || r.id, 'LD-' || l.id) || ': TRP-' || v_trip, 'trip-' || v_trip);
  RETURN v_trip;
END $$;
REVOKE ALL ON FUNCTION tms_do_award(bigint, uuid) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION tms_award_load(p_load bigint, p_vendor uuid) RETURNS bigint
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  PERFORM tms_require(ARRAY['admin', 'ops']);
  RETURN tms_do_award(p_load, p_vendor);
END $$;

-- The client picks a quote on their own load (material requirements).
CREATE OR REPLACE FUNCTION tms_accept_quote(p_bid bigint) RETURNS bigint
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE b tms_bids; l tms_loads;
BEGIN
  PERFORM tms_require(ARRAY['client', 'admin', 'ops']);
  SELECT * INTO b FROM tms_bids WHERE id = p_bid;
  IF NOT FOUND THEN RAISE EXCEPTION 'Quote not found'; END IF;
  SELECT * INTO l FROM tms_loads WHERE id = b.load_id;
  IF NOT tms_is_staff() AND l.client_id IS DISTINCT FROM tms_org() THEN RAISE EXCEPTION 'This is not your requirement'; END IF;
  RETURN tms_do_award(b.load_id, b.vendor_id);
END $$;

-- ------------------------------------------------------------------ vendor: truck, driver, e-way bill
CREATE OR REPLACE FUNCTION tms_assign_vehicle(p_trip bigint, p_vehicle_no text, p_driver_name text, p_driver_phone text) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE t tms_trips; v_phone text := regexp_replace(coalesce(p_driver_phone, ''), '\D', '', 'g'); v_driver tms_drivers;
        v_vehicle text := upper(regexp_replace(trim(coalesce(p_vehicle_no, '')), '\s+', ' ', 'g'));
BEGIN
  PERFORM tms_require(ARRAY['vendor', 'admin', 'ops']);
  SELECT * INTO t FROM tms_trips WHERE id = p_trip FOR UPDATE;
  IF NOT FOUND OR (NOT tms_is_staff() AND t.vendor_id IS DISTINCT FROM tms_org()) THEN RAISE EXCEPTION 'Trip not found'; END IF;
  IF t.status NOT IN ('awaiting_vehicle', 'scheduled') THEN RAISE EXCEPTION 'The truck can no longer be changed (trip is %)', t.status; END IF;
  IF length(v_vehicle) < 6 THEN RAISE EXCEPTION 'Enter the vehicle number, e.g. AP 07 TB 1234'; END IF;
  IF length(v_phone) = 12 AND v_phone LIKE '91%' THEN v_phone := substr(v_phone, 3); END IF;
  IF v_phone !~ '^[6-9][0-9]{9}$' THEN RAISE EXCEPTION 'Enter the driver''s 10-digit mobile number'; END IF;
  IF coalesce(trim(p_driver_name), '') = '' THEN RAISE EXCEPTION 'Enter the driver''s name'; END IF;

  SELECT * INTO v_driver FROM tms_drivers WHERE device_id = v_phone;
  IF FOUND AND v_driver.vendor_id <> t.vendor_id THEN
    RAISE EXCEPTION 'This mobile number is registered with another transporter'; END IF;
  IF FOUND THEN
    UPDATE tms_drivers SET name = trim(p_driver_name), phone = v_phone WHERE id = v_driver.id RETURNING * INTO v_driver;
  ELSE
    INSERT INTO tms_drivers (vendor_id, name, phone, device_id) VALUES (t.vendor_id, trim(p_driver_name), v_phone, v_phone)
    RETURNING * INTO v_driver;
  END IF;

  UPDATE tms_trips SET vehicle_no = v_vehicle, driver_id = v_driver.id, status = 'scheduled' WHERE id = t.id;
  PERFORM tms_event(t.id, 'Truck ' || v_vehicle || ' and driver ' || v_driver.name || ' assigned');
  PERFORM tms_notify_org(t.client_id, 'Truck ' || v_vehicle || ' assigned to TRP-' || t.id, 'trip-' || t.id);
  PERFORM tms_notify_staff('Truck assigned to TRP-' || t.id, 'trip-' || t.id);
  RETURN v_driver.web_token;
END $$;

CREATE OR REPLACE FUNCTION tms_set_ewaybill(p_trip bigint, p_ewb_no text, p_valid_until timestamptz) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE t tms_trips; v_no text := regexp_replace(coalesce(p_ewb_no, ''), '\D', '', 'g');
BEGIN
  PERFORM tms_require(ARRAY['vendor', 'admin', 'ops']);
  SELECT * INTO t FROM tms_trips WHERE id = p_trip;
  IF NOT FOUND OR (NOT tms_is_staff() AND t.vendor_id IS DISTINCT FROM tms_org()) THEN RAISE EXCEPTION 'Trip not found'; END IF;
  IF length(v_no) <> 12 THEN RAISE EXCEPTION 'An e-way bill number has 12 digits'; END IF;
  IF p_valid_until IS NULL OR p_valid_until < now() THEN RAISE EXCEPTION 'The validity must be in the future'; END IF;
  INSERT INTO tms_ewaybills (trip_id, ewb_no, valid_until)
  VALUES (t.id, substr(v_no, 1, 4) || ' ' || substr(v_no, 5, 4) || ' ' || substr(v_no, 9, 4), p_valid_until)
  ON CONFLICT (trip_id) DO UPDATE SET ewb_no = excluded.ewb_no, valid_until = excluded.valid_until,
         extended_count = tms_ewaybills.extended_count + CASE WHEN excluded.valid_until > tms_ewaybills.valid_until THEN 1 ELSE 0 END,
         updated_at = now();
  PERFORM tms_event(t.id, 'E-way bill saved, valid until ' || to_char(p_valid_until AT TIME ZONE 'Asia/Kolkata', 'DD Mon HH24:MI'));
END $$;

-- ------------------------------------------------------------------ documents, updates, delivery
CREATE OR REPLACE FUNCTION tms_add_document(p_trip bigint, p_kind text, p_path text) RETURNS bigint
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_id bigint; t tms_trips;
BEGIN
  IF auth.uid() IS NULL OR NOT tms_trip_visible(p_trip) THEN RAISE EXCEPTION 'Trip not found'; END IF;
  IF p_kind NOT IN ('invoice', 'lr', 'ewaybill', 'pod', 'photo', 'other') THEN RAISE EXCEPTION 'Unknown document type'; END IF;
  -- Files may only be attached from the caller's own upload folder.
  IF p_path IS NULL OR p_path NOT LIKE 'u/' || auth.uid() || '/%' OR p_path LIKE '%..%' THEN
    RAISE EXCEPTION 'Upload the file first'; END IF;
  SELECT * INTO t FROM tms_trips WHERE id = p_trip;
  INSERT INTO tms_documents (trip_id, kind, storage_path, uploaded_by) VALUES (p_trip, p_kind, p_path, auth.uid()::text)
  RETURNING id INTO v_id;
  PERFORM tms_event(p_trip, upper(p_kind) || ' uploaded by ' || tms_actor_name());
  IF p_kind = 'pod' THEN PERFORM tms_notify_staff('POD uploaded for TRP-' || p_trip || ': verify it', 'docs'); END IF;
  RETURN v_id;
END $$;

CREATE OR REPLACE FUNCTION tms_post_update(p_trip bigint, p_text text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE t tms_trips;
BEGIN
  PERFORM tms_require(ARRAY['vendor', 'admin', 'ops']);
  SELECT * INTO t FROM tms_trips WHERE id = p_trip;
  IF NOT FOUND OR (NOT tms_is_staff() AND t.vendor_id IS DISTINCT FROM tms_org()) THEN RAISE EXCEPTION 'Trip not found'; END IF;
  IF length(trim(coalesce(p_text, ''))) < 3 THEN RAISE EXCEPTION 'Write the update'; END IF;
  PERFORM tms_event(p_trip, left(trim(p_text), 500));
  PERFORM tms_notify_org(t.client_id, 'TRP-' || p_trip || ': ' || left(trim(p_text), 120), 'trip-' || p_trip);
END $$;

CREATE OR REPLACE FUNCTION tms_mark_arrived(p_trip bigint, p_reason text DEFAULT NULL) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE t tms_trips;
BEGIN
  PERFORM tms_require(ARRAY['vendor', 'admin', 'ops']);
  SELECT * INTO t FROM tms_trips WHERE id = p_trip FOR UPDATE;
  IF NOT FOUND OR (NOT tms_is_staff() AND t.vendor_id IS DISTINCT FROM tms_org()) THEN RAISE EXCEPTION 'Trip not found'; END IF;
  IF t.status NOT IN ('scheduled', 'in_transit') THEN RAISE EXCEPTION 'The trip is %', t.status; END IF;
  UPDATE tms_trips SET status = 'arrived', arrived_at = now(), started_at = coalesce(started_at, now()), progress_km = distance_km
   WHERE id = t.id;
  PERFORM tms_event(t.id, 'Marked arrived by ' || tms_actor_name() || coalesce(' (' || nullif(trim(p_reason), '') || ')', ''));
  PERFORM tms_notify_org(t.client_id, 'TRP-' || t.id || ' has arrived', 'trip-' || t.id);
END $$;

-- Verified POD = delivered: raises the client invoice and the vendor payable.
CREATE OR REPLACE FUNCTION tms_verify_pod(p_trip bigint) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE t tms_trips;
BEGIN
  PERFORM tms_require(ARRAY['admin', 'ops']);
  SELECT * INTO t FROM tms_trips WHERE id = p_trip FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Trip not found'; END IF;
  IF t.status = 'cancelled' THEN RAISE EXCEPTION 'The trip was cancelled'; END IF;
  IF NOT EXISTS (SELECT 1 FROM tms_documents WHERE trip_id = p_trip AND kind = 'pod') THEN
    RAISE EXCEPTION 'No POD has been uploaded for TRP-%', p_trip; END IF;
  UPDATE tms_documents SET verified = true, verified_by = auth.uid() WHERE trip_id = p_trip AND kind = 'pod';
  UPDATE tms_trips SET status = 'delivered', delivered_at = coalesce(delivered_at, now()), arrived_at = coalesce(arrived_at, now()),
         progress_km = distance_km WHERE id = t.id;
  INSERT INTO tms_invoices (trip_id, client_id, amount) VALUES (t.id, t.client_id, t.freight_amount) ON CONFLICT (trip_id) DO NOTHING;
  INSERT INTO tms_payables (trip_id, vendor_id, amount) VALUES (t.id, t.vendor_id, t.vendor_amount) ON CONFLICT (trip_id) DO NOTHING;
  PERFORM tms_event(t.id, 'POD verified. Delivered.');
  PERFORM tms_notify_org(t.client_id, 'TRP-' || t.id || ' delivered. Invoice raised.', 'c-bills');
  PERFORM tms_notify_org(t.vendor_id, 'POD verified for TRP-' || t.id || '. Payment is being processed.', 'v-pay');
END $$;

-- ------------------------------------------------------------------ billing
CREATE OR REPLACE FUNCTION tms_mark_invoice_paid(p_invoice bigint) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE i tms_invoices;
BEGIN
  PERFORM tms_require(ARRAY['admin', 'ops']);
  UPDATE tms_invoices SET status = 'paid', paid_at = now() WHERE id = p_invoice AND status = 'sent' RETURNING * INTO i;
  IF NOT FOUND THEN RAISE EXCEPTION 'Invoice not found or already paid'; END IF;
  PERFORM tms_notify_org(i.client_id, 'Payment received for INV-' || i.id || '. Thank you.', 'c-bills');
END $$;

CREATE OR REPLACE FUNCTION tms_advance_payable(p_payable bigint) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE p tms_payables; v_next text;
BEGIN
  PERFORM tms_require(ARRAY['admin', 'ops']);
  SELECT * INTO p FROM tms_payables WHERE id = p_payable FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Payable not found'; END IF;
  v_next := CASE p.status WHEN 'pending' THEN 'approved' WHEN 'approved' THEN 'paid' END;
  IF v_next IS NULL THEN RAISE EXCEPTION 'Already paid'; END IF;
  UPDATE tms_payables SET status = v_next, paid_at = CASE WHEN v_next = 'paid' THEN now() END WHERE id = p.id;
  PERFORM tms_notify_org(p.vendor_id, 'PAY-' || p.id || ' for TRP-' || p.trip_id || ' is ' || v_next, 'v-pay');
  RETURN v_next;
END $$;

-- ------------------------------------------------------------------ CH Deploy (field tasks)
CREATE OR REPLACE FUNCTION tms_task_assign(p_task bigint, p_user uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE k tms_tasks;
BEGIN
  PERFORM tms_require(ARRAY['admin', 'ops']);
  IF tms_role(p_user) <> 'field' THEN RAISE EXCEPTION 'Choose an active field team member'; END IF;
  UPDATE tms_tasks SET assignee_id = p_user WHERE id = p_task AND status <> 'done' RETURNING * INTO k;
  IF NOT FOUND THEN RAISE EXCEPTION 'Task not found or already done'; END IF;
  PERFORM tms_notify(p_user, 'New CH Deploy task DPL-' || k.id || ': ' || k.type || ' at ' || coalesce(k.site, 'site'), 'f-tasks');
END $$;

CREATE OR REPLACE FUNCTION tms_task_checkin(p_task bigint) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE k tms_tasks;
BEGIN
  UPDATE tms_tasks SET status = 'onsite' WHERE id = p_task AND assignee_id = auth.uid() AND status = 'scheduled' RETURNING * INTO k;
  IF NOT FOUND THEN RAISE EXCEPTION 'Task not found, not yours, or already started'; END IF;
  PERFORM tms_event(k.trip_id, 'CH Deploy on site for ' || k.type || ' (' || tms_actor_name() || ')');
END $$;

CREATE OR REPLACE FUNCTION tms_task_tick(p_task bigint, p_index integer, p_done boolean) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE k tms_tasks;
BEGIN
  SELECT * INTO k FROM tms_tasks WHERE id = p_task AND assignee_id = auth.uid() FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Task not found or not yours'; END IF;
  IF k.status = 'done' THEN RAISE EXCEPTION 'The task is already signed off'; END IF;
  IF p_index < 0 OR p_index >= jsonb_array_length(k.checklist) THEN RAISE EXCEPTION 'Unknown checklist item'; END IF;
  UPDATE tms_tasks SET checklist = jsonb_set(checklist, ARRAY[p_index::text, 'done'], to_jsonb(coalesce(p_done, false))),
         status = CASE WHEN status = 'scheduled' THEN 'onsite' ELSE status END
   WHERE id = p_task;
END $$;

CREATE OR REPLACE FUNCTION tms_task_complete(p_task bigint) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE k tms_tasks; t tms_trips;
BEGIN
  SELECT * INTO k FROM tms_tasks WHERE id = p_task AND assignee_id = auth.uid() FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Task not found or not yours'; END IF;
  IF k.status = 'done' THEN RAISE EXCEPTION 'Already signed off'; END IF;
  IF EXISTS (SELECT 1 FROM jsonb_array_elements(k.checklist) e WHERE NOT coalesce((e ->> 'done')::boolean, false)) THEN
    RAISE EXCEPTION 'Tick every checklist item first'; END IF;
  UPDATE tms_tasks SET status = 'done', completed_at = now() WHERE id = k.id;
  SELECT * INTO t FROM tms_trips WHERE id = k.trip_id;
  PERFORM tms_event(k.trip_id, initcap(k.type) || ' check signed off by ' || tms_actor_name());
  PERFORM tms_notify_staff('DPL-' || k.id || ' (' || k.type || ') signed off for TRP-' || k.trip_id, 'trip-' || k.trip_id);
  PERFORM tms_notify_org(t.client_id, initcap(k.type) || ' check done for TRP-' || k.trip_id, 'trip-' || k.trip_id);
END $$;

-- ------------------------------------------------------------------ admin
-- Give a user their TMS access. Maps to EMS roles so one login works everywhere.
CREATE OR REPLACE FUNCTION tms_admin_set_user(p_user uuid, p_role text, p_org uuid, p_name text, p_phone text, p_base_city text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_ems text; v_kind text;
BEGIN
  PERFORM tms_require(ARRAY['admin']);
  IF p_user = auth.uid() THEN RAISE EXCEPTION 'You cannot change your own access'; END IF;
  IF NOT EXISTS (SELECT 1 FROM app_profiles WHERE id = p_user) THEN RAISE EXCEPTION 'User not found'; END IF;
  v_ems := CASE p_role WHEN 'admin' THEN 'ADMIN' WHEN 'ops' THEN 'OPERATIONS' WHEN 'client' THEN 'CUSTOMER'
                       WHEN 'vendor' THEN 'VENDOR' WHEN 'field' THEN 'FIELD_WORKER' WHEN 'pending' THEN NULL
                       ELSE 'INVALID' END;
  IF v_ems = 'INVALID' THEN RAISE EXCEPTION 'Unknown role %', p_role; END IF;
  IF p_role IN ('client', 'vendor') THEN
    SELECT kind INTO v_kind FROM tms_organizations WHERE id = p_org;
    IF v_kind IS DISTINCT FROM p_role THEN RAISE EXCEPTION 'Choose a % company for this user', p_role; END IF;
  END IF;
  IF p_base_city IS NOT NULL AND NOT EXISTS (SELECT 1 FROM tms_cities WHERE code = p_base_city) THEN
    RAISE EXCEPTION 'Unknown city'; END IF;

  DELETE FROM app_role_assignments WHERE user_id = p_user;
  IF v_ems IS NOT NULL THEN
    INSERT INTO app_role_assignments (user_id, role, granted_by) VALUES (p_user, v_ems, auth.uid());
    IF v_ems = 'FIELD_WORKER' THEN
      INSERT INTO app_role_assignments (user_id, role, granted_by) VALUES (p_user, 'EMPLOYEE', auth.uid());
    END IF;
  END IF;
  UPDATE app_profiles SET tms_org_id = CASE WHEN p_role IN ('client', 'vendor') THEN p_org END,
         tms_base_city = p_base_city,
         display_name = coalesce(nullif(trim(p_name), ''), display_name),
         phone = coalesce(nullif(trim(p_phone), ''), phone),
         account_status = CASE WHEN p_role = 'pending' THEN account_status ELSE 'ACTIVE' END,
         updated_at = now()
   WHERE id = p_user;
  INSERT INTO audit_events (actor_id, action, entity_type, entity_id, metadata)
  VALUES (auth.uid(), 'TMS_USER_ACCESS_SET', 'PROFILE', p_user, jsonb_build_object('role', p_role, 'org', p_org));
  PERFORM tms_notify(p_user, 'Your ChaseHorse access was updated: ' || p_role, 'home');
END $$;

CREATE OR REPLACE FUNCTION tms_admin_save_company(
  p_id uuid, p_kind text, p_name text, p_services text[], p_lanes text[], p_vehicle_types text[], p_materials text[],
  p_city text, p_gstin text, p_contact text, p_email text, p_phone text, p_address text
) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_id uuid; v_gstin text := upper(nullif(trim(p_gstin), ''));
BEGIN
  PERFORM tms_require(ARRAY['admin', 'ops']);
  IF p_kind NOT IN ('client', 'vendor') THEN RAISE EXCEPTION 'Choose client or vendor'; END IF;
  IF length(trim(coalesce(p_name, ''))) < 2 THEN RAISE EXCEPTION 'Enter the company name'; END IF;
  IF v_gstin IS NOT NULL AND v_gstin !~ '^[0-9]{2}[A-Z0-9]{13}$' THEN RAISE EXCEPTION 'GSTIN must be 15 characters'; END IF;
  IF p_email IS NOT NULL AND trim(p_email) <> '' AND trim(p_email) !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' THEN RAISE EXCEPTION 'Email looks wrong'; END IF;
  IF p_city IS NOT NULL AND NOT EXISTS (SELECT 1 FROM tms_cities WHERE code = p_city) THEN RAISE EXCEPTION 'Unknown city'; END IF;
  IF p_id IS NULL THEN
    INSERT INTO tms_organizations (kind, name, services, lanes, vehicle_types, materials, city, gstin, contact_name, email, phone, address)
    VALUES (p_kind, trim(p_name), CASE WHEN p_kind = 'vendor' THEN coalesce(nullif(p_services, '{}'), '{freight}') ELSE '{freight,material}' END,
            coalesce(p_lanes, '{}'), coalesce(p_vehicle_types, '{}'), coalesce(p_materials, '{}'), p_city, v_gstin,
            nullif(trim(p_contact), ''), nullif(lower(trim(p_email)), ''), nullif(trim(p_phone), ''), nullif(trim(p_address), ''))
    RETURNING id INTO v_id;
  ELSE
    UPDATE tms_organizations SET kind = p_kind, name = trim(p_name),
           services = CASE WHEN p_kind = 'vendor' THEN coalesce(nullif(p_services, '{}'), services) ELSE services END,
           lanes = coalesce(p_lanes, lanes), vehicle_types = coalesce(p_vehicle_types, vehicle_types),
           materials = coalesce(p_materials, materials), city = p_city, gstin = v_gstin,
           contact_name = nullif(trim(p_contact), ''), email = nullif(lower(trim(p_email)), ''),
           phone = nullif(trim(p_phone), ''), address = nullif(trim(p_address), '')
     WHERE id = p_id RETURNING id INTO v_id;
    IF v_id IS NULL THEN RAISE EXCEPTION 'Company not found'; END IF;
  END IF;
  RETURN v_id;
END $$;

CREATE OR REPLACE FUNCTION tms_save_contract(
  p_id bigint, p_org uuid, p_title text, p_scope text, p_coverage text, p_rate_basis text, p_rate numeric,
  p_from date, p_to date, p_payment_terms text, p_notes text, p_file_path text, p_status text
) RETURNS bigint
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_id bigint;
BEGIN
  PERFORM tms_require(ARRAY['admin', 'ops']);
  IF NOT EXISTS (SELECT 1 FROM tms_organizations WHERE id = p_org) THEN RAISE EXCEPTION 'Choose a company'; END IF;
  IF length(trim(coalesce(p_title, ''))) < 3 THEN RAISE EXCEPTION 'Enter a title'; END IF;
  IF p_from IS NULL OR p_to IS NULL OR p_to < p_from THEN RAISE EXCEPTION 'The end date must be after the start date'; END IF;
  IF p_file_path IS NOT NULL AND p_file_path NOT LIKE 'u/' || auth.uid() || '/%' THEN RAISE EXCEPTION 'Upload the file first'; END IF;
  IF p_id IS NULL THEN
    INSERT INTO tms_contracts (org_id, title, scope, coverage, rate_basis, rate, valid_from, valid_to, payment_terms, notes, file_path, status, created_by)
    VALUES (p_org, trim(p_title), p_scope, p_coverage, p_rate_basis, p_rate, p_from, p_to, p_payment_terms, p_notes, p_file_path,
            coalesce(p_status, 'active'), auth.uid())
    RETURNING id INTO v_id;
  ELSE
    UPDATE tms_contracts SET org_id = p_org, title = trim(p_title), scope = p_scope, coverage = p_coverage, rate_basis = p_rate_basis,
           rate = p_rate, valid_from = p_from, valid_to = p_to, payment_terms = p_payment_terms, notes = p_notes,
           file_path = coalesce(p_file_path, file_path), status = coalesce(p_status, status), updated_at = now()
     WHERE id = p_id RETURNING id INTO v_id;
    IF v_id IS NULL THEN RAISE EXCEPTION 'Contract not found'; END IF;
  END IF;
  IF coalesce(p_status, 'active') <> 'draft' THEN
    PERFORM tms_notify_org(p_org, 'Contract CON-' || v_id || ' shared with you: ' || trim(p_title), 'contracts');
  END IF;
  RETURN v_id;
END $$;

CREATE OR REPLACE FUNCTION tms_request_automation(
  p_title text, p_process text, p_frequency text, p_tools text, p_outcome text, p_priority text
) RETURNS bigint
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_id bigint;
BEGIN
  PERFORM tms_require(ARRAY['client', 'vendor']);
  IF length(trim(coalesce(p_title, ''))) < 3 OR length(trim(coalesce(p_process, ''))) < 10 THEN
    RAISE EXCEPTION 'Describe the task and how it is done today'; END IF;
  INSERT INTO tms_automation_requests (org_id, raised_by, title, process, frequency, tools, outcome, priority)
  VALUES (tms_org(), auth.uid(), trim(p_title), trim(p_process), p_frequency, p_tools, p_outcome,
          CASE WHEN p_priority IN ('low', 'normal', 'urgent') THEN p_priority ELSE 'normal' END)
  RETURNING id INTO v_id;
  PERFORM tms_notify_staff('Automation request AUT-' || v_id || ': ' || trim(p_title), 'automation');
  RETURN v_id;
END $$;

CREATE OR REPLACE FUNCTION tms_update_automation(p_id bigint, p_status text, p_note text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE a tms_automation_requests;
BEGIN
  PERFORM tms_require(ARRAY['admin', 'ops']);
  IF p_status NOT IN ('new', 'reviewing', 'in_progress', 'delivered', 'closed') THEN RAISE EXCEPTION 'Unknown status'; END IF;
  UPDATE tms_automation_requests SET status = p_status, staff_note = coalesce(nullif(trim(p_note), ''), staff_note), updated_at = now()
   WHERE id = p_id RETURNING * INTO a;
  IF NOT FOUND THEN RAISE EXCEPTION 'Request not found'; END IF;
  PERFORM tms_notify(a.raised_by, 'AUT-' || a.id || ' is now ' || replace(p_status, '_', ' '), 'automation');
END $$;

CREATE OR REPLACE FUNCTION tms_mark_notifications_read() RETURNS void
LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  UPDATE notifications SET read = true WHERE user_id = auth.uid() AND type = 'TMS' AND NOT read
$$;

-- ------------------------------------------------------------------ driver phone page (no login, token link)
CREATE OR REPLACE FUNCTION tms_driver_current_trip(p_token uuid) RETURNS tms_trips
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT t.* FROM tms_trips t JOIN tms_drivers d ON d.id = t.driver_id
  WHERE d.web_token = p_token AND t.status IN ('scheduled', 'in_transit', 'arrived')
  ORDER BY CASE t.status WHEN 'in_transit' THEN 0 WHEN 'scheduled' THEN 1 ELSE 2 END, t.pickup_at
  LIMIT 1
$$;
REVOKE ALL ON FUNCTION tms_driver_current_trip(uuid) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION tms_driver_trip(p_token uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE t tms_trips;
BEGIN
  t := tms_driver_current_trip(p_token);
  IF t.id IS NULL THEN RETURN NULL; END IF;
  RETURN jsonb_build_object(
    'id', t.id, 'ref', t.ref, 'status', t.status, 'vehicle_no', t.vehicle_no, 'material', t.material,
    'from_name', (SELECT name FROM tms_cities WHERE code = t.from_city), 'to_name', (SELECT name FROM tms_cities WHERE code = t.to_city),
    'to_lat', (SELECT lat FROM tms_cities WHERE code = t.to_city), 'to_lon', (SELECT lon FROM tms_cities WHERE code = t.to_city),
    'distance_km', t.distance_km, 'progress_km', t.progress_km, 'pickup_at', t.pickup_at, 'planned_arrival', t.planned_arrival,
    'last_ping_at', t.last_ping_at,
    'pod_uploaded', EXISTS (SELECT 1 FROM tms_documents WHERE trip_id = t.id AND kind = 'pod'),
    'driver_name', (SELECT name FROM tms_drivers WHERE web_token = p_token));
END $$;

-- A location from the driver's phone: starts the trip when the truck leaves, marks arrival near
-- the destination. Ignores pings closer than 20 s apart and points outside India.
CREATE OR REPLACE FUNCTION tms_driver_ping(p_token uuid, p_lat double precision, p_lon double precision,
                                           p_speed_kmh numeric DEFAULT NULL, p_acc numeric DEFAULT NULL) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE t tms_trips; fc tms_cities; tc tms_cities; v_from_km double precision; v_to_km double precision; v_res text := 'stored';
BEGIN
  IF p_lat IS NULL OR p_lon IS NULL OR p_lat NOT BETWEEN 6 AND 38 OR p_lon NOT BETWEEN 68 AND 98 THEN
    RETURN 'ignored: position outside India'; END IF;
  t := tms_driver_current_trip(p_token);
  IF t.id IS NULL THEN RETURN 'no active trip'; END IF;
  IF t.last_ping_at IS NOT NULL AND t.last_ping_at > now() - interval '20 seconds' THEN RETURN 'stored (rate limited)'; END IF;
  SELECT * INTO fc FROM tms_cities WHERE code = t.from_city;
  SELECT * INTO tc FROM tms_cities WHERE code = t.to_city;
  v_from_km := tms_km(fc.lat, fc.lon, p_lat, p_lon);
  v_to_km := tms_km(tc.lat, tc.lon, p_lat, p_lon);

  INSERT INTO tms_locations (trip_id, driver_id, device_id, lat, lon, speed_kmh, accuracy_m, source, recorded_at)
  VALUES (t.id, t.driver_id, NULL, p_lat, p_lon, p_speed_kmh, p_acc, 'web', now());

  UPDATE tms_trips SET last_lat = p_lat, last_lon = p_lon, last_speed_kmh = p_speed_kmh, last_ping_at = now(), last_source = 'web',
         progress_km = least(distance_km, greatest(progress_km, round((greatest(distance_km - v_to_km * tms_setting('road_factor', 1.2), 0))::numeric)))
   WHERE id = t.id;

  IF t.status = 'scheduled' AND v_from_km > 3 AND v_to_km * tms_setting('road_factor', 1.2) < t.distance_km THEN
    UPDATE tms_trips SET status = 'in_transit', started_at = now() WHERE id = t.id;
    PERFORM tms_event(t.id, 'Trip started (driver phone)');
    PERFORM tms_notify_org(t.client_id, 'TRP-' || t.id || ' is on the way', 'trip-' || t.id);
    v_res := 'started';
  END IF;
  IF t.status IN ('scheduled', 'in_transit') AND v_to_km <= tms_setting('arrival_radius_km', 2) THEN
    UPDATE tms_trips SET status = 'arrived', arrived_at = now(), progress_km = distance_km WHERE id = t.id;
    PERFORM tms_event(t.id, 'Arrived at destination (driver phone)');
    PERFORM tms_notify_org(t.client_id, 'TRP-' || t.id || ' has arrived', 'trip-' || t.id);
    PERFORM tms_notify_staff('TRP-' || t.id || ' arrived: collect the POD', 'trip-' || t.id);
    v_res := 'arrived';
  END IF;
  RETURN v_res;
END $$;

CREATE OR REPLACE FUNCTION tms_driver_add_pod(p_token uuid, p_path text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE t tms_trips;
BEGIN
  t := tms_driver_current_trip(p_token);
  IF t.id IS NULL THEN RAISE EXCEPTION 'No active trip for this link'; END IF;
  IF p_path IS NULL OR p_path NOT LIKE 'drv/' || p_token::text || '/%' OR p_path LIKE '%..%' THEN RAISE EXCEPTION 'Upload the photo first'; END IF;
  INSERT INTO tms_documents (trip_id, kind, storage_path, uploaded_by) VALUES (t.id, 'pod', p_path, 'driver');
  PERFORM tms_event(t.id, 'POD photo uploaded by the driver');
  PERFORM tms_notify_staff('POD uploaded for TRP-' || t.id || ': verify it', 'docs');
END $$;

CREATE OR REPLACE FUNCTION tms_valid_driver_folder(p_folder text) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT p_folder ~ '^[0-9a-f-]{36}$' AND (tms_driver_current_trip(p_folder::uuid)).id IS NOT NULL
$$;

-- ------------------------------------------------------------------ who may call what
DO $$
DECLARE f record;
BEGIN
  FOR f IN SELECT p.oid::regprocedure AS sig, p.proname FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
           WHERE n.nspname = 'public' AND p.proname LIKE 'tms\_%'
  LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon', f.sig);
    IF f.proname IN ('tms_do_award', 'tms_driver_current_trip') THEN CONTINUE; END IF;
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO authenticated', f.sig);
  END LOOP;
END $$;
-- The driver's phone page has no login: only these, and only with a valid trip link.
GRANT EXECUTE ON FUNCTION tms_driver_trip(uuid), tms_driver_ping(uuid, double precision, double precision, numeric, numeric),
                          tms_driver_add_pod(uuid, text), tms_valid_driver_folder(text) TO anon;

-- ------------------------------------------------------------------ file storage (PODs, contracts, documents)
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('tms-documents', 'tms-documents', false, 10485760,
        ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'application/pdf'])
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS tms_docs_upload_own ON storage.objects;
CREATE POLICY tms_docs_upload_own ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'tms-documents' AND (storage.foldername(name))[1] = 'u' AND (storage.foldername(name))[2] = auth.uid()::text);
DROP POLICY IF EXISTS tms_docs_upload_driver ON storage.objects;
CREATE POLICY tms_docs_upload_driver ON storage.objects FOR INSERT TO anon
  WITH CHECK (bucket_id = 'tms-documents' AND (storage.foldername(name))[1] = 'drv' AND tms_valid_driver_folder((storage.foldername(name))[2]));
DROP POLICY IF EXISTS tms_docs_read ON storage.objects;
CREATE POLICY tms_docs_read ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'tms-documents' AND (
    (storage.foldername(name))[2] = auth.uid()::text
    OR tms_is_staff()
    OR EXISTS (SELECT 1 FROM tms_documents d WHERE d.storage_path = name AND tms_trip_visible(d.trip_id))
    OR EXISTS (SELECT 1 FROM tms_contracts c WHERE c.file_path = name AND c.org_id = tms_org() AND c.status <> 'draft')));

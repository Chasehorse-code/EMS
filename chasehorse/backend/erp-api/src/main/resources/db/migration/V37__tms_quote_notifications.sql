-- TMS workflow notifications.
--
-- 1. tms_place_quote(): the customer was only told about new raw-material quotes. Freight (truck) quotes
--    now reach the customer too, so they can compare prices and pick a transporter.
-- 2. tms_accept_quote(): when the customer picks a transporter, Chasehorse staff are told the load is
--    confirmed (the award itself, the trip, and the "you won" message to the transporter are unchanged).

CREATE OR REPLACE FUNCTION public.tms_place_quote(p_load bigint, p_amount numeric, p_unit_price numeric, p_days integer, p_dispatch_city text, p_notes text, p_valid_until timestamp with time zone, p_terms boolean)
 RETURNS bigint
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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
    IF p_dispatch_city IS NOT NULL AND NOT EXISTS (SELECT 1 FROM tms_cities WHERE code = p_dispatch_city) THEN RAISE EXCEPTION 'Unknown dispatch city'; END IF;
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
  PERFORM tms_notify_org(l.client_id,
    CASE WHEN v_old.id IS NULL THEN 'New quote' ELSE 'Updated quote' END || ' for your requirement on LD-' || p_load
      || '. Compare prices and select a transporter in My Requests.',
    'requests/' || coalesce(l.request_id::text, p_load::text));
  RETURN v_id;
END $function$;

CREATE OR REPLACE FUNCTION public.tms_accept_quote(p_bid bigint)
 RETURNS bigint
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE b tms_bids; l tms_loads; v_trip bigint; v_vendor text;
BEGIN
  PERFORM tms_require(ARRAY['client', 'admin', 'ops']);
  SELECT * INTO b FROM tms_bids WHERE id = p_bid;
  IF NOT FOUND THEN RAISE EXCEPTION 'Quote not found'; END IF;
  SELECT * INTO l FROM tms_loads WHERE id = b.load_id;
  IF NOT tms_is_staff() AND l.client_id IS DISTINCT FROM tms_org() THEN RAISE EXCEPTION 'This is not your requirement'; END IF;
  v_trip := tms_do_award(b.load_id, b.vendor_id);
  IF NOT tms_is_staff() THEN
    SELECT name INTO v_vendor FROM tms_organizations WHERE id = b.vendor_id;
    PERFORM tms_notify_staff('Client selected ' || coalesce(v_vendor, 'a transporter') || ' for LD-' || l.id
      || '. TRP-' || v_trip || ' confirmed; waiting for truck details.', 'trip-' || v_trip);
  END IF;
  RETURN v_trip;
END $function$;

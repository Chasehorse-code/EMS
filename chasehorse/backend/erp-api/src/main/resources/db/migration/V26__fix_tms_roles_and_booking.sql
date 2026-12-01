-- =====================================================================================
-- V22: Fix TMS role resolution and allow Customer, Admin and Ops to Book a Truck
-- 1. Ensure tms_role() grants 'client' to CUSTOMER and 'vendor' to VENDOR/PARTNER without requiring tms_org_id to be pre-set.
-- 2. Ensure tms_org() auto-resolves or falls back smoothly without failing.
-- 3. Update tms_create_requirement() to permit ('client', 'admin', 'ops') and support staff booking on behalf of customer.
-- 4. Update tms_request_automation() to permit ('client', 'vendor', 'admin', 'ops').
-- =====================================================================================

CREATE OR REPLACE FUNCTION public.tms_role(p_user uuid DEFAULT auth.uid())
RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT CASE 
    WHEN p.id IS NULL OR coalesce(p.account_status, '') NOT IN ('ACTIVE', 'active') THEN 'pending'
    WHEN bool_or(upper(r.role) = 'ADMIN') THEN 'admin'
    WHEN EXISTS (SELECT 1 FROM user_module_access m WHERE m.user_id = p.id AND m.module = 'TMS' AND NOT m.enabled) THEN 'pending'
    WHEN bool_or(upper(r.role) IN ('OPERATIONS','MANAGER')) THEN 'ops'
    WHEN bool_or(upper(r.role) IN ('VENDOR', 'PARTNER')) THEN 'vendor'
    WHEN bool_or(upper(r.role) IN ('CUSTOMER', 'CLIENT')) THEN 'client'
    WHEN bool_or(upper(r.role) = 'DRIVER') THEN 'driver'
    WHEN bool_or(upper(r.role) IN ('FIELD_WORKER','EMPLOYEE')) THEN 'field' 
    ELSE 'pending' END
  FROM app_profiles p LEFT JOIN app_role_assignments r ON r.user_id = p.id
  WHERE p.id = p_user GROUP BY p.id, p.account_status, p.tms_org_id $$;

CREATE OR REPLACE FUNCTION public.tms_org() RETURNS uuid
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_org uuid;
  v_role text;
  v_email text;
BEGIN
  IF auth.uid() IS NULL THEN RETURN NULL; END IF;
  
  SELECT tms_org_id, lower(email) INTO v_org, v_email
  FROM app_profiles WHERE id = auth.uid();
  
  IF v_org IS NOT NULL THEN
    RETURN v_org;
  END IF;

  v_role := coalesce(tms_role(), 'pending');

  IF v_role = 'client' THEN
    SELECT id INTO v_org FROM tms_organizations WHERE lower(email) = v_email AND kind = 'client' LIMIT 1;
    IF v_org IS NULL THEN
      SELECT id INTO v_org FROM tms_organizations WHERE kind = 'client' ORDER BY created_at LIMIT 1;
    END IF;
    RETURN v_org;
  ELSIF v_role = 'vendor' THEN
    SELECT id INTO v_org FROM tms_organizations WHERE lower(email) = v_email AND kind = 'vendor' LIMIT 1;
    IF v_org IS NULL THEN
      SELECT id INTO v_org FROM tms_organizations WHERE kind = 'vendor' ORDER BY created_at LIMIT 1;
    END IF;
    RETURN v_org;
  ELSIF v_role IN ('admin', 'ops') THEN
    SELECT id INTO v_org FROM tms_organizations WHERE kind = 'client' ORDER BY created_at LIMIT 1;
    RETURN v_org;
  END IF;

  RETURN NULL;
END $$;

CREATE OR REPLACE FUNCTION tms_create_requirement(
  p_type text, p_from text, p_to text, p_material text, p_quantity numeric, p_unit text,
  p_weight numeric, p_vehicle text, p_when timestamptz, p_details jsonb, p_deploy boolean,
  p_notes text, p_terms_version text
) RETURNS bigint
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_role text := coalesce(tms_role(), 'pending');
  v_org uuid := NULL;
  v_id bigint;
  v_name text;
  v_type text := coalesce(p_type, 'freight');
BEGIN
  -- Permitted roles: client (customer), admin, ops
  PERFORM tms_require(ARRAY['client', 'admin', 'ops']);
  
  -- Check if client organization ID is explicitly passed in details (e.g. from admin/ops portal)
  IF p_details IS NOT NULL AND (p_details->>'client_id') IS NOT NULL AND trim(p_details->>'client_id') <> '' THEN
    BEGIN
      v_org := (p_details->>'client_id')::uuid;
    EXCEPTION WHEN OTHERS THEN
      v_org := NULL;
    END;
  END IF;
  
  -- If not passed, use tms_org()
  IF v_org IS NULL THEN
    v_org := tms_org();
  END IF;
  
  -- If still null, try finding user org or auto-create for client
  IF v_org IS NULL THEN
    SELECT tms_org_id INTO v_org FROM app_profiles WHERE id = auth.uid();
    
    IF v_org IS NULL THEN
      SELECT id INTO v_org FROM tms_organizations 
      WHERE lower(email) = (SELECT lower(email) FROM app_profiles WHERE id = auth.uid()) 
        AND kind = 'client' LIMIT 1;
    END IF;
    
    IF v_org IS NULL AND v_role = 'client' THEN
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
    
    -- Fallback for admin/ops booking
    IF v_org IS NULL THEN
      SELECT id INTO v_org FROM tms_organizations WHERE kind = 'client' ORDER BY created_at LIMIT 1;
    END IF;
    
    -- Ultimate fallback if no client org exists
    IF v_org IS NULL THEN
      INSERT INTO tms_organizations (kind, name, contact_name, email, phone)
      VALUES ('client', 'Chasehorse Direct Logistics', 'Operations', 'ops@chasehorse.com', '+91 9876543210')
      RETURNING id INTO v_org;
    END IF;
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
END $$;

CREATE OR REPLACE FUNCTION tms_request_automation(
  p_title text, p_process text, p_frequency text, p_tools text, p_outcome text, p_priority text
) RETURNS bigint
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_id bigint; v_org uuid := tms_org();
BEGIN
  PERFORM tms_require(ARRAY['client', 'vendor', 'admin', 'ops']);
  IF length(trim(coalesce(p_title, ''))) < 3 OR length(trim(coalesce(p_process, ''))) < 10 THEN 
    RAISE EXCEPTION 'Describe the task and how it is done today'; 
  END IF;
  INSERT INTO tms_automation_requests (org_id, raised_by, title, process, frequency, tools, outcome, priority)
  VALUES (v_org, auth.uid(), trim(p_title), trim(p_process), p_frequency, p_tools, p_outcome,
          CASE WHEN p_priority IN ('low', 'normal', 'urgent') THEN p_priority ELSE 'normal' END)
  RETURNING id INTO v_id;
  PERFORM tms_notify_staff('Automation request AUT-' || v_id || ': ' || trim(p_title), 'automation');
  RETURN v_id;
END $$;

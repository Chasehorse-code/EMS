-- V31: Add selected field services on tasks and distinct account display ID prefixes per account type.

-- 1. Field services requested on a task (stored as JSON array string for H2 + PostgreSQL compatibility)
ALTER TABLE tasks ADD COLUMN IF NOT EXISTS services TEXT;

-- 2. Allow role/portal-specific display_id prefixes on app_profiles:
--    EMP (On-field staff), PRT (Partner), CUS (Customer), DRV (Driver),
--    OPS (Operations manager), ENQ (Enquiry manager), ADM (Admin)
ALTER TABLE app_profiles DROP CONSTRAINT IF EXISTS chk_app_profiles_display_id;
ALTER TABLE app_profiles ADD CONSTRAINT chk_app_profiles_display_id
    CHECK (display_id IS NULL OR display_id ~ '^(EMP|PRT|CUS|DRV|OPS|ENQ|ADM)[0-9]+$');

-- 3. Update handle_new_auth_user trigger so admin-created accounts let AccountService assign the
--    exact prefix without wasting EMP sequence numbers, and self-created accounts use type prefix.
CREATE OR REPLACE FUNCTION public.handle_new_auth_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    meta            JSONB := COALESCE(NEW.raw_user_meta_data, '{}'::jsonb);
    v_acct_type     TEXT := UPPER(COALESCE(meta->>'account_type', ''));
    v_is_customer   BOOLEAN := v_acct_type = 'CUSTOMER';
    v_is_driver     BOOLEAN := v_acct_type = 'DRIVER';
    v_by_admin      BOOLEAN := LOWER(COALESCE(meta->>'created_by_admin', 'false')) = 'true';
    v_prefix        TEXT;
    v_display_name  TEXT;
    v_company       TEXT := NULLIF(LEFT(BTRIM(meta->>'company_name'), 255), '');
    v_phone         TEXT := NULLIF(LEFT(BTRIM(meta->>'phone'), 20), '');
    v_state_code    TEXT := UPPER(NULLIF(BTRIM(meta->>'state_code'), ''));
    v_region        TEXT;
    v_zone_place    TEXT := NULLIF(LEFT(BTRIM(meta->>'zone_place'), 120), '');
    v_zone_district TEXT := NULLIF(LEFT(BTRIM(meta->>'zone_district'), 120), '');
    v_zone_lat      DECIMAL(10,7);
    v_zone_lng      DECIMAL(10,7);
    v_seq           BIGINT;
    v_display_id    TEXT;
BEGIN
    v_display_name := LEFT(COALESCE(
        NULLIF(BTRIM(meta->>'full_name'), ''),
        NULLIF(BTRIM(meta->>'name'), ''),
        v_company,
        split_part(NEW.email, '@', 1)
    ), 255);

    IF v_state_code IS NOT NULL AND NOT EXISTS (SELECT 1 FROM states WHERE code = v_state_code) THEN
        v_state_code := NULL;
    END IF;
    SELECT name INTO v_region FROM states WHERE code = v_state_code;

    IF meta->>'zone_lat' ~ '^-?[0-9]{1,3}(\.[0-9]+)?$' AND meta->>'zone_lng' ~ '^-?[0-9]{1,3}(\.[0-9]+)?$' THEN
        v_zone_lat := (meta->>'zone_lat')::DECIMAL(10,7);
        v_zone_lng := (meta->>'zone_lng')::DECIMAL(10,7);
        IF v_zone_lat NOT BETWEEN 6 AND 38 OR v_zone_lng NOT BETWEEN 68 AND 98 THEN
            v_zone_lat := NULL;
            v_zone_lng := NULL;
        END IF;
    END IF;

    IF NOT v_by_admin THEN
        v_prefix := CASE v_acct_type
            WHEN 'CUSTOMER' THEN 'CUS'
            WHEN 'PARTNER' THEN 'PRT'
            WHEN 'DRIVER' THEN 'DRV'
            WHEN 'OPERATIONS' THEN 'OPS'
            WHEN 'ENQUIRY_MANAGER' THEN 'ENQ'
            WHEN 'ADMIN' THEN 'ADM'
            ELSE 'EMP'
        END;

        INSERT INTO id_counters (prefix, current_value, updated_at) VALUES (v_prefix, 1, now())
        ON CONFLICT (prefix) DO UPDATE SET current_value = id_counters.current_value + 1, updated_at = now()
        RETURNING current_value INTO v_seq;

        v_display_id := v_prefix || LPAD(v_seq::TEXT, 3, '0');
    END IF;

    INSERT INTO app_profiles (
        id, display_id, display_name, company_name, email, phone, region, state_code,
        zone_place, zone_district, zone_lat, zone_lng, email_verified_at, account_status,
        created_at, updated_at
    ) VALUES (
        NEW.id, v_display_id, v_display_name,
        CASE WHEN v_is_customer THEN v_company END,
        NEW.email, v_phone, v_region, v_state_code,
        CASE WHEN v_is_customer OR v_is_driver THEN NULL ELSE v_zone_place END,
        CASE WHEN v_is_customer OR v_is_driver THEN NULL ELSE v_zone_district END,
        CASE WHEN v_is_customer OR v_is_driver THEN NULL ELSE v_zone_lat END,
        CASE WHEN v_is_customer OR v_is_driver THEN NULL ELSE v_zone_lng END,
        NEW.email_verified_at,
        CASE WHEN v_is_customer THEN 'ACTIVE' ELSE 'PENDING' END,
        now(), now()
    )
    ON CONFLICT (id) DO NOTHING;

    IF v_is_customer THEN
        INSERT INTO app_role_assignments (user_id, role) VALUES (NEW.id, 'CUSTOMER')
        ON CONFLICT (user_id, role) DO NOTHING;
    ELSIF v_is_driver THEN
        NULL;
    ELSE
        INSERT INTO app_role_assignments (user_id, role) VALUES (NEW.id, 'EMPLOYEE')
        ON CONFLICT (user_id, role) DO NOTHING;
        INSERT INTO app_role_assignments (user_id, role) VALUES (NEW.id, 'FIELD_WORKER')
        ON CONFLICT (user_id, role) DO NOTHING;
    END IF;

    RETURN NEW;
END;
$$;

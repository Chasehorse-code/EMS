-- Mobile SMS one-time verification codes (for registration, forms, and login OTP).
CREATE TABLE IF NOT EXISTS mobile_otps (
    id             UUID PRIMARY KEY,
    phone          VARCHAR(320) NOT NULL,
    purpose        VARCHAR(32) NOT NULL DEFAULT 'VERIFY',
    code_hash      VARCHAR(128) NOT NULL,
    expires_at     TIMESTAMPTZ NOT NULL,
    attempts       INT NOT NULL DEFAULT 0,
    consumed_at    TIMESTAMPTZ,
    client_ip_hash VARCHAR(64),
    created_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_mobile_otps_lookup ON mobile_otps(phone, purpose, created_at DESC);
ALTER TABLE mobile_otps ENABLE ROW LEVEL SECURITY;

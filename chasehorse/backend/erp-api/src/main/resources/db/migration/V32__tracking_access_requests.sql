-- Live Freight Tracking access: a visitor gives their details, verifies their e-mail (OTP) and their
-- GST number; the system then creates a Customer login (set-password e-mail) linked to the customer
-- company whose GSTIN matches. One row per request, so ops can see who asked and link unmatched ones.
CREATE TABLE IF NOT EXISTS tracking_access_requests (
  id             uuid PRIMARY KEY,
  user_id        uuid REFERENCES app_profiles(id) ON DELETE SET NULL,
  email          varchar(320) NOT NULL,
  name           varchar(160) NOT NULL,
  company        varchar(200) NOT NULL,
  phone          varchar(30),
  gstin          varchar(15) NOT NULL,
  matched_org_id uuid,
  outcome        varchar(30) NOT NULL,          -- CREATED | EXISTING_ACCOUNT
  created_at     timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_tracking_access_gstin ON tracking_access_requests(gstin);
ALTER TABLE tracking_access_requests ENABLE ROW LEVEL SECURITY;

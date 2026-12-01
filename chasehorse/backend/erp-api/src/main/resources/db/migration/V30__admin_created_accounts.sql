-- Accounts are created by Admin (and by operations managers Admin allows), never by self-registration.
--
-- account_creation_permissions: which account types an operations manager may create.
--   allowed_types is a comma-separated list of FIELD_WORKER, PARTNER, CUSTOMER, DRIVER (staff and admin
--   accounts are Admin-only and never allowed here). No row, or an empty list, means "not allowed".
-- account_invites: one row per created account: who created it, when the invite e-mail was last sent.
--   The account counts as accepted once app_profiles.email_verified_at is set (the person opened the link).

CREATE TABLE IF NOT EXISTS account_creation_permissions (
  manager_id    uuid PRIMARY KEY REFERENCES app_profiles(id) ON DELETE CASCADE,
  allowed_types varchar(200) NOT NULL DEFAULT '',
  updated_by    uuid REFERENCES app_profiles(id) ON DELETE SET NULL,
  updated_at    timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS account_invites (
  user_id       uuid PRIMARY KEY REFERENCES app_profiles(id) ON DELETE CASCADE,
  account_type  varchar(40) NOT NULL,
  invited_by    uuid REFERENCES app_profiles(id) ON DELETE SET NULL,
  invited_at    timestamptz NOT NULL DEFAULT now(),
  last_sent_at  timestamptz NOT NULL DEFAULT now(),
  send_count    integer NOT NULL DEFAULT 1
);
CREATE INDEX IF NOT EXISTS idx_account_invites_invited_by ON account_invites(invited_by, invited_at DESC);

ALTER TABLE account_creation_permissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE account_invites ENABLE ROW LEVEL SECURITY;

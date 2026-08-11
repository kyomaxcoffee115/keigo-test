-- SaaSテナント基盤。既存のCINEGUデータは最初のテナントへ後方互換で移行する。
CREATE TABLE tenants (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  tenant_code TEXT NOT NULL COLLATE NOCASE UNIQUE CHECK (tenant_code GLOB '[a-z0-9][a-z0-9-]*'),
  name TEXT NOT NULL CHECK (length(name) BETWEEN 1 AND 120),
  status TEXT NOT NULL CHECK (status IN ('trial', 'active', 'suspended', 'cancelled')),
  trial_expires_at TEXT,
  created_by_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  CHECK ((status = 'trial' AND trial_expires_at IS NOT NULL) OR status <> 'trial')
);

INSERT INTO tenants (tenant_code, name, status)
VALUES ('cinegu', 'CINEGU', 'active');

CREATE TABLE tenant_email_verification_tokens (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  tenant_id INTEGER NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  purpose TEXT NOT NULL CHECK (purpose IN ('signup', 'invite')),
  token_hash TEXT NOT NULL UNIQUE,
  expires_at TEXT NOT NULL,
  consumed_at TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX tenant_email_verification_tokens_active_index
  ON tenant_email_verification_tokens (token_hash, expires_at, consumed_at);

CREATE TABLE signup_rate_limits (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  rate_key TEXT NOT NULL,
  requested_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX signup_rate_limits_key_index
  ON signup_rate_limits (rate_key, requested_at);

CREATE TABLE platform_users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  email TEXT NOT NULL COLLATE NOCASE UNIQUE,
  display_name TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  password_salt TEXT NOT NULL,
  password_algorithm TEXT NOT NULL DEFAULT 'pbkdf2_sha256' CHECK (password_algorithm = 'pbkdf2_sha256'),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'suspended')),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE TABLE platform_sessions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  token_hash TEXT NOT NULL UNIQUE,
  platform_user_id INTEGER NOT NULL REFERENCES platform_users(id) ON DELETE CASCADE,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  revoked_at TEXT
);
CREATE INDEX platform_sessions_user_index ON platform_sessions (platform_user_id, expires_at);

ALTER TABLE users ADD COLUMN tenant_id INTEGER REFERENCES tenants(id) ON DELETE RESTRICT;
ALTER TABLE users ADD COLUMN email TEXT COLLATE NOCASE;
ALTER TABLE users ADD COLUMN email_verified_at TEXT;
ALTER TABLE users ADD COLUMN invitation_sent_at TEXT;
UPDATE users SET tenant_id = (SELECT id FROM tenants WHERE tenant_code = 'cinegu');
CREATE UNIQUE INDEX users_email_unique ON users(email) WHERE email IS NOT NULL;
CREATE INDEX users_tenant_index ON users(tenant_id, status, archived_at);

ALTER TABLE sessions ADD COLUMN tenant_id INTEGER REFERENCES tenants(id) ON DELETE RESTRICT;
UPDATE sessions SET tenant_id = (SELECT tenant_id FROM users WHERE users.id = sessions.user_id);
CREATE INDEX sessions_tenant_index ON sessions(tenant_id, expires_at);
ALTER TABLE login_attempts ADD COLUMN tenant_id INTEGER REFERENCES tenants(id) ON DELETE SET NULL;
ALTER TABLE audit_logs ADD COLUMN tenant_id INTEGER REFERENCES tenants(id) ON DELETE RESTRICT;
UPDATE audit_logs SET tenant_id = (SELECT id FROM tenants WHERE tenant_code = 'cinegu');

ALTER TABLE categories ADD COLUMN tenant_id INTEGER REFERENCES tenants(id) ON DELETE RESTRICT;
ALTER TABLE classification_rules ADD COLUMN tenant_id INTEGER REFERENCES tenants(id) ON DELETE RESTRICT;
ALTER TABLE locations ADD COLUMN tenant_id INTEGER REFERENCES tenants(id) ON DELETE RESTRICT;
ALTER TABLE assets ADD COLUMN tenant_id INTEGER REFERENCES tenants(id) ON DELETE RESTRICT;
ALTER TABLE assets ADD COLUMN qr_token TEXT;
ALTER TABLE asset_relations ADD COLUMN tenant_id INTEGER REFERENCES tenants(id) ON DELETE RESTRICT;
ALTER TABLE asset_movements ADD COLUMN tenant_id INTEGER REFERENCES tenants(id) ON DELETE RESTRICT;
ALTER TABLE label_print_logs ADD COLUMN tenant_id INTEGER REFERENCES tenants(id) ON DELETE RESTRICT;
ALTER TABLE projects ADD COLUMN tenant_id INTEGER REFERENCES tenants(id) ON DELETE RESTRICT;
ALTER TABLE reservations ADD COLUMN tenant_id INTEGER REFERENCES tenants(id) ON DELETE RESTRICT;
ALTER TABLE reservation_assets ADD COLUMN tenant_id INTEGER REFERENCES tenants(id) ON DELETE RESTRICT;
ALTER TABLE checkout_inspections ADD COLUMN tenant_id INTEGER REFERENCES tenants(id) ON DELETE RESTRICT;
ALTER TABLE return_inspections ADD COLUMN tenant_id INTEGER REFERENCES tenants(id) ON DELETE RESTRICT;
ALTER TABLE stocktakes ADD COLUMN tenant_id INTEGER REFERENCES tenants(id) ON DELETE RESTRICT;
ALTER TABLE stocktake_expected_assets ADD COLUMN tenant_id INTEGER REFERENCES tenants(id) ON DELETE RESTRICT;
ALTER TABLE stocktake_scans ADD COLUMN tenant_id INTEGER REFERENCES tenants(id) ON DELETE RESTRICT;
ALTER TABLE discrepancies ADD COLUMN tenant_id INTEGER REFERENCES tenants(id) ON DELETE RESTRICT;
ALTER TABLE departments ADD COLUMN tenant_id INTEGER REFERENCES tenants(id) ON DELETE RESTRICT;
ALTER TABLE user_departments ADD COLUMN tenant_id INTEGER REFERENCES tenants(id) ON DELETE RESTRICT;
ALTER TABLE access_requests ADD COLUMN tenant_id INTEGER REFERENCES tenants(id) ON DELETE RESTRICT;
ALTER TABLE user_permissions ADD COLUMN tenant_id INTEGER REFERENCES tenants(id) ON DELETE RESTRICT;
ALTER TABLE saved_searches ADD COLUMN tenant_id INTEGER REFERENCES tenants(id) ON DELETE RESTRICT;
ALTER TABLE budgets ADD COLUMN tenant_id INTEGER REFERENCES tenants(id) ON DELETE RESTRICT;
ALTER TABLE budget_ledger ADD COLUMN tenant_id INTEGER REFERENCES tenants(id) ON DELETE RESTRICT;
ALTER TABLE suppliers ADD COLUMN tenant_id INTEGER REFERENCES tenants(id) ON DELETE RESTRICT;
ALTER TABLE purchase_requests ADD COLUMN tenant_id INTEGER REFERENCES tenants(id) ON DELETE RESTRICT;
ALTER TABLE planned_assets ADD COLUMN tenant_id INTEGER REFERENCES tenants(id) ON DELETE RESTRICT;
ALTER TABLE approvals ADD COLUMN tenant_id INTEGER REFERENCES tenants(id) ON DELETE RESTRICT;
ALTER TABLE purchase_orders ADD COLUMN tenant_id INTEGER REFERENCES tenants(id) ON DELETE RESTRICT;
ALTER TABLE receipts ADD COLUMN tenant_id INTEGER REFERENCES tenants(id) ON DELETE RESTRICT;
ALTER TABLE maintenance_records ADD COLUMN tenant_id INTEGER REFERENCES tenants(id) ON DELETE RESTRICT;
ALTER TABLE incidents ADD COLUMN tenant_id INTEGER REFERENCES tenants(id) ON DELETE RESTRICT;
ALTER TABLE notifications ADD COLUMN tenant_id INTEGER REFERENCES tenants(id) ON DELETE RESTRICT;
ALTER TABLE notification_settings ADD COLUMN tenant_id INTEGER REFERENCES tenants(id) ON DELETE RESTRICT;
ALTER TABLE idempotency_records ADD COLUMN tenant_id INTEGER REFERENCES tenants(id) ON DELETE RESTRICT;

UPDATE categories SET tenant_id = (SELECT id FROM tenants WHERE tenant_code = 'cinegu');
UPDATE classification_rules SET tenant_id = (SELECT id FROM tenants WHERE tenant_code = 'cinegu');
UPDATE locations SET tenant_id = (SELECT id FROM tenants WHERE tenant_code = 'cinegu');
UPDATE assets SET tenant_id = (SELECT id FROM tenants WHERE tenant_code = 'cinegu'), qr_token = lower(hex(randomblob(16)));
UPDATE asset_relations SET tenant_id = (SELECT id FROM tenants WHERE tenant_code = 'cinegu');
UPDATE asset_movements SET tenant_id = (SELECT id FROM tenants WHERE tenant_code = 'cinegu');
UPDATE label_print_logs SET tenant_id = (SELECT id FROM tenants WHERE tenant_code = 'cinegu');
UPDATE projects SET tenant_id = (SELECT id FROM tenants WHERE tenant_code = 'cinegu');
UPDATE reservations SET tenant_id = (SELECT id FROM tenants WHERE tenant_code = 'cinegu');
UPDATE reservation_assets SET tenant_id = (SELECT id FROM tenants WHERE tenant_code = 'cinegu');
UPDATE checkout_inspections SET tenant_id = (SELECT id FROM tenants WHERE tenant_code = 'cinegu');
UPDATE return_inspections SET tenant_id = (SELECT id FROM tenants WHERE tenant_code = 'cinegu');
UPDATE stocktakes SET tenant_id = (SELECT id FROM tenants WHERE tenant_code = 'cinegu');
UPDATE stocktake_expected_assets SET tenant_id = (SELECT id FROM tenants WHERE tenant_code = 'cinegu');
UPDATE stocktake_scans SET tenant_id = (SELECT id FROM tenants WHERE tenant_code = 'cinegu');
UPDATE discrepancies SET tenant_id = (SELECT id FROM tenants WHERE tenant_code = 'cinegu');
UPDATE departments SET tenant_id = (SELECT id FROM tenants WHERE tenant_code = 'cinegu');
UPDATE user_departments SET tenant_id = (SELECT id FROM tenants WHERE tenant_code = 'cinegu');
UPDATE access_requests SET tenant_id = (SELECT id FROM tenants WHERE tenant_code = 'cinegu');
UPDATE user_permissions SET tenant_id = (SELECT id FROM tenants WHERE tenant_code = 'cinegu');
UPDATE saved_searches SET tenant_id = (SELECT id FROM tenants WHERE tenant_code = 'cinegu');
UPDATE budgets SET tenant_id = (SELECT id FROM tenants WHERE tenant_code = 'cinegu');
UPDATE budget_ledger SET tenant_id = (SELECT id FROM tenants WHERE tenant_code = 'cinegu');
UPDATE suppliers SET tenant_id = (SELECT id FROM tenants WHERE tenant_code = 'cinegu');
UPDATE purchase_requests SET tenant_id = (SELECT id FROM tenants WHERE tenant_code = 'cinegu');
UPDATE planned_assets SET tenant_id = (SELECT id FROM tenants WHERE tenant_code = 'cinegu');
UPDATE approvals SET tenant_id = (SELECT id FROM tenants WHERE tenant_code = 'cinegu');
UPDATE purchase_orders SET tenant_id = (SELECT id FROM tenants WHERE tenant_code = 'cinegu');
UPDATE receipts SET tenant_id = (SELECT id FROM tenants WHERE tenant_code = 'cinegu');
UPDATE maintenance_records SET tenant_id = (SELECT id FROM tenants WHERE tenant_code = 'cinegu');
UPDATE incidents SET tenant_id = (SELECT id FROM tenants WHERE tenant_code = 'cinegu');
UPDATE notifications SET tenant_id = (SELECT id FROM tenants WHERE tenant_code = 'cinegu');
UPDATE notification_settings SET tenant_id = (SELECT id FROM tenants WHERE tenant_code = 'cinegu');
UPDATE idempotency_records SET tenant_id = (SELECT id FROM tenants WHERE tenant_code = 'cinegu');

CREATE UNIQUE INDEX assets_tenant_qr_token_unique ON assets(tenant_id, qr_token) WHERE qr_token IS NOT NULL;
CREATE INDEX assets_tenant_index ON assets(tenant_id, archived_at, status, asset_code);
CREATE INDEX locations_tenant_index ON locations(tenant_id, archived_at, location_code);
CREATE INDEX projects_tenant_index ON projects(tenant_id, starts_at, project_code);
CREATE INDEX reservations_tenant_index ON reservations(tenant_id, starts_at, ends_at, status);
CREATE INDEX audit_logs_tenant_index ON audit_logs(tenant_id, created_at DESC);
CREATE INDEX notifications_tenant_index ON notifications(tenant_id, user_id, read_at);
CREATE INDEX tenants_status_index ON tenants(status, trial_expires_at);

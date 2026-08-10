ALTER TABLE departments ADD COLUMN department_code TEXT;
ALTER TABLE departments ADD COLUMN unit_type TEXT NOT NULL DEFAULT 'department' CHECK (unit_type IN ('division', 'department', 'team'));
ALTER TABLE departments ADD COLUMN parent_id INTEGER REFERENCES departments(id) ON DELETE RESTRICT;
ALTER TABLE departments ADD COLUMN version INTEGER NOT NULL DEFAULT 1;
UPDATE departments SET department_code = 'ORG-' || printf('%04d', id) WHERE department_code IS NULL;
CREATE UNIQUE INDEX departments_code_unique ON departments(department_code) WHERE department_code IS NOT NULL;

CREATE TABLE user_departments (
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  department_id INTEGER NOT NULL REFERENCES departments(id) ON DELETE RESTRICT,
  is_primary INTEGER NOT NULL DEFAULT 0 CHECK (is_primary IN (0, 1)),
  joined_on TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  PRIMARY KEY (user_id, department_id)
);
CREATE UNIQUE INDEX user_departments_one_primary ON user_departments(user_id) WHERE is_primary = 1;

CREATE TABLE permissions (
  code TEXT PRIMARY KEY,
  name TEXT NOT NULL UNIQUE
);
CREATE TABLE role_permissions (
  role_code TEXT NOT NULL REFERENCES roles(code) ON DELETE RESTRICT,
  permission_code TEXT NOT NULL REFERENCES permissions(code) ON DELETE RESTRICT,
  PRIMARY KEY (role_code, permission_code)
);

INSERT INTO permissions (code, name) VALUES
  ('assets.view', '機材閲覧'), ('assets.manage', '機材設定'),
  ('reservations.view', '予約閲覧'), ('reservations.manage', '予約設定'),
  ('stocktakes.view', '棚卸閲覧'), ('stocktakes.manage', '棚卸実施'),
  ('procurement.view', '購買閲覧'), ('procurement.manage', '購買設定'), ('procurement.approve', '購買承認'),
  ('budgets.view', '予算閲覧'), ('budgets.manage', '予算設定'),
  ('maintenance.view', '保守閲覧'), ('maintenance.manage', '保守設定'),
  ('reports.view', 'レポート閲覧'), ('organization.manage', '組織設定'), ('users.manage', 'ユーザー設定');

INSERT INTO role_permissions (role_code, permission_code)
SELECT 'admin', code FROM permissions;
INSERT INTO role_permissions (role_code, permission_code) VALUES
  ('asset_manager', 'assets.view'), ('asset_manager', 'assets.manage'),
  ('asset_manager', 'reservations.view'), ('asset_manager', 'reservations.manage'),
  ('asset_manager', 'stocktakes.view'), ('asset_manager', 'stocktakes.manage'),
  ('asset_manager', 'maintenance.view'), ('asset_manager', 'maintenance.manage'),
  ('asset_manager', 'reports.view'),
  ('purchaser_approver', 'procurement.view'), ('purchaser_approver', 'procurement.manage'),
  ('purchaser_approver', 'procurement.approve'), ('purchaser_approver', 'budgets.view'),
  ('purchaser_approver', 'budgets.manage'), ('purchaser_approver', 'reports.view'),
  ('user', 'assets.view'), ('user', 'reservations.view'), ('user', 'reservations.manage'),
  ('auditor', 'assets.view'), ('auditor', 'reservations.view'), ('auditor', 'stocktakes.view'),
  ('auditor', 'procurement.view'), ('auditor', 'budgets.view'), ('auditor', 'maintenance.view'),
  ('auditor', 'reports.view');

CREATE TABLE access_requests (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  requester_user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  request_type TEXT NOT NULL CHECK (request_type IN ('role', 'permission')),
  requested_value TEXT NOT NULL,
  reason TEXT NOT NULL CHECK (length(reason) BETWEEN 1 AND 500),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected', 'cancelled')),
  reviewed_by_user_id INTEGER REFERENCES users(id) ON DELETE RESTRICT,
  review_reason TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  reviewed_at TEXT
);
CREATE INDEX access_requests_requester_index ON access_requests(requester_user_id, status, created_at DESC);

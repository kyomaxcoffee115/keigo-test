CREATE TABLE IF NOT EXISTS schema_migrations (
  version INTEGER PRIMARY KEY,
  applied_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE roles (
  code TEXT PRIMARY KEY CHECK (code IN ('admin', 'asset_manager', 'purchaser_approver', 'user', 'auditor')),
  name TEXT NOT NULL UNIQUE
);
INSERT OR IGNORE INTO roles (code, name) VALUES
  ('admin', '管理者'), ('asset_manager', '機材管理者'), ('purchaser_approver', '購買・承認者'), ('user', '一般利用者'), ('auditor', '監査閲覧者');

CREATE TABLE users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id TEXT NOT NULL COLLATE NOCASE UNIQUE CHECK (length(user_id) BETWEEN 3 AND 50),
  display_name TEXT NOT NULL CHECK (length(display_name) BETWEEN 1 AND 50),
  password_hash TEXT NOT NULL,
  password_salt TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'suspended')),
  avatar_key TEXT NOT NULL DEFAULT 'cat',
  failed_login_count INTEGER NOT NULL DEFAULT 0 CHECK (failed_login_count >= 0),
  locked_until TEXT,
  last_login_at TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  archived_at TEXT
);
CREATE TABLE user_roles (
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  role_code TEXT NOT NULL REFERENCES roles(code) ON DELETE RESTRICT,
  PRIMARY KEY (user_id, role_code)
);
CREATE TABLE sessions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  token_hash TEXT NOT NULL UNIQUE,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  revoked_at TEXT
);
CREATE TABLE login_attempts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_identifier TEXT NOT NULL,
  succeeded INTEGER NOT NULL CHECK (succeeded IN (0, 1)),
  occurred_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE TABLE audit_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  actor_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  action TEXT NOT NULL,
  target_type TEXT NOT NULL,
  target_id TEXT,
  before_data TEXT,
  after_data TEXT,
  reason TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE categories (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL COLLATE NOCASE UNIQUE CHECK (length(name) BETWEEN 1 AND 50),
  display_order INTEGER NOT NULL DEFAULT 0,
  is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  archived_at TEXT
);
CREATE TABLE classification_rules (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  category_id INTEGER NOT NULL REFERENCES categories(id) ON DELETE RESTRICT,
  field_name TEXT NOT NULL CHECK (field_name IN ('name', 'manufacturer', 'model_number')),
  pattern TEXT NOT NULL CHECK (length(pattern) BETWEEN 1 AND 200),
  match_type TEXT NOT NULL DEFAULT 'contains' CHECK (match_type IN ('contains', 'regex')),
  priority INTEGER NOT NULL,
  is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE TABLE locations (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  location_code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL CHECK (length(name) BETWEEN 1 AND 100),
  location_type TEXT NOT NULL CHECK (location_type IN ('site', 'building', 'floor', 'room', 'warehouse', 'shelf', 'external')),
  parent_id INTEGER REFERENCES locations(id) ON DELETE RESTRICT,
  is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
  version INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  archived_at TEXT
);
CREATE TABLE assets (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  asset_code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL CHECK (length(name) BETWEEN 1 AND 100),
  short_name TEXT NOT NULL DEFAULT '' CHECK (length(short_name) <= 40),
  manufacturer TEXT NOT NULL CHECK (length(manufacturer) BETWEEN 1 AND 100),
  model_number TEXT NOT NULL CHECK (length(model_number) BETWEEN 1 AND 100),
  serial_number TEXT,
  category_id INTEGER REFERENCES categories(id) ON DELETE RESTRICT,
  category_source TEXT NOT NULL DEFAULT 'unclassified' CHECK (category_source IN ('rule', 'manual', 'unclassified')),
  status TEXT NOT NULL DEFAULT 'available' CHECK (status IN ('available', 'checked_out', 'maintenance', 'damaged', 'lost', 'retired', 'disposed')),
  location_id INTEGER REFERENCES locations(id) ON DELETE RESTRICT,
  acquired_on TEXT,
  purchase_amount INTEGER CHECK (purchase_amount IS NULL OR purchase_amount >= 0),
  warranty_expires_on TEXT,
  insurance_expires_on TEXT,
  inspection_interval_days INTEGER CHECK (inspection_interval_days IS NULL OR inspection_interval_days > 0),
  next_inspection_on TEXT,
  notes TEXT NOT NULL DEFAULT '' CHECK (length(notes) <= 2000),
  version INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  archived_at TEXT,
  UNIQUE (serial_number)
);
CREATE TABLE asset_relations (
  parent_asset_id INTEGER NOT NULL REFERENCES assets(id) ON DELETE RESTRICT,
  child_asset_id INTEGER NOT NULL REFERENCES assets(id) ON DELETE RESTRICT UNIQUE,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  created_by_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  CHECK (parent_asset_id <> child_asset_id),
  PRIMARY KEY (parent_asset_id, child_asset_id)
);
CREATE TABLE asset_movements (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  asset_id INTEGER NOT NULL REFERENCES assets(id) ON DELETE RESTRICT,
  movement_type TEXT NOT NULL CHECK (movement_type IN ('permanent_move', 'checkout', 'return', 'maintenance_out', 'maintenance_return', 'lost', 'found', 'disposed', 'correction')),
  from_location_id INTEGER REFERENCES locations(id) ON DELETE RESTRICT,
  to_location_id INTEGER REFERENCES locations(id) ON DELETE RESTRICT,
  external_destination TEXT,
  reason TEXT NOT NULL DEFAULT '',
  actor_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE TABLE label_print_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  asset_id INTEGER NOT NULL REFERENCES assets(id) ON DELETE RESTRICT,
  printed_by_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE projects (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  project_code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  shooting_location TEXT NOT NULL DEFAULT '',
  starts_at TEXT NOT NULL,
  ends_at TEXT NOT NULL,
  owner_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  notes TEXT NOT NULL DEFAULT '',
  version INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  CHECK (starts_at < ends_at)
);
CREATE TABLE reservations (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  project_id INTEGER NOT NULL REFERENCES projects(id) ON DELETE RESTRICT,
  requester_user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  destination TEXT NOT NULL,
  starts_at TEXT NOT NULL,
  ends_at TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'reserved', 'checked_out', 'returned', 'cancelled', 'overdue')),
  notes TEXT NOT NULL DEFAULT '',
  version INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  CHECK (starts_at < ends_at)
);
CREATE TABLE reservation_assets (
  reservation_id INTEGER NOT NULL REFERENCES reservations(id) ON DELETE RESTRICT,
  asset_id INTEGER NOT NULL REFERENCES assets(id) ON DELETE RESTRICT,
  checked_out_at TEXT,
  returned_at TEXT,
  PRIMARY KEY (reservation_id, asset_id)
);
CREATE TABLE return_inspections (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  reservation_id INTEGER NOT NULL REFERENCES reservations(id) ON DELETE RESTRICT,
  asset_id INTEGER NOT NULL REFERENCES assets(id) ON DELETE RESTRICT,
  condition_status TEXT NOT NULL CHECK (condition_status IN ('good', 'damaged', 'missing')),
  operation_checked INTEGER NOT NULL CHECK (operation_checked IN (0, 1)),
  returned_location_id INTEGER REFERENCES locations(id) ON DELETE RESTRICT,
  notes TEXT NOT NULL DEFAULT '',
  inspector_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE stocktakes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  location_id INTEGER NOT NULL REFERENCES locations(id) ON DELETE RESTRICT,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'in_progress', 'resolving', 'completed', 'cancelled')),
  started_by_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  completed_by_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  baseline_at TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  completed_at TEXT
);
CREATE TABLE stocktake_expected_assets (
  stocktake_id INTEGER NOT NULL REFERENCES stocktakes(id) ON DELETE RESTRICT,
  asset_id INTEGER NOT NULL REFERENCES assets(id) ON DELETE RESTRICT,
  expected_location_id INTEGER NOT NULL REFERENCES locations(id) ON DELETE RESTRICT,
  PRIMARY KEY (stocktake_id, asset_id)
);
CREATE TABLE stocktake_scans (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  stocktake_id INTEGER NOT NULL REFERENCES stocktakes(id) ON DELETE RESTRICT,
  asset_id INTEGER REFERENCES assets(id) ON DELETE RESTRICT,
  scanned_code TEXT NOT NULL,
  result_type TEXT NOT NULL CHECK (result_type IN ('confirmed', 'unexpected_location', 'unregistered', 'duplicate')),
  scanned_by_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE TABLE discrepancies (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  stocktake_id INTEGER NOT NULL REFERENCES stocktakes(id) ON DELETE RESTRICT,
  asset_id INTEGER REFERENCES assets(id) ON DELETE RESTRICT,
  discrepancy_type TEXT NOT NULL CHECK (discrepancy_type IN ('missing', 'unexpected_location', 'unregistered')),
  resolution TEXT,
  resolved_by_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  resolved_at TEXT
);

CREATE TABLE departments (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL UNIQUE, archived_at TEXT);
CREATE TABLE budgets (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  fiscal_year INTEGER NOT NULL,
  department_id INTEGER REFERENCES departments(id) ON DELETE RESTRICT,
  project_id INTEGER REFERENCES projects(id) ON DELETE RESTRICT,
  name TEXT NOT NULL,
  amount INTEGER NOT NULL CHECK (amount >= 0),
  starts_on TEXT NOT NULL,
  ends_on TEXT NOT NULL,
  version INTEGER NOT NULL DEFAULT 1,
  CHECK (starts_on <= ends_on)
);
CREATE TABLE budget_ledger (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  budget_id INTEGER NOT NULL REFERENCES budgets(id) ON DELETE RESTRICT,
  entry_type TEXT NOT NULL CHECK (entry_type IN ('reserve', 'release', 'spend', 'adjustment')),
  amount INTEGER NOT NULL CHECK (amount > 0),
  reference_type TEXT NOT NULL,
  reference_id INTEGER NOT NULL,
  actor_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  reason TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE TABLE suppliers (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL UNIQUE, contact_name TEXT NOT NULL DEFAULT '', contact_details TEXT NOT NULL DEFAULT '', address TEXT NOT NULL DEFAULT '', is_active INTEGER NOT NULL DEFAULT 1, notes TEXT NOT NULL DEFAULT '', archived_at TEXT);
CREATE TABLE purchase_requests (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  requester_user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  budget_id INTEGER NOT NULL REFERENCES budgets(id) ON DELETE RESTRICT,
  purpose TEXT NOT NULL,
  supplier_id INTEGER REFERENCES suppliers(id) ON DELETE RESTRICT,
  estimated_amount INTEGER NOT NULL CHECK (estimated_amount >= 0),
  desired_date TEXT,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'submitted', 'approved', 'rejected', 'cancelled')),
  version INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE TABLE planned_assets (id INTEGER PRIMARY KEY AUTOINCREMENT, purchase_request_id INTEGER NOT NULL REFERENCES purchase_requests(id) ON DELETE RESTRICT, name TEXT NOT NULL, manufacturer TEXT NOT NULL, model_number TEXT NOT NULL, estimated_amount INTEGER NOT NULL CHECK (estimated_amount >= 0), receipt_status TEXT NOT NULL DEFAULT 'pending' CHECK (receipt_status IN ('pending', 'received', 'rejected')));
CREATE TABLE approvals (id INTEGER PRIMARY KEY AUTOINCREMENT, purchase_request_id INTEGER NOT NULL REFERENCES purchase_requests(id) ON DELETE RESTRICT, approver_user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE RESTRICT, decision TEXT NOT NULL CHECK (decision IN ('approved', 'rejected')), approved_amount INTEGER CHECK (approved_amount >= 0), reason TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')));
CREATE TABLE purchase_orders (id INTEGER PRIMARY KEY AUTOINCREMENT, purchase_request_id INTEGER NOT NULL REFERENCES purchase_requests(id) ON DELETE RESTRICT, supplier_id INTEGER NOT NULL REFERENCES suppliers(id) ON DELETE RESTRICT, status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'ordered', 'partially_received', 'received', 'cancelled')), ordered_at TEXT, expected_at TEXT, tax_amount INTEGER NOT NULL DEFAULT 0 CHECK (tax_amount >= 0), ordered_amount INTEGER NOT NULL CHECK (ordered_amount >= 0), notes TEXT NOT NULL DEFAULT '', version INTEGER NOT NULL DEFAULT 1);
CREATE TABLE receipts (id INTEGER PRIMARY KEY AUTOINCREMENT, purchase_order_id INTEGER NOT NULL REFERENCES purchase_orders(id) ON DELETE RESTRICT, planned_asset_id INTEGER NOT NULL REFERENCES planned_assets(id) ON DELETE RESTRICT, asset_id INTEGER REFERENCES assets(id) ON DELETE RESTRICT, serial_number TEXT, actual_amount INTEGER NOT NULL CHECK (actual_amount >= 0), inspection_result TEXT NOT NULL CHECK (inspection_result IN ('passed', 'failed')), received_by_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL, received_at TEXT NOT NULL, notes TEXT NOT NULL DEFAULT '');

CREATE TABLE maintenance_records (id INTEGER PRIMARY KEY AUTOINCREMENT, asset_id INTEGER NOT NULL REFERENCES assets(id) ON DELETE RESTRICT, status TEXT NOT NULL CHECK (status IN ('open', 'in_progress', 'completed', 'cancelled')), vendor_name TEXT NOT NULL DEFAULT '', symptom TEXT NOT NULL, resolution TEXT NOT NULL DEFAULT '', estimated_cost INTEGER CHECK (estimated_cost >= 0), actual_cost INTEGER CHECK (actual_cost >= 0), opened_at TEXT NOT NULL, completed_at TEXT, created_by_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL);
CREATE TABLE incidents (id INTEGER PRIMARY KEY AUTOINCREMENT, asset_id INTEGER NOT NULL REFERENCES assets(id) ON DELETE RESTRICT, incident_type TEXT NOT NULL CHECK (incident_type IN ('damaged', 'lost', 'stolen', 'found')), occurred_at TEXT NOT NULL, location_text TEXT NOT NULL DEFAULT '', description TEXT NOT NULL, reported_by_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL, resolved_at TEXT, resolution TEXT);
CREATE TABLE notifications (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE RESTRICT, notification_type TEXT NOT NULL, target_type TEXT NOT NULL, target_id INTEGER NOT NULL, notification_date TEXT NOT NULL, message TEXT NOT NULL, read_at TEXT, created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')), UNIQUE (user_id, notification_type, target_type, target_id, notification_date));
CREATE TABLE notification_settings (user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE RESTRICT, notification_type TEXT NOT NULL, days_before INTEGER NOT NULL DEFAULT 1 CHECK (days_before >= 0), is_enabled INTEGER NOT NULL DEFAULT 1 CHECK (is_enabled IN (0, 1)), PRIMARY KEY (user_id, notification_type));
CREATE TABLE idempotency_records (idempotency_key TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE RESTRICT, request_hash TEXT NOT NULL, response_status INTEGER NOT NULL, response_body TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')));

CREATE INDEX sessions_user_id_index ON sessions(user_id, expires_at);
CREATE INDEX assets_search_index ON assets(asset_code, name, manufacturer, model_number, status, location_id);
CREATE INDEX asset_movements_asset_index ON asset_movements(asset_id, created_at DESC);
CREATE INDEX reservation_assets_asset_index ON reservation_assets(asset_id);
CREATE INDEX audit_logs_created_index ON audit_logs(created_at DESC);
CREATE INDEX notifications_unread_index ON notifications(user_id, read_at, created_at DESC);

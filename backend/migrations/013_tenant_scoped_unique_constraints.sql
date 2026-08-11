-- 外部キー検査をマイグレーション完了時まで遅延し、親テーブルを同名で
-- 差し替える。ALTER TABLEで旧親を改名しないため、子の参照名は変化しない。
PRAGMA defer_foreign_keys = ON;

CREATE TABLE users_new (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  tenant_id INTEGER NOT NULL REFERENCES tenants(id) ON DELETE RESTRICT,
  user_id TEXT NOT NULL COLLATE NOCASE CHECK (length(user_id) BETWEEN 3 AND 50),
  display_name TEXT NOT NULL CHECK (length(display_name) BETWEEN 1 AND 50),
  password_hash TEXT NOT NULL,password_salt TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','suspended')),
  avatar_key TEXT NOT NULL DEFAULT 'cat',failed_login_count INTEGER NOT NULL DEFAULT 0 CHECK (failed_login_count>=0),
  locked_until TEXT,last_login_at TEXT,
  created_at TEXT NOT NULL DEFAULT(strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at TEXT NOT NULL DEFAULT(strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  archived_at TEXT,
  password_algorithm TEXT NOT NULL DEFAULT 'scrypt' CHECK(password_algorithm IN('scrypt','pbkdf2_sha256')),
  password_reset_required INTEGER NOT NULL DEFAULT 0 CHECK(password_reset_required IN(0,1)),
  email TEXT COLLATE NOCASE,email_verified_at TEXT,invitation_sent_at TEXT,
  UNIQUE(tenant_id,user_id),UNIQUE(tenant_id,id),UNIQUE(email)
);
INSERT INTO users_new(id,tenant_id,user_id,display_name,password_hash,password_salt,status,avatar_key,failed_login_count,locked_until,last_login_at,created_at,updated_at,archived_at,password_algorithm,password_reset_required,email,email_verified_at,invitation_sent_at)
SELECT id,tenant_id,user_id,display_name,password_hash,password_salt,status,avatar_key,failed_login_count,locked_until,last_login_at,created_at,updated_at,archived_at,password_algorithm,password_reset_required,email,email_verified_at,invitation_sent_at FROM users;
DROP TABLE users;
ALTER TABLE users_new RENAME TO users;
CREATE INDEX users_tenant_index ON users(tenant_id,status,archived_at);

CREATE TABLE categories_new (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  tenant_id INTEGER NOT NULL REFERENCES tenants(id) ON DELETE RESTRICT,
  name TEXT NOT NULL COLLATE NOCASE CHECK (length(name) BETWEEN 1 AND 50),
  display_order INTEGER NOT NULL DEFAULT 0,
  is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0,1)),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  archived_at TEXT,
  UNIQUE (tenant_id, name), UNIQUE (tenant_id, id)
);
INSERT INTO categories_new SELECT id,tenant_id,name,display_order,is_active,created_at,archived_at FROM categories;
DROP TABLE categories;
ALTER TABLE categories_new RENAME TO categories;

CREATE TABLE locations_new (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  tenant_id INTEGER NOT NULL REFERENCES tenants(id) ON DELETE RESTRICT,
  location_code TEXT NOT NULL,
  name TEXT NOT NULL CHECK (length(name) BETWEEN 1 AND 100),
  location_type TEXT NOT NULL CHECK (location_type IN ('site','building','floor','room','warehouse','shelf','external')),
  parent_id INTEGER,
  is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0,1)),
  version INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  archived_at TEXT,
  UNIQUE (tenant_id, location_code), UNIQUE (tenant_id, id),
  FOREIGN KEY (tenant_id,parent_id) REFERENCES locations_new(tenant_id,id) ON DELETE RESTRICT
);
INSERT INTO locations_new SELECT id,tenant_id,location_code,name,location_type,parent_id,is_active,version,created_at,updated_at,archived_at FROM locations;
DROP TABLE locations;
ALTER TABLE locations_new RENAME TO locations;

CREATE TABLE assets_new (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  tenant_id INTEGER NOT NULL REFERENCES tenants(id) ON DELETE RESTRICT,
  asset_code TEXT NOT NULL, name TEXT NOT NULL CHECK(length(name) BETWEEN 1 AND 100),
  short_name TEXT NOT NULL DEFAULT '' CHECK(length(short_name)<=40), manufacturer TEXT NOT NULL,
  model_number TEXT NOT NULL, serial_number TEXT, category_id INTEGER,
  category_source TEXT NOT NULL DEFAULT 'unclassified' CHECK(category_source IN ('rule','manual','unclassified')),
  status TEXT NOT NULL DEFAULT 'available' CHECK(status IN ('available','checked_out','maintenance','damaged','lost','retired','disposed')),
  location_id INTEGER, acquired_on TEXT, purchase_amount INTEGER CHECK(purchase_amount IS NULL OR purchase_amount>=0),
  warranty_expires_on TEXT, insurance_expires_on TEXT, inspection_interval_days INTEGER, next_inspection_on TEXT,
  notes TEXT NOT NULL DEFAULT '' CHECK(length(notes)<=2000), version INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT(strftime('%Y-%m-%dT%H:%M:%fZ','now')), updated_at TEXT NOT NULL DEFAULT(strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  archived_at TEXT, acquisition_token TEXT, qr_token TEXT,
  UNIQUE(tenant_id,asset_code), UNIQUE(tenant_id,serial_number), UNIQUE(tenant_id,acquisition_token), UNIQUE(tenant_id,qr_token), UNIQUE(tenant_id,id),
  FOREIGN KEY(tenant_id,category_id) REFERENCES categories(tenant_id,id) ON DELETE RESTRICT,
  FOREIGN KEY(tenant_id,location_id) REFERENCES locations(tenant_id,id) ON DELETE RESTRICT
);
INSERT INTO assets_new SELECT id,tenant_id,asset_code,name,short_name,manufacturer,model_number,serial_number,category_id,category_source,status,location_id,acquired_on,purchase_amount,warranty_expires_on,insurance_expires_on,inspection_interval_days,next_inspection_on,notes,version,created_at,updated_at,archived_at,acquisition_token,qr_token FROM assets;
DROP TABLE assets;
ALTER TABLE assets_new RENAME TO assets;

CREATE TABLE projects_new (id INTEGER PRIMARY KEY AUTOINCREMENT,tenant_id INTEGER NOT NULL REFERENCES tenants(id) ON DELETE RESTRICT,project_code TEXT NOT NULL,name TEXT NOT NULL,shooting_location TEXT NOT NULL DEFAULT '',starts_at TEXT NOT NULL,ends_at TEXT NOT NULL,owner_user_id INTEGER,notes TEXT NOT NULL DEFAULT '',version INTEGER NOT NULL DEFAULT 1,created_at TEXT NOT NULL DEFAULT(strftime('%Y-%m-%dT%H:%M:%fZ','now')),CHECK(starts_at<ends_at),UNIQUE(tenant_id,project_code),UNIQUE(tenant_id,id),FOREIGN KEY(tenant_id,owner_user_id) REFERENCES users(tenant_id,id) ON DELETE RESTRICT);
INSERT INTO projects_new SELECT id,tenant_id,project_code,name,shooting_location,starts_at,ends_at,owner_user_id,notes,version,created_at FROM projects;
DROP TABLE projects;
ALTER TABLE projects_new RENAME TO projects;

CREATE TABLE departments_new (id INTEGER PRIMARY KEY AUTOINCREMENT,tenant_id INTEGER NOT NULL REFERENCES tenants(id) ON DELETE RESTRICT,name TEXT NOT NULL,archived_at TEXT,department_code TEXT,unit_type TEXT NOT NULL DEFAULT 'department' CHECK(unit_type IN ('division','department','team')),parent_id INTEGER,version INTEGER NOT NULL DEFAULT 1,UNIQUE(tenant_id,name),UNIQUE(tenant_id,department_code),UNIQUE(tenant_id,id),FOREIGN KEY(tenant_id,parent_id) REFERENCES departments_new(tenant_id,id) ON DELETE RESTRICT);
INSERT INTO departments_new SELECT id,tenant_id,name,archived_at,department_code,unit_type,parent_id,version FROM departments;
DROP TABLE departments;
ALTER TABLE departments_new RENAME TO departments;

CREATE TABLE suppliers_new (id INTEGER PRIMARY KEY AUTOINCREMENT,tenant_id INTEGER NOT NULL REFERENCES tenants(id) ON DELETE RESTRICT,name TEXT NOT NULL,contact_name TEXT NOT NULL DEFAULT '',contact_details TEXT NOT NULL DEFAULT '',address TEXT NOT NULL DEFAULT '',is_active INTEGER NOT NULL DEFAULT 1,notes TEXT NOT NULL DEFAULT '',archived_at TEXT,UNIQUE(tenant_id,name));
INSERT INTO suppliers_new SELECT id,tenant_id,name,contact_name,contact_details,address,is_active,notes,archived_at FROM suppliers;
DROP TABLE suppliers;
ALTER TABLE suppliers_new RENAME TO suppliers;

CREATE INDEX assets_tenant_index ON assets(tenant_id,archived_at,status,asset_code);
CREATE INDEX locations_tenant_index ON locations(tenant_id,archived_at,location_code);
CREATE INDEX projects_tenant_index ON projects(tenant_id,starts_at,project_code);
PRAGMA defer_foreign_keys = OFF;

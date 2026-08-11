PRAGMA defer_foreign_keys=TRUE;
CREATE TABLE IF NOT EXISTS "d1_migrations"(
		id         INTEGER PRIMARY KEY AUTOINCREMENT,
		name       TEXT UNIQUE,
		applied_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP NOT NULL
);
INSERT INTO "d1_migrations" ("id","name","applied_at") VALUES(1,'001_initial.sql','2026-08-11 14:36:32');
INSERT INTO "d1_migrations" ("id","name","applied_at") VALUES(2,'002_checkout_inspections.sql','2026-08-11 14:36:33');
INSERT INTO "d1_migrations" ("id","name","applied_at") VALUES(3,'003_saved_searches.sql','2026-08-11 14:36:33');
INSERT INTO "d1_migrations" ("id","name","applied_at") VALUES(4,'004_organization_and_access_requests.sql','2026-08-11 14:36:33');
INSERT INTO "d1_migrations" ("id","name","applied_at") VALUES(5,'005_user_permission_grants.sql','2026-08-11 14:36:33');
INSERT INTO "d1_migrations" ("id","name","applied_at") VALUES(6,'006_budget_comparison_parameters.sql','2026-08-11 14:36:33');
INSERT INTO "d1_migrations" ("id","name","applied_at") VALUES(7,'007_single_role_per_user.sql','2026-08-11 14:36:33');
INSERT INTO "d1_migrations" ("id","name","applied_at") VALUES(8,'008_password_reset_migration.sql','2026-08-11 14:36:33');
INSERT INTO "d1_migrations" ("id","name","applied_at") VALUES(9,'009_reservation_request_token.sql','2026-08-11 14:36:34');
INSERT INTO "d1_migrations" ("id","name","applied_at") VALUES(10,'010_stocktake_request_token.sql','2026-08-11 14:36:34');
INSERT INTO "d1_migrations" ("id","name","applied_at") VALUES(11,'011_d1_operation_tokens.sql','2026-08-11 14:36:34');
INSERT INTO "d1_migrations" ("id","name","applied_at") VALUES(12,'012_saas_tenant_foundation.sql','2026-08-11 19:23:54');
INSERT INTO "d1_migrations" ("id","name","applied_at") VALUES(13,'013_tenant_scoped_unique_constraints.sql','2026-08-11 19:23:54');
INSERT INTO "d1_migrations" ("id","name","applied_at") VALUES(14,'014_tenant_boundary_parent_keys.sql','2026-08-11 19:23:54');
INSERT INTO "d1_migrations" ("id","name","applied_at") VALUES(15,'015_tenant_boundary_asset_workflows.sql','2026-08-11 19:23:54');
INSERT INTO "d1_migrations" ("id","name","applied_at") VALUES(16,'016_tenant_boundary_procurement.sql','2026-08-11 19:23:54');
INSERT INTO "d1_migrations" ("id","name","applied_at") VALUES(17,'017_tenant_boundary_supporting_data.sql','2026-08-11 19:23:54');
INSERT INTO "d1_migrations" ("id","name","applied_at") VALUES(18,'018_tenant_boundary_core_identity.sql','2026-08-11 19:23:55');
INSERT INTO "d1_migrations" ("id","name","applied_at") VALUES(19,'019_tenant_boundary_auxiliary_data.sql','2026-08-11 19:23:55');
CREATE TABLE schema_migrations (
  version INTEGER PRIMARY KEY,
  applied_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE TABLE roles (
  code TEXT PRIMARY KEY CHECK (code IN ('admin', 'asset_manager', 'purchaser_approver', 'user', 'auditor')),
  name TEXT NOT NULL UNIQUE
);
INSERT INTO "roles" ("code","name") VALUES('admin','管理者');
INSERT INTO "roles" ("code","name") VALUES('asset_manager','機材管理者');
INSERT INTO "roles" ("code","name") VALUES('purchaser_approver','購買・承認者');
INSERT INTO "roles" ("code","name") VALUES('user','一般利用者');
INSERT INTO "roles" ("code","name") VALUES('auditor','監査閲覧者');
CREATE TABLE login_attempts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_identifier TEXT NOT NULL,
  succeeded INTEGER NOT NULL CHECK (succeeded IN (0, 1)),
  occurred_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
, tenant_id INTEGER REFERENCES tenants(id) ON DELETE SET NULL);
INSERT INTO "login_attempts" ("id","user_identifier","succeeded","occurred_at","tenant_id") VALUES(1,'admin.cinegu',1,'2026-08-11T14:47:42.349Z',NULL);
INSERT INTO "login_attempts" ("id","user_identifier","succeeded","occurred_at","tenant_id") VALUES(2,'admin.cinegu',1,'2026-08-11T14:49:01.763Z',NULL);
INSERT INTO "login_attempts" ("id","user_identifier","succeeded","occurred_at","tenant_id") VALUES(3,'admin.cinegu',1,'2026-08-11T14:59:45.496Z',NULL);
INSERT INTO "login_attempts" ("id","user_identifier","succeeded","occurred_at","tenant_id") VALUES(4,'admin.cinegu',0,'2026-08-11T15:03:23.747Z',NULL);
INSERT INTO "login_attempts" ("id","user_identifier","succeeded","occurred_at","tenant_id") VALUES(5,'admin.cinegu',0,'2026-08-11T15:03:31.069Z',NULL);
INSERT INTO "login_attempts" ("id","user_identifier","succeeded","occurred_at","tenant_id") VALUES(6,'admin.cinegu',0,'2026-08-11T15:05:29.156Z',NULL);
INSERT INTO "login_attempts" ("id","user_identifier","succeeded","occurred_at","tenant_id") VALUES(7,'admin.cinegu',1,'2026-08-11T15:07:59.053Z',NULL);
INSERT INTO "login_attempts" ("id","user_identifier","succeeded","occurred_at","tenant_id") VALUES(8,'admin.cinegu',1,'2026-08-11T15:19:26.312Z',NULL);
INSERT INTO "login_attempts" ("id","user_identifier","succeeded","occurred_at","tenant_id") VALUES(9,'admin.cinegu',1,'2026-08-11T15:19:26.954Z',NULL);
INSERT INTO "login_attempts" ("id","user_identifier","succeeded","occurred_at","tenant_id") VALUES(10,'manager.cinegu',1,'2026-08-11T15:19:27.137Z',NULL);
INSERT INTO "login_attempts" ("id","user_identifier","succeeded","occurred_at","tenant_id") VALUES(11,'manager.cinegu',1,'2026-08-11T15:19:27.408Z',NULL);
INSERT INTO "login_attempts" ("id","user_identifier","succeeded","occurred_at","tenant_id") VALUES(12,'buyer.cinegu',1,'2026-08-11T15:19:27.598Z',NULL);
INSERT INTO "login_attempts" ("id","user_identifier","succeeded","occurred_at","tenant_id") VALUES(13,'buyer.cinegu',1,'2026-08-11T15:19:27.888Z',NULL);
INSERT INTO "login_attempts" ("id","user_identifier","succeeded","occurred_at","tenant_id") VALUES(14,'operator.cinegu',1,'2026-08-11T15:19:28.070Z',NULL);
INSERT INTO "login_attempts" ("id","user_identifier","succeeded","occurred_at","tenant_id") VALUES(15,'operator.cinegu',1,'2026-08-11T15:19:28.337Z',NULL);
INSERT INTO "login_attempts" ("id","user_identifier","succeeded","occurred_at","tenant_id") VALUES(16,'audit.cinegu',1,'2026-08-11T15:19:28.522Z',NULL);
INSERT INTO "login_attempts" ("id","user_identifier","succeeded","occurred_at","tenant_id") VALUES(17,'audit.cinegu',1,'2026-08-11T15:19:28.823Z',NULL);
INSERT INTO "login_attempts" ("id","user_identifier","succeeded","occurred_at","tenant_id") VALUES(18,'user.kyomaxcoffee115',1,'2026-08-11T15:19:29.005Z',NULL);
INSERT INTO "login_attempts" ("id","user_identifier","succeeded","occurred_at","tenant_id") VALUES(19,'user.kyomaxcoffee115',1,'2026-08-11T15:19:29.287Z',NULL);
INSERT INTO "login_attempts" ("id","user_identifier","succeeded","occurred_at","tenant_id") VALUES(20,'lighting.cinegu',1,'2026-08-11T15:19:29.464Z',NULL);
INSERT INTO "login_attempts" ("id","user_identifier","succeeded","occurred_at","tenant_id") VALUES(21,'lighting.cinegu',1,'2026-08-11T15:19:29.746Z',NULL);
INSERT INTO "login_attempts" ("id","user_identifier","succeeded","occurred_at","tenant_id") VALUES(22,'sound.cinegu',1,'2026-08-11T15:19:29.928Z',NULL);
INSERT INTO "login_attempts" ("id","user_identifier","succeeded","occurred_at","tenant_id") VALUES(23,'sound.cinegu',1,'2026-08-11T15:19:30.197Z',NULL);
INSERT INTO "login_attempts" ("id","user_identifier","succeeded","occurred_at","tenant_id") VALUES(24,'producer.cinegu',1,'2026-08-11T15:19:30.494Z',NULL);
INSERT INTO "login_attempts" ("id","user_identifier","succeeded","occurred_at","tenant_id") VALUES(25,'producer.cinegu',1,'2026-08-11T15:19:30.796Z',NULL);
INSERT INTO "login_attempts" ("id","user_identifier","succeeded","occurred_at","tenant_id") VALUES(26,'osaka.camera',1,'2026-08-11T15:19:31.108Z',NULL);
INSERT INTO "login_attempts" ("id","user_identifier","succeeded","occurred_at","tenant_id") VALUES(27,'osaka.camera',1,'2026-08-11T15:19:31.417Z',NULL);
INSERT INTO "login_attempts" ("id","user_identifier","succeeded","occurred_at","tenant_id") VALUES(28,'rental.cinegu',1,'2026-08-11T15:19:31.617Z',NULL);
INSERT INTO "login_attempts" ("id","user_identifier","succeeded","occurred_at","tenant_id") VALUES(29,'rental.cinegu',1,'2026-08-11T15:19:31.929Z',NULL);
INSERT INTO "login_attempts" ("id","user_identifier","succeeded","occurred_at","tenant_id") VALUES(30,'admin.cinegu',1,'2026-08-11T15:45:43.845Z',NULL);
INSERT INTO "login_attempts" ("id","user_identifier","succeeded","occurred_at","tenant_id") VALUES(31,'audit.cinegu',0,'2026-08-11T15:47:24.457Z',NULL);
INSERT INTO "login_attempts" ("id","user_identifier","succeeded","occurred_at","tenant_id") VALUES(32,'audit.cinegu',1,'2026-08-11T15:47:29.557Z',NULL);
INSERT INTO "login_attempts" ("id","user_identifier","succeeded","occurred_at","tenant_id") VALUES(33,'admin.cinegu',1,'2026-08-11T15:58:16.427Z',NULL);
INSERT INTO "login_attempts" ("id","user_identifier","succeeded","occurred_at","tenant_id") VALUES(34,'admin.cinegu',1,'2026-08-11T16:05:04.446Z',NULL);
INSERT INTO "login_attempts" ("id","user_identifier","succeeded","occurred_at","tenant_id") VALUES(35,'admin.cinegu',1,'2026-08-11T16:07:21.314Z',NULL);
INSERT INTO "login_attempts" ("id","user_identifier","succeeded","occurred_at","tenant_id") VALUES(36,'admin.cinegu',1,'2026-08-11T16:09:16.585Z',NULL);
INSERT INTO "login_attempts" ("id","user_identifier","succeeded","occurred_at","tenant_id") VALUES(37,'admin.cinegu',1,'2026-08-11T16:09:35.335Z',NULL);
INSERT INTO "login_attempts" ("id","user_identifier","succeeded","occurred_at","tenant_id") VALUES(38,'admin.cinegu',1,'2026-08-11T16:10:16.289Z',NULL);
INSERT INTO "login_attempts" ("id","user_identifier","succeeded","occurred_at","tenant_id") VALUES(39,'manager.cinegu',1,'2026-08-11T16:10:18.536Z',NULL);
INSERT INTO "login_attempts" ("id","user_identifier","succeeded","occurred_at","tenant_id") VALUES(40,'buyer.cinegu',1,'2026-08-11T16:10:19.005Z',NULL);
INSERT INTO "login_attempts" ("id","user_identifier","succeeded","occurred_at","tenant_id") VALUES(41,'audit.cinegu',1,'2026-08-11T16:10:19.457Z',NULL);
INSERT INTO "login_attempts" ("id","user_identifier","succeeded","occurred_at","tenant_id") VALUES(42,'admin.cinegu',0,'2026-08-11T19:26:07.507Z',NULL);
INSERT INTO "login_attempts" ("id","user_identifier","succeeded","occurred_at","tenant_id") VALUES(43,'nakamurakeigotoyo@gmail.com',1,'2026-08-11T19:26:09.793Z',1);
CREATE TABLE permissions (
  code TEXT PRIMARY KEY,
  name TEXT NOT NULL UNIQUE
);
INSERT INTO "permissions" ("code","name") VALUES('assets.view','機材閲覧');
INSERT INTO "permissions" ("code","name") VALUES('assets.manage','機材設定');
INSERT INTO "permissions" ("code","name") VALUES('reservations.view','予約閲覧');
INSERT INTO "permissions" ("code","name") VALUES('reservations.manage','予約設定');
INSERT INTO "permissions" ("code","name") VALUES('stocktakes.view','棚卸閲覧');
INSERT INTO "permissions" ("code","name") VALUES('stocktakes.manage','棚卸実施');
INSERT INTO "permissions" ("code","name") VALUES('procurement.view','購買閲覧');
INSERT INTO "permissions" ("code","name") VALUES('procurement.manage','購買設定');
INSERT INTO "permissions" ("code","name") VALUES('procurement.approve','購買承認');
INSERT INTO "permissions" ("code","name") VALUES('budgets.view','予算閲覧');
INSERT INTO "permissions" ("code","name") VALUES('budgets.manage','予算設定');
INSERT INTO "permissions" ("code","name") VALUES('maintenance.view','保守閲覧');
INSERT INTO "permissions" ("code","name") VALUES('maintenance.manage','保守設定');
INSERT INTO "permissions" ("code","name") VALUES('reports.view','レポート閲覧');
INSERT INTO "permissions" ("code","name") VALUES('organization.manage','組織設定');
INSERT INTO "permissions" ("code","name") VALUES('users.manage','ユーザー設定');
CREATE TABLE role_permissions (
  role_code TEXT NOT NULL REFERENCES roles(code) ON DELETE RESTRICT,
  permission_code TEXT NOT NULL REFERENCES permissions(code) ON DELETE RESTRICT,
  PRIMARY KEY (role_code, permission_code)
);
INSERT INTO "role_permissions" ("role_code","permission_code") VALUES('admin','assets.manage');
INSERT INTO "role_permissions" ("role_code","permission_code") VALUES('admin','assets.view');
INSERT INTO "role_permissions" ("role_code","permission_code") VALUES('admin','budgets.manage');
INSERT INTO "role_permissions" ("role_code","permission_code") VALUES('admin','budgets.view');
INSERT INTO "role_permissions" ("role_code","permission_code") VALUES('admin','maintenance.manage');
INSERT INTO "role_permissions" ("role_code","permission_code") VALUES('admin','maintenance.view');
INSERT INTO "role_permissions" ("role_code","permission_code") VALUES('admin','organization.manage');
INSERT INTO "role_permissions" ("role_code","permission_code") VALUES('admin','procurement.approve');
INSERT INTO "role_permissions" ("role_code","permission_code") VALUES('admin','procurement.manage');
INSERT INTO "role_permissions" ("role_code","permission_code") VALUES('admin','procurement.view');
INSERT INTO "role_permissions" ("role_code","permission_code") VALUES('admin','reports.view');
INSERT INTO "role_permissions" ("role_code","permission_code") VALUES('admin','reservations.manage');
INSERT INTO "role_permissions" ("role_code","permission_code") VALUES('admin','reservations.view');
INSERT INTO "role_permissions" ("role_code","permission_code") VALUES('admin','stocktakes.manage');
INSERT INTO "role_permissions" ("role_code","permission_code") VALUES('admin','stocktakes.view');
INSERT INTO "role_permissions" ("role_code","permission_code") VALUES('admin','users.manage');
INSERT INTO "role_permissions" ("role_code","permission_code") VALUES('asset_manager','assets.view');
INSERT INTO "role_permissions" ("role_code","permission_code") VALUES('asset_manager','assets.manage');
INSERT INTO "role_permissions" ("role_code","permission_code") VALUES('asset_manager','reservations.view');
INSERT INTO "role_permissions" ("role_code","permission_code") VALUES('asset_manager','reservations.manage');
INSERT INTO "role_permissions" ("role_code","permission_code") VALUES('asset_manager','stocktakes.view');
INSERT INTO "role_permissions" ("role_code","permission_code") VALUES('asset_manager','stocktakes.manage');
INSERT INTO "role_permissions" ("role_code","permission_code") VALUES('asset_manager','maintenance.view');
INSERT INTO "role_permissions" ("role_code","permission_code") VALUES('asset_manager','maintenance.manage');
INSERT INTO "role_permissions" ("role_code","permission_code") VALUES('asset_manager','reports.view');
INSERT INTO "role_permissions" ("role_code","permission_code") VALUES('purchaser_approver','procurement.view');
INSERT INTO "role_permissions" ("role_code","permission_code") VALUES('purchaser_approver','procurement.manage');
INSERT INTO "role_permissions" ("role_code","permission_code") VALUES('purchaser_approver','procurement.approve');
INSERT INTO "role_permissions" ("role_code","permission_code") VALUES('purchaser_approver','budgets.view');
INSERT INTO "role_permissions" ("role_code","permission_code") VALUES('purchaser_approver','budgets.manage');
INSERT INTO "role_permissions" ("role_code","permission_code") VALUES('purchaser_approver','reports.view');
INSERT INTO "role_permissions" ("role_code","permission_code") VALUES('user','assets.view');
INSERT INTO "role_permissions" ("role_code","permission_code") VALUES('user','reservations.view');
INSERT INTO "role_permissions" ("role_code","permission_code") VALUES('user','reservations.manage');
INSERT INTO "role_permissions" ("role_code","permission_code") VALUES('auditor','assets.view');
INSERT INTO "role_permissions" ("role_code","permission_code") VALUES('auditor','reservations.view');
INSERT INTO "role_permissions" ("role_code","permission_code") VALUES('auditor','stocktakes.view');
INSERT INTO "role_permissions" ("role_code","permission_code") VALUES('auditor','procurement.view');
INSERT INTO "role_permissions" ("role_code","permission_code") VALUES('auditor','budgets.view');
INSERT INTO "role_permissions" ("role_code","permission_code") VALUES('auditor','maintenance.view');
INSERT INTO "role_permissions" ("role_code","permission_code") VALUES('auditor','reports.view');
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
INSERT INTO "tenants" ("id","tenant_code","name","status","trial_expires_at","created_by_user_id","created_at","updated_at") VALUES(1,'cinegu','CINEGU','active',NULL,NULL,'2026-08-11T19:23:54.324Z','2026-08-11T19:23:54.324Z');
CREATE TABLE signup_rate_limits (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  rate_key TEXT NOT NULL,
  requested_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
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
INSERT INTO "platform_users" ("id","email","display_name","password_hash","password_salt","password_algorithm","status","created_at","updated_at") VALUES(1,'nakamurakeigotoyo@gmail.com','keigo','ec742b535d274df9fb67c92ec955e0c1e755034e1cac4872af17ecdc5f7f7c9b','485567277ecadd9b9d6dea5ca52c2948','pbkdf2_sha256','active','2026-08-11T19:25:23.267Z','2026-08-11T19:25:23.267Z');
CREATE TABLE platform_sessions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  token_hash TEXT NOT NULL UNIQUE,
  platform_user_id INTEGER NOT NULL REFERENCES platform_users(id) ON DELETE CASCADE,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  revoked_at TEXT
);
INSERT INTO "platform_sessions" ("id","token_hash","platform_user_id","expires_at","created_at","revoked_at") VALUES(1,'57cd0806c893a40b0a4728656bf5ac7accbf4247667537fa56a3307e6b58df45',1,'2026-08-12T07:26:09.304Z','2026-08-11T19:26:09.339Z',NULL);
CREATE TABLE IF NOT EXISTS "users" (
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
INSERT INTO "users" ("id","tenant_id","user_id","display_name","password_hash","password_salt","status","avatar_key","failed_login_count","locked_until","last_login_at","created_at","updated_at","archived_at","password_algorithm","password_reset_required","email","email_verified_at","invitation_sent_at") VALUES(1,1,'admin.cinegu','綾瀬 管理','441a4e01e75d21d1d6581512ed2b5cc2953da409df970581000f9a99219c88d0','64fa5872c12af3a0d03a3a286e453967','active','cat',0,NULL,'2026-08-11T19:26:09.787Z','2026-08-10T06:19:07.826Z','2026-08-11T19:26:09.787Z',NULL,'pbkdf2_sha256',0,'nakamurakeigotoyo@gmail.com','2026-08-11T19:24:29.151Z',NULL);
INSERT INTO "users" ("id","tenant_id","user_id","display_name","password_hash","password_salt","status","avatar_key","failed_login_count","locked_until","last_login_at","created_at","updated_at","archived_at","password_algorithm","password_reset_required","email","email_verified_at","invitation_sent_at") VALUES(2,1,'manager.cinegu','椎名 機材','919585cbcbffe3a8cea704b9db988af98c21136b7880c1619c5c360985f42c79','aa3740f9228d1dc69f6efad3d92e022c','suspended','chicken',0,NULL,'2026-08-11T16:10:18.547Z','2026-08-10T06:19:07.878Z','2026-08-11T19:24:29.151Z',NULL,'pbkdf2_sha256',0,NULL,NULL,NULL);
INSERT INTO "users" ("id","tenant_id","user_id","display_name","password_hash","password_salt","status","avatar_key","failed_login_count","locked_until","last_login_at","created_at","updated_at","archived_at","password_algorithm","password_reset_required","email","email_verified_at","invitation_sent_at") VALUES(3,1,'buyer.cinegu','水野 購買','7fad8130d835742e20955f1560ce2a25988b5fcadceac69f1566a5e2287094a3','38b72d690be18b4026ec41fa2450130e','suspended','fox',0,NULL,'2026-08-11T16:10:19.051Z','2026-08-10T06:19:07.926Z','2026-08-11T19:24:29.151Z',NULL,'pbkdf2_sha256',0,NULL,NULL,NULL);
INSERT INTO "users" ("id","tenant_id","user_id","display_name","password_hash","password_salt","status","avatar_key","failed_login_count","locked_until","last_login_at","created_at","updated_at","archived_at","password_algorithm","password_reset_required","email","email_verified_at","invitation_sent_at") VALUES(4,1,'operator.cinegu','東雲 撮影','984b32f203faa7059e6e7b92086050737df028336a6e2504f000e7bcf22d9174','d436547f34a0da5819296fb011e2aca9','suspended','penguin',0,NULL,'2026-08-11T15:19:28.381Z','2026-08-10T06:19:07.976Z','2026-08-11T19:24:29.151Z',NULL,'pbkdf2_sha256',0,NULL,NULL,NULL);
INSERT INTO "users" ("id","tenant_id","user_id","display_name","password_hash","password_salt","status","avatar_key","failed_login_count","locked_until","last_login_at","created_at","updated_at","archived_at","password_algorithm","password_reset_required","email","email_verified_at","invitation_sent_at") VALUES(5,1,'audit.cinegu','真壁 監査','3f9e13a88f330734e2bdc0d0ba0db0c903740d0dc9239bafe91212774e86e2ee','0e70b11ae5ba3f27ba2c95fbdbec15cd','suspended','bear',0,NULL,'2026-08-11T16:10:19.513Z','2026-08-10T06:19:08.020Z','2026-08-11T19:24:29.151Z',NULL,'pbkdf2_sha256',0,NULL,NULL,NULL);
INSERT INTO "users" ("id","tenant_id","user_id","display_name","password_hash","password_salt","status","avatar_key","failed_login_count","locked_until","last_login_at","created_at","updated_at","archived_at","password_algorithm","password_reset_required","email","email_verified_at","invitation_sent_at") VALUES(6,1,'user.kyomaxcoffee115','kyo','11b5cdb3f7334ad6f0266582cd2de2892ba911f233e90b29a0d6a454498a8f59','a230b87261449eb27d8649e0395ffd88','suspended','cat',0,NULL,'2026-08-11T15:19:29.339Z','2026-08-10T10:43:17.024Z','2026-08-11T19:24:29.151Z',NULL,'pbkdf2_sha256',0,NULL,NULL,NULL);
INSERT INTO "users" ("id","tenant_id","user_id","display_name","password_hash","password_salt","status","avatar_key","failed_login_count","locked_until","last_login_at","created_at","updated_at","archived_at","password_algorithm","password_reset_required","email","email_verified_at","invitation_sent_at") VALUES(7,1,'lighting.cinegu','白石 照明','707301d66c64d075d666f72310df141b09886590d3f110b915d9520a0fc922b5','5818ad1210ae58fb948c03f1d1a00380','suspended','cat',0,NULL,'2026-08-11T15:19:29.801Z','2026-08-10T16:28:33.449Z','2026-08-11T19:24:29.151Z',NULL,'pbkdf2_sha256',0,NULL,NULL,NULL);
INSERT INTO "users" ("id","tenant_id","user_id","display_name","password_hash","password_salt","status","avatar_key","failed_login_count","locked_until","last_login_at","created_at","updated_at","archived_at","password_algorithm","password_reset_required","email","email_verified_at","invitation_sent_at") VALUES(8,1,'sound.cinegu','音羽 録音','7b7e662d9924e0149fd572eecafeb53c3449ab93f191fd8a4f492af6834f43b3','6b420cb898aecaf5c8e02b4e25089fe3','suspended','cat',0,NULL,'2026-08-11T15:19:30.261Z','2026-08-10T16:28:33.449Z','2026-08-11T19:24:29.151Z',NULL,'pbkdf2_sha256',0,NULL,NULL,NULL);
INSERT INTO "users" ("id","tenant_id","user_id","display_name","password_hash","password_salt","status","avatar_key","failed_login_count","locked_until","last_login_at","created_at","updated_at","archived_at","password_algorithm","password_reset_required","email","email_verified_at","invitation_sent_at") VALUES(9,1,'producer.cinegu','高城 制作','47d0e699f010ea59415691a9f2b056dedb9a1ab7462c29f0fb0224c73d325573','c97d6c7f565b51e5d141417264d326a7','suspended','cat',0,NULL,'2026-08-11T15:19:30.851Z','2026-08-10T16:28:33.449Z','2026-08-11T19:24:29.151Z',NULL,'pbkdf2_sha256',0,NULL,NULL,NULL);
INSERT INTO "users" ("id","tenant_id","user_id","display_name","password_hash","password_salt","status","avatar_key","failed_login_count","locked_until","last_login_at","created_at","updated_at","archived_at","password_algorithm","password_reset_required","email","email_verified_at","invitation_sent_at") VALUES(10,1,'osaka.camera','難波 撮影','c25860de38c207f2f224071bbce3c8ccc442a6fc0cf0544f3f3c168631021b33','da99142b353f6ee76c3afbaf2f470ed0','suspended','cat',0,NULL,'2026-08-11T15:19:31.466Z','2026-08-10T16:28:33.450Z','2026-08-11T19:24:29.151Z',NULL,'pbkdf2_sha256',0,NULL,NULL,NULL);
INSERT INTO "users" ("id","tenant_id","user_id","display_name","password_hash","password_salt","status","avatar_key","failed_login_count","locked_until","last_login_at","created_at","updated_at","archived_at","password_algorithm","password_reset_required","email","email_verified_at","invitation_sent_at") VALUES(11,1,'rental.cinegu','有明 貸出','bd5ceaeddf0bc6619ed025c5ab2af8a6892ae02fb30586d91cd51899f3792982','ff2723680d5ee7b9b6e9f56a466a7a6b','suspended','cat',0,NULL,'2026-08-11T15:19:31.974Z','2026-08-10T16:28:33.450Z','2026-08-11T19:24:29.151Z',NULL,'pbkdf2_sha256',0,NULL,NULL,NULL);
CREATE TABLE IF NOT EXISTS "categories" (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  tenant_id INTEGER NOT NULL REFERENCES tenants(id) ON DELETE RESTRICT,
  name TEXT NOT NULL COLLATE NOCASE CHECK (length(name) BETWEEN 1 AND 50),
  display_order INTEGER NOT NULL DEFAULT 0,
  is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0,1)),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  archived_at TEXT,
  UNIQUE (tenant_id, name), UNIQUE (tenant_id, id)
);
INSERT INTO "categories" ("id","tenant_id","name","display_order","is_active","created_at","archived_at") VALUES(1,1,'カメラ',10,1,'2026-08-10T06:19:08.021Z',NULL);
INSERT INTO "categories" ("id","tenant_id","name","display_order","is_active","created_at","archived_at") VALUES(2,1,'レンズ',20,1,'2026-08-10T06:19:08.021Z',NULL);
INSERT INTO "categories" ("id","tenant_id","name","display_order","is_active","created_at","archived_at") VALUES(3,1,'アクセサリー',30,1,'2026-08-10T06:19:08.021Z',NULL);
INSERT INTO "categories" ("id","tenant_id","name","display_order","is_active","created_at","archived_at") VALUES(4,1,'照明',40,1,'2026-08-10T16:28:33.451Z',NULL);
INSERT INTO "categories" ("id","tenant_id","name","display_order","is_active","created_at","archived_at") VALUES(5,1,'音声',50,1,'2026-08-10T16:28:33.451Z',NULL);
INSERT INTO "categories" ("id","tenant_id","name","display_order","is_active","created_at","archived_at") VALUES(6,1,'特機・グリップ',60,1,'2026-08-10T16:28:33.451Z',NULL);
CREATE TABLE IF NOT EXISTS "locations" (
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
  FOREIGN KEY (tenant_id,parent_id) REFERENCES "locations"(tenant_id,id) ON DELETE RESTRICT
);
INSERT INTO "locations" ("id","tenant_id","location_code","name","location_type","parent_id","is_active","version","created_at","updated_at","archived_at") VALUES(1,1,'TOKYO','東京本社','site',NULL,1,1,'2026-08-10T06:19:08.020Z','2026-08-10T06:19:08.020Z',NULL);
INSERT INTO "locations" ("id","tenant_id","location_code","name","location_type","parent_id","is_active","version","created_at","updated_at","archived_at") VALUES(2,1,'TOKYO-WH','機材倉庫','warehouse',1,1,1,'2026-08-10T06:19:08.020Z','2026-08-10T06:19:08.020Z',NULL);
INSERT INTO "locations" ("id","tenant_id","location_code","name","location_type","parent_id","is_active","version","created_at","updated_at","archived_at") VALUES(3,1,'TOKYO-WH-A','Aラック','shelf',2,1,1,'2026-08-10T06:19:08.020Z','2026-08-10T06:19:08.020Z',NULL);
INSERT INTO "locations" ("id","tenant_id","location_code","name","location_type","parent_id","is_active","version","created_at","updated_at","archived_at") VALUES(4,1,'TOKYO-PREP','撮影準備室','room',1,1,1,'2026-08-10T06:19:08.021Z','2026-08-10T06:19:08.021Z',NULL);
INSERT INTO "locations" ("id","tenant_id","location_code","name","location_type","parent_id","is_active","version","created_at","updated_at","archived_at") VALUES(5,1,'OSAKA','大阪拠点','site',NULL,1,1,'2026-08-10T06:19:08.021Z','2026-08-10T06:19:08.021Z',NULL);
CREATE TABLE IF NOT EXISTS "assets" (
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
INSERT INTO "assets" ("id","tenant_id","asset_code","name","short_name","manufacturer","model_number","serial_number","category_id","category_source","status","location_id","acquired_on","purchase_amount","warranty_expires_on","insurance_expires_on","inspection_interval_days","next_inspection_on","notes","version","created_at","updated_at","archived_at","acquisition_token","qr_token") VALUES(1,1,'CG-000001','ALEXA Mini LF','ALEXA Mini LF','ARRI','ALEXA Mini LF',NULL,1,'rule','available',3,'2026-04-01',8500000,NULL,NULL,NULL,NULL,'',1,'2026-08-10T06:19:08.021Z','2026-08-10T06:19:08.021Z',NULL,NULL,'3fdb0b0d60ef70c19fec27994dcf5129');
INSERT INTO "assets" ("id","tenant_id","asset_code","name","short_name","manufacturer","model_number","serial_number","category_id","category_source","status","location_id","acquired_on","purchase_amount","warranty_expires_on","insurance_expires_on","inspection_interval_days","next_inspection_on","notes","version","created_at","updated_at","archived_at","acquisition_token","qr_token") VALUES(2,1,'CG-000002','Signature Prime 35mm','Signature Prime 35mm','ARRI','LPL 35/T1.8',NULL,2,'rule','available',3,'2026-04-01',2100000,NULL,NULL,NULL,NULL,'',1,'2026-08-10T06:19:08.021Z','2026-08-10T06:19:08.021Z',NULL,NULL,'01063eb80138e7cced62fffd10a6ae17');
INSERT INTO "assets" ("id","tenant_id","asset_code","name","short_name","manufacturer","model_number","serial_number","category_id","category_source","status","location_id","acquired_on","purchase_amount","warranty_expires_on","insurance_expires_on","inspection_interval_days","next_inspection_on","notes","version","created_at","updated_at","archived_at","acquisition_token","qr_token") VALUES(3,1,'CG-000003','Vマウントバッテリー 290Wh','Vマウントバッテリー 290Wh','Bebob','V290micro',NULL,3,'rule','available',3,'2026-04-01',98000,NULL,NULL,NULL,NULL,'',1,'2026-08-10T06:19:08.021Z','2026-08-10T06:19:08.021Z',NULL,NULL,'1bd376d9849a452f104a2b84fe675f56');
INSERT INTO "assets" ("id","tenant_id","asset_code","name","short_name","manufacturer","model_number","serial_number","category_id","category_source","status","location_id","acquired_on","purchase_amount","warranty_expires_on","insurance_expires_on","inspection_interval_days","next_inspection_on","notes","version","created_at","updated_at","archived_at","acquisition_token","qr_token") VALUES(4,1,'CG-000004','SmallHD Cine 7','SmallHD Cine 7','SmallHD','Cine 7',NULL,3,'rule','available',4,'2026-04-01',210000,NULL,NULL,NULL,NULL,'',1,'2026-08-10T06:19:08.021Z','2026-08-10T06:19:08.021Z',NULL,NULL,'077b6d956fa94829352c5bb4ad75ad38');
INSERT INTO "assets" ("id","tenant_id","asset_code","name","short_name","manufacturer","model_number","serial_number","category_id","category_source","status","location_id","acquired_on","purchase_amount","warranty_expires_on","insurance_expires_on","inspection_interval_days","next_inspection_on","notes","version","created_at","updated_at","archived_at","acquisition_token","qr_token") VALUES(5,1,'CG-000005','Signature Prime 50mm','Signature Prime 50mm','ARRI','LPL 50/T1.8',NULL,2,'rule','maintenance',5,'2026-04-01',2100000,NULL,NULL,NULL,NULL,'',1,'2026-08-10T06:19:08.022Z','2026-08-10T06:19:08.022Z',NULL,NULL,'24a1620670a850031589720e0b46b43d');
INSERT INTO "assets" ("id","tenant_id","asset_code","name","short_name","manufacturer","model_number","serial_number","category_id","category_source","status","location_id","acquired_on","purchase_amount","warranty_expires_on","insurance_expires_on","inspection_interval_days","next_inspection_on","notes","version","created_at","updated_at","archived_at","acquisition_token","qr_token") VALUES(6,1,'CG-000006','s5','keigocam','panasonic','lumix-s5','00005',NULL,'unclassified','available',4,NULL,NULL,NULL,NULL,NULL,NULL,'',1,'2026-08-10T10:48:06.586Z','2026-08-10T10:48:06.586Z',NULL,NULL,'0ef09d189b53b4fd7ba501b54ee7b390');
INSERT INTO "assets" ("id","tenant_id","asset_code","name","short_name","manufacturer","model_number","serial_number","category_id","category_source","status","location_id","acquired_on","purchase_amount","warranty_expires_on","insurance_expires_on","inspection_interval_days","next_inspection_on","notes","version","created_at","updated_at","archived_at","acquisition_token","qr_token") VALUES(7,1,'CG-000007','Cinema Line FX6','Cinema Line FX6','Sony','ILME-FX6V',NULL,1,'manual','available',4,'2026-04-01',880000,NULL,NULL,NULL,NULL,'',1,'2026-08-10T16:28:33.452Z','2026-08-10T16:28:33.452Z',NULL,NULL,'d7ed0daa66a58eb752f0867c7b19a74c');
INSERT INTO "assets" ("id","tenant_id","asset_code","name","short_name","manufacturer","model_number","serial_number","category_id","category_source","status","location_id","acquired_on","purchase_amount","warranty_expires_on","insurance_expires_on","inspection_interval_days","next_inspection_on","notes","version","created_at","updated_at","archived_at","acquisition_token","qr_token") VALUES(8,1,'CG-000008','FX6 ビューファインダー','FX6 ビューファインダー','Sony','FX6-VF',NULL,3,'manual','available',4,'2026-04-01',65000,NULL,NULL,NULL,NULL,'',1,'2026-08-10T16:28:33.452Z','2026-08-10T16:28:33.452Z',NULL,NULL,'0be67f7e328b597facd6adcb7279bf50');
INSERT INTO "assets" ("id","tenant_id","asset_code","name","short_name","manufacturer","model_number","serial_number","category_id","category_source","status","location_id","acquired_on","purchase_amount","warranty_expires_on","insurance_expires_on","inspection_interval_days","next_inspection_on","notes","version","created_at","updated_at","archived_at","acquisition_token","qr_token") VALUES(9,1,'CG-000009','SkyPanel X21','SkyPanel X21','ARRI','L0.0049706',NULL,4,'manual','available',3,'2026-04-01',1280000,NULL,NULL,NULL,NULL,'',1,'2026-08-10T16:28:33.452Z','2026-08-10T16:28:33.452Z',NULL,NULL,'26e1f2a3c78137aad5fb0c18d4420d1c');
INSERT INTO "assets" ("id","tenant_id","asset_code","name","short_name","manufacturer","model_number","serial_number","category_id","category_source","status","location_id","acquired_on","purchase_amount","warranty_expires_on","insurance_expires_on","inspection_interval_days","next_inspection_on","notes","version","created_at","updated_at","archived_at","acquisition_token","qr_token") VALUES(10,1,'CG-000010','SkyPanel X21 電源ユニット','SkyPanel X21 電源ユニット','ARRI','PSU-X21',NULL,3,'manual','available',3,'2026-04-01',180000,NULL,NULL,NULL,NULL,'',1,'2026-08-10T16:28:33.452Z','2026-08-10T16:28:33.452Z',NULL,NULL,'a97ca159df53ae93b020ff18a854f0c8');
INSERT INTO "assets" ("id","tenant_id","asset_code","name","short_name","manufacturer","model_number","serial_number","category_id","category_source","status","location_id","acquired_on","purchase_amount","warranty_expires_on","insurance_expires_on","inspection_interval_days","next_inspection_on","notes","version","created_at","updated_at","archived_at","acquisition_token","qr_token") VALUES(11,1,'CG-000011','833 Portable Compact Mixer-Recorder','833 Portable Compact','Sound Devices','833',NULL,5,'manual','available',3,'2026-04-01',980000,NULL,NULL,NULL,NULL,'',1,'2026-08-10T16:28:33.452Z','2026-08-10T16:28:33.452Z',NULL,NULL,'60d508cf73311131cb9f998d09577fd0');
INSERT INTO "assets" ("id","tenant_id","asset_code","name","short_name","manufacturer","model_number","serial_number","category_id","category_source","status","location_id","acquired_on","purchase_amount","warranty_expires_on","insurance_expires_on","inspection_interval_days","next_inspection_on","notes","version","created_at","updated_at","archived_at","acquisition_token","qr_token") VALUES(12,1,'CG-000012','MKH 8060','MKH 8060','Sennheiser','MKH8060',NULL,5,'manual','available',3,'2026-04-01',210000,NULL,NULL,NULL,NULL,'',1,'2026-08-10T16:28:33.453Z','2026-08-10T16:28:33.453Z',NULL,NULL,'996e9fc37b8565b6176362502860798e');
INSERT INTO "assets" ("id","tenant_id","asset_code","name","short_name","manufacturer","model_number","serial_number","category_id","category_source","status","location_id","acquired_on","purchase_amount","warranty_expires_on","insurance_expires_on","inspection_interval_days","next_inspection_on","notes","version","created_at","updated_at","archived_at","acquisition_token","qr_token") VALUES(13,1,'CG-000013','ワイヤレスマイク Aセット','ワイヤレスマイク Aセット','Wisycom','MCR54',NULL,5,'manual','available',3,'2026-04-01',640000,NULL,NULL,NULL,NULL,'',1,'2026-08-10T16:28:33.453Z','2026-08-10T16:28:33.453Z',NULL,NULL,'7307152e08e079f0527ab619d7769769');
INSERT INTO "assets" ("id","tenant_id","asset_code","name","short_name","manufacturer","model_number","serial_number","category_id","category_source","status","location_id","acquired_on","purchase_amount","warranty_expires_on","insurance_expires_on","inspection_interval_days","next_inspection_on","notes","version","created_at","updated_at","archived_at","acquisition_token","qr_token") VALUES(14,1,'CG-000014','Video 20 S2 三脚','Video 20 S2 三脚','Sachtler','Video20S2',NULL,6,'manual','available',5,'2026-04-01',1100000,NULL,NULL,NULL,NULL,'',1,'2026-08-10T16:28:33.453Z','2026-08-10T16:28:33.453Z',NULL,NULL,'eaba19c113e99d885896e6442d3cfc51');
INSERT INTO "assets" ("id","tenant_id","asset_code","name","short_name","manufacturer","model_number","serial_number","category_id","category_source","status","location_id","acquired_on","purchase_amount","warranty_expires_on","insurance_expires_on","inspection_interval_days","next_inspection_on","notes","version","created_at","updated_at","archived_at","acquisition_token","qr_token") VALUES(15,1,'CG-000015','DJI Ronin 2','DJI Ronin 2','DJI','RONIN2',NULL,6,'manual','available',3,'2026-04-01',920000,NULL,NULL,NULL,NULL,'',1,'2026-08-10T16:28:33.453Z','2026-08-10T16:28:33.453Z',NULL,NULL,'a6f5663bd94058258705b9220efc1d6e');
INSERT INTO "assets" ("id","tenant_id","asset_code","name","short_name","manufacturer","model_number","serial_number","category_id","category_source","status","location_id","acquired_on","purchase_amount","warranty_expires_on","insurance_expires_on","inspection_interval_days","next_inspection_on","notes","version","created_at","updated_at","archived_at","acquisition_token","qr_token") VALUES(16,1,'CG-000016','Ronin 2 Ready Rig','Ronin 2 Ready Rig','DJI','R2-RING',NULL,3,'manual','available',3,'2026-04-01',120000,NULL,NULL,NULL,NULL,'',1,'2026-08-10T16:28:33.453Z','2026-08-10T16:28:33.453Z',NULL,NULL,'b2c2508eff39d5ba2079326b7b7c9a8d');
INSERT INTO "assets" ("id","tenant_id","asset_code","name","short_name","manufacturer","model_number","serial_number","category_id","category_source","status","location_id","acquired_on","purchase_amount","warranty_expires_on","insurance_expires_on","inspection_interval_days","next_inspection_on","notes","version","created_at","updated_at","archived_at","acquisition_token","qr_token") VALUES(17,1,'CG-000017','CFexpress Type B 1TB','CFexpress Type B 1TB','Angelbird','AVP1T0CFXBSE',NULL,3,'manual','available',3,'2026-04-01',98000,NULL,NULL,NULL,NULL,'',1,'2026-08-10T16:28:33.453Z','2026-08-10T16:28:33.453Z',NULL,NULL,'6d702e9250d1f8640ea6a6bad20b604e');
INSERT INTO "assets" ("id","tenant_id","asset_code","name","short_name","manufacturer","model_number","serial_number","category_id","category_source","status","location_id","acquired_on","purchase_amount","warranty_expires_on","insurance_expires_on","inspection_interval_days","next_inspection_on","notes","version","created_at","updated_at","archived_at","acquisition_token","qr_token") VALUES(18,1,'CG-000018','Vマウントバッテリー 150Wh','Vマウントバッテリー 150Wh','IDX','DUO-C150',NULL,3,'manual','available',5,'2026-04-01',72000,NULL,NULL,NULL,NULL,'',1,'2026-08-10T16:28:33.454Z','2026-08-10T16:28:33.454Z',NULL,NULL,'651534d2c8f0b972db775384c7b14438');
CREATE TABLE IF NOT EXISTS "projects" (id INTEGER PRIMARY KEY AUTOINCREMENT,tenant_id INTEGER NOT NULL REFERENCES tenants(id) ON DELETE RESTRICT,project_code TEXT NOT NULL,name TEXT NOT NULL,shooting_location TEXT NOT NULL DEFAULT '',starts_at TEXT NOT NULL,ends_at TEXT NOT NULL,owner_user_id INTEGER,notes TEXT NOT NULL DEFAULT '',version INTEGER NOT NULL DEFAULT 1,created_at TEXT NOT NULL DEFAULT(strftime('%Y-%m-%dT%H:%M:%fZ','now')),CHECK(starts_at<ends_at),UNIQUE(tenant_id,project_code),UNIQUE(tenant_id,id),FOREIGN KEY(tenant_id,owner_user_id) REFERENCES users(tenant_id,id) ON DELETE RESTRICT);
INSERT INTO "projects" ("id","tenant_id","project_code","name","shooting_location","starts_at","ends_at","owner_user_id","notes","version","created_at") VALUES(1,1,'PJ-2026-001','夏季ブランドムービー','横浜港','2026-08-18T00:00:00.000Z','2026-08-21T10:00:00.000Z',NULL,'',1,'2026-08-10T06:19:08.022Z');
INSERT INTO "projects" ("id","tenant_id","project_code","name","shooting_location","starts_at","ends_at","owner_user_id","notes","version","created_at") VALUES(2,1,'PJ-2026-0002','経営者インタビュー','丸の内スタジオ','2026-08-25T01:00:00.000Z','2026-08-25T10:00:00.000Z',NULL,'',1,'2026-08-10T16:28:33.454Z');
INSERT INTO "projects" ("id","tenant_id","project_code","name","shooting_location","starts_at","ends_at","owner_user_id","notes","version","created_at") VALUES(3,1,'PJ-2026-0003','関西観光キャンペーン','神戸・大阪','2026-09-03T00:00:00.000Z','2026-09-06T09:00:00.000Z',NULL,'',1,'2026-08-10T16:28:33.454Z');
CREATE TABLE IF NOT EXISTS "departments" (id INTEGER PRIMARY KEY AUTOINCREMENT,tenant_id INTEGER NOT NULL REFERENCES tenants(id) ON DELETE RESTRICT,name TEXT NOT NULL,archived_at TEXT,department_code TEXT,unit_type TEXT NOT NULL DEFAULT 'department' CHECK(unit_type IN ('division','department','team')),parent_id INTEGER,version INTEGER NOT NULL DEFAULT 1,UNIQUE(tenant_id,name),UNIQUE(tenant_id,department_code),UNIQUE(tenant_id,id),FOREIGN KEY(tenant_id,parent_id) REFERENCES "departments"(tenant_id,id) ON DELETE RESTRICT);
INSERT INTO "departments" ("id","tenant_id","name","archived_at","department_code","unit_type","parent_id","version") VALUES(1,1,'撮影技術部',NULL,'ORG-0001','department',3,1);
INSERT INTO "departments" ("id","tenant_id","name","archived_at","department_code","unit_type","parent_id","version") VALUES(2,1,'コーポレート本部',NULL,'CORPORATE','division',NULL,1);
INSERT INTO "departments" ("id","tenant_id","name","archived_at","department_code","unit_type","parent_id","version") VALUES(3,1,'映像制作本部',NULL,'PRODUCTION','division',NULL,1);
INSERT INTO "departments" ("id","tenant_id","name","archived_at","department_code","unit_type","parent_id","version") VALUES(4,1,'カメラチーム',NULL,'TECH_CAMERA','team',1,1);
INSERT INTO "departments" ("id","tenant_id","name","archived_at","department_code","unit_type","parent_id","version") VALUES(5,1,'照明チーム',NULL,'TECH_LIGHTING','team',1,1);
INSERT INTO "departments" ("id","tenant_id","name","archived_at","department_code","unit_type","parent_id","version") VALUES(6,1,'録音チーム',NULL,'TECH_SOUND','team',1,1);
INSERT INTO "departments" ("id","tenant_id","name","archived_at","department_code","unit_type","parent_id","version") VALUES(7,1,'制作部',NULL,'PRODUCTION_MGMT','department',3,1);
INSERT INTO "departments" ("id","tenant_id","name","archived_at","department_code","unit_type","parent_id","version") VALUES(8,1,'購買チーム',NULL,'CORP_PROCUREMENT','team',2,1);
INSERT INTO "departments" ("id","tenant_id","name","archived_at","department_code","unit_type","parent_id","version") VALUES(9,1,'関西制作本部',NULL,'OSAKA_ORG','division',NULL,1);
INSERT INTO "departments" ("id","tenant_id","name","archived_at","department_code","unit_type","parent_id","version") VALUES(10,1,'関西カメラチーム',NULL,'OSAKA_CAMERA','team',9,1);
CREATE TABLE IF NOT EXISTS "suppliers" (id INTEGER PRIMARY KEY AUTOINCREMENT,tenant_id INTEGER NOT NULL REFERENCES tenants(id) ON DELETE RESTRICT,name TEXT NOT NULL,contact_name TEXT NOT NULL DEFAULT '',contact_details TEXT NOT NULL DEFAULT '',address TEXT NOT NULL DEFAULT '',is_active INTEGER NOT NULL DEFAULT 1,notes TEXT NOT NULL DEFAULT '',archived_at TEXT,UNIQUE(tenant_id,name));
INSERT INTO "suppliers" ("id","tenant_id","name","contact_name","contact_details","address","is_active","notes","archived_at") VALUES(1,1,'シネ機材販売株式会社','営業部','03-0000-0000','',1,'',NULL);
CREATE TABLE IF NOT EXISTS "asset_relations" (tenant_id INTEGER NOT NULL,parent_asset_id INTEGER NOT NULL,child_asset_id INTEGER NOT NULL,created_at TEXT NOT NULL DEFAULT(strftime('%Y-%m-%dT%H:%M:%fZ','now')),created_by_user_id INTEGER,CHECK(parent_asset_id<>child_asset_id),PRIMARY KEY(tenant_id,parent_asset_id,child_asset_id),UNIQUE(tenant_id,child_asset_id),FOREIGN KEY(tenant_id,parent_asset_id) REFERENCES assets(tenant_id,id) ON DELETE RESTRICT,FOREIGN KEY(tenant_id,child_asset_id) REFERENCES assets(tenant_id,id) ON DELETE RESTRICT,FOREIGN KEY(tenant_id,created_by_user_id) REFERENCES users(tenant_id,id) ON DELETE SET NULL);
INSERT INTO "asset_relations" ("tenant_id","parent_asset_id","child_asset_id","created_at","created_by_user_id") VALUES(1,1,3,'2026-08-10T06:19:08.022Z',NULL);
INSERT INTO "asset_relations" ("tenant_id","parent_asset_id","child_asset_id","created_at","created_by_user_id") VALUES(1,7,8,'2026-08-10T16:28:33.454Z',NULL);
INSERT INTO "asset_relations" ("tenant_id","parent_asset_id","child_asset_id","created_at","created_by_user_id") VALUES(1,9,10,'2026-08-10T16:28:33.454Z',NULL);
INSERT INTO "asset_relations" ("tenant_id","parent_asset_id","child_asset_id","created_at","created_by_user_id") VALUES(1,11,12,'2026-08-10T16:28:33.454Z',NULL);
INSERT INTO "asset_relations" ("tenant_id","parent_asset_id","child_asset_id","created_at","created_by_user_id") VALUES(1,11,13,'2026-08-10T16:28:33.454Z',NULL);
INSERT INTO "asset_relations" ("tenant_id","parent_asset_id","child_asset_id","created_at","created_by_user_id") VALUES(1,15,16,'2026-08-10T16:28:33.454Z',NULL);
CREATE TABLE IF NOT EXISTS "asset_movements" (id INTEGER PRIMARY KEY AUTOINCREMENT,tenant_id INTEGER NOT NULL,asset_id INTEGER NOT NULL,movement_type TEXT NOT NULL CHECK(movement_type IN('permanent_move','checkout','return','maintenance_out','maintenance_return','lost','found','disposed','correction')),from_location_id INTEGER,to_location_id INTEGER,external_destination TEXT,reason TEXT NOT NULL DEFAULT'',actor_user_id INTEGER,created_at TEXT NOT NULL DEFAULT(strftime('%Y-%m-%dT%H:%M:%fZ','now')),FOREIGN KEY(tenant_id,asset_id) REFERENCES assets(tenant_id,id),FOREIGN KEY(tenant_id,from_location_id) REFERENCES locations(tenant_id,id),FOREIGN KEY(tenant_id,to_location_id) REFERENCES locations(tenant_id,id),FOREIGN KEY(tenant_id,actor_user_id) REFERENCES users(tenant_id,id));
INSERT INTO "asset_movements" ("id","tenant_id","asset_id","movement_type","from_location_id","to_location_id","external_destination","reason","actor_user_id","created_at") VALUES(1,1,1,'permanent_move',NULL,3,NULL,'初期登録',NULL,'2026-08-10T06:19:08.022Z');
INSERT INTO "asset_movements" ("id","tenant_id","asset_id","movement_type","from_location_id","to_location_id","external_destination","reason","actor_user_id","created_at") VALUES(2,1,5,'maintenance_out',NULL,5,NULL,'フォーカスリング点検',NULL,'2026-08-10T06:19:08.022Z');
CREATE TABLE IF NOT EXISTS "reservations" (id INTEGER PRIMARY KEY AUTOINCREMENT,tenant_id INTEGER NOT NULL,project_id INTEGER NOT NULL,requester_user_id INTEGER NOT NULL,destination TEXT NOT NULL,starts_at TEXT NOT NULL,ends_at TEXT NOT NULL,status TEXT NOT NULL DEFAULT'draft' CHECK(status IN('draft','reserved','checked_out','returned','cancelled','overdue')),notes TEXT NOT NULL DEFAULT'',version INTEGER NOT NULL DEFAULT 1,created_at TEXT NOT NULL DEFAULT(strftime('%Y-%m-%dT%H:%M:%fZ','now')),request_token TEXT,CHECK(starts_at<ends_at),FOREIGN KEY(tenant_id,project_id) REFERENCES projects(tenant_id,id),FOREIGN KEY(tenant_id,requester_user_id) REFERENCES users(tenant_id,id));
INSERT INTO "reservations" ("id","tenant_id","project_id","requester_user_id","destination","starts_at","ends_at","status","notes","version","created_at","request_token") VALUES(1,1,1,4,'横浜港ロケ','2026-08-18T00:00:00.000Z','2026-08-21T10:00:00.000Z','reserved','返却時に付属品をQR確認',1,'2026-08-10T06:19:08.022Z',NULL);
INSERT INTO "reservations" ("id","tenant_id","project_id","requester_user_id","destination","starts_at","ends_at","status","notes","version","created_at","request_token") VALUES(2,1,2,9,'丸の内スタジオ','2026-08-25T00:00:00.000Z','2026-08-26T03:00:00.000Z','reserved','',1,'2026-08-10T16:28:33.454Z',NULL);
INSERT INTO "reservations" ("id","tenant_id","project_id","requester_user_id","destination","starts_at","ends_at","status","notes","version","created_at","request_token") VALUES(3,1,3,10,'神戸・大阪ロケ','2026-09-02T05:00:00.000Z','2026-09-07T03:00:00.000Z','reserved','',1,'2026-08-10T16:28:33.454Z',NULL);
INSERT INTO "reservations" ("id","tenant_id","project_id","requester_user_id","destination","starts_at","ends_at","status","notes","version","created_at","request_token") VALUES(4,1,2,1,'よこな','2026-08-10T15:59:00.000Z','2026-08-20T15:59:00.000Z','reserved','',1,'2026-08-11T16:00:07.213Z','10b990ae-c9e7-40d9-b34b-f04bc104f7df');
CREATE TABLE IF NOT EXISTS "reservation_assets" (tenant_id INTEGER NOT NULL,reservation_id INTEGER NOT NULL,asset_id INTEGER NOT NULL,checked_out_at TEXT,returned_at TEXT,PRIMARY KEY(tenant_id,reservation_id,asset_id),FOREIGN KEY(tenant_id,reservation_id) REFERENCES reservations(tenant_id,id),FOREIGN KEY(tenant_id,asset_id) REFERENCES assets(tenant_id,id));
INSERT INTO "reservation_assets" ("tenant_id","reservation_id","asset_id","checked_out_at","returned_at") VALUES(1,1,1,NULL,NULL);
INSERT INTO "reservation_assets" ("tenant_id","reservation_id","asset_id","checked_out_at","returned_at") VALUES(1,1,2,NULL,NULL);
INSERT INTO "reservation_assets" ("tenant_id","reservation_id","asset_id","checked_out_at","returned_at") VALUES(1,2,7,NULL,NULL);
INSERT INTO "reservation_assets" ("tenant_id","reservation_id","asset_id","checked_out_at","returned_at") VALUES(1,2,8,NULL,NULL);
INSERT INTO "reservation_assets" ("tenant_id","reservation_id","asset_id","checked_out_at","returned_at") VALUES(1,2,11,NULL,NULL);
INSERT INTO "reservation_assets" ("tenant_id","reservation_id","asset_id","checked_out_at","returned_at") VALUES(1,2,12,NULL,NULL);
INSERT INTO "reservation_assets" ("tenant_id","reservation_id","asset_id","checked_out_at","returned_at") VALUES(1,2,13,NULL,NULL);
INSERT INTO "reservation_assets" ("tenant_id","reservation_id","asset_id","checked_out_at","returned_at") VALUES(1,3,14,NULL,NULL);
INSERT INTO "reservation_assets" ("tenant_id","reservation_id","asset_id","checked_out_at","returned_at") VALUES(1,3,15,NULL,NULL);
INSERT INTO "reservation_assets" ("tenant_id","reservation_id","asset_id","checked_out_at","returned_at") VALUES(1,3,16,NULL,NULL);
INSERT INTO "reservation_assets" ("tenant_id","reservation_id","asset_id","checked_out_at","returned_at") VALUES(1,4,4,NULL,NULL);
INSERT INTO "reservation_assets" ("tenant_id","reservation_id","asset_id","checked_out_at","returned_at") VALUES(1,4,6,NULL,NULL);
CREATE TABLE IF NOT EXISTS "stocktakes" (id INTEGER PRIMARY KEY AUTOINCREMENT,tenant_id INTEGER NOT NULL,location_id INTEGER NOT NULL,status TEXT NOT NULL DEFAULT'draft' CHECK(status IN('draft','in_progress','resolving','completed','cancelled')),started_by_user_id INTEGER,completed_by_user_id INTEGER,baseline_at TEXT NOT NULL,created_at TEXT NOT NULL DEFAULT(strftime('%Y-%m-%dT%H:%M:%fZ','now')),completed_at TEXT,request_token TEXT,FOREIGN KEY(tenant_id,location_id) REFERENCES locations(tenant_id,id),FOREIGN KEY(tenant_id,started_by_user_id) REFERENCES users(tenant_id,id),FOREIGN KEY(tenant_id,completed_by_user_id) REFERENCES users(tenant_id,id));
INSERT INTO "stocktakes" ("id","tenant_id","location_id","status","started_by_user_id","completed_by_user_id","baseline_at","created_at","completed_at","request_token") VALUES(1,1,2,'resolving',NULL,NULL,'2026-08-10T00:00:00.000Z','2026-08-10T06:19:08.022Z',NULL,NULL);
CREATE TABLE IF NOT EXISTS "stocktake_expected_assets" (tenant_id INTEGER NOT NULL,stocktake_id INTEGER NOT NULL,asset_id INTEGER NOT NULL,expected_location_id INTEGER NOT NULL,PRIMARY KEY(tenant_id,stocktake_id,asset_id),FOREIGN KEY(tenant_id,stocktake_id) REFERENCES stocktakes(tenant_id,id),FOREIGN KEY(tenant_id,asset_id) REFERENCES assets(tenant_id,id),FOREIGN KEY(tenant_id,expected_location_id) REFERENCES locations(tenant_id,id));
INSERT INTO "stocktake_expected_assets" ("tenant_id","stocktake_id","asset_id","expected_location_id") VALUES(1,1,1,3);
INSERT INTO "stocktake_expected_assets" ("tenant_id","stocktake_id","asset_id","expected_location_id") VALUES(1,1,2,3);
INSERT INTO "stocktake_expected_assets" ("tenant_id","stocktake_id","asset_id","expected_location_id") VALUES(1,1,3,3);
CREATE TABLE IF NOT EXISTS "stocktake_scans" (id INTEGER PRIMARY KEY AUTOINCREMENT,tenant_id INTEGER NOT NULL,stocktake_id INTEGER NOT NULL,asset_id INTEGER,scanned_code TEXT NOT NULL,result_type TEXT NOT NULL CHECK(result_type IN('confirmed','unexpected_location','unregistered','duplicate')),scanned_by_user_id INTEGER,created_at TEXT NOT NULL DEFAULT(strftime('%Y-%m-%dT%H:%M:%fZ','now')),FOREIGN KEY(tenant_id,stocktake_id) REFERENCES stocktakes(tenant_id,id),FOREIGN KEY(tenant_id,asset_id) REFERENCES assets(tenant_id,id),FOREIGN KEY(tenant_id,scanned_by_user_id) REFERENCES users(tenant_id,id));
INSERT INTO "stocktake_scans" ("id","tenant_id","stocktake_id","asset_id","scanned_code","result_type","scanned_by_user_id","created_at") VALUES(1,1,1,1,'CG-000001','confirmed',NULL,'2026-08-10T06:19:08.022Z');
CREATE TABLE IF NOT EXISTS "discrepancies" (id INTEGER PRIMARY KEY AUTOINCREMENT,tenant_id INTEGER NOT NULL,stocktake_id INTEGER NOT NULL,asset_id INTEGER,discrepancy_type TEXT NOT NULL CHECK(discrepancy_type IN('missing','unexpected_location','unregistered')),resolution TEXT,resolved_by_user_id INTEGER,resolved_at TEXT,FOREIGN KEY(tenant_id,stocktake_id) REFERENCES stocktakes(tenant_id,id),FOREIGN KEY(tenant_id,asset_id) REFERENCES assets(tenant_id,id),FOREIGN KEY(tenant_id,resolved_by_user_id) REFERENCES users(tenant_id,id));
INSERT INTO "discrepancies" ("id","tenant_id","stocktake_id","asset_id","discrepancy_type","resolution","resolved_by_user_id","resolved_at") VALUES(1,1,1,2,'missing',NULL,NULL,NULL);
INSERT INTO "discrepancies" ("id","tenant_id","stocktake_id","asset_id","discrepancy_type","resolution","resolved_by_user_id","resolved_at") VALUES(2,1,1,3,'missing',NULL,NULL,NULL);
CREATE TABLE IF NOT EXISTS "budgets" (id INTEGER PRIMARY KEY AUTOINCREMENT,tenant_id INTEGER NOT NULL,fiscal_year INTEGER NOT NULL,department_id INTEGER,project_id INTEGER,name TEXT NOT NULL,amount INTEGER NOT NULL CHECK(amount>=0),starts_on TEXT NOT NULL,ends_on TEXT NOT NULL,version INTEGER NOT NULL DEFAULT 1,comparison_group TEXT NOT NULL DEFAULT'',cost_category TEXT NOT NULL DEFAULT'',parameters_json TEXT NOT NULL DEFAULT'{}',CHECK(starts_on<=ends_on),FOREIGN KEY(tenant_id,department_id) REFERENCES departments(tenant_id,id),FOREIGN KEY(tenant_id,project_id) REFERENCES projects(tenant_id,id));
INSERT INTO "budgets" ("id","tenant_id","fiscal_year","department_id","project_id","name","amount","starts_on","ends_on","version","comparison_group","cost_category","parameters_json") VALUES(1,1,2026,1,NULL,'カメラ更新予算',12000000,'2026-04-01','2027-03-31',1,'CAMERA_RENEWAL','機材更新','{"region":"東京","priority":"high"}');
INSERT INTO "budgets" ("id","tenant_id","fiscal_year","department_id","project_id","name","amount","starts_on","ends_on","version","comparison_group","cost_category","parameters_json") VALUES(2,1,2024,1,NULL,'カメラ更新予算',8500000,'2024-04-01','2025-03-31',1,'CAMERA_RENEWAL','機材更新','{"region":"東京","priority":"standard"}');
INSERT INTO "budgets" ("id","tenant_id","fiscal_year","department_id","project_id","name","amount","starts_on","ends_on","version","comparison_group","cost_category","parameters_json") VALUES(3,1,2025,1,NULL,'カメラ更新予算',10000000,'2025-04-01','2026-03-31',1,'CAMERA_RENEWAL','機材更新','{"region":"東京","priority":"high"}');
INSERT INTO "budgets" ("id","tenant_id","fiscal_year","department_id","project_id","name","amount","starts_on","ends_on","version","comparison_group","cost_category","parameters_json") VALUES(4,1,2026,5,NULL,'照明更新予算',6000000,'2026-04-01','2027-03-31',1,'LIGHTING_RENEWAL','機材更新','{"region":"東京","priority":"standard"}');
CREATE TABLE IF NOT EXISTS "purchase_requests" (id INTEGER PRIMARY KEY AUTOINCREMENT,tenant_id INTEGER NOT NULL,requester_user_id INTEGER NOT NULL,budget_id INTEGER NOT NULL,purpose TEXT NOT NULL,supplier_id INTEGER,estimated_amount INTEGER NOT NULL CHECK(estimated_amount>=0),desired_date TEXT,status TEXT NOT NULL DEFAULT'draft' CHECK(status IN('draft','submitted','approved','rejected','cancelled')),version INTEGER NOT NULL DEFAULT 1,created_at TEXT NOT NULL DEFAULT(strftime('%Y-%m-%dT%H:%M:%fZ','now')),request_token TEXT,FOREIGN KEY(tenant_id,requester_user_id) REFERENCES users(tenant_id,id),FOREIGN KEY(tenant_id,budget_id) REFERENCES budgets(tenant_id,id),FOREIGN KEY(tenant_id,supplier_id) REFERENCES suppliers(tenant_id,id));
INSERT INTO "purchase_requests" ("id","tenant_id","requester_user_id","budget_id","purpose","supplier_id","estimated_amount","desired_date","status","version","created_at","request_token") VALUES(1,1,2,1,'Bカメラ導入',1,3200000,'2026-09-15','approved',1,'2026-08-10T06:19:08.022Z',NULL);
CREATE TABLE IF NOT EXISTS "planned_assets" (id INTEGER PRIMARY KEY AUTOINCREMENT,tenant_id INTEGER NOT NULL,purchase_request_id INTEGER NOT NULL,name TEXT NOT NULL,manufacturer TEXT NOT NULL,model_number TEXT NOT NULL,estimated_amount INTEGER NOT NULL CHECK(estimated_amount>=0),receipt_status TEXT NOT NULL DEFAULT'pending' CHECK(receipt_status IN('pending','received','rejected')),FOREIGN KEY(tenant_id,purchase_request_id) REFERENCES purchase_requests(tenant_id,id));
INSERT INTO "planned_assets" ("id","tenant_id","purchase_request_id","name","manufacturer","model_number","estimated_amount","receipt_status") VALUES(1,1,1,'FX6','Sony','ILME-FX6V',3200000,'pending');
CREATE TABLE IF NOT EXISTS "approvals" (id INTEGER PRIMARY KEY AUTOINCREMENT,tenant_id INTEGER NOT NULL,purchase_request_id INTEGER NOT NULL,approver_user_id INTEGER NOT NULL,decision TEXT NOT NULL CHECK(decision IN('approved','rejected')),approved_amount INTEGER,reason TEXT NOT NULL,created_at TEXT NOT NULL DEFAULT(strftime('%Y-%m-%dT%H:%M:%fZ','now')),FOREIGN KEY(tenant_id,purchase_request_id) REFERENCES purchase_requests(tenant_id,id),FOREIGN KEY(tenant_id,approver_user_id) REFERENCES users(tenant_id,id));
INSERT INTO "approvals" ("id","tenant_id","purchase_request_id","approver_user_id","decision","approved_amount","reason","created_at") VALUES(1,1,1,3,'approved',3200000,'年度計画に基づく','2026-08-10T06:19:08.022Z');
CREATE TABLE IF NOT EXISTS "purchase_orders" (id INTEGER PRIMARY KEY AUTOINCREMENT,tenant_id INTEGER NOT NULL,purchase_request_id INTEGER NOT NULL,supplier_id INTEGER NOT NULL,status TEXT NOT NULL DEFAULT'draft' CHECK(status IN('draft','ordered','partially_received','received','cancelled')),ordered_at TEXT,expected_at TEXT,tax_amount INTEGER NOT NULL DEFAULT 0 CHECK(tax_amount>=0),ordered_amount INTEGER NOT NULL CHECK(ordered_amount>=0),notes TEXT NOT NULL DEFAULT'',version INTEGER NOT NULL DEFAULT 1,FOREIGN KEY(tenant_id,purchase_request_id) REFERENCES purchase_requests(tenant_id,id),FOREIGN KEY(tenant_id,supplier_id) REFERENCES suppliers(tenant_id,id));
INSERT INTO "purchase_orders" ("id","tenant_id","purchase_request_id","supplier_id","status","ordered_at","expected_at","tax_amount","ordered_amount","notes","version") VALUES(1,1,1,1,'ordered','2026-08-05T00:00:00.000Z','2026-09-10T00:00:00.000Z',0,3200000,'',1);
CREATE TABLE IF NOT EXISTS "receipts" (id INTEGER PRIMARY KEY AUTOINCREMENT,tenant_id INTEGER NOT NULL,purchase_order_id INTEGER NOT NULL,planned_asset_id INTEGER NOT NULL,asset_id INTEGER,serial_number TEXT,actual_amount INTEGER NOT NULL CHECK(actual_amount>=0),inspection_result TEXT NOT NULL CHECK(inspection_result IN('passed','failed')),received_by_user_id INTEGER,received_at TEXT NOT NULL,notes TEXT NOT NULL DEFAULT'',request_token TEXT,request_hash TEXT,FOREIGN KEY(tenant_id,purchase_order_id) REFERENCES purchase_orders(tenant_id,id),FOREIGN KEY(tenant_id,planned_asset_id) REFERENCES planned_assets(tenant_id,id),FOREIGN KEY(tenant_id,asset_id) REFERENCES assets(tenant_id,id),FOREIGN KEY(tenant_id,received_by_user_id) REFERENCES users(tenant_id,id));
CREATE TABLE IF NOT EXISTS "classification_rules" (id INTEGER PRIMARY KEY AUTOINCREMENT,tenant_id INTEGER NOT NULL,category_id INTEGER NOT NULL,field_name TEXT NOT NULL CHECK(field_name IN('name','manufacturer','model_number')),pattern TEXT NOT NULL,match_type TEXT NOT NULL DEFAULT'contains' CHECK(match_type IN('contains','regex')),priority INTEGER NOT NULL,is_active INTEGER NOT NULL DEFAULT 1,created_at TEXT NOT NULL DEFAULT(strftime('%Y-%m-%dT%H:%M:%fZ','now')),FOREIGN KEY(tenant_id,category_id) REFERENCES categories(tenant_id,id));
INSERT INTO "classification_rules" ("id","tenant_id","category_id","field_name","pattern","match_type","priority","is_active","created_at") VALUES(1,1,1,'name','ALEXA','contains',10,1,'2026-08-10T06:19:08.021Z');
INSERT INTO "classification_rules" ("id","tenant_id","category_id","field_name","pattern","match_type","priority","is_active","created_at") VALUES(2,1,2,'name','Signature','contains',20,1,'2026-08-10T06:19:08.021Z');
CREATE TABLE IF NOT EXISTS "maintenance_records" (id INTEGER PRIMARY KEY AUTOINCREMENT,tenant_id INTEGER NOT NULL,asset_id INTEGER NOT NULL,status TEXT NOT NULL CHECK(status IN('open','in_progress','completed','cancelled')),vendor_name TEXT NOT NULL DEFAULT'',symptom TEXT NOT NULL,resolution TEXT NOT NULL DEFAULT'',estimated_cost INTEGER,actual_cost INTEGER,opened_at TEXT NOT NULL,completed_at TEXT,created_by_user_id INTEGER,FOREIGN KEY(tenant_id,asset_id) REFERENCES assets(tenant_id,id),FOREIGN KEY(tenant_id,created_by_user_id) REFERENCES users(tenant_id,id));
INSERT INTO "maintenance_records" ("id","tenant_id","asset_id","status","vendor_name","symptom","resolution","estimated_cost","actual_cost","opened_at","completed_at","created_by_user_id") VALUES(1,1,5,'in_progress','大阪サービスセンター','フォーカスリングの抵抗異常','',45000,NULL,'2026-08-08T00:00:00.000Z',NULL,NULL);
CREATE TABLE IF NOT EXISTS "incidents" (id INTEGER PRIMARY KEY AUTOINCREMENT,tenant_id INTEGER NOT NULL,asset_id INTEGER NOT NULL,incident_type TEXT NOT NULL CHECK(incident_type IN('damaged','lost','stolen','found')),occurred_at TEXT NOT NULL,location_text TEXT NOT NULL DEFAULT'',description TEXT NOT NULL,reported_by_user_id INTEGER,resolved_at TEXT,resolution TEXT,FOREIGN KEY(tenant_id,asset_id) REFERENCES assets(tenant_id,id),FOREIGN KEY(tenant_id,reported_by_user_id) REFERENCES users(tenant_id,id));
CREATE TABLE IF NOT EXISTS "budget_ledger" (id INTEGER PRIMARY KEY AUTOINCREMENT,tenant_id INTEGER NOT NULL,budget_id INTEGER NOT NULL,entry_type TEXT NOT NULL CHECK(entry_type IN('reserve','release','spend','adjust')),amount INTEGER NOT NULL CHECK(amount>=0),reference_type TEXT NOT NULL,reference_id INTEGER,actor_user_id INTEGER,reason TEXT NOT NULL DEFAULT'',created_at TEXT NOT NULL DEFAULT(strftime('%Y-%m-%dT%H:%M:%fZ','now')),FOREIGN KEY(tenant_id,budget_id) REFERENCES budgets(tenant_id,id),FOREIGN KEY(tenant_id,actor_user_id) REFERENCES users(tenant_id,id));
INSERT INTO "budget_ledger" ("id","tenant_id","budget_id","entry_type","amount","reference_type","reference_id","actor_user_id","reason","created_at") VALUES(1,1,1,'reserve',3200000,'purchase_request',1,NULL,'承認済み申請の予算予約','2026-08-10T06:19:08.022Z');
CREATE TABLE IF NOT EXISTS "user_departments" (tenant_id INTEGER NOT NULL,user_id INTEGER NOT NULL,department_id INTEGER NOT NULL,is_primary INTEGER NOT NULL DEFAULT 0 CHECK(is_primary IN(0,1)),joined_on TEXT,created_at TEXT NOT NULL DEFAULT(strftime('%Y-%m-%dT%H:%M:%fZ','now')),PRIMARY KEY(tenant_id,user_id,department_id),FOREIGN KEY(tenant_id,user_id) REFERENCES users(tenant_id,id),FOREIGN KEY(tenant_id,department_id) REFERENCES departments(tenant_id,id));
INSERT INTO "user_departments" ("tenant_id","user_id","department_id","is_primary","joined_on","created_at") VALUES(1,6,1,1,NULL,'2026-08-10T16:03:36.510Z');
INSERT INTO "user_departments" ("tenant_id","user_id","department_id","is_primary","joined_on","created_at") VALUES(1,1,2,1,NULL,'2026-08-10T16:28:33.451Z');
INSERT INTO "user_departments" ("tenant_id","user_id","department_id","is_primary","joined_on","created_at") VALUES(1,5,2,1,NULL,'2026-08-10T16:28:33.451Z');
INSERT INTO "user_departments" ("tenant_id","user_id","department_id","is_primary","joined_on","created_at") VALUES(1,3,8,1,NULL,'2026-08-10T16:28:33.451Z');
INSERT INTO "user_departments" ("tenant_id","user_id","department_id","is_primary","joined_on","created_at") VALUES(1,2,4,1,NULL,'2026-08-10T16:28:33.451Z');
INSERT INTO "user_departments" ("tenant_id","user_id","department_id","is_primary","joined_on","created_at") VALUES(1,2,5,0,NULL,'2026-08-10T16:28:33.451Z');
INSERT INTO "user_departments" ("tenant_id","user_id","department_id","is_primary","joined_on","created_at") VALUES(1,4,4,1,NULL,'2026-08-10T16:28:33.451Z');
INSERT INTO "user_departments" ("tenant_id","user_id","department_id","is_primary","joined_on","created_at") VALUES(1,4,7,0,NULL,'2026-08-10T16:28:33.451Z');
INSERT INTO "user_departments" ("tenant_id","user_id","department_id","is_primary","joined_on","created_at") VALUES(1,7,5,1,NULL,'2026-08-10T16:28:33.451Z');
INSERT INTO "user_departments" ("tenant_id","user_id","department_id","is_primary","joined_on","created_at") VALUES(1,8,6,1,NULL,'2026-08-10T16:28:33.451Z');
INSERT INTO "user_departments" ("tenant_id","user_id","department_id","is_primary","joined_on","created_at") VALUES(1,9,7,1,NULL,'2026-08-10T16:28:33.451Z');
INSERT INTO "user_departments" ("tenant_id","user_id","department_id","is_primary","joined_on","created_at") VALUES(1,9,4,0,NULL,'2026-08-10T16:28:33.451Z');
INSERT INTO "user_departments" ("tenant_id","user_id","department_id","is_primary","joined_on","created_at") VALUES(1,10,10,1,NULL,'2026-08-10T16:28:33.451Z');
INSERT INTO "user_departments" ("tenant_id","user_id","department_id","is_primary","joined_on","created_at") VALUES(1,11,1,1,NULL,'2026-08-10T16:28:33.451Z');
CREATE TABLE IF NOT EXISTS "user_roles" (
  tenant_id INTEGER NOT NULL,
  user_id INTEGER NOT NULL,
  role_code TEXT NOT NULL REFERENCES roles(code) ON DELETE RESTRICT,
  PRIMARY KEY (tenant_id,user_id),
  FOREIGN KEY (tenant_id,user_id) REFERENCES users(tenant_id,id) ON DELETE RESTRICT
);
INSERT INTO "user_roles" ("tenant_id","user_id","role_code") VALUES(1,1,'admin');
INSERT INTO "user_roles" ("tenant_id","user_id","role_code") VALUES(1,2,'asset_manager');
INSERT INTO "user_roles" ("tenant_id","user_id","role_code") VALUES(1,3,'purchaser_approver');
INSERT INTO "user_roles" ("tenant_id","user_id","role_code") VALUES(1,4,'user');
INSERT INTO "user_roles" ("tenant_id","user_id","role_code") VALUES(1,5,'auditor');
INSERT INTO "user_roles" ("tenant_id","user_id","role_code") VALUES(1,6,'user');
INSERT INTO "user_roles" ("tenant_id","user_id","role_code") VALUES(1,7,'asset_manager');
INSERT INTO "user_roles" ("tenant_id","user_id","role_code") VALUES(1,8,'asset_manager');
INSERT INTO "user_roles" ("tenant_id","user_id","role_code") VALUES(1,9,'user');
INSERT INTO "user_roles" ("tenant_id","user_id","role_code") VALUES(1,10,'user');
INSERT INTO "user_roles" ("tenant_id","user_id","role_code") VALUES(1,11,'asset_manager');
CREATE TABLE IF NOT EXISTS "sessions" (id INTEGER PRIMARY KEY AUTOINCREMENT,tenant_id INTEGER NOT NULL,token_hash TEXT NOT NULL UNIQUE,user_id INTEGER NOT NULL,expires_at TEXT NOT NULL,created_at TEXT NOT NULL DEFAULT(strftime('%Y-%m-%dT%H:%M:%fZ','now')),revoked_at TEXT,FOREIGN KEY(tenant_id,user_id) REFERENCES users(tenant_id,id) ON DELETE CASCADE);
INSERT INTO "sessions" ("id","tenant_id","token_hash","user_id","expires_at","created_at","revoked_at") VALUES(1,1,'0c9ff093fb31e4f2e69d5a5d103e0a5508d0fe37a96d485610696dfd26b5d9ff',1,'2026-08-12T07:26:09.787Z','2026-08-11T19:26:09.816Z',NULL);
CREATE TABLE IF NOT EXISTS "audit_logs" (id INTEGER PRIMARY KEY AUTOINCREMENT,tenant_id INTEGER NOT NULL,actor_user_id INTEGER,action TEXT NOT NULL,target_type TEXT NOT NULL,target_id TEXT,before_data TEXT,after_data TEXT,reason TEXT,created_at TEXT NOT NULL DEFAULT(strftime('%Y-%m-%dT%H:%M:%fZ','now')),FOREIGN KEY(tenant_id,actor_user_id) REFERENCES users(tenant_id,id) ON DELETE RESTRICT);
INSERT INTO "audit_logs" ("id","tenant_id","actor_user_id","action","target_type","target_id","before_data","after_data","reason","created_at") VALUES(1,1,NULL,'seed_database','system','initial',NULL,NULL,'業務デモデータ作成','2026-08-10T06:19:08.022Z');
INSERT INTO "audit_logs" ("id","tenant_id","actor_user_id","action","target_type","target_id","before_data","after_data","reason","created_at") VALUES(2,1,NULL,'reset_admin_password','user','1',NULL,NULL,'CLIでの管理者パスワード再設定','2026-08-10T06:31:23.670Z');
INSERT INTO "audit_logs" ("id","tenant_id","actor_user_id","action","target_type","target_id","before_data","after_data","reason","created_at") VALUES(3,1,NULL,'reset_admin_password','user','1',NULL,NULL,'CLIでの管理者パスワード再設定','2026-08-10T06:35:38.362Z');
INSERT INTO "audit_logs" ("id","tenant_id","actor_user_id","action","target_type","target_id","before_data","after_data","reason","created_at") VALUES(4,1,NULL,'login','user','1',NULL,NULL,NULL,'2026-08-10T06:36:03.383Z');
INSERT INTO "audit_logs" ("id","tenant_id","actor_user_id","action","target_type","target_id","before_data","after_data","reason","created_at") VALUES(5,1,NULL,'logout','user','1',NULL,NULL,NULL,'2026-08-10T06:38:55.118Z');
INSERT INTO "audit_logs" ("id","tenant_id","actor_user_id","action","target_type","target_id","before_data","after_data","reason","created_at") VALUES(6,1,NULL,'login','user','1',NULL,NULL,NULL,'2026-08-10T06:38:56.608Z');
INSERT INTO "audit_logs" ("id","tenant_id","actor_user_id","action","target_type","target_id","before_data","after_data","reason","created_at") VALUES(7,1,NULL,'reset_admin_password','user','1',NULL,NULL,'CLIでの管理者パスワード再設定','2026-08-10T06:57:18.791Z');
INSERT INTO "audit_logs" ("id","tenant_id","actor_user_id","action","target_type","target_id","before_data","after_data","reason","created_at") VALUES(8,1,NULL,'login','user','1',NULL,NULL,NULL,'2026-08-10T07:02:34.736Z');
INSERT INTO "audit_logs" ("id","tenant_id","actor_user_id","action","target_type","target_id","before_data","after_data","reason","created_at") VALUES(9,1,NULL,'login','user','1',NULL,NULL,NULL,'2026-08-10T07:12:47.285Z');
INSERT INTO "audit_logs" ("id","tenant_id","actor_user_id","action","target_type","target_id","before_data","after_data","reason","created_at") VALUES(10,1,NULL,'login','user','1',NULL,NULL,NULL,'2026-08-10T10:39:33.158Z');
INSERT INTO "audit_logs" ("id","tenant_id","actor_user_id","action","target_type","target_id","before_data","after_data","reason","created_at") VALUES(11,1,NULL,'login','user','1',NULL,NULL,NULL,'2026-08-10T10:40:08.822Z');
INSERT INTO "audit_logs" ("id","tenant_id","actor_user_id","action","target_type","target_id","before_data","after_data","reason","created_at") VALUES(12,1,NULL,'logout','user','1',NULL,NULL,NULL,'2026-08-10T10:40:45.602Z');
INSERT INTO "audit_logs" ("id","tenant_id","actor_user_id","action","target_type","target_id","before_data","after_data","reason","created_at") VALUES(13,1,NULL,'login','user','1',NULL,NULL,NULL,'2026-08-10T10:40:51.136Z');
INSERT INTO "audit_logs" ("id","tenant_id","actor_user_id","action","target_type","target_id","before_data","after_data","reason","created_at") VALUES(14,1,NULL,'create_user','user','6',NULL,'{"user_id":"user.kyomaxcoffee115","display_name":"kyo","roles":["user"]}',NULL,'2026-08-10T10:43:17.025Z');
INSERT INTO "audit_logs" ("id","tenant_id","actor_user_id","action","target_type","target_id","before_data","after_data","reason","created_at") VALUES(15,1,NULL,'update_user_status','user','6','{"status":"active"}','{"id":6,"status":"suspended","revoked_sessions":0}',NULL,'2026-08-10T10:43:29.702Z');
INSERT INTO "audit_logs" ("id","tenant_id","actor_user_id","action","target_type","target_id","before_data","after_data","reason","created_at") VALUES(16,1,NULL,'update_user_status','user','6','{"status":"suspended"}','{"id":6,"status":"active","revoked_sessions":0}',NULL,'2026-08-10T10:43:33.247Z');
INSERT INTO "audit_logs" ("id","tenant_id","actor_user_id","action","target_type","target_id","before_data","after_data","reason","created_at") VALUES(17,1,NULL,'login','user','6',NULL,NULL,NULL,'2026-08-10T10:44:02.356Z');
INSERT INTO "audit_logs" ("id","tenant_id","actor_user_id","action","target_type","target_id","before_data","after_data","reason","created_at") VALUES(18,1,NULL,'update_user_status','user','6','{"status":"active"}','{"id":6,"status":"suspended","revoked_sessions":1}',NULL,'2026-08-10T10:44:27.788Z');
INSERT INTO "audit_logs" ("id","tenant_id","actor_user_id","action","target_type","target_id","before_data","after_data","reason","created_at") VALUES(19,1,NULL,'update_user_status','user','6','{"status":"suspended"}','{"id":6,"status":"active","revoked_sessions":0}',NULL,'2026-08-10T10:44:43.494Z');
INSERT INTO "audit_logs" ("id","tenant_id","actor_user_id","action","target_type","target_id","before_data","after_data","reason","created_at") VALUES(20,1,NULL,'login','user','6',NULL,NULL,NULL,'2026-08-10T10:44:57.549Z');
INSERT INTO "audit_logs" ("id","tenant_id","actor_user_id","action","target_type","target_id","before_data","after_data","reason","created_at") VALUES(21,1,NULL,'revoke_session','session','9',NULL,NULL,NULL,'2026-08-10T10:45:10.672Z');
INSERT INTO "audit_logs" ("id","tenant_id","actor_user_id","action","target_type","target_id","before_data","after_data","reason","created_at") VALUES(22,1,NULL,'create_asset','asset','6',NULL,'{"id":6,"asset_code":"CG-000006","name":"s5","short_name":"keigocam","manufacturer":"panasonic","model_number":"lumix-s5","serial_number":"00005","category_id":null,"category_name":null,"category_source":"unclassified","status":"available","location_id":4,"location_name":"撮影準備室","acquired_on":null,"purchase_amount":null,"warranty_expires_on":null,"insurance_expires_on":null,"next_inspection_on":null,"notes":"","version":1,"created_at":"2026-08-10T10:48:06.586Z","updated_at":"2026-08-10T10:48:06.586Z","archived_at":null}',NULL,'2026-08-10T10:48:06.586Z');
INSERT INTO "audit_logs" ("id","tenant_id","actor_user_id","action","target_type","target_id","before_data","after_data","reason","created_at") VALUES(23,1,NULL,'login','user','1',NULL,NULL,NULL,'2026-08-10T15:08:30.594Z');
INSERT INTO "audit_logs" ("id","tenant_id","actor_user_id","action","target_type","target_id","before_data","after_data","reason","created_at") VALUES(24,1,NULL,'print_asset_labels','asset_label','2',NULL,'{"asset_ids":[2]}',NULL,'2026-08-10T15:21:31.059Z');
INSERT INTO "audit_logs" ("id","tenant_id","actor_user_id","action","target_type","target_id","before_data","after_data","reason","created_at") VALUES(25,1,NULL,'seed_enterprise_additions','system','enterprise-demo',NULL,NULL,'既存データを保持して大企業向けデモデータを追加','2026-08-10T16:28:33.455Z');
INSERT INTO "audit_logs" ("id","tenant_id","actor_user_id","action","target_type","target_id","before_data","after_data","reason","created_at") VALUES(26,1,NULL,'login','user','1',NULL,NULL,NULL,'2026-08-10T16:40:27.088Z');
INSERT INTO "audit_logs" ("id","tenant_id","actor_user_id","action","target_type","target_id","before_data","after_data","reason","created_at") VALUES(27,1,NULL,'change_password','user','1',NULL,NULL,'password_reset','2026-08-11T15:19:26.869Z');
INSERT INTO "audit_logs" ("id","tenant_id","actor_user_id","action","target_type","target_id","before_data","after_data","reason","created_at") VALUES(28,1,NULL,'change_password','user','2',NULL,NULL,'password_reset','2026-08-11T15:19:27.326Z');
INSERT INTO "audit_logs" ("id","tenant_id","actor_user_id","action","target_type","target_id","before_data","after_data","reason","created_at") VALUES(29,1,NULL,'change_password','user','3',NULL,NULL,'password_reset','2026-08-11T15:19:27.806Z');
INSERT INTO "audit_logs" ("id","tenant_id","actor_user_id","action","target_type","target_id","before_data","after_data","reason","created_at") VALUES(30,1,NULL,'change_password','user','4',NULL,NULL,'password_reset','2026-08-11T15:19:28.255Z');
INSERT INTO "audit_logs" ("id","tenant_id","actor_user_id","action","target_type","target_id","before_data","after_data","reason","created_at") VALUES(31,1,NULL,'change_password','user','5',NULL,NULL,'password_reset','2026-08-11T15:19:28.736Z');
INSERT INTO "audit_logs" ("id","tenant_id","actor_user_id","action","target_type","target_id","before_data","after_data","reason","created_at") VALUES(32,1,NULL,'change_password','user','6',NULL,NULL,'password_reset','2026-08-11T15:19:29.208Z');
INSERT INTO "audit_logs" ("id","tenant_id","actor_user_id","action","target_type","target_id","before_data","after_data","reason","created_at") VALUES(33,1,NULL,'change_password','user','7',NULL,NULL,'password_reset','2026-08-11T15:19:29.668Z');
INSERT INTO "audit_logs" ("id","tenant_id","actor_user_id","action","target_type","target_id","before_data","after_data","reason","created_at") VALUES(34,1,NULL,'change_password','user','8',NULL,NULL,'password_reset','2026-08-11T15:19:30.121Z');
INSERT INTO "audit_logs" ("id","tenant_id","actor_user_id","action","target_type","target_id","before_data","after_data","reason","created_at") VALUES(35,1,NULL,'change_password','user','9',NULL,NULL,'password_reset','2026-08-11T15:19:30.693Z');
INSERT INTO "audit_logs" ("id","tenant_id","actor_user_id","action","target_type","target_id","before_data","after_data","reason","created_at") VALUES(36,1,NULL,'change_password','user','10',NULL,NULL,'password_reset','2026-08-11T15:19:31.301Z');
INSERT INTO "audit_logs" ("id","tenant_id","actor_user_id","action","target_type","target_id","before_data","after_data","reason","created_at") VALUES(37,1,NULL,'change_password','user','11',NULL,NULL,'password_reset','2026-08-11T15:19:31.821Z');
INSERT INTO "audit_logs" ("id","tenant_id","actor_user_id","action","target_type","target_id","before_data","after_data","reason","created_at") VALUES(38,1,NULL,'create_reservation','reservation','10b990ae-c9e7-40d9-b34b-f04bc104f7df',NULL,NULL,NULL,'2026-08-11T16:00:07.213Z');
CREATE TABLE IF NOT EXISTS "tenant_email_verification_tokens" (id INTEGER PRIMARY KEY AUTOINCREMENT,tenant_id INTEGER NOT NULL,user_id INTEGER NOT NULL,purpose TEXT NOT NULL CHECK(purpose IN('signup','invite')),token_hash TEXT NOT NULL UNIQUE,expires_at TEXT NOT NULL,consumed_at TEXT,created_at TEXT NOT NULL DEFAULT(strftime('%Y-%m-%dT%H:%M:%fZ','now')),FOREIGN KEY(tenant_id,user_id) REFERENCES users(tenant_id,id) ON DELETE CASCADE);
CREATE TABLE IF NOT EXISTS "label_print_logs" (id INTEGER PRIMARY KEY AUTOINCREMENT,tenant_id INTEGER NOT NULL,asset_id INTEGER NOT NULL,printed_by_user_id INTEGER,created_at TEXT NOT NULL DEFAULT(strftime('%Y-%m-%dT%H:%M:%fZ','now')),FOREIGN KEY(tenant_id,asset_id) REFERENCES assets(tenant_id,id),FOREIGN KEY(tenant_id,printed_by_user_id) REFERENCES users(tenant_id,id));
INSERT INTO "label_print_logs" ("id","tenant_id","asset_id","printed_by_user_id","created_at") VALUES(1,1,2,NULL,'2026-08-10T15:21:31.058Z');
CREATE TABLE IF NOT EXISTS "checkout_inspections" (id INTEGER PRIMARY KEY AUTOINCREMENT,tenant_id INTEGER NOT NULL,reservation_id INTEGER NOT NULL,asset_id INTEGER NOT NULL,is_planned INTEGER NOT NULL CHECK(is_planned IN(0,1)),notes TEXT NOT NULL DEFAULT'',inspected_by_user_id INTEGER,created_at TEXT NOT NULL DEFAULT(strftime('%Y-%m-%dT%H:%M:%fZ','now')),FOREIGN KEY(tenant_id,reservation_id) REFERENCES reservations(tenant_id,id),FOREIGN KEY(tenant_id,asset_id) REFERENCES assets(tenant_id,id),FOREIGN KEY(tenant_id,inspected_by_user_id) REFERENCES users(tenant_id,id));
CREATE TABLE IF NOT EXISTS "return_inspections" (id INTEGER PRIMARY KEY AUTOINCREMENT,tenant_id INTEGER NOT NULL,reservation_id INTEGER NOT NULL,asset_id INTEGER NOT NULL,condition_status TEXT NOT NULL CHECK(condition_status IN('good','damaged','missing')),operation_checked INTEGER NOT NULL CHECK(operation_checked IN(0,1)),returned_location_id INTEGER,notes TEXT NOT NULL DEFAULT'',inspector_user_id INTEGER,created_at TEXT NOT NULL DEFAULT(strftime('%Y-%m-%dT%H:%M:%fZ','now')),FOREIGN KEY(tenant_id,reservation_id) REFERENCES reservations(tenant_id,id),FOREIGN KEY(tenant_id,asset_id) REFERENCES assets(tenant_id,id),FOREIGN KEY(tenant_id,returned_location_id) REFERENCES locations(tenant_id,id),FOREIGN KEY(tenant_id,inspector_user_id) REFERENCES users(tenant_id,id));
CREATE TABLE IF NOT EXISTS "access_requests" (id INTEGER PRIMARY KEY AUTOINCREMENT,tenant_id INTEGER NOT NULL,requester_user_id INTEGER NOT NULL,request_type TEXT NOT NULL CHECK(request_type IN('role','permission')),requested_value TEXT NOT NULL,reason TEXT NOT NULL CHECK(length(reason) BETWEEN 1 AND 500),status TEXT NOT NULL DEFAULT'pending' CHECK(status IN('pending','approved','rejected','cancelled')),reviewed_by_user_id INTEGER,review_reason TEXT,created_at TEXT NOT NULL DEFAULT(strftime('%Y-%m-%dT%H:%M:%fZ','now')),reviewed_at TEXT,FOREIGN KEY(tenant_id,requester_user_id) REFERENCES users(tenant_id,id),FOREIGN KEY(tenant_id,reviewed_by_user_id) REFERENCES users(tenant_id,id));
CREATE TABLE IF NOT EXISTS "user_permissions" (tenant_id INTEGER NOT NULL,user_id INTEGER NOT NULL,permission_code TEXT NOT NULL REFERENCES permissions(code),granted_by_user_id INTEGER,created_at TEXT NOT NULL DEFAULT(strftime('%Y-%m-%dT%H:%M:%fZ','now')),PRIMARY KEY(tenant_id,user_id,permission_code),FOREIGN KEY(tenant_id,user_id) REFERENCES users(tenant_id,id),FOREIGN KEY(tenant_id,granted_by_user_id) REFERENCES users(tenant_id,id));
CREATE TABLE IF NOT EXISTS "saved_searches" (id INTEGER PRIMARY KEY AUTOINCREMENT,tenant_id INTEGER NOT NULL,user_id INTEGER NOT NULL,name TEXT NOT NULL CHECK(length(name) BETWEEN 1 AND 100),filters_json TEXT NOT NULL,created_at TEXT NOT NULL DEFAULT(strftime('%Y-%m-%dT%H:%M:%fZ','now')),updated_at TEXT NOT NULL DEFAULT(strftime('%Y-%m-%dT%H:%M:%fZ','now')),UNIQUE(tenant_id,user_id,name),FOREIGN KEY(tenant_id,user_id) REFERENCES users(tenant_id,id));
CREATE TABLE IF NOT EXISTS "notifications" (id INTEGER PRIMARY KEY AUTOINCREMENT,tenant_id INTEGER NOT NULL,user_id INTEGER NOT NULL,notification_type TEXT NOT NULL,target_type TEXT NOT NULL,target_id INTEGER NOT NULL,notification_date TEXT NOT NULL,message TEXT NOT NULL,read_at TEXT,created_at TEXT NOT NULL DEFAULT(strftime('%Y-%m-%dT%H:%M:%fZ','now')),UNIQUE(tenant_id,user_id,notification_type,target_type,target_id,notification_date),FOREIGN KEY(tenant_id,user_id) REFERENCES users(tenant_id,id));
INSERT INTO "notifications" ("id","tenant_id","user_id","notification_type","target_type","target_id","notification_date","message","read_at","created_at") VALUES(1,1,4,'reservation_return','reservation',1,'2026-08-20','明日は横浜港ロケの返却予定日です',NULL,'2026-08-10T06:19:08.022Z');
CREATE TABLE IF NOT EXISTS "notification_settings" (tenant_id INTEGER NOT NULL,user_id INTEGER NOT NULL,notification_type TEXT NOT NULL,days_before INTEGER NOT NULL DEFAULT 1 CHECK(days_before>=0),is_enabled INTEGER NOT NULL DEFAULT 1 CHECK(is_enabled IN(0,1)),PRIMARY KEY(tenant_id,user_id,notification_type),FOREIGN KEY(tenant_id,user_id) REFERENCES users(tenant_id,id));
CREATE TABLE IF NOT EXISTS "idempotency_records" (tenant_id INTEGER NOT NULL,idempotency_key TEXT NOT NULL,user_id INTEGER NOT NULL,request_hash TEXT NOT NULL,response_status INTEGER NOT NULL,response_body TEXT NOT NULL,created_at TEXT NOT NULL DEFAULT(strftime('%Y-%m-%dT%H:%M:%fZ','now')),PRIMARY KEY(tenant_id,idempotency_key),FOREIGN KEY(tenant_id,user_id) REFERENCES users(tenant_id,id));
DELETE FROM sqlite_sequence;
INSERT INTO "sqlite_sequence" ("name","seq") VALUES('d1_migrations',19);
INSERT INTO "sqlite_sequence" ("name","seq") VALUES('login_attempts',43);
INSERT INTO "sqlite_sequence" ("name","seq") VALUES('tenants',1);
INSERT INTO "sqlite_sequence" ("name","seq") VALUES('users',11);
INSERT INTO "sqlite_sequence" ("name","seq") VALUES('categories',6);
INSERT INTO "sqlite_sequence" ("name","seq") VALUES('locations',5);
INSERT INTO "sqlite_sequence" ("name","seq") VALUES('assets',18);
INSERT INTO "sqlite_sequence" ("name","seq") VALUES('projects',3);
INSERT INTO "sqlite_sequence" ("name","seq") VALUES('departments',10);
INSERT INTO "sqlite_sequence" ("name","seq") VALUES('suppliers',1);
INSERT INTO "sqlite_sequence" ("name","seq") VALUES('asset_movements',2);
INSERT INTO "sqlite_sequence" ("name","seq") VALUES('reservations',4);
INSERT INTO "sqlite_sequence" ("name","seq") VALUES('stocktakes',1);
INSERT INTO "sqlite_sequence" ("name","seq") VALUES('stocktake_scans',1);
INSERT INTO "sqlite_sequence" ("name","seq") VALUES('discrepancies',2);
INSERT INTO "sqlite_sequence" ("name","seq") VALUES('budgets',4);
INSERT INTO "sqlite_sequence" ("name","seq") VALUES('purchase_requests',1);
INSERT INTO "sqlite_sequence" ("name","seq") VALUES('planned_assets',1);
INSERT INTO "sqlite_sequence" ("name","seq") VALUES('approvals',1);
INSERT INTO "sqlite_sequence" ("name","seq") VALUES('purchase_orders',1);
INSERT INTO "sqlite_sequence" ("name","seq") VALUES('receipts',0);
INSERT INTO "sqlite_sequence" ("name","seq") VALUES('classification_rules',2);
INSERT INTO "sqlite_sequence" ("name","seq") VALUES('maintenance_records',1);
INSERT INTO "sqlite_sequence" ("name","seq") VALUES('incidents',0);
INSERT INTO "sqlite_sequence" ("name","seq") VALUES('budget_ledger',1);
INSERT INTO "sqlite_sequence" ("name","seq") VALUES('sessions',1);
INSERT INTO "sqlite_sequence" ("name","seq") VALUES('audit_logs',38);
INSERT INTO "sqlite_sequence" ("name","seq") VALUES('tenant_email_verification_tokens',0);
INSERT INTO "sqlite_sequence" ("name","seq") VALUES('label_print_logs',1);
INSERT INTO "sqlite_sequence" ("name","seq") VALUES('checkout_inspections',0);
INSERT INTO "sqlite_sequence" ("name","seq") VALUES('return_inspections',0);
INSERT INTO "sqlite_sequence" ("name","seq") VALUES('access_requests',0);
INSERT INTO "sqlite_sequence" ("name","seq") VALUES('saved_searches',0);
INSERT INTO "sqlite_sequence" ("name","seq") VALUES('notifications',1);
INSERT INTO "sqlite_sequence" ("name","seq") VALUES('platform_users',1);
INSERT INTO "sqlite_sequence" ("name","seq") VALUES('platform_sessions',1);
CREATE INDEX signup_rate_limits_key_index
  ON signup_rate_limits (rate_key, requested_at);
CREATE INDEX platform_sessions_user_index ON platform_sessions (platform_user_id, expires_at);
CREATE INDEX tenants_status_index ON tenants(status, trial_expires_at);
CREATE INDEX users_tenant_index ON users(tenant_id,status,archived_at);
CREATE INDEX assets_tenant_index ON assets(tenant_id,archived_at,status,asset_code);
CREATE INDEX locations_tenant_index ON locations(tenant_id,archived_at,location_code);
CREATE INDEX projects_tenant_index ON projects(tenant_id,starts_at,project_code);
CREATE UNIQUE INDEX users_tenant_id_unique ON users(tenant_id,id);
CREATE UNIQUE INDEX categories_tenant_id_unique ON categories(tenant_id,id);
CREATE UNIQUE INDEX projects_tenant_id_unique ON projects(tenant_id,id);
CREATE UNIQUE INDEX departments_tenant_id_unique ON departments(tenant_id,id);
CREATE UNIQUE INDEX suppliers_tenant_id_unique ON suppliers(tenant_id,id);
CREATE UNIQUE INDEX reservations_tenant_id_unique ON reservations(tenant_id,id);
CREATE INDEX reservations_tenant_index ON reservations(tenant_id,starts_at,ends_at,status);
CREATE UNIQUE INDEX stocktakes_tenant_id_unique ON stocktakes(tenant_id,id);
CREATE UNIQUE INDEX budgets_tenant_id_unique ON budgets(tenant_id,id);
CREATE UNIQUE INDEX purchase_requests_tenant_id_unique ON purchase_requests(tenant_id,id);
CREATE UNIQUE INDEX planned_assets_tenant_id_unique ON planned_assets(tenant_id,id);
CREATE UNIQUE INDEX purchase_orders_tenant_id_unique ON purchase_orders(tenant_id,id);
CREATE INDEX sessions_user_id_index ON sessions(tenant_id,user_id,expires_at);
CREATE INDEX audit_logs_tenant_index ON audit_logs(tenant_id,created_at DESC);
CREATE INDEX tenant_email_verification_tokens_active_index ON tenant_email_verification_tokens(token_hash,expires_at,consumed_at);
CREATE INDEX checkout_inspections_reservation_index ON checkout_inspections(tenant_id,reservation_id,created_at);
CREATE INDEX access_requests_requester_index ON access_requests(tenant_id,requester_user_id,status,created_at DESC);
CREATE INDEX saved_searches_user_index ON saved_searches(tenant_id,user_id,name);
CREATE INDEX notifications_tenant_index ON notifications(tenant_id,user_id,read_at);

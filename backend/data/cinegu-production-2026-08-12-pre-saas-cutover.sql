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
, password_algorithm TEXT NOT NULL DEFAULT 'scrypt'
  CHECK (password_algorithm IN ('scrypt', 'pbkdf2_sha256')), password_reset_required INTEGER NOT NULL DEFAULT 0
  CHECK (password_reset_required IN (0, 1)));
INSERT INTO "users" ("id","user_id","display_name","password_hash","password_salt","status","avatar_key","failed_login_count","locked_until","last_login_at","created_at","updated_at","archived_at","password_algorithm","password_reset_required") VALUES(1,'admin.cinegu','綾瀬 管理','441a4e01e75d21d1d6581512ed2b5cc2953da409df970581000f9a99219c88d0','64fa5872c12af3a0d03a3a286e453967','active','cat',0,NULL,'2026-08-11T16:10:16.268Z','2026-08-10T06:19:07.826Z','2026-08-11T16:10:16.268Z',NULL,'pbkdf2_sha256',0);
INSERT INTO "users" ("id","user_id","display_name","password_hash","password_salt","status","avatar_key","failed_login_count","locked_until","last_login_at","created_at","updated_at","archived_at","password_algorithm","password_reset_required") VALUES(2,'manager.cinegu','椎名 機材','919585cbcbffe3a8cea704b9db988af98c21136b7880c1619c5c360985f42c79','aa3740f9228d1dc69f6efad3d92e022c','active','chicken',0,NULL,'2026-08-11T16:10:18.547Z','2026-08-10T06:19:07.878Z','2026-08-11T16:10:18.547Z',NULL,'pbkdf2_sha256',0);
INSERT INTO "users" ("id","user_id","display_name","password_hash","password_salt","status","avatar_key","failed_login_count","locked_until","last_login_at","created_at","updated_at","archived_at","password_algorithm","password_reset_required") VALUES(3,'buyer.cinegu','水野 購買','7fad8130d835742e20955f1560ce2a25988b5fcadceac69f1566a5e2287094a3','38b72d690be18b4026ec41fa2450130e','active','fox',0,NULL,'2026-08-11T16:10:19.051Z','2026-08-10T06:19:07.926Z','2026-08-11T16:10:19.051Z',NULL,'pbkdf2_sha256',0);
INSERT INTO "users" ("id","user_id","display_name","password_hash","password_salt","status","avatar_key","failed_login_count","locked_until","last_login_at","created_at","updated_at","archived_at","password_algorithm","password_reset_required") VALUES(4,'operator.cinegu','東雲 撮影','984b32f203faa7059e6e7b92086050737df028336a6e2504f000e7bcf22d9174','d436547f34a0da5819296fb011e2aca9','active','penguin',0,NULL,'2026-08-11T15:19:28.381Z','2026-08-10T06:19:07.976Z','2026-08-11T15:19:28.381Z',NULL,'pbkdf2_sha256',0);
INSERT INTO "users" ("id","user_id","display_name","password_hash","password_salt","status","avatar_key","failed_login_count","locked_until","last_login_at","created_at","updated_at","archived_at","password_algorithm","password_reset_required") VALUES(5,'audit.cinegu','真壁 監査','3f9e13a88f330734e2bdc0d0ba0db0c903740d0dc9239bafe91212774e86e2ee','0e70b11ae5ba3f27ba2c95fbdbec15cd','active','bear',0,NULL,'2026-08-11T16:10:19.513Z','2026-08-10T06:19:08.020Z','2026-08-11T16:10:19.513Z',NULL,'pbkdf2_sha256',0);
INSERT INTO "users" ("id","user_id","display_name","password_hash","password_salt","status","avatar_key","failed_login_count","locked_until","last_login_at","created_at","updated_at","archived_at","password_algorithm","password_reset_required") VALUES(6,'user.kyomaxcoffee115','kyo','11b5cdb3f7334ad6f0266582cd2de2892ba911f233e90b29a0d6a454498a8f59','a230b87261449eb27d8649e0395ffd88','active','cat',0,NULL,'2026-08-11T15:19:29.339Z','2026-08-10T10:43:17.024Z','2026-08-11T15:19:29.339Z',NULL,'pbkdf2_sha256',0);
INSERT INTO "users" ("id","user_id","display_name","password_hash","password_salt","status","avatar_key","failed_login_count","locked_until","last_login_at","created_at","updated_at","archived_at","password_algorithm","password_reset_required") VALUES(7,'lighting.cinegu','白石 照明','707301d66c64d075d666f72310df141b09886590d3f110b915d9520a0fc922b5','5818ad1210ae58fb948c03f1d1a00380','active','cat',0,NULL,'2026-08-11T15:19:29.801Z','2026-08-10T16:28:33.449Z','2026-08-11T15:19:29.801Z',NULL,'pbkdf2_sha256',0);
INSERT INTO "users" ("id","user_id","display_name","password_hash","password_salt","status","avatar_key","failed_login_count","locked_until","last_login_at","created_at","updated_at","archived_at","password_algorithm","password_reset_required") VALUES(8,'sound.cinegu','音羽 録音','7b7e662d9924e0149fd572eecafeb53c3449ab93f191fd8a4f492af6834f43b3','6b420cb898aecaf5c8e02b4e25089fe3','active','cat',0,NULL,'2026-08-11T15:19:30.261Z','2026-08-10T16:28:33.449Z','2026-08-11T15:19:30.261Z',NULL,'pbkdf2_sha256',0);
INSERT INTO "users" ("id","user_id","display_name","password_hash","password_salt","status","avatar_key","failed_login_count","locked_until","last_login_at","created_at","updated_at","archived_at","password_algorithm","password_reset_required") VALUES(9,'producer.cinegu','高城 制作','47d0e699f010ea59415691a9f2b056dedb9a1ab7462c29f0fb0224c73d325573','c97d6c7f565b51e5d141417264d326a7','active','cat',0,NULL,'2026-08-11T15:19:30.851Z','2026-08-10T16:28:33.449Z','2026-08-11T15:19:30.851Z',NULL,'pbkdf2_sha256',0);
INSERT INTO "users" ("id","user_id","display_name","password_hash","password_salt","status","avatar_key","failed_login_count","locked_until","last_login_at","created_at","updated_at","archived_at","password_algorithm","password_reset_required") VALUES(10,'osaka.camera','難波 撮影','c25860de38c207f2f224071bbce3c8ccc442a6fc0cf0544f3f3c168631021b33','da99142b353f6ee76c3afbaf2f470ed0','active','cat',0,NULL,'2026-08-11T15:19:31.466Z','2026-08-10T16:28:33.450Z','2026-08-11T15:19:31.466Z',NULL,'pbkdf2_sha256',0);
INSERT INTO "users" ("id","user_id","display_name","password_hash","password_salt","status","avatar_key","failed_login_count","locked_until","last_login_at","created_at","updated_at","archived_at","password_algorithm","password_reset_required") VALUES(11,'rental.cinegu','有明 貸出','bd5ceaeddf0bc6619ed025c5ab2af8a6892ae02fb30586d91cd51899f3792982','ff2723680d5ee7b9b6e9f56a466a7a6b','active','cat',0,NULL,'2026-08-11T15:19:31.974Z','2026-08-10T16:28:33.450Z','2026-08-11T15:19:31.974Z',NULL,'pbkdf2_sha256',0);
CREATE TABLE user_roles (
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  role_code TEXT NOT NULL REFERENCES roles(code) ON DELETE RESTRICT,
  PRIMARY KEY (user_id, role_code)
);
INSERT INTO "user_roles" ("user_id","role_code") VALUES(1,'admin');
INSERT INTO "user_roles" ("user_id","role_code") VALUES(2,'asset_manager');
INSERT INTO "user_roles" ("user_id","role_code") VALUES(3,'purchaser_approver');
INSERT INTO "user_roles" ("user_id","role_code") VALUES(4,'user');
INSERT INTO "user_roles" ("user_id","role_code") VALUES(5,'auditor');
INSERT INTO "user_roles" ("user_id","role_code") VALUES(6,'user');
INSERT INTO "user_roles" ("user_id","role_code") VALUES(7,'asset_manager');
INSERT INTO "user_roles" ("user_id","role_code") VALUES(8,'asset_manager');
INSERT INTO "user_roles" ("user_id","role_code") VALUES(9,'user');
INSERT INTO "user_roles" ("user_id","role_code") VALUES(10,'user');
INSERT INTO "user_roles" ("user_id","role_code") VALUES(11,'asset_manager');
CREATE TABLE sessions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  token_hash TEXT NOT NULL UNIQUE,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  revoked_at TEXT
);
INSERT INTO "sessions" ("id","token_hash","user_id","expires_at","created_at","revoked_at") VALUES(1,'c486fd4cbe66d422ff83d2f86d4cc62c83eafb675b1f7388e8aebc3f42912682',1,'2026-08-12T02:47:42.725Z','2026-08-11T14:47:42.745Z','2026-08-11T14:47:43.964Z');
INSERT INTO "sessions" ("id","token_hash","user_id","expires_at","created_at","revoked_at") VALUES(2,'02494535f30566acdf1605ffdea7c30fae08f57207a3f547471bdf2becb199f8',1,'2026-08-12T02:49:02.037Z','2026-08-11T14:49:02.062Z','2026-08-11T14:49:02.309Z');
INSERT INTO "sessions" ("id","token_hash","user_id","expires_at","created_at","revoked_at") VALUES(3,'c98231d2c3a27cbf0d453cd56856537b40ddcd6721b9aae4176dc7fe27281ce2',1,'2026-08-12T02:59:45.769Z','2026-08-11T14:59:45.793Z','2026-08-11T14:59:45.977Z');
INSERT INTO "sessions" ("id","token_hash","user_id","expires_at","created_at","revoked_at") VALUES(4,'deb93885a0357349cc7d67a7ba51214a6110901f6206ac2253ee16fb34328283',1,'2026-08-12T03:07:59.302Z','2026-08-11T15:07:59.333Z','2026-08-11T15:19:26.827Z');
INSERT INTO "sessions" ("id","token_hash","user_id","expires_at","created_at","revoked_at") VALUES(5,'db092b4117dbdcb15da45c081528f76dc97e61557578a9f9223a1e153015e8ea',1,'2026-08-12T03:19:26.607Z','2026-08-11T15:19:26.634Z','2026-08-11T15:19:26.827Z');
INSERT INTO "sessions" ("id","token_hash","user_id","expires_at","created_at","revoked_at") VALUES(6,'beb24af425fb639d918a77821f98075d882dffdd00330193ebe08cfa54471138',1,'2026-08-12T03:19:26.960Z','2026-08-11T15:19:26.977Z','2026-08-11T15:19:27.071Z');
INSERT INTO "sessions" ("id","token_hash","user_id","expires_at","created_at","revoked_at") VALUES(7,'4add6f8542121c9a85c64109b86c592504289427bc88edfd6e75f7cc22eac475',2,'2026-08-12T03:19:27.152Z','2026-08-11T15:19:27.159Z','2026-08-11T15:19:27.305Z');
INSERT INTO "sessions" ("id","token_hash","user_id","expires_at","created_at","revoked_at") VALUES(8,'20a907a61abdb2ee064bc3a872c8d0bdaf23be76ae01b8b18a2c1716d72d43c1',2,'2026-08-12T03:19:27.433Z','2026-08-11T15:19:27.431Z','2026-08-11T15:19:27.540Z');
INSERT INTO "sessions" ("id","token_hash","user_id","expires_at","created_at","revoked_at") VALUES(9,'4891bd02b8b5c2b1fd0be8188dda9fb48fead401c784e68c9495eb199f2195c2',3,'2026-08-12T03:19:27.627Z','2026-08-11T15:19:27.620Z','2026-08-11T15:19:27.787Z');
INSERT INTO "sessions" ("id","token_hash","user_id","expires_at","created_at","revoked_at") VALUES(10,'a361d92bec85d4e9630092a54ddb72c3364736f7c8b9c26f57ffd2c667f37d5c',3,'2026-08-12T03:19:27.926Z','2026-08-11T15:19:27.913Z','2026-08-11T15:19:28.031Z');
INSERT INTO "sessions" ("id","token_hash","user_id","expires_at","created_at","revoked_at") VALUES(11,'55572ba8e066e1b07d520fc85c31aa7a52be1345036f950046699a23bd374fcf',4,'2026-08-12T03:19:28.111Z','2026-08-11T15:19:28.092Z','2026-08-11T15:19:28.261Z');
INSERT INTO "sessions" ("id","token_hash","user_id","expires_at","created_at","revoked_at") VALUES(12,'2ab1960c42d145b039e3f5368e0a18f4ab75a3a830ae6d2c55f8273337d2aa64',4,'2026-08-12T03:19:28.381Z','2026-08-11T15:19:28.358Z','2026-08-11T15:19:28.482Z');
INSERT INTO "sessions" ("id","token_hash","user_id","expires_at","created_at","revoked_at") VALUES(13,'49edb24b319f1c094444f631b413c006fe1ba3eec02d53a2c7a261c2b2d3dc42',5,'2026-08-12T03:19:28.569Z','2026-08-11T15:19:28.546Z','2026-08-11T15:19:28.728Z');
INSERT INTO "sessions" ("id","token_hash","user_id","expires_at","created_at","revoked_at") VALUES(14,'32e8850244b7f674dd8504894e1daea0315ff3e3fe290631fa118aa864cdeb18',5,'2026-08-12T03:19:28.861Z','2026-08-11T15:19:28.845Z','2026-08-11T15:19:28.974Z');
INSERT INTO "sessions" ("id","token_hash","user_id","expires_at","created_at","revoked_at") VALUES(15,'a8e9c0f3b8c8e5559b00a46d2e2eccdfe4a81a21b2c59ca86e44d945c0e6f292',6,'2026-08-12T03:19:29.054Z','2026-08-11T15:19:29.027Z','2026-08-11T15:19:29.201Z');
INSERT INTO "sessions" ("id","token_hash","user_id","expires_at","created_at","revoked_at") VALUES(16,'4e40443ba54aa45f7f544daf860fd656f05a21ed1f2520f899c98a42f4cad518',6,'2026-08-12T03:19:29.339Z','2026-08-11T15:19:29.311Z','2026-08-11T15:19:29.439Z');
INSERT INTO "sessions" ("id","token_hash","user_id","expires_at","created_at","revoked_at") VALUES(17,'564e216e71aaab4c2951bce97af3a9e4c82cbdecac062ce439c6a465fcfa13ac',7,'2026-08-12T03:19:29.519Z','2026-08-11T15:19:29.485Z','2026-08-11T15:19:29.667Z');
INSERT INTO "sessions" ("id","token_hash","user_id","expires_at","created_at","revoked_at") VALUES(18,'807cb199c2f2c95cb593abb9186cf382afce3dca79591bd0ad4b71bef0008f88',7,'2026-08-12T03:19:29.801Z','2026-08-11T15:19:29.768Z','2026-08-11T15:19:29.912Z');
INSERT INTO "sessions" ("id","token_hash","user_id","expires_at","created_at","revoked_at") VALUES(19,'0dabeec00372667755883feecd00e24a317e4f8943560d658774a0234bb3aa60',8,'2026-08-12T03:19:29.990Z','2026-08-11T15:19:29.952Z','2026-08-11T15:19:30.140Z');
INSERT INTO "sessions" ("id","token_hash","user_id","expires_at","created_at","revoked_at") VALUES(20,'8d3f8b6014b0fb9e51c5dbeb28000fa2a860e2088c75e0c471aa86e1e3ff2a1e',8,'2026-08-12T03:19:30.261Z','2026-08-11T15:19:30.221Z','2026-08-11T15:19:30.406Z');
INSERT INTO "sessions" ("id","token_hash","user_id","expires_at","created_at","revoked_at") VALUES(21,'7c1c627c292352a60a2e337bc0680e4693e99fb956ce086004eb75d660fe3fc1',9,'2026-08-12T03:19:30.539Z','2026-08-11T15:19:30.517Z','2026-08-11T15:19:30.697Z');
INSERT INTO "sessions" ("id","token_hash","user_id","expires_at","created_at","revoked_at") VALUES(22,'f7b4d93623da4e72d00088220f4c9ba629098cb9e09d0a73e8e9b355096c8ce5',9,'2026-08-12T03:19:30.851Z','2026-08-11T15:19:30.818Z','2026-08-11T15:19:31.019Z');
INSERT INTO "sessions" ("id","token_hash","user_id","expires_at","created_at","revoked_at") VALUES(23,'22d5bfb221cfdc10b88e3c12c60d5a57d41ff88001af3121a2c32067b0ff052c',10,'2026-08-12T03:19:31.156Z','2026-08-11T15:19:31.131Z','2026-08-11T15:19:31.305Z');
INSERT INTO "sessions" ("id","token_hash","user_id","expires_at","created_at","revoked_at") VALUES(24,'c12c58224a523acd8d71d94402783fa875bfc5e6f29d5e21a5109964a61b0aa6',10,'2026-08-12T03:19:31.466Z','2026-08-11T15:19:31.439Z','2026-08-11T15:19:31.560Z');
INSERT INTO "sessions" ("id","token_hash","user_id","expires_at","created_at","revoked_at") VALUES(25,'5afbd2ba73e07e9fdc658cd1d522d2b25d1c1cb6e56e39391cd30cfad75935a4',11,'2026-08-12T03:19:31.668Z','2026-08-11T15:19:31.641Z','2026-08-11T15:19:31.821Z');
INSERT INTO "sessions" ("id","token_hash","user_id","expires_at","created_at","revoked_at") VALUES(26,'dd9ac773836eb10f2f295935431fba76531a1072988b3fb9d4487594423ab1c5',11,'2026-08-12T03:19:31.974Z','2026-08-11T15:19:31.953Z','2026-08-11T15:19:32.151Z');
INSERT INTO "sessions" ("id","token_hash","user_id","expires_at","created_at","revoked_at") VALUES(27,'3448254c2b2fa3a40094bcfa37bb191af34c78b173ccb8e59bfab01587135273',1,'2026-08-12T03:45:44.154Z','2026-08-11T15:45:44.174Z','2026-08-11T15:47:05.060Z');
INSERT INTO "sessions" ("id","token_hash","user_id","expires_at","created_at","revoked_at") VALUES(28,'963fe7f5243bf2af96aca08115c6f1737d522a81f8ad3eb8f1eb419df7db1f23',5,'2026-08-12T03:47:29.553Z','2026-08-11T15:47:29.581Z','2026-08-11T15:48:11.913Z');
INSERT INTO "sessions" ("id","token_hash","user_id","expires_at","created_at","revoked_at") VALUES(29,'5b01d9df01394571c70b6b6d15659a0694bb4b43e96265d1201b604492f5d59a',1,'2026-08-12T03:58:16.677Z','2026-08-11T15:58:16.699Z',NULL);
INSERT INTO "sessions" ("id","token_hash","user_id","expires_at","created_at","revoked_at") VALUES(30,'8c88b1ddce131b0c62c11ef3a79fd3a35c50f5956aa5c9fe8908c78704c4eead',1,'2026-08-12T04:05:04.694Z','2026-08-11T16:05:04.715Z',NULL);
INSERT INTO "sessions" ("id","token_hash","user_id","expires_at","created_at","revoked_at") VALUES(31,'ceffbfbef7dbf8954327d3f9a042e499bb0da0f7002a469f7bab0ab42db1d989',1,'2026-08-12T04:07:21.582Z','2026-08-11T16:07:21.603Z','2026-08-11T16:07:22.652Z');
INSERT INTO "sessions" ("id","token_hash","user_id","expires_at","created_at","revoked_at") VALUES(32,'14e29c2b5b091cb37fd8995cf895cf60a9651211be8aed9a484ec2739515bdd5',1,'2026-08-12T04:09:16.835Z','2026-08-11T16:09:16.860Z','2026-08-11T16:09:17.533Z');
INSERT INTO "sessions" ("id","token_hash","user_id","expires_at","created_at","revoked_at") VALUES(33,'767d0bff46aff04c847d609be0870e816a965833d91775faa8f2ddc326cd5b49',1,'2026-08-12T04:09:35.330Z','2026-08-11T16:09:35.359Z','2026-08-11T16:09:35.766Z');
INSERT INTO "sessions" ("id","token_hash","user_id","expires_at","created_at","revoked_at") VALUES(34,'115f592b648c6e2b9c91ef949b492ad86e3dd08e9913b8ad660d533b4784961f',1,'2026-08-12T04:10:16.268Z','2026-08-11T16:10:16.316Z','2026-08-11T16:10:18.461Z');
INSERT INTO "sessions" ("id","token_hash","user_id","expires_at","created_at","revoked_at") VALUES(35,'67462ad8e3750993fdfb4e75f413a290fab4a2c3e00adfd52c74c9ead221f1ac',2,'2026-08-12T04:10:18.547Z','2026-08-11T16:10:18.569Z','2026-08-11T16:10:18.964Z');
INSERT INTO "sessions" ("id","token_hash","user_id","expires_at","created_at","revoked_at") VALUES(36,'c3b51206e65961e97ee0fe655f6ec3635d9b6482776d21e469070de6619bc646',3,'2026-08-12T04:10:19.051Z','2026-08-11T16:10:19.028Z','2026-08-11T16:10:19.399Z');
INSERT INTO "sessions" ("id","token_hash","user_id","expires_at","created_at","revoked_at") VALUES(37,'f920bd15f21fd795e07becfac7fc73289f63ad715cfa56174bc428b72ae4db9b',5,'2026-08-12T04:10:19.513Z','2026-08-11T16:10:19.479Z','2026-08-11T16:10:20.020Z');
CREATE TABLE login_attempts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_identifier TEXT NOT NULL,
  succeeded INTEGER NOT NULL CHECK (succeeded IN (0, 1)),
  occurred_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
INSERT INTO "login_attempts" ("id","user_identifier","succeeded","occurred_at") VALUES(1,'admin.cinegu',1,'2026-08-11T14:47:42.349Z');
INSERT INTO "login_attempts" ("id","user_identifier","succeeded","occurred_at") VALUES(2,'admin.cinegu',1,'2026-08-11T14:49:01.763Z');
INSERT INTO "login_attempts" ("id","user_identifier","succeeded","occurred_at") VALUES(3,'admin.cinegu',1,'2026-08-11T14:59:45.496Z');
INSERT INTO "login_attempts" ("id","user_identifier","succeeded","occurred_at") VALUES(4,'admin.cinegu',0,'2026-08-11T15:03:23.747Z');
INSERT INTO "login_attempts" ("id","user_identifier","succeeded","occurred_at") VALUES(5,'admin.cinegu',0,'2026-08-11T15:03:31.069Z');
INSERT INTO "login_attempts" ("id","user_identifier","succeeded","occurred_at") VALUES(6,'admin.cinegu',0,'2026-08-11T15:05:29.156Z');
INSERT INTO "login_attempts" ("id","user_identifier","succeeded","occurred_at") VALUES(7,'admin.cinegu',1,'2026-08-11T15:07:59.053Z');
INSERT INTO "login_attempts" ("id","user_identifier","succeeded","occurred_at") VALUES(8,'admin.cinegu',1,'2026-08-11T15:19:26.312Z');
INSERT INTO "login_attempts" ("id","user_identifier","succeeded","occurred_at") VALUES(9,'admin.cinegu',1,'2026-08-11T15:19:26.954Z');
INSERT INTO "login_attempts" ("id","user_identifier","succeeded","occurred_at") VALUES(10,'manager.cinegu',1,'2026-08-11T15:19:27.137Z');
INSERT INTO "login_attempts" ("id","user_identifier","succeeded","occurred_at") VALUES(11,'manager.cinegu',1,'2026-08-11T15:19:27.408Z');
INSERT INTO "login_attempts" ("id","user_identifier","succeeded","occurred_at") VALUES(12,'buyer.cinegu',1,'2026-08-11T15:19:27.598Z');
INSERT INTO "login_attempts" ("id","user_identifier","succeeded","occurred_at") VALUES(13,'buyer.cinegu',1,'2026-08-11T15:19:27.888Z');
INSERT INTO "login_attempts" ("id","user_identifier","succeeded","occurred_at") VALUES(14,'operator.cinegu',1,'2026-08-11T15:19:28.070Z');
INSERT INTO "login_attempts" ("id","user_identifier","succeeded","occurred_at") VALUES(15,'operator.cinegu',1,'2026-08-11T15:19:28.337Z');
INSERT INTO "login_attempts" ("id","user_identifier","succeeded","occurred_at") VALUES(16,'audit.cinegu',1,'2026-08-11T15:19:28.522Z');
INSERT INTO "login_attempts" ("id","user_identifier","succeeded","occurred_at") VALUES(17,'audit.cinegu',1,'2026-08-11T15:19:28.823Z');
INSERT INTO "login_attempts" ("id","user_identifier","succeeded","occurred_at") VALUES(18,'user.kyomaxcoffee115',1,'2026-08-11T15:19:29.005Z');
INSERT INTO "login_attempts" ("id","user_identifier","succeeded","occurred_at") VALUES(19,'user.kyomaxcoffee115',1,'2026-08-11T15:19:29.287Z');
INSERT INTO "login_attempts" ("id","user_identifier","succeeded","occurred_at") VALUES(20,'lighting.cinegu',1,'2026-08-11T15:19:29.464Z');
INSERT INTO "login_attempts" ("id","user_identifier","succeeded","occurred_at") VALUES(21,'lighting.cinegu',1,'2026-08-11T15:19:29.746Z');
INSERT INTO "login_attempts" ("id","user_identifier","succeeded","occurred_at") VALUES(22,'sound.cinegu',1,'2026-08-11T15:19:29.928Z');
INSERT INTO "login_attempts" ("id","user_identifier","succeeded","occurred_at") VALUES(23,'sound.cinegu',1,'2026-08-11T15:19:30.197Z');
INSERT INTO "login_attempts" ("id","user_identifier","succeeded","occurred_at") VALUES(24,'producer.cinegu',1,'2026-08-11T15:19:30.494Z');
INSERT INTO "login_attempts" ("id","user_identifier","succeeded","occurred_at") VALUES(25,'producer.cinegu',1,'2026-08-11T15:19:30.796Z');
INSERT INTO "login_attempts" ("id","user_identifier","succeeded","occurred_at") VALUES(26,'osaka.camera',1,'2026-08-11T15:19:31.108Z');
INSERT INTO "login_attempts" ("id","user_identifier","succeeded","occurred_at") VALUES(27,'osaka.camera',1,'2026-08-11T15:19:31.417Z');
INSERT INTO "login_attempts" ("id","user_identifier","succeeded","occurred_at") VALUES(28,'rental.cinegu',1,'2026-08-11T15:19:31.617Z');
INSERT INTO "login_attempts" ("id","user_identifier","succeeded","occurred_at") VALUES(29,'rental.cinegu',1,'2026-08-11T15:19:31.929Z');
INSERT INTO "login_attempts" ("id","user_identifier","succeeded","occurred_at") VALUES(30,'admin.cinegu',1,'2026-08-11T15:45:43.845Z');
INSERT INTO "login_attempts" ("id","user_identifier","succeeded","occurred_at") VALUES(31,'audit.cinegu',0,'2026-08-11T15:47:24.457Z');
INSERT INTO "login_attempts" ("id","user_identifier","succeeded","occurred_at") VALUES(32,'audit.cinegu',1,'2026-08-11T15:47:29.557Z');
INSERT INTO "login_attempts" ("id","user_identifier","succeeded","occurred_at") VALUES(33,'admin.cinegu',1,'2026-08-11T15:58:16.427Z');
INSERT INTO "login_attempts" ("id","user_identifier","succeeded","occurred_at") VALUES(34,'admin.cinegu',1,'2026-08-11T16:05:04.446Z');
INSERT INTO "login_attempts" ("id","user_identifier","succeeded","occurred_at") VALUES(35,'admin.cinegu',1,'2026-08-11T16:07:21.314Z');
INSERT INTO "login_attempts" ("id","user_identifier","succeeded","occurred_at") VALUES(36,'admin.cinegu',1,'2026-08-11T16:09:16.585Z');
INSERT INTO "login_attempts" ("id","user_identifier","succeeded","occurred_at") VALUES(37,'admin.cinegu',1,'2026-08-11T16:09:35.335Z');
INSERT INTO "login_attempts" ("id","user_identifier","succeeded","occurred_at") VALUES(38,'admin.cinegu',1,'2026-08-11T16:10:16.289Z');
INSERT INTO "login_attempts" ("id","user_identifier","succeeded","occurred_at") VALUES(39,'manager.cinegu',1,'2026-08-11T16:10:18.536Z');
INSERT INTO "login_attempts" ("id","user_identifier","succeeded","occurred_at") VALUES(40,'buyer.cinegu',1,'2026-08-11T16:10:19.005Z');
INSERT INTO "login_attempts" ("id","user_identifier","succeeded","occurred_at") VALUES(41,'audit.cinegu',1,'2026-08-11T16:10:19.457Z');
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
INSERT INTO "audit_logs" ("id","actor_user_id","action","target_type","target_id","before_data","after_data","reason","created_at") VALUES(1,1,'seed_database','system','initial',NULL,NULL,'業務デモデータ作成','2026-08-10T06:19:08.022Z');
INSERT INTO "audit_logs" ("id","actor_user_id","action","target_type","target_id","before_data","after_data","reason","created_at") VALUES(2,1,'reset_admin_password','user','1',NULL,NULL,'CLIでの管理者パスワード再設定','2026-08-10T06:31:23.670Z');
INSERT INTO "audit_logs" ("id","actor_user_id","action","target_type","target_id","before_data","after_data","reason","created_at") VALUES(3,1,'reset_admin_password','user','1',NULL,NULL,'CLIでの管理者パスワード再設定','2026-08-10T06:35:38.362Z');
INSERT INTO "audit_logs" ("id","actor_user_id","action","target_type","target_id","before_data","after_data","reason","created_at") VALUES(4,1,'login','user','1',NULL,NULL,NULL,'2026-08-10T06:36:03.383Z');
INSERT INTO "audit_logs" ("id","actor_user_id","action","target_type","target_id","before_data","after_data","reason","created_at") VALUES(5,1,'logout','user','1',NULL,NULL,NULL,'2026-08-10T06:38:55.118Z');
INSERT INTO "audit_logs" ("id","actor_user_id","action","target_type","target_id","before_data","after_data","reason","created_at") VALUES(6,1,'login','user','1',NULL,NULL,NULL,'2026-08-10T06:38:56.608Z');
INSERT INTO "audit_logs" ("id","actor_user_id","action","target_type","target_id","before_data","after_data","reason","created_at") VALUES(7,1,'reset_admin_password','user','1',NULL,NULL,'CLIでの管理者パスワード再設定','2026-08-10T06:57:18.791Z');
INSERT INTO "audit_logs" ("id","actor_user_id","action","target_type","target_id","before_data","after_data","reason","created_at") VALUES(8,1,'login','user','1',NULL,NULL,NULL,'2026-08-10T07:02:34.736Z');
INSERT INTO "audit_logs" ("id","actor_user_id","action","target_type","target_id","before_data","after_data","reason","created_at") VALUES(9,1,'login','user','1',NULL,NULL,NULL,'2026-08-10T07:12:47.285Z');
INSERT INTO "audit_logs" ("id","actor_user_id","action","target_type","target_id","before_data","after_data","reason","created_at") VALUES(10,1,'login','user','1',NULL,NULL,NULL,'2026-08-10T10:39:33.158Z');
INSERT INTO "audit_logs" ("id","actor_user_id","action","target_type","target_id","before_data","after_data","reason","created_at") VALUES(11,1,'login','user','1',NULL,NULL,NULL,'2026-08-10T10:40:08.822Z');
INSERT INTO "audit_logs" ("id","actor_user_id","action","target_type","target_id","before_data","after_data","reason","created_at") VALUES(12,1,'logout','user','1',NULL,NULL,NULL,'2026-08-10T10:40:45.602Z');
INSERT INTO "audit_logs" ("id","actor_user_id","action","target_type","target_id","before_data","after_data","reason","created_at") VALUES(13,1,'login','user','1',NULL,NULL,NULL,'2026-08-10T10:40:51.136Z');
INSERT INTO "audit_logs" ("id","actor_user_id","action","target_type","target_id","before_data","after_data","reason","created_at") VALUES(14,1,'create_user','user','6',NULL,'{"user_id":"user.kyomaxcoffee115","display_name":"kyo","roles":["user"]}',NULL,'2026-08-10T10:43:17.025Z');
INSERT INTO "audit_logs" ("id","actor_user_id","action","target_type","target_id","before_data","after_data","reason","created_at") VALUES(15,1,'update_user_status','user','6','{"status":"active"}','{"id":6,"status":"suspended","revoked_sessions":0}',NULL,'2026-08-10T10:43:29.702Z');
INSERT INTO "audit_logs" ("id","actor_user_id","action","target_type","target_id","before_data","after_data","reason","created_at") VALUES(16,1,'update_user_status','user','6','{"status":"suspended"}','{"id":6,"status":"active","revoked_sessions":0}',NULL,'2026-08-10T10:43:33.247Z');
INSERT INTO "audit_logs" ("id","actor_user_id","action","target_type","target_id","before_data","after_data","reason","created_at") VALUES(17,6,'login','user','6',NULL,NULL,NULL,'2026-08-10T10:44:02.356Z');
INSERT INTO "audit_logs" ("id","actor_user_id","action","target_type","target_id","before_data","after_data","reason","created_at") VALUES(18,1,'update_user_status','user','6','{"status":"active"}','{"id":6,"status":"suspended","revoked_sessions":1}',NULL,'2026-08-10T10:44:27.788Z');
INSERT INTO "audit_logs" ("id","actor_user_id","action","target_type","target_id","before_data","after_data","reason","created_at") VALUES(19,1,'update_user_status','user','6','{"status":"suspended"}','{"id":6,"status":"active","revoked_sessions":0}',NULL,'2026-08-10T10:44:43.494Z');
INSERT INTO "audit_logs" ("id","actor_user_id","action","target_type","target_id","before_data","after_data","reason","created_at") VALUES(20,6,'login','user','6',NULL,NULL,NULL,'2026-08-10T10:44:57.549Z');
INSERT INTO "audit_logs" ("id","actor_user_id","action","target_type","target_id","before_data","after_data","reason","created_at") VALUES(21,1,'revoke_session','session','9',NULL,NULL,NULL,'2026-08-10T10:45:10.672Z');
INSERT INTO "audit_logs" ("id","actor_user_id","action","target_type","target_id","before_data","after_data","reason","created_at") VALUES(22,1,'create_asset','asset','6',NULL,'{"id":6,"asset_code":"CG-000006","name":"s5","short_name":"keigocam","manufacturer":"panasonic","model_number":"lumix-s5","serial_number":"00005","category_id":null,"category_name":null,"category_source":"unclassified","status":"available","location_id":4,"location_name":"撮影準備室","acquired_on":null,"purchase_amount":null,"warranty_expires_on":null,"insurance_expires_on":null,"next_inspection_on":null,"notes":"","version":1,"created_at":"2026-08-10T10:48:06.586Z","updated_at":"2026-08-10T10:48:06.586Z","archived_at":null}',NULL,'2026-08-10T10:48:06.586Z');
INSERT INTO "audit_logs" ("id","actor_user_id","action","target_type","target_id","before_data","after_data","reason","created_at") VALUES(23,1,'login','user','1',NULL,NULL,NULL,'2026-08-10T15:08:30.594Z');
INSERT INTO "audit_logs" ("id","actor_user_id","action","target_type","target_id","before_data","after_data","reason","created_at") VALUES(24,1,'print_asset_labels','asset_label','2',NULL,'{"asset_ids":[2]}',NULL,'2026-08-10T15:21:31.059Z');
INSERT INTO "audit_logs" ("id","actor_user_id","action","target_type","target_id","before_data","after_data","reason","created_at") VALUES(25,1,'seed_enterprise_additions','system','enterprise-demo',NULL,NULL,'既存データを保持して大企業向けデモデータを追加','2026-08-10T16:28:33.455Z');
INSERT INTO "audit_logs" ("id","actor_user_id","action","target_type","target_id","before_data","after_data","reason","created_at") VALUES(26,1,'login','user','1',NULL,NULL,NULL,'2026-08-10T16:40:27.088Z');
INSERT INTO "audit_logs" ("id","actor_user_id","action","target_type","target_id","before_data","after_data","reason","created_at") VALUES(27,1,'change_password','user','1',NULL,NULL,'password_reset','2026-08-11T15:19:26.869Z');
INSERT INTO "audit_logs" ("id","actor_user_id","action","target_type","target_id","before_data","after_data","reason","created_at") VALUES(28,2,'change_password','user','2',NULL,NULL,'password_reset','2026-08-11T15:19:27.326Z');
INSERT INTO "audit_logs" ("id","actor_user_id","action","target_type","target_id","before_data","after_data","reason","created_at") VALUES(29,3,'change_password','user','3',NULL,NULL,'password_reset','2026-08-11T15:19:27.806Z');
INSERT INTO "audit_logs" ("id","actor_user_id","action","target_type","target_id","before_data","after_data","reason","created_at") VALUES(30,4,'change_password','user','4',NULL,NULL,'password_reset','2026-08-11T15:19:28.255Z');
INSERT INTO "audit_logs" ("id","actor_user_id","action","target_type","target_id","before_data","after_data","reason","created_at") VALUES(31,5,'change_password','user','5',NULL,NULL,'password_reset','2026-08-11T15:19:28.736Z');
INSERT INTO "audit_logs" ("id","actor_user_id","action","target_type","target_id","before_data","after_data","reason","created_at") VALUES(32,6,'change_password','user','6',NULL,NULL,'password_reset','2026-08-11T15:19:29.208Z');
INSERT INTO "audit_logs" ("id","actor_user_id","action","target_type","target_id","before_data","after_data","reason","created_at") VALUES(33,7,'change_password','user','7',NULL,NULL,'password_reset','2026-08-11T15:19:29.668Z');
INSERT INTO "audit_logs" ("id","actor_user_id","action","target_type","target_id","before_data","after_data","reason","created_at") VALUES(34,8,'change_password','user','8',NULL,NULL,'password_reset','2026-08-11T15:19:30.121Z');
INSERT INTO "audit_logs" ("id","actor_user_id","action","target_type","target_id","before_data","after_data","reason","created_at") VALUES(35,9,'change_password','user','9',NULL,NULL,'password_reset','2026-08-11T15:19:30.693Z');
INSERT INTO "audit_logs" ("id","actor_user_id","action","target_type","target_id","before_data","after_data","reason","created_at") VALUES(36,10,'change_password','user','10',NULL,NULL,'password_reset','2026-08-11T15:19:31.301Z');
INSERT INTO "audit_logs" ("id","actor_user_id","action","target_type","target_id","before_data","after_data","reason","created_at") VALUES(37,11,'change_password','user','11',NULL,NULL,'password_reset','2026-08-11T15:19:31.821Z');
INSERT INTO "audit_logs" ("id","actor_user_id","action","target_type","target_id","before_data","after_data","reason","created_at") VALUES(38,1,'create_reservation','reservation','10b990ae-c9e7-40d9-b34b-f04bc104f7df',NULL,NULL,NULL,'2026-08-11T16:00:07.213Z');
CREATE TABLE categories (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL COLLATE NOCASE UNIQUE CHECK (length(name) BETWEEN 1 AND 50),
  display_order INTEGER NOT NULL DEFAULT 0,
  is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  archived_at TEXT
);
INSERT INTO "categories" ("id","name","display_order","is_active","created_at","archived_at") VALUES(1,'カメラ',10,1,'2026-08-10T06:19:08.021Z',NULL);
INSERT INTO "categories" ("id","name","display_order","is_active","created_at","archived_at") VALUES(2,'レンズ',20,1,'2026-08-10T06:19:08.021Z',NULL);
INSERT INTO "categories" ("id","name","display_order","is_active","created_at","archived_at") VALUES(3,'アクセサリー',30,1,'2026-08-10T06:19:08.021Z',NULL);
INSERT INTO "categories" ("id","name","display_order","is_active","created_at","archived_at") VALUES(4,'照明',40,1,'2026-08-10T16:28:33.451Z',NULL);
INSERT INTO "categories" ("id","name","display_order","is_active","created_at","archived_at") VALUES(5,'音声',50,1,'2026-08-10T16:28:33.451Z',NULL);
INSERT INTO "categories" ("id","name","display_order","is_active","created_at","archived_at") VALUES(6,'特機・グリップ',60,1,'2026-08-10T16:28:33.451Z',NULL);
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
INSERT INTO "classification_rules" ("id","category_id","field_name","pattern","match_type","priority","is_active","created_at") VALUES(1,1,'name','ALEXA','contains',10,1,'2026-08-10T06:19:08.021Z');
INSERT INTO "classification_rules" ("id","category_id","field_name","pattern","match_type","priority","is_active","created_at") VALUES(2,2,'name','Signature','contains',20,1,'2026-08-10T06:19:08.021Z');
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
INSERT INTO "locations" ("id","location_code","name","location_type","parent_id","is_active","version","created_at","updated_at","archived_at") VALUES(1,'TOKYO','東京本社','site',NULL,1,1,'2026-08-10T06:19:08.020Z','2026-08-10T06:19:08.020Z',NULL);
INSERT INTO "locations" ("id","location_code","name","location_type","parent_id","is_active","version","created_at","updated_at","archived_at") VALUES(2,'TOKYO-WH','機材倉庫','warehouse',1,1,1,'2026-08-10T06:19:08.020Z','2026-08-10T06:19:08.020Z',NULL);
INSERT INTO "locations" ("id","location_code","name","location_type","parent_id","is_active","version","created_at","updated_at","archived_at") VALUES(3,'TOKYO-WH-A','Aラック','shelf',2,1,1,'2026-08-10T06:19:08.020Z','2026-08-10T06:19:08.020Z',NULL);
INSERT INTO "locations" ("id","location_code","name","location_type","parent_id","is_active","version","created_at","updated_at","archived_at") VALUES(4,'TOKYO-PREP','撮影準備室','room',1,1,1,'2026-08-10T06:19:08.021Z','2026-08-10T06:19:08.021Z',NULL);
INSERT INTO "locations" ("id","location_code","name","location_type","parent_id","is_active","version","created_at","updated_at","archived_at") VALUES(5,'OSAKA','大阪拠点','site',NULL,1,1,'2026-08-10T06:19:08.021Z','2026-08-10T06:19:08.021Z',NULL);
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
  archived_at TEXT, acquisition_token TEXT,
  UNIQUE (serial_number)
);
INSERT INTO "assets" ("id","asset_code","name","short_name","manufacturer","model_number","serial_number","category_id","category_source","status","location_id","acquired_on","purchase_amount","warranty_expires_on","insurance_expires_on","inspection_interval_days","next_inspection_on","notes","version","created_at","updated_at","archived_at","acquisition_token") VALUES(1,'CG-000001','ALEXA Mini LF','ALEXA Mini LF','ARRI','ALEXA Mini LF',NULL,1,'rule','available',3,'2026-04-01',8500000,NULL,NULL,NULL,NULL,'',1,'2026-08-10T06:19:08.021Z','2026-08-10T06:19:08.021Z',NULL,NULL);
INSERT INTO "assets" ("id","asset_code","name","short_name","manufacturer","model_number","serial_number","category_id","category_source","status","location_id","acquired_on","purchase_amount","warranty_expires_on","insurance_expires_on","inspection_interval_days","next_inspection_on","notes","version","created_at","updated_at","archived_at","acquisition_token") VALUES(2,'CG-000002','Signature Prime 35mm','Signature Prime 35mm','ARRI','LPL 35/T1.8',NULL,2,'rule','available',3,'2026-04-01',2100000,NULL,NULL,NULL,NULL,'',1,'2026-08-10T06:19:08.021Z','2026-08-10T06:19:08.021Z',NULL,NULL);
INSERT INTO "assets" ("id","asset_code","name","short_name","manufacturer","model_number","serial_number","category_id","category_source","status","location_id","acquired_on","purchase_amount","warranty_expires_on","insurance_expires_on","inspection_interval_days","next_inspection_on","notes","version","created_at","updated_at","archived_at","acquisition_token") VALUES(3,'CG-000003','Vマウントバッテリー 290Wh','Vマウントバッテリー 290Wh','Bebob','V290micro',NULL,3,'rule','available',3,'2026-04-01',98000,NULL,NULL,NULL,NULL,'',1,'2026-08-10T06:19:08.021Z','2026-08-10T06:19:08.021Z',NULL,NULL);
INSERT INTO "assets" ("id","asset_code","name","short_name","manufacturer","model_number","serial_number","category_id","category_source","status","location_id","acquired_on","purchase_amount","warranty_expires_on","insurance_expires_on","inspection_interval_days","next_inspection_on","notes","version","created_at","updated_at","archived_at","acquisition_token") VALUES(4,'CG-000004','SmallHD Cine 7','SmallHD Cine 7','SmallHD','Cine 7',NULL,3,'rule','available',4,'2026-04-01',210000,NULL,NULL,NULL,NULL,'',1,'2026-08-10T06:19:08.021Z','2026-08-10T06:19:08.021Z',NULL,NULL);
INSERT INTO "assets" ("id","asset_code","name","short_name","manufacturer","model_number","serial_number","category_id","category_source","status","location_id","acquired_on","purchase_amount","warranty_expires_on","insurance_expires_on","inspection_interval_days","next_inspection_on","notes","version","created_at","updated_at","archived_at","acquisition_token") VALUES(5,'CG-000005','Signature Prime 50mm','Signature Prime 50mm','ARRI','LPL 50/T1.8',NULL,2,'rule','maintenance',5,'2026-04-01',2100000,NULL,NULL,NULL,NULL,'',1,'2026-08-10T06:19:08.022Z','2026-08-10T06:19:08.022Z',NULL,NULL);
INSERT INTO "assets" ("id","asset_code","name","short_name","manufacturer","model_number","serial_number","category_id","category_source","status","location_id","acquired_on","purchase_amount","warranty_expires_on","insurance_expires_on","inspection_interval_days","next_inspection_on","notes","version","created_at","updated_at","archived_at","acquisition_token") VALUES(6,'CG-000006','s5','keigocam','panasonic','lumix-s5','00005',NULL,'unclassified','available',4,NULL,NULL,NULL,NULL,NULL,NULL,'',1,'2026-08-10T10:48:06.586Z','2026-08-10T10:48:06.586Z',NULL,NULL);
INSERT INTO "assets" ("id","asset_code","name","short_name","manufacturer","model_number","serial_number","category_id","category_source","status","location_id","acquired_on","purchase_amount","warranty_expires_on","insurance_expires_on","inspection_interval_days","next_inspection_on","notes","version","created_at","updated_at","archived_at","acquisition_token") VALUES(7,'CG-000007','Cinema Line FX6','Cinema Line FX6','Sony','ILME-FX6V',NULL,1,'manual','available',4,'2026-04-01',880000,NULL,NULL,NULL,NULL,'',1,'2026-08-10T16:28:33.452Z','2026-08-10T16:28:33.452Z',NULL,NULL);
INSERT INTO "assets" ("id","asset_code","name","short_name","manufacturer","model_number","serial_number","category_id","category_source","status","location_id","acquired_on","purchase_amount","warranty_expires_on","insurance_expires_on","inspection_interval_days","next_inspection_on","notes","version","created_at","updated_at","archived_at","acquisition_token") VALUES(8,'CG-000008','FX6 ビューファインダー','FX6 ビューファインダー','Sony','FX6-VF',NULL,3,'manual','available',4,'2026-04-01',65000,NULL,NULL,NULL,NULL,'',1,'2026-08-10T16:28:33.452Z','2026-08-10T16:28:33.452Z',NULL,NULL);
INSERT INTO "assets" ("id","asset_code","name","short_name","manufacturer","model_number","serial_number","category_id","category_source","status","location_id","acquired_on","purchase_amount","warranty_expires_on","insurance_expires_on","inspection_interval_days","next_inspection_on","notes","version","created_at","updated_at","archived_at","acquisition_token") VALUES(9,'CG-000009','SkyPanel X21','SkyPanel X21','ARRI','L0.0049706',NULL,4,'manual','available',3,'2026-04-01',1280000,NULL,NULL,NULL,NULL,'',1,'2026-08-10T16:28:33.452Z','2026-08-10T16:28:33.452Z',NULL,NULL);
INSERT INTO "assets" ("id","asset_code","name","short_name","manufacturer","model_number","serial_number","category_id","category_source","status","location_id","acquired_on","purchase_amount","warranty_expires_on","insurance_expires_on","inspection_interval_days","next_inspection_on","notes","version","created_at","updated_at","archived_at","acquisition_token") VALUES(10,'CG-000010','SkyPanel X21 電源ユニット','SkyPanel X21 電源ユニット','ARRI','PSU-X21',NULL,3,'manual','available',3,'2026-04-01',180000,NULL,NULL,NULL,NULL,'',1,'2026-08-10T16:28:33.452Z','2026-08-10T16:28:33.452Z',NULL,NULL);
INSERT INTO "assets" ("id","asset_code","name","short_name","manufacturer","model_number","serial_number","category_id","category_source","status","location_id","acquired_on","purchase_amount","warranty_expires_on","insurance_expires_on","inspection_interval_days","next_inspection_on","notes","version","created_at","updated_at","archived_at","acquisition_token") VALUES(11,'CG-000011','833 Portable Compact Mixer-Recorder','833 Portable Compact','Sound Devices','833',NULL,5,'manual','available',3,'2026-04-01',980000,NULL,NULL,NULL,NULL,'',1,'2026-08-10T16:28:33.452Z','2026-08-10T16:28:33.452Z',NULL,NULL);
INSERT INTO "assets" ("id","asset_code","name","short_name","manufacturer","model_number","serial_number","category_id","category_source","status","location_id","acquired_on","purchase_amount","warranty_expires_on","insurance_expires_on","inspection_interval_days","next_inspection_on","notes","version","created_at","updated_at","archived_at","acquisition_token") VALUES(12,'CG-000012','MKH 8060','MKH 8060','Sennheiser','MKH8060',NULL,5,'manual','available',3,'2026-04-01',210000,NULL,NULL,NULL,NULL,'',1,'2026-08-10T16:28:33.453Z','2026-08-10T16:28:33.453Z',NULL,NULL);
INSERT INTO "assets" ("id","asset_code","name","short_name","manufacturer","model_number","serial_number","category_id","category_source","status","location_id","acquired_on","purchase_amount","warranty_expires_on","insurance_expires_on","inspection_interval_days","next_inspection_on","notes","version","created_at","updated_at","archived_at","acquisition_token") VALUES(13,'CG-000013','ワイヤレスマイク Aセット','ワイヤレスマイク Aセット','Wisycom','MCR54',NULL,5,'manual','available',3,'2026-04-01',640000,NULL,NULL,NULL,NULL,'',1,'2026-08-10T16:28:33.453Z','2026-08-10T16:28:33.453Z',NULL,NULL);
INSERT INTO "assets" ("id","asset_code","name","short_name","manufacturer","model_number","serial_number","category_id","category_source","status","location_id","acquired_on","purchase_amount","warranty_expires_on","insurance_expires_on","inspection_interval_days","next_inspection_on","notes","version","created_at","updated_at","archived_at","acquisition_token") VALUES(14,'CG-000014','Video 20 S2 三脚','Video 20 S2 三脚','Sachtler','Video20S2',NULL,6,'manual','available',5,'2026-04-01',1100000,NULL,NULL,NULL,NULL,'',1,'2026-08-10T16:28:33.453Z','2026-08-10T16:28:33.453Z',NULL,NULL);
INSERT INTO "assets" ("id","asset_code","name","short_name","manufacturer","model_number","serial_number","category_id","category_source","status","location_id","acquired_on","purchase_amount","warranty_expires_on","insurance_expires_on","inspection_interval_days","next_inspection_on","notes","version","created_at","updated_at","archived_at","acquisition_token") VALUES(15,'CG-000015','DJI Ronin 2','DJI Ronin 2','DJI','RONIN2',NULL,6,'manual','available',3,'2026-04-01',920000,NULL,NULL,NULL,NULL,'',1,'2026-08-10T16:28:33.453Z','2026-08-10T16:28:33.453Z',NULL,NULL);
INSERT INTO "assets" ("id","asset_code","name","short_name","manufacturer","model_number","serial_number","category_id","category_source","status","location_id","acquired_on","purchase_amount","warranty_expires_on","insurance_expires_on","inspection_interval_days","next_inspection_on","notes","version","created_at","updated_at","archived_at","acquisition_token") VALUES(16,'CG-000016','Ronin 2 Ready Rig','Ronin 2 Ready Rig','DJI','R2-RING',NULL,3,'manual','available',3,'2026-04-01',120000,NULL,NULL,NULL,NULL,'',1,'2026-08-10T16:28:33.453Z','2026-08-10T16:28:33.453Z',NULL,NULL);
INSERT INTO "assets" ("id","asset_code","name","short_name","manufacturer","model_number","serial_number","category_id","category_source","status","location_id","acquired_on","purchase_amount","warranty_expires_on","insurance_expires_on","inspection_interval_days","next_inspection_on","notes","version","created_at","updated_at","archived_at","acquisition_token") VALUES(17,'CG-000017','CFexpress Type B 1TB','CFexpress Type B 1TB','Angelbird','AVP1T0CFXBSE',NULL,3,'manual','available',3,'2026-04-01',98000,NULL,NULL,NULL,NULL,'',1,'2026-08-10T16:28:33.453Z','2026-08-10T16:28:33.453Z',NULL,NULL);
INSERT INTO "assets" ("id","asset_code","name","short_name","manufacturer","model_number","serial_number","category_id","category_source","status","location_id","acquired_on","purchase_amount","warranty_expires_on","insurance_expires_on","inspection_interval_days","next_inspection_on","notes","version","created_at","updated_at","archived_at","acquisition_token") VALUES(18,'CG-000018','Vマウントバッテリー 150Wh','Vマウントバッテリー 150Wh','IDX','DUO-C150',NULL,3,'manual','available',5,'2026-04-01',72000,NULL,NULL,NULL,NULL,'',1,'2026-08-10T16:28:33.454Z','2026-08-10T16:28:33.454Z',NULL,NULL);
CREATE TABLE asset_relations (
  parent_asset_id INTEGER NOT NULL REFERENCES assets(id) ON DELETE RESTRICT,
  child_asset_id INTEGER NOT NULL REFERENCES assets(id) ON DELETE RESTRICT UNIQUE,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  created_by_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  CHECK (parent_asset_id <> child_asset_id),
  PRIMARY KEY (parent_asset_id, child_asset_id)
);
INSERT INTO "asset_relations" ("parent_asset_id","child_asset_id","created_at","created_by_user_id") VALUES(1,3,'2026-08-10T06:19:08.022Z',2);
INSERT INTO "asset_relations" ("parent_asset_id","child_asset_id","created_at","created_by_user_id") VALUES(7,8,'2026-08-10T16:28:33.454Z',2);
INSERT INTO "asset_relations" ("parent_asset_id","child_asset_id","created_at","created_by_user_id") VALUES(9,10,'2026-08-10T16:28:33.454Z',7);
INSERT INTO "asset_relations" ("parent_asset_id","child_asset_id","created_at","created_by_user_id") VALUES(11,12,'2026-08-10T16:28:33.454Z',8);
INSERT INTO "asset_relations" ("parent_asset_id","child_asset_id","created_at","created_by_user_id") VALUES(11,13,'2026-08-10T16:28:33.454Z',8);
INSERT INTO "asset_relations" ("parent_asset_id","child_asset_id","created_at","created_by_user_id") VALUES(15,16,'2026-08-10T16:28:33.454Z',2);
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
INSERT INTO "asset_movements" ("id","asset_id","movement_type","from_location_id","to_location_id","external_destination","reason","actor_user_id","created_at") VALUES(1,1,'permanent_move',NULL,3,NULL,'初期登録',2,'2026-08-10T06:19:08.022Z');
INSERT INTO "asset_movements" ("id","asset_id","movement_type","from_location_id","to_location_id","external_destination","reason","actor_user_id","created_at") VALUES(2,5,'maintenance_out',NULL,5,NULL,'フォーカスリング点検',2,'2026-08-10T06:19:08.022Z');
CREATE TABLE label_print_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  asset_id INTEGER NOT NULL REFERENCES assets(id) ON DELETE RESTRICT,
  printed_by_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
INSERT INTO "label_print_logs" ("id","asset_id","printed_by_user_id","created_at") VALUES(1,2,1,'2026-08-10T15:21:31.058Z');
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
INSERT INTO "projects" ("id","project_code","name","shooting_location","starts_at","ends_at","owner_user_id","notes","version","created_at") VALUES(1,'PJ-2026-001','夏季ブランドムービー','横浜港','2026-08-18T00:00:00.000Z','2026-08-21T10:00:00.000Z',4,'',1,'2026-08-10T06:19:08.022Z');
INSERT INTO "projects" ("id","project_code","name","shooting_location","starts_at","ends_at","owner_user_id","notes","version","created_at") VALUES(2,'PJ-2026-0002','経営者インタビュー','丸の内スタジオ','2026-08-25T01:00:00.000Z','2026-08-25T10:00:00.000Z',9,'',1,'2026-08-10T16:28:33.454Z');
INSERT INTO "projects" ("id","project_code","name","shooting_location","starts_at","ends_at","owner_user_id","notes","version","created_at") VALUES(3,'PJ-2026-0003','関西観光キャンペーン','神戸・大阪','2026-09-03T00:00:00.000Z','2026-09-06T09:00:00.000Z',10,'',1,'2026-08-10T16:28:33.454Z');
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
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')), request_token TEXT,
  CHECK (starts_at < ends_at)
);
INSERT INTO "reservations" ("id","project_id","requester_user_id","destination","starts_at","ends_at","status","notes","version","created_at","request_token") VALUES(1,1,4,'横浜港ロケ','2026-08-18T00:00:00.000Z','2026-08-21T10:00:00.000Z','reserved','返却時に付属品をQR確認',1,'2026-08-10T06:19:08.022Z',NULL);
INSERT INTO "reservations" ("id","project_id","requester_user_id","destination","starts_at","ends_at","status","notes","version","created_at","request_token") VALUES(2,2,9,'丸の内スタジオ','2026-08-25T00:00:00.000Z','2026-08-26T03:00:00.000Z','reserved','',1,'2026-08-10T16:28:33.454Z',NULL);
INSERT INTO "reservations" ("id","project_id","requester_user_id","destination","starts_at","ends_at","status","notes","version","created_at","request_token") VALUES(3,3,10,'神戸・大阪ロケ','2026-09-02T05:00:00.000Z','2026-09-07T03:00:00.000Z','reserved','',1,'2026-08-10T16:28:33.454Z',NULL);
INSERT INTO "reservations" ("id","project_id","requester_user_id","destination","starts_at","ends_at","status","notes","version","created_at","request_token") VALUES(4,2,1,'よこな','2026-08-10T15:59:00.000Z','2026-08-20T15:59:00.000Z','reserved','',1,'2026-08-11T16:00:07.213Z','10b990ae-c9e7-40d9-b34b-f04bc104f7df');
CREATE TABLE reservation_assets (
  reservation_id INTEGER NOT NULL REFERENCES reservations(id) ON DELETE RESTRICT,
  asset_id INTEGER NOT NULL REFERENCES assets(id) ON DELETE RESTRICT,
  checked_out_at TEXT,
  returned_at TEXT,
  PRIMARY KEY (reservation_id, asset_id)
);
INSERT INTO "reservation_assets" ("reservation_id","asset_id","checked_out_at","returned_at") VALUES(1,1,NULL,NULL);
INSERT INTO "reservation_assets" ("reservation_id","asset_id","checked_out_at","returned_at") VALUES(1,2,NULL,NULL);
INSERT INTO "reservation_assets" ("reservation_id","asset_id","checked_out_at","returned_at") VALUES(2,7,NULL,NULL);
INSERT INTO "reservation_assets" ("reservation_id","asset_id","checked_out_at","returned_at") VALUES(2,8,NULL,NULL);
INSERT INTO "reservation_assets" ("reservation_id","asset_id","checked_out_at","returned_at") VALUES(2,11,NULL,NULL);
INSERT INTO "reservation_assets" ("reservation_id","asset_id","checked_out_at","returned_at") VALUES(2,12,NULL,NULL);
INSERT INTO "reservation_assets" ("reservation_id","asset_id","checked_out_at","returned_at") VALUES(2,13,NULL,NULL);
INSERT INTO "reservation_assets" ("reservation_id","asset_id","checked_out_at","returned_at") VALUES(3,14,NULL,NULL);
INSERT INTO "reservation_assets" ("reservation_id","asset_id","checked_out_at","returned_at") VALUES(3,15,NULL,NULL);
INSERT INTO "reservation_assets" ("reservation_id","asset_id","checked_out_at","returned_at") VALUES(3,16,NULL,NULL);
INSERT INTO "reservation_assets" ("reservation_id","asset_id","checked_out_at","returned_at") VALUES(4,4,NULL,NULL);
INSERT INTO "reservation_assets" ("reservation_id","asset_id","checked_out_at","returned_at") VALUES(4,6,NULL,NULL);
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
, request_token TEXT);
INSERT INTO "stocktakes" ("id","location_id","status","started_by_user_id","completed_by_user_id","baseline_at","created_at","completed_at","request_token") VALUES(1,2,'resolving',2,NULL,'2026-08-10T00:00:00.000Z','2026-08-10T06:19:08.022Z',NULL,NULL);
CREATE TABLE stocktake_expected_assets (
  stocktake_id INTEGER NOT NULL REFERENCES stocktakes(id) ON DELETE RESTRICT,
  asset_id INTEGER NOT NULL REFERENCES assets(id) ON DELETE RESTRICT,
  expected_location_id INTEGER NOT NULL REFERENCES locations(id) ON DELETE RESTRICT,
  PRIMARY KEY (stocktake_id, asset_id)
);
INSERT INTO "stocktake_expected_assets" ("stocktake_id","asset_id","expected_location_id") VALUES(1,1,3);
INSERT INTO "stocktake_expected_assets" ("stocktake_id","asset_id","expected_location_id") VALUES(1,2,3);
INSERT INTO "stocktake_expected_assets" ("stocktake_id","asset_id","expected_location_id") VALUES(1,3,3);
CREATE TABLE stocktake_scans (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  stocktake_id INTEGER NOT NULL REFERENCES stocktakes(id) ON DELETE RESTRICT,
  asset_id INTEGER REFERENCES assets(id) ON DELETE RESTRICT,
  scanned_code TEXT NOT NULL,
  result_type TEXT NOT NULL CHECK (result_type IN ('confirmed', 'unexpected_location', 'unregistered', 'duplicate')),
  scanned_by_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
INSERT INTO "stocktake_scans" ("id","stocktake_id","asset_id","scanned_code","result_type","scanned_by_user_id","created_at") VALUES(1,1,1,'CG-000001','confirmed',2,'2026-08-10T06:19:08.022Z');
CREATE TABLE discrepancies (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  stocktake_id INTEGER NOT NULL REFERENCES stocktakes(id) ON DELETE RESTRICT,
  asset_id INTEGER REFERENCES assets(id) ON DELETE RESTRICT,
  discrepancy_type TEXT NOT NULL CHECK (discrepancy_type IN ('missing', 'unexpected_location', 'unregistered')),
  resolution TEXT,
  resolved_by_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  resolved_at TEXT
);
INSERT INTO "discrepancies" ("id","stocktake_id","asset_id","discrepancy_type","resolution","resolved_by_user_id","resolved_at") VALUES(1,1,2,'missing',NULL,NULL,NULL);
INSERT INTO "discrepancies" ("id","stocktake_id","asset_id","discrepancy_type","resolution","resolved_by_user_id","resolved_at") VALUES(2,1,3,'missing',NULL,NULL,NULL);
CREATE TABLE departments (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL UNIQUE, archived_at TEXT, department_code TEXT, unit_type TEXT NOT NULL DEFAULT 'department' CHECK (unit_type IN ('division', 'department', 'team')), parent_id INTEGER REFERENCES departments(id) ON DELETE RESTRICT, version INTEGER NOT NULL DEFAULT 1);
INSERT INTO "departments" ("id","name","archived_at","department_code","unit_type","parent_id","version") VALUES(1,'撮影技術部',NULL,'ORG-0001','department',3,1);
INSERT INTO "departments" ("id","name","archived_at","department_code","unit_type","parent_id","version") VALUES(2,'コーポレート本部',NULL,'CORPORATE','division',NULL,1);
INSERT INTO "departments" ("id","name","archived_at","department_code","unit_type","parent_id","version") VALUES(3,'映像制作本部',NULL,'PRODUCTION','division',NULL,1);
INSERT INTO "departments" ("id","name","archived_at","department_code","unit_type","parent_id","version") VALUES(4,'カメラチーム',NULL,'TECH_CAMERA','team',1,1);
INSERT INTO "departments" ("id","name","archived_at","department_code","unit_type","parent_id","version") VALUES(5,'照明チーム',NULL,'TECH_LIGHTING','team',1,1);
INSERT INTO "departments" ("id","name","archived_at","department_code","unit_type","parent_id","version") VALUES(6,'録音チーム',NULL,'TECH_SOUND','team',1,1);
INSERT INTO "departments" ("id","name","archived_at","department_code","unit_type","parent_id","version") VALUES(7,'制作部',NULL,'PRODUCTION_MGMT','department',3,1);
INSERT INTO "departments" ("id","name","archived_at","department_code","unit_type","parent_id","version") VALUES(8,'購買チーム',NULL,'CORP_PROCUREMENT','team',2,1);
INSERT INTO "departments" ("id","name","archived_at","department_code","unit_type","parent_id","version") VALUES(9,'関西制作本部',NULL,'OSAKA_ORG','division',NULL,1);
INSERT INTO "departments" ("id","name","archived_at","department_code","unit_type","parent_id","version") VALUES(10,'関西カメラチーム',NULL,'OSAKA_CAMERA','team',9,1);
CREATE TABLE budgets (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  fiscal_year INTEGER NOT NULL,
  department_id INTEGER REFERENCES departments(id) ON DELETE RESTRICT,
  project_id INTEGER REFERENCES projects(id) ON DELETE RESTRICT,
  name TEXT NOT NULL,
  amount INTEGER NOT NULL CHECK (amount >= 0),
  starts_on TEXT NOT NULL,
  ends_on TEXT NOT NULL,
  version INTEGER NOT NULL DEFAULT 1, comparison_group TEXT NOT NULL DEFAULT '', cost_category TEXT NOT NULL DEFAULT '', parameters_json TEXT NOT NULL DEFAULT '{}',
  CHECK (starts_on <= ends_on)
);
INSERT INTO "budgets" ("id","fiscal_year","department_id","project_id","name","amount","starts_on","ends_on","version","comparison_group","cost_category","parameters_json") VALUES(1,2026,1,NULL,'カメラ更新予算',12000000,'2026-04-01','2027-03-31',1,'CAMERA_RENEWAL','機材更新','{"region":"東京","priority":"high"}');
INSERT INTO "budgets" ("id","fiscal_year","department_id","project_id","name","amount","starts_on","ends_on","version","comparison_group","cost_category","parameters_json") VALUES(2,2024,1,NULL,'カメラ更新予算',8500000,'2024-04-01','2025-03-31',1,'CAMERA_RENEWAL','機材更新','{"region":"東京","priority":"standard"}');
INSERT INTO "budgets" ("id","fiscal_year","department_id","project_id","name","amount","starts_on","ends_on","version","comparison_group","cost_category","parameters_json") VALUES(3,2025,1,NULL,'カメラ更新予算',10000000,'2025-04-01','2026-03-31',1,'CAMERA_RENEWAL','機材更新','{"region":"東京","priority":"high"}');
INSERT INTO "budgets" ("id","fiscal_year","department_id","project_id","name","amount","starts_on","ends_on","version","comparison_group","cost_category","parameters_json") VALUES(4,2026,5,NULL,'照明更新予算',6000000,'2026-04-01','2027-03-31',1,'LIGHTING_RENEWAL','機材更新','{"region":"東京","priority":"standard"}');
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
INSERT INTO "budget_ledger" ("id","budget_id","entry_type","amount","reference_type","reference_id","actor_user_id","reason","created_at") VALUES(1,1,'reserve',3200000,'purchase_request',1,3,'承認済み申請の予算予約','2026-08-10T06:19:08.022Z');
CREATE TABLE suppliers (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL UNIQUE, contact_name TEXT NOT NULL DEFAULT '', contact_details TEXT NOT NULL DEFAULT '', address TEXT NOT NULL DEFAULT '', is_active INTEGER NOT NULL DEFAULT 1, notes TEXT NOT NULL DEFAULT '', archived_at TEXT);
INSERT INTO "suppliers" ("id","name","contact_name","contact_details","address","is_active","notes","archived_at") VALUES(1,'シネ機材販売株式会社','営業部','03-0000-0000','',1,'',NULL);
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
, request_token TEXT);
INSERT INTO "purchase_requests" ("id","requester_user_id","budget_id","purpose","supplier_id","estimated_amount","desired_date","status","version","created_at","request_token") VALUES(1,2,1,'Bカメラ導入',1,3200000,'2026-09-15','approved',1,'2026-08-10T06:19:08.022Z',NULL);
CREATE TABLE planned_assets (id INTEGER PRIMARY KEY AUTOINCREMENT, purchase_request_id INTEGER NOT NULL REFERENCES purchase_requests(id) ON DELETE RESTRICT, name TEXT NOT NULL, manufacturer TEXT NOT NULL, model_number TEXT NOT NULL, estimated_amount INTEGER NOT NULL CHECK (estimated_amount >= 0), receipt_status TEXT NOT NULL DEFAULT 'pending' CHECK (receipt_status IN ('pending', 'received', 'rejected')));
INSERT INTO "planned_assets" ("id","purchase_request_id","name","manufacturer","model_number","estimated_amount","receipt_status") VALUES(1,1,'FX6','Sony','ILME-FX6V',3200000,'pending');
CREATE TABLE approvals (id INTEGER PRIMARY KEY AUTOINCREMENT, purchase_request_id INTEGER NOT NULL REFERENCES purchase_requests(id) ON DELETE RESTRICT, approver_user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE RESTRICT, decision TEXT NOT NULL CHECK (decision IN ('approved', 'rejected')), approved_amount INTEGER CHECK (approved_amount >= 0), reason TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')));
INSERT INTO "approvals" ("id","purchase_request_id","approver_user_id","decision","approved_amount","reason","created_at") VALUES(1,1,3,'approved',3200000,'年度計画に基づく','2026-08-10T06:19:08.022Z');
CREATE TABLE purchase_orders (id INTEGER PRIMARY KEY AUTOINCREMENT, purchase_request_id INTEGER NOT NULL REFERENCES purchase_requests(id) ON DELETE RESTRICT, supplier_id INTEGER NOT NULL REFERENCES suppliers(id) ON DELETE RESTRICT, status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'ordered', 'partially_received', 'received', 'cancelled')), ordered_at TEXT, expected_at TEXT, tax_amount INTEGER NOT NULL DEFAULT 0 CHECK (tax_amount >= 0), ordered_amount INTEGER NOT NULL CHECK (ordered_amount >= 0), notes TEXT NOT NULL DEFAULT '', version INTEGER NOT NULL DEFAULT 1);
INSERT INTO "purchase_orders" ("id","purchase_request_id","supplier_id","status","ordered_at","expected_at","tax_amount","ordered_amount","notes","version") VALUES(1,1,1,'ordered','2026-08-05T00:00:00.000Z','2026-09-10T00:00:00.000Z',0,3200000,'',1);
CREATE TABLE receipts (id INTEGER PRIMARY KEY AUTOINCREMENT, purchase_order_id INTEGER NOT NULL REFERENCES purchase_orders(id) ON DELETE RESTRICT, planned_asset_id INTEGER NOT NULL REFERENCES planned_assets(id) ON DELETE RESTRICT, asset_id INTEGER REFERENCES assets(id) ON DELETE RESTRICT, serial_number TEXT, actual_amount INTEGER NOT NULL CHECK (actual_amount >= 0), inspection_result TEXT NOT NULL CHECK (inspection_result IN ('passed', 'failed')), received_by_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL, received_at TEXT NOT NULL, notes TEXT NOT NULL DEFAULT '', request_token TEXT, request_hash TEXT);
CREATE TABLE maintenance_records (id INTEGER PRIMARY KEY AUTOINCREMENT, asset_id INTEGER NOT NULL REFERENCES assets(id) ON DELETE RESTRICT, status TEXT NOT NULL CHECK (status IN ('open', 'in_progress', 'completed', 'cancelled')), vendor_name TEXT NOT NULL DEFAULT '', symptom TEXT NOT NULL, resolution TEXT NOT NULL DEFAULT '', estimated_cost INTEGER CHECK (estimated_cost >= 0), actual_cost INTEGER CHECK (actual_cost >= 0), opened_at TEXT NOT NULL, completed_at TEXT, created_by_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL);
INSERT INTO "maintenance_records" ("id","asset_id","status","vendor_name","symptom","resolution","estimated_cost","actual_cost","opened_at","completed_at","created_by_user_id") VALUES(1,5,'in_progress','大阪サービスセンター','フォーカスリングの抵抗異常','',45000,NULL,'2026-08-08T00:00:00.000Z',NULL,2);
CREATE TABLE incidents (id INTEGER PRIMARY KEY AUTOINCREMENT, asset_id INTEGER NOT NULL REFERENCES assets(id) ON DELETE RESTRICT, incident_type TEXT NOT NULL CHECK (incident_type IN ('damaged', 'lost', 'stolen', 'found')), occurred_at TEXT NOT NULL, location_text TEXT NOT NULL DEFAULT '', description TEXT NOT NULL, reported_by_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL, resolved_at TEXT, resolution TEXT);
CREATE TABLE notifications (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE RESTRICT, notification_type TEXT NOT NULL, target_type TEXT NOT NULL, target_id INTEGER NOT NULL, notification_date TEXT NOT NULL, message TEXT NOT NULL, read_at TEXT, created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')), UNIQUE (user_id, notification_type, target_type, target_id, notification_date));
INSERT INTO "notifications" ("id","user_id","notification_type","target_type","target_id","notification_date","message","read_at","created_at") VALUES(1,4,'reservation_return','reservation',1,'2026-08-20','明日は横浜港ロケの返却予定日です',NULL,'2026-08-10T06:19:08.022Z');
CREATE TABLE notification_settings (user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE RESTRICT, notification_type TEXT NOT NULL, days_before INTEGER NOT NULL DEFAULT 1 CHECK (days_before >= 0), is_enabled INTEGER NOT NULL DEFAULT 1 CHECK (is_enabled IN (0, 1)), PRIMARY KEY (user_id, notification_type));
CREATE TABLE idempotency_records (idempotency_key TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE RESTRICT, request_hash TEXT NOT NULL, response_status INTEGER NOT NULL, response_body TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')));
CREATE TABLE checkout_inspections (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  reservation_id INTEGER NOT NULL REFERENCES reservations(id) ON DELETE RESTRICT,
  asset_id INTEGER NOT NULL REFERENCES assets(id) ON DELETE RESTRICT,
  is_planned INTEGER NOT NULL CHECK (is_planned IN (0, 1)),
  notes TEXT NOT NULL DEFAULT '',
  inspected_by_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE TABLE saved_searches (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  name TEXT NOT NULL CHECK (length(name) BETWEEN 1 AND 100),
  filters_json TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  UNIQUE (user_id, name)
);
CREATE TABLE user_departments (
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  department_id INTEGER NOT NULL REFERENCES departments(id) ON DELETE RESTRICT,
  is_primary INTEGER NOT NULL DEFAULT 0 CHECK (is_primary IN (0, 1)),
  joined_on TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  PRIMARY KEY (user_id, department_id)
);
INSERT INTO "user_departments" ("user_id","department_id","is_primary","joined_on","created_at") VALUES(6,1,1,NULL,'2026-08-10T16:03:36.510Z');
INSERT INTO "user_departments" ("user_id","department_id","is_primary","joined_on","created_at") VALUES(1,2,1,NULL,'2026-08-10T16:28:33.451Z');
INSERT INTO "user_departments" ("user_id","department_id","is_primary","joined_on","created_at") VALUES(5,2,1,NULL,'2026-08-10T16:28:33.451Z');
INSERT INTO "user_departments" ("user_id","department_id","is_primary","joined_on","created_at") VALUES(3,8,1,NULL,'2026-08-10T16:28:33.451Z');
INSERT INTO "user_departments" ("user_id","department_id","is_primary","joined_on","created_at") VALUES(2,4,1,NULL,'2026-08-10T16:28:33.451Z');
INSERT INTO "user_departments" ("user_id","department_id","is_primary","joined_on","created_at") VALUES(2,5,0,NULL,'2026-08-10T16:28:33.451Z');
INSERT INTO "user_departments" ("user_id","department_id","is_primary","joined_on","created_at") VALUES(4,4,1,NULL,'2026-08-10T16:28:33.451Z');
INSERT INTO "user_departments" ("user_id","department_id","is_primary","joined_on","created_at") VALUES(4,7,0,NULL,'2026-08-10T16:28:33.451Z');
INSERT INTO "user_departments" ("user_id","department_id","is_primary","joined_on","created_at") VALUES(7,5,1,NULL,'2026-08-10T16:28:33.451Z');
INSERT INTO "user_departments" ("user_id","department_id","is_primary","joined_on","created_at") VALUES(8,6,1,NULL,'2026-08-10T16:28:33.451Z');
INSERT INTO "user_departments" ("user_id","department_id","is_primary","joined_on","created_at") VALUES(9,7,1,NULL,'2026-08-10T16:28:33.451Z');
INSERT INTO "user_departments" ("user_id","department_id","is_primary","joined_on","created_at") VALUES(9,4,0,NULL,'2026-08-10T16:28:33.451Z');
INSERT INTO "user_departments" ("user_id","department_id","is_primary","joined_on","created_at") VALUES(10,10,1,NULL,'2026-08-10T16:28:33.451Z');
INSERT INTO "user_departments" ("user_id","department_id","is_primary","joined_on","created_at") VALUES(11,1,1,NULL,'2026-08-10T16:28:33.451Z');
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
CREATE TABLE user_permissions (
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  permission_code TEXT NOT NULL REFERENCES permissions(code) ON DELETE RESTRICT,
  granted_by_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  PRIMARY KEY (user_id, permission_code)
);
DELETE FROM sqlite_sequence;
INSERT INTO "sqlite_sequence" ("name","seq") VALUES('d1_migrations',11);
INSERT INTO "sqlite_sequence" ("name","seq") VALUES('users',11);
INSERT INTO "sqlite_sequence" ("name","seq") VALUES('suppliers',1);
INSERT INTO "sqlite_sequence" ("name","seq") VALUES('projects',3);
INSERT INTO "sqlite_sequence" ("name","seq") VALUES('departments',10);
INSERT INTO "sqlite_sequence" ("name","seq") VALUES('budgets',4);
INSERT INTO "sqlite_sequence" ("name","seq") VALUES('purchase_requests',1);
INSERT INTO "sqlite_sequence" ("name","seq") VALUES('approvals',1);
INSERT INTO "sqlite_sequence" ("name","seq") VALUES('locations',5);
INSERT INTO "sqlite_sequence" ("name","seq") VALUES('categories',6);
INSERT INTO "sqlite_sequence" ("name","seq") VALUES('assets',18);
INSERT INTO "sqlite_sequence" ("name","seq") VALUES('asset_movements',2);
INSERT INTO "sqlite_sequence" ("name","seq") VALUES('audit_logs',38);
INSERT INTO "sqlite_sequence" ("name","seq") VALUES('budget_ledger',1);
INSERT INTO "sqlite_sequence" ("name","seq") VALUES('reservations',4);
INSERT INTO "sqlite_sequence" ("name","seq") VALUES('classification_rules',2);
INSERT INTO "sqlite_sequence" ("name","seq") VALUES('stocktakes',1);
INSERT INTO "sqlite_sequence" ("name","seq") VALUES('discrepancies',2);
INSERT INTO "sqlite_sequence" ("name","seq") VALUES('label_print_logs',1);
INSERT INTO "sqlite_sequence" ("name","seq") VALUES('maintenance_records',1);
INSERT INTO "sqlite_sequence" ("name","seq") VALUES('notifications',1);
INSERT INTO "sqlite_sequence" ("name","seq") VALUES('planned_assets',1);
INSERT INTO "sqlite_sequence" ("name","seq") VALUES('purchase_orders',1);
INSERT INTO "sqlite_sequence" ("name","seq") VALUES('stocktake_scans',1);
INSERT INTO "sqlite_sequence" ("name","seq") VALUES('login_attempts',41);
INSERT INTO "sqlite_sequence" ("name","seq") VALUES('sessions',37);
CREATE INDEX sessions_user_id_index ON sessions(user_id, expires_at);
CREATE INDEX assets_search_index ON assets(asset_code, name, manufacturer, model_number, status, location_id);
CREATE INDEX asset_movements_asset_index ON asset_movements(asset_id, created_at DESC);
CREATE INDEX reservation_assets_asset_index ON reservation_assets(asset_id);
CREATE INDEX audit_logs_created_index ON audit_logs(created_at DESC);
CREATE INDEX notifications_unread_index ON notifications(user_id, read_at, created_at DESC);
CREATE INDEX checkout_inspections_reservation_index
  ON checkout_inspections (reservation_id, created_at);
CREATE INDEX stocktake_scans_stocktake_code_index
  ON stocktake_scans (stocktake_id, scanned_code, created_at);
CREATE INDEX discrepancies_stocktake_resolved_index
  ON discrepancies (stocktake_id, resolved_at);
CREATE INDEX saved_searches_user_index ON saved_searches(user_id, name);
CREATE UNIQUE INDEX departments_code_unique ON departments(department_code) WHERE department_code IS NOT NULL;
CREATE UNIQUE INDEX user_departments_one_primary ON user_departments(user_id) WHERE is_primary = 1;
CREATE INDEX access_requests_requester_index ON access_requests(requester_user_id, status, created_at DESC);
CREATE INDEX budgets_comparison_index ON budgets(comparison_group, fiscal_year, department_id);
CREATE UNIQUE INDEX idx_user_roles_single_role
  ON user_roles(user_id);
CREATE UNIQUE INDEX reservations_request_token_unique
  ON reservations(request_token)
  WHERE request_token IS NOT NULL;
CREATE UNIQUE INDEX stocktakes_request_token_unique
  ON stocktakes(request_token)
  WHERE request_token IS NOT NULL;
CREATE UNIQUE INDEX purchase_requests_request_token_unique
  ON purchase_requests(request_token)
  WHERE request_token IS NOT NULL;
CREATE UNIQUE INDEX assets_acquisition_token_unique
  ON assets(acquisition_token)
  WHERE acquisition_token IS NOT NULL;
CREATE UNIQUE INDEX receipts_request_token_unique
  ON receipts(request_token)
  WHERE request_token IS NOT NULL;

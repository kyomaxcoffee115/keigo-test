-- 1ユーザー1ロールを企業境界込みで保証する。
PRAGMA defer_foreign_keys = ON;
CREATE TABLE user_roles_new (
  tenant_id INTEGER NOT NULL,
  user_id INTEGER NOT NULL,
  role_code TEXT NOT NULL REFERENCES roles(code) ON DELETE RESTRICT,
  PRIMARY KEY (tenant_id,user_id),
  FOREIGN KEY (tenant_id,user_id) REFERENCES users(tenant_id,id) ON DELETE RESTRICT
);
INSERT INTO user_roles_new(tenant_id,user_id,role_code)
SELECT u.tenant_id,ur.user_id,MIN(ur.role_code) FROM user_roles ur JOIN users u ON u.id=ur.user_id GROUP BY u.tenant_id,ur.user_id;
DROP TABLE user_roles;
ALTER TABLE user_roles_new RENAME TO user_roles;
PRAGMA defer_foreign_keys = OFF;

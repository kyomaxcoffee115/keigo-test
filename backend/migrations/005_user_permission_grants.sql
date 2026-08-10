CREATE TABLE user_permissions (
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  permission_code TEXT NOT NULL REFERENCES permissions(code) ON DELETE RESTRICT,
  granted_by_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  PRIMARY KEY (user_id, permission_code)
);

INSERT OR IGNORE INTO user_departments (user_id, department_id, is_primary)
SELECT u.id, (SELECT MIN(d.id) FROM departments d WHERE d.archived_at IS NULL), 1
FROM users u
WHERE EXISTS (SELECT 1 FROM departments d WHERE d.archived_at IS NULL);

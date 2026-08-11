import { existsSync, rmSync } from "node:fs";
import { resolve } from "node:path";

import { hashPassword } from "./auth.js";
import { openDatabase } from "./database.js";

const databasePath = resolve(process.env.DATABASE_PATH ?? "./data/e2e.sqlite");
if (existsSync(databasePath)) rmSync(databasePath);
for (const suffix of ["-wal", "-shm"]) {
  if (existsSync(`${databasePath}${suffix}`))
    rmSync(`${databasePath}${suffix}`);
}

const database = openDatabase(databasePath);
try {
  const { hash, salt } = await hashPassword("E2E-test-password-123");
  const user = database
    .prepare(
      "INSERT INTO users (tenant_id,user_id,display_name,password_hash,password_salt) SELECT id,'e2e.admin','E2E管理者',?,? FROM tenants WHERE tenant_code='cinegu'",
    )
    .run(hash, salt);
  database
    .prepare(
      "INSERT INTO user_roles (tenant_id,user_id,role_code) SELECT tenant_id,id,'admin' FROM users WHERE id=?",
    )
    .run(user.lastInsertRowid);
  const location = database
    .prepare(
      "INSERT INTO locations (location_code, name, location_type) VALUES ('E2E-WH', 'E2E機材倉庫', 'warehouse')",
    )
    .run();
  database
    .prepare(
      "INSERT INTO assets (asset_code, name, short_name, manufacturer, model_number, location_id, status) VALUES ('CG-900001', 'E2E Camera', 'E2E Cam', 'CINEGU', 'E2E-1', ?, 'available')",
    )
    .run(location.lastInsertRowid);
  console.log(`E2E DB ready: ${databasePath}`);
} finally {
  database.close();
}

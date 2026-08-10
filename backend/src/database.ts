import { mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";

const MIGRATIONS = [
  {
    version: 1,
    sql: `
  CREATE TABLE IF NOT EXISTS locations (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL COLLATE NOCASE UNIQUE
      CHECK (length(name) BETWEEN 1 AND 50 AND name = trim(name)),
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
  );

  CREATE TABLE IF NOT EXISTS items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL CHECK (length(name) BETWEEN 1 AND 100 AND name = trim(name)),
    price INTEGER NOT NULL CHECK (price >= 0),
    comment TEXT NOT NULL DEFAULT '' CHECK (length(comment) <= 500),
    is_favorite INTEGER NOT NULL DEFAULT 0 CHECK (is_favorite IN (0, 1)),
    location_id INTEGER REFERENCES locations(id) ON DELETE SET NULL,
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
  );

  CREATE INDEX IF NOT EXISTS items_location_id_index ON items(location_id);
  CREATE INDEX IF NOT EXISTS items_created_at_index ON items(created_at);
`,
  },
  {
    version: 2,
    sql: `
  ALTER TABLE locations ADD COLUMN genre TEXT NOT NULL DEFAULT 'other'
    CHECK (genre IN ('office', 'warehouse', 'shelf', 'store', 'other'));
  ALTER TABLE locations ADD COLUMN icon TEXT NOT NULL DEFAULT 'pin'
    CHECK (icon IN ('office', 'box', 'shelf', 'store', 'pin'));

  UPDATE locations SET genre = 'warehouse', icon = 'box' WHERE name LIKE '%倉庫%';
  UPDATE locations SET genre = 'office', icon = 'office' WHERE name LIKE '%オフィス%';
  UPDATE locations SET genre = 'shelf', icon = 'shelf' WHERE name LIKE '%棚%';
`,
  },
  {
    version: 3,
    sql: `
  ALTER TABLE items ADD COLUMN reorder_point INTEGER NOT NULL DEFAULT 0 CHECK (reorder_point >= 0);
  ALTER TABLE items ADD COLUMN archived_at TEXT;
  ALTER TABLE items ADD COLUMN updated_at TEXT;
  ALTER TABLE locations ADD COLUMN archived_at TEXT;
  ALTER TABLE locations ADD COLUMN updated_at TEXT;
  UPDATE items SET updated_at = created_at WHERE updated_at IS NULL;
  UPDATE locations SET updated_at = created_at WHERE updated_at IS NULL;

  CREATE TABLE users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id TEXT NOT NULL COLLATE NOCASE UNIQUE CHECK (length(user_id) BETWEEN 3 AND 50),
    display_name TEXT NOT NULL CHECK (length(display_name) BETWEEN 1 AND 50),
    password_hash TEXT NOT NULL,
    password_salt TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'viewer' CHECK (role IN ('admin', 'operator', 'viewer')),
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'active', 'suspended', 'rejected')),
    must_change_password INTEGER NOT NULL DEFAULT 0 CHECK (must_change_password IN (0, 1)),
    last_login_at TEXT,
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
  );
  CREATE TABLE sessions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    token_hash TEXT NOT NULL UNIQUE,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    expires_at TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
  );
  CREATE TABLE audit_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    actor_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
    action TEXT NOT NULL,
    target_type TEXT NOT NULL,
    target_id TEXT,
    detail TEXT NOT NULL DEFAULT '{}',
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
  );
  CREATE TABLE inventory_balances (
    item_id INTEGER NOT NULL REFERENCES items(id) ON DELETE RESTRICT,
    location_id INTEGER NOT NULL REFERENCES locations(id) ON DELETE RESTRICT,
    quantity INTEGER NOT NULL DEFAULT 0 CHECK (quantity >= 0),
    updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    PRIMARY KEY (item_id, location_id)
  );
  CREATE TABLE stock_movements (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    item_id INTEGER NOT NULL REFERENCES items(id) ON DELETE RESTRICT,
    movement_type TEXT NOT NULL CHECK (movement_type IN ('opening', 'receipt', 'issue', 'transfer', 'adjustment', 'purchase_receipt', 'csv_import', 'stocktake')),
    quantity INTEGER NOT NULL CHECK (quantity > 0),
    from_location_id INTEGER REFERENCES locations(id) ON DELETE RESTRICT,
    to_location_id INTEGER REFERENCES locations(id) ON DELETE RESTRICT,
    reason TEXT NOT NULL DEFAULT '',
    actor_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    CHECK (from_location_id IS NOT NULL OR to_location_id IS NOT NULL)
  );
  CREATE TABLE stocktakes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    location_id INTEGER NOT NULL REFERENCES locations(id) ON DELETE RESTRICT,
    status TEXT NOT NULL DEFAULT 'counting' CHECK (status IN ('counting', 'completed', 'cancelled')),
    created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
    completed_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    completed_at TEXT
  );
  CREATE TABLE stocktake_lines (
    stocktake_id INTEGER NOT NULL REFERENCES stocktakes(id) ON DELETE CASCADE,
    item_id INTEGER NOT NULL REFERENCES items(id) ON DELETE RESTRICT,
    expected_quantity INTEGER NOT NULL CHECK (expected_quantity >= 0),
    counted_quantity INTEGER CHECK (counted_quantity >= 0),
    PRIMARY KEY (stocktake_id, item_id)
  );
  CREATE TABLE suppliers (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL COLLATE NOCASE UNIQUE CHECK (length(name) BETWEEN 1 AND 100),
    contact TEXT NOT NULL DEFAULT '' CHECK (length(contact) <= 200),
    is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
  );
  CREATE TABLE purchase_orders (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    supplier_id INTEGER NOT NULL REFERENCES suppliers(id) ON DELETE RESTRICT,
    status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'ordered', 'partially_received', 'received', 'cancelled')),
    note TEXT NOT NULL DEFAULT '' CHECK (length(note) <= 500),
    created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    ordered_at TEXT
  );
  CREATE TABLE purchase_order_lines (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    purchase_order_id INTEGER NOT NULL REFERENCES purchase_orders(id) ON DELETE CASCADE,
    item_id INTEGER NOT NULL REFERENCES items(id) ON DELETE RESTRICT,
    ordered_quantity INTEGER NOT NULL CHECK (ordered_quantity > 0),
    received_quantity INTEGER NOT NULL DEFAULT 0 CHECK (received_quantity >= 0 AND received_quantity <= ordered_quantity),
    UNIQUE(purchase_order_id, item_id)
  );
  CREATE TABLE purchase_receipts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    purchase_order_line_id INTEGER NOT NULL REFERENCES purchase_order_lines(id) ON DELETE RESTRICT,
    location_id INTEGER NOT NULL REFERENCES locations(id) ON DELETE RESTRICT,
    quantity INTEGER NOT NULL CHECK (quantity > 0),
    received_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
  );
  CREATE TABLE csv_imports (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    import_type TEXT NOT NULL CHECK (import_type IN ('items', 'inventory')),
    status TEXT NOT NULL DEFAULT 'previewed' CHECK (status IN ('previewed', 'committed', 'expired')),
    payload TEXT NOT NULL,
    result TEXT NOT NULL,
    created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
    expires_at TEXT NOT NULL,
    committed_at TEXT,
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
  );
  CREATE INDEX sessions_user_id_index ON sessions(user_id);
  CREATE INDEX inventory_location_index ON inventory_balances(location_id);
  CREATE INDEX stock_movements_item_index ON stock_movements(item_id, created_at DESC);
  CREATE INDEX audit_logs_created_index ON audit_logs(created_at DESC);

  INSERT INTO inventory_balances (item_id, location_id, quantity)
    SELECT id, location_id, 1 FROM items WHERE location_id IS NOT NULL;
  INSERT INTO stock_movements (item_id, movement_type, quantity, to_location_id, reason)
    SELECT id, 'opening', 1, location_id, '既存品目からの開始在庫移行'
    FROM items WHERE location_id IS NOT NULL;
`,
  },
  {
    version: 4,
    sql: `
  ALTER TABLE users ADD COLUMN avatar_key TEXT NOT NULL DEFAULT 'cat'
    CHECK (avatar_key IN ('cat', 'dog', 'rabbit', 'fox', 'bear', 'penguin'));
`,
  },
  {
    version: 5,
    sql: `
  ALTER TABLE users ADD COLUMN avatar_key_v2 TEXT NOT NULL DEFAULT 'cat'
    CHECK (avatar_key_v2 IN ('cat', 'dog', 'rabbit', 'fox', 'bear', 'penguin', 'chicken'));
  UPDATE users SET avatar_key_v2 = avatar_key;
  ALTER TABLE users DROP COLUMN avatar_key;
  ALTER TABLE users RENAME COLUMN avatar_key_v2 TO avatar_key;
`,
  },
] as const;

const applyMigrations = (database: DatabaseSync) => {
  database.exec(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      version INTEGER PRIMARY KEY,
      applied_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
    );
  `);

  const isApplied = database.prepare(
    "SELECT 1 FROM schema_migrations WHERE version = ?",
  );
  const recordMigration = database.prepare(
    "INSERT INTO schema_migrations (version) VALUES (?)",
  );
  for (const migration of MIGRATIONS) {
    if (isApplied.get(migration.version)) continue;
    database.exec("BEGIN IMMEDIATE");
    try {
      database.exec(migration.sql);
      recordMigration.run(migration.version);
      database.exec("COMMIT");
    } catch (error) {
      database.exec("ROLLBACK");
      throw error;
    }
  }
};

export const DEFAULT_DATABASE_PATH = resolve(
  import.meta.dirname,
  "../data/items.sqlite",
);

export const openDatabase = (
  databasePath = process.env.DATABASE_PATH ?? DEFAULT_DATABASE_PATH,
) => {
  if (databasePath !== ":memory:")
    mkdirSync(dirname(resolve(databasePath)), { recursive: true });

  const database = new DatabaseSync(databasePath);
  database.exec("PRAGMA foreign_keys = ON;");
  if (databasePath !== ":memory:") database.exec("PRAGMA journal_mode = WAL;");
  applyMigrations(database);
  return database;
};

export type AppDatabase = ReturnType<typeof openDatabase>;

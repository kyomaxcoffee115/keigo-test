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

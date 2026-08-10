import { readdirSync, readFileSync, mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";

export const DEFAULT_DATABASE_PATH = resolve(
  import.meta.dirname,
  "../data/cinegu.sqlite",
);

export type AppDatabase = DatabaseSync;

export const openDatabase = (
  databasePath = process.env.DATABASE_PATH ?? DEFAULT_DATABASE_PATH,
): AppDatabase => {
  if (databasePath !== ":memory:")
    mkdirSync(dirname(resolve(databasePath)), { recursive: true });
  const database = new DatabaseSync(databasePath);
  database.exec("PRAGMA foreign_keys = ON;");
  if (databasePath !== ":memory:") database.exec("PRAGMA journal_mode = WAL;");
  applyMigrations(database);
  return database;
};

const applyMigrations = (database: AppDatabase) => {
  database.exec(
    "CREATE TABLE IF NOT EXISTS schema_migrations (version INTEGER PRIMARY KEY, applied_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')))",
  );
  const directory = resolve(import.meta.dirname, "../migrations");
  const migrations = readdirSync(directory)
    .filter((file) => /^\d+_.+\.sql$/.test(file))
    .sort();
  const applied = database.prepare(
    "SELECT version FROM schema_migrations WHERE version = ?",
  );
  const record = database.prepare(
    "INSERT INTO schema_migrations (version) VALUES (?)",
  );
  for (const migration of migrations) {
    const version = Number(migration.slice(0, migration.indexOf("_")));
    if (applied.get(version)) continue;
    database.exec("BEGIN IMMEDIATE");
    try {
      database.exec(readFileSync(resolve(directory, migration), "utf8"));
      record.run(version);
      database.exec("COMMIT");
    } catch (error) {
      database.exec("ROLLBACK");
      throw error;
    }
  }
};

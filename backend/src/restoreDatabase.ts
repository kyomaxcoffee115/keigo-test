import { copyFileSync, existsSync, mkdirSync, unlinkSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";

import { DEFAULT_DATABASE_PATH } from "./database.js";

const argument = (name: string) => {
  const index = process.argv.indexOf(name);
  return index >= 0 ? process.argv[index + 1] : undefined;
};
const sqlString = (value: string) => `'${value.replaceAll("'", "''")}'`;
const sourceArgument = argument("--source");
const source = resolve(sourceArgument ?? "");
const target = resolve(
  argument("--target") ?? process.env.DATABASE_PATH ?? DEFAULT_DATABASE_PATH,
);

if (argument("--confirm") !== "RESTORE")
  throw new Error("復元は --confirm RESTORE を指定して実行してください。");
if (!sourceArgument)
  throw new Error("復元元を --source <backup.sqlite> で指定してください。");
if (!existsSync(source))
  throw new Error(`復元元バックアップが見つかりません: ${source}`);
if (source === target)
  throw new Error("復元元と復元先に同じファイルは指定できません。");

mkdirSync(dirname(target), { recursive: true });
let safetyBackup: string | undefined;
if (existsSync(target)) {
  safetyBackup = `${target}.pre-restore-${new Date().toISOString().replaceAll(/[:.]/g, "-")}.sqlite`;
  const database = new DatabaseSync(target);
  try {
    database.exec("PRAGMA wal_checkpoint(TRUNCATE);");
    database.exec(`VACUUM INTO ${sqlString(safetyBackup)};`);
  } finally {
    database.close();
  }
}
for (const suffix of ["-wal", "-shm"]) {
  const sidecar = `${target}${suffix}`;
  if (existsSync(sidecar)) unlinkSync(sidecar);
}
copyFileSync(source, target);
console.log(`復元しました: ${target}`);
if (safetyBackup) console.log(`復元前バックアップ: ${safetyBackup}`);

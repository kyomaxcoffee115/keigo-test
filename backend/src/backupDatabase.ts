import { existsSync, mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";

import { DEFAULT_DATABASE_PATH } from "./database.js";

const argument = (name: string) => {
  const index = process.argv.indexOf(name);
  return index >= 0 ? process.argv[index + 1] : undefined;
};
const sqlString = (value: string) => `'${value.replaceAll("'", "''")}'`;
const source = resolve(
  argument("--source") ?? process.env.DATABASE_PATH ?? DEFAULT_DATABASE_PATH,
);
const output = resolve(
  argument("--output") ??
    `./backups/cinegu-${new Date().toISOString().replaceAll(/[:.]/g, "-")}.sqlite`,
);

if (source === output)
  throw new Error("バックアップ元と出力先に同じファイルは指定できません。");
if (!existsSync(source))
  throw new Error(`バックアップ元DBが見つかりません: ${source}`);
if (existsSync(output)) throw new Error(`出力先が既に存在します: ${output}`);

mkdirSync(dirname(output), { recursive: true });
const database = new DatabaseSync(source);
try {
  database.exec("PRAGMA wal_checkpoint(TRUNCATE);");
  database.exec(`VACUUM INTO ${sqlString(output)};`);
  console.log(`バックアップを作成しました: ${output}`);
} finally {
  database.close();
}

import { chmodSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

const argumentsByName = new Map<string, string>();
for (let index = 2; index < process.argv.length; index += 2) {
  const name = process.argv[index];
  const value = process.argv[index + 1];
  if (!name?.startsWith("--") || value === undefined)
    throw new Error("引数は --name value の形式で指定してください。");
  argumentsByName.set(name.slice(2), value);
}

if (argumentsByName.get("confirm") !== "CINEGU-SAAS-CUTOVER")
  throw new Error("--confirm CINEGU-SAAS-CUTOVER が必要です。");
const administratorEmail = (
  argumentsByName.get("admin-email") ?? ""
).toLowerCase();
if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(administratorEmail))
  throw new Error("--admin-email に実在する管理者メールを指定してください。");
const administratorUserId =
  argumentsByName.get("admin-user-id") ?? "admin.cinegu";
if (!/^[A-Za-z0-9._-]{3,50}$/.test(administratorUserId))
  throw new Error("--admin-user-id が正しくありません。");
const output = resolve(
  argumentsByName.get("output") ?? "./data/cinegu-saas-cutover.sql",
);
const sqlText = (value: string) => value.replaceAll("'", "''");

const sql = `-- 実行前に本番D1のバックアップと対象管理者を再確認すること。
UPDATE users
SET status='suspended',email=NULL,email_verified_at=NULL,invitation_sent_at=NULL,updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now')
WHERE tenant_id=(SELECT id FROM tenants WHERE tenant_code='cinegu')
  AND user_id<>'${sqlText(administratorUserId)}';

UPDATE users
SET status='active',email='${sqlText(administratorEmail)}',email_verified_at=strftime('%Y-%m-%dT%H:%M:%fZ','now'),updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now')
WHERE tenant_id=(SELECT id FROM tenants WHERE tenant_code='cinegu')
  AND user_id='${sqlText(administratorUserId)}';

UPDATE sessions
SET revoked_at=strftime('%Y-%m-%dT%H:%M:%fZ','now')
WHERE tenant_id=(SELECT id FROM tenants WHERE tenant_code='cinegu') AND revoked_at IS NULL;

SELECT user_id,status,email,email_verified_at
FROM users WHERE tenant_id=(SELECT id FROM tenants WHERE tenant_code='cinegu')
ORDER BY id;
PRAGMA foreign_key_check;
`;

writeFileSync(output, sql, { encoding: "utf8", mode: 0o600 });
chmodSync(output, 0o600);
console.log(`切替SQLを作成しました: ${output}`);

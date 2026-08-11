import { createInterface } from "node:readline/promises";
import { stdin, stdout } from "node:process";

import { hashPassword } from "./auth.js";
import { openDatabase } from "./database.js";

const prompt = createInterface({ input: stdin, output: stdout });
const database = openDatabase();
try {
  if (
    database.prepare("SELECT 1 FROM user_roles WHERE role_code = 'admin'").get()
  )
    throw new Error("初期管理者はすでに作成されています。");
  const userId = (await prompt.question("ユーザーID: ")).trim();
  const displayName = (await prompt.question("表示名: ")).trim();
  const password = await prompt.question(
    "パスワード（画面表示に注意してください）: ",
  );
  if (
    !/^[A-Za-z0-9._-]{3,50}$/.test(userId) ||
    !displayName ||
    password.length < 12
  )
    throw new Error(
      "ユーザーIDは3〜50文字、表示名は必須、パスワードは12文字以上です。",
    );
  const { hash, salt } = await hashPassword(password);
  const result = database
    .prepare(
      "INSERT INTO users (tenant_id,user_id,display_name,password_hash,password_salt) SELECT id,?,?,?,? FROM tenants WHERE tenant_code='cinegu'",
    )
    .run(userId, displayName, hash, salt);
  database
    .prepare(
      "INSERT INTO user_roles (tenant_id,user_id,role_code) SELECT tenant_id,id,'admin' FROM users WHERE id=?",
    )
    .run(result.lastInsertRowid);
  console.log("初期管理者を作成しました。");
} finally {
  prompt.close();
  database.close();
}

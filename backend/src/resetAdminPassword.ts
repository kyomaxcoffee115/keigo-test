import { createInterface } from "node:readline/promises";
import { stdin, stdout } from "node:process";

import { hashPassword, validatePassword } from "./auth.js";
import { openDatabase } from "./database.js";

const readHidden = (prompt: string): Promise<string> =>
  new Promise((resolve, reject) => {
    if (!stdin.isTTY) {
      reject(
        new Error("パスワードの非表示入力には対話型ターミナルが必要です。"),
      );
      return;
    }
    let value = "";
    stdout.write(prompt);
    stdin.setRawMode(true);
    stdin.resume();
    const onData = (chunk: Buffer) => {
      const key = chunk.toString("utf8");
      if (key === "\u0003") {
        cleanup();
        reject(new Error("操作を中止しました。"));
      } else if (key === "\r" || key === "\n") {
        cleanup();
        stdout.write("\n");
        resolve(value);
      } else if (key === "\u007f" || key === "\b") {
        value = value.slice(0, -1);
      } else if (!key.startsWith("\u001b")) {
        value += key;
      }
    };
    const cleanup = () => {
      stdin.off("data", onData);
      stdin.setRawMode(false);
      stdin.pause();
    };
    stdin.on("data", onData);
  });

const prompt = createInterface({ input: stdin, output: stdout });
const database = openDatabase();

try {
  const userId = (await prompt.question("管理者ユーザーID: ")).trim();
  const user = database
    .prepare(
      `SELECT u.id, u.user_id FROM users u JOIN user_roles ur ON ur.user_id = u.id
       WHERE u.user_id = ? COLLATE NOCASE AND ur.role_code = 'admin' AND u.archived_at IS NULL`,
    )
    .get(userId) as { id: number; user_id: string } | undefined;
  if (!user) throw new Error("有効な管理者ユーザーが見つかりません。");

  const password = await readHidden("新しいパスワード（12〜128文字）: ");
  const confirmation = await readHidden("新しいパスワード（確認）: ");
  if (password !== confirmation) throw new Error("パスワードが一致しません。");
  validatePassword(password);
  const { hash, salt } = await hashPassword(password);
  database.exec("BEGIN IMMEDIATE");
  try {
    database
      .prepare(
        "UPDATE users SET password_hash = ?, password_salt = ?, failed_login_count = 0, locked_until = NULL, updated_at = ? WHERE id = ?",
      )
      .run(hash, salt, new Date().toISOString(), user.id);
    database
      .prepare(
        "UPDATE sessions SET revoked_at = ? WHERE user_id = ? AND revoked_at IS NULL",
      )
      .run(new Date().toISOString(), user.id);
    database
      .prepare(
        "INSERT INTO audit_logs (actor_user_id, action, target_type, target_id, reason) VALUES (?, 'reset_admin_password', 'user', ?, 'CLIでの管理者パスワード再設定')",
      )
      .run(user.id, String(user.id));
    database.exec("COMMIT");
  } catch (error) {
    database.exec("ROLLBACK");
    throw error;
  }
  console.log(
    `管理者 ${user.user_id} のパスワードを更新し、既存セッションを失効しました。`,
  );
} finally {
  prompt.close();
  database.close();
}

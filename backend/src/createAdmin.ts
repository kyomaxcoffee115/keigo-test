import { openDatabase } from "./database.js";
import { hashPassword, validateCredentials } from "./auth.js";

const [userId, displayName, password] = process.argv.slice(2);
validateCredentials(userId, password, displayName);
const normalizedUserId = userId!;
const normalizedDisplayName = displayName!;
const database = openDatabase();
try {
  const existing = database.prepare("SELECT id FROM users WHERE user_id = ?").get(normalizedUserId);
  if (existing) throw new Error("そのユーザーIDはすでに登録されています。");
  const { hash, salt } = await hashPassword(password!);
  database.prepare("INSERT INTO users (user_id, display_name, password_hash, password_salt, role, status) VALUES (?, ?, ?, ?, 'admin', 'active')")
    .run(normalizedUserId.trim(), normalizedDisplayName.trim(), hash, salt);
  console.log(`初期管理者 ${normalizedUserId} を作成しました。`);
} finally {
  database.close();
}

import { hashPassword, validateCredentials } from './auth.js'
import { openDatabase } from './database.js'

const [userId, password] = process.argv.slice(2)
validateCredentials(userId, password)

const database = openDatabase()
try {
  const normalizedUserId = userId!
  const account = database
    .prepare('SELECT id, display_name FROM users WHERE user_id = ? COLLATE NOCASE')
    .get(normalizedUserId) as { id: number; display_name: string } | undefined
  if (!account) throw new Error('対象の管理者アカウントが見つかりませんでした。')

  const { hash, salt } = await hashPassword(password!)
  database.exec('BEGIN IMMEDIATE')
  try {
    database
      .prepare(
        "UPDATE users SET password_hash = ?, password_salt = ?, role = 'admin', status = 'active', must_change_password = 0, updated_at = ? WHERE id = ?",
      )
      .run(hash, salt, new Date().toISOString(), account.id)
    database.prepare('DELETE FROM sessions WHERE user_id = ?').run(account.id)
    database.exec('COMMIT')
  } catch (error) {
    database.exec('ROLLBACK')
    throw error
  }
  console.log(`管理者 ${normalizedUserId} を有効化し、パスワードを更新しました。`)
} finally {
  database.close()
}

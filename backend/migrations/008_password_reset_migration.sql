-- Worker移行時の認証方式と初回パスワード再設定状態を管理する。
-- 既存SQLite利用者はscryptのまま継続し、D1移行データではPBKDF2の一時パスワードを設定する。
ALTER TABLE users ADD COLUMN password_algorithm TEXT NOT NULL DEFAULT 'scrypt'
  CHECK (password_algorithm IN ('scrypt', 'pbkdf2_sha256'));
ALTER TABLE users ADD COLUMN password_reset_required INTEGER NOT NULL DEFAULT 0
  CHECK (password_reset_required IN (0, 1));

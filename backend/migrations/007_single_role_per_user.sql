-- ロールは権限プロファイルとして一人につき一つだけ割り当てる。
CREATE UNIQUE INDEX IF NOT EXISTS idx_user_roles_single_role
  ON user_roles(user_id);

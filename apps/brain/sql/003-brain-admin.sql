-- MySQL 8.4, InnoDB。以迁移账号（root）在 yike_auth 库中执行；可重复执行（CREATE TABLE IF NOT EXISTS）。
-- 易客后台：每用户每日 token 额度覆盖 + 管理操作审计。不含密码、令牌或对话内容。

-- 每用户每日 token 上限覆盖；没有行的用户用环境变量 BRAIN_DAILY_TOKENS。0 表示禁止使用 AI。
CREATE TABLE IF NOT EXISTS yike_ai_quota (
  user_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  daily_tokens INT UNSIGNED NOT NULL,
  updated_at BIGINT NOT NULL,
  updated_by CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  PRIMARY KEY(user_id),
  CONSTRAINT yike_ai_quota_user FOREIGN KEY(user_id) REFERENCES yike_users(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- 后台写操作审计（建号、停用/启用、强制下线、重置密码、改额度）。detail 为 JSON 文本，不含密码。
CREATE TABLE IF NOT EXISTS yike_admin_audit (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  at BIGINT NOT NULL,
  admin_user_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  action VARCHAR(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  target_user_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL,
  detail VARCHAR(1024) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NULL,
  PRIMARY KEY(id),
  KEY yike_admin_audit_at(at)
) ENGINE=InnoDB;

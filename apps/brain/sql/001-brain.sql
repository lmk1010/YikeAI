-- MySQL 8.4, InnoDB。以迁移账号在 yike_auth 库中执行；可重复执行。
-- 只记录用量元数据，不存任何对话内容、工具参数或模型输出。
-- 不含 DROP/ALTER/GRANT；应用账号已由 099-app-grants.sql 授予本库 SELECT/INSERT/UPDATE/DELETE。
CREATE TABLE IF NOT EXISTS yike_ai_usage (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  at BIGINT NOT NULL,
  purpose ENUM('reply','triage','summary') NOT NULL,
  shop_id VARCHAR(64) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NULL,
  prompt_tokens INT UNSIGNED NOT NULL DEFAULT 0,
  completion_tokens INT UNSIGNED NOT NULL DEFAULT 0,
  ok BOOLEAN NOT NULL,
  error_code VARCHAR(32) CHARACTER SET ascii COLLATE ascii_bin NULL,
  latency_ms INT UNSIGNED NOT NULL DEFAULT 0,
  PRIMARY KEY(id),
  KEY yike_ai_usage_user_at(user_id, at),
  KEY yike_ai_usage_at(at)
) ENGINE=InnoDB;

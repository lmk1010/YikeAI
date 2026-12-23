-- MySQL 8.4, InnoDB。以迁移账号在 yike_auth 库中执行；可重复执行（CREATE TABLE IF NOT EXISTS）。
-- 账号元数据：创建时间、最近登录、最近改密，仅供易客后台展示。不含密码、盐或令牌。
-- 已有账号在此表中没有行，后台显示「—」；之后的登录/改密会自动补写。
-- 账号服务对此表是「尽力写入」：表不存在时登录、建号不受影响，只是后台少了这几列。
CREATE TABLE IF NOT EXISTS yike_user_meta (
  user_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  created_at BIGINT NULL,
  last_login_at BIGINT NULL,
  password_changed_at BIGINT NULL,
  PRIMARY KEY(user_id),
  CONSTRAINT yike_user_meta_user FOREIGN KEY(user_id) REFERENCES yike_users(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- MySQL 8.4。以迁移账号（root）在 yike_auth 库中执行；可重复执行。
-- 给用量表加「本次请求的图片张数」列 images。MySQL 8.4 不支持 ADD COLUMN IF NOT EXISTS，
-- 这里先查 information_schema，列不存在才执行 ALTER，已存在则执行空语句 DO 0。
-- 在表尾追加带默认值的列，InnoDB 走 INSTANT 算法，不重建表、不锁写。
SET @yike_has_images := (SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'yike_ai_usage' AND COLUMN_NAME = 'images');
SET @yike_ddl := IF(@yike_has_images = 0,
  'ALTER TABLE yike_ai_usage ADD COLUMN images TINYINT UNSIGNED NOT NULL DEFAULT 0',
  'DO 0');
PREPARE yike_stmt FROM @yike_ddl;
EXECUTE yike_stmt;
DEALLOCATE PREPARE yike_stmt;
SET @yike_has_images := NULL, @yike_ddl := NULL;

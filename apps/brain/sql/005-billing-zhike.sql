-- MySQL 8.4, InnoDB。以迁移账号（root）在 yike_auth 库中执行；可重复执行（幂等）。
-- 计费改为与竞品智客一致的「AI 算力（次）」：套餐增加计费周期（month/year）、电脑登录数、商品学习数、详情页学习数、服务项；
-- 团队增加对应的自定义额度；新增设备登记表与学习计数表；旧种子套餐（trial/std/pro/ent）下架并新增 6 个档位；计费规则改为按次。
-- 前置：001~004 已执行。不含 DROP/GRANT；ALTER 只在列不存在时执行（MySQL 8.4 没有 ADD COLUMN IF NOT EXISTS，先查 information_schema）。
-- 表尾追加可空 / 带默认值的列，InnoDB 走 INSTANT 算法，不重建表、不锁写。
--
-- !! 执行时必须带 --default-character-set=utf8mb4，否则中文会被双重编码（上次事故）。例如：
--   docker exec -i <mysql 容器> mysql --default-character-set=utf8mb4 -uroot -p yike_auth < apps/brain/sql/005-billing-zhike.sql
-- 本文件开头另有 SET NAMES utf8mb4 兜底。
SET NAMES utf8mb4;

-- ---------- 加列（每列单独判断，部分执行过也能补齐；表名列名用字面量，避免与 information_schema 的排序规则冲突） ----------
SET @yike_ddl := IF((SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'yike_plans' AND COLUMN_NAME = 'cycle') = 0,
  'ALTER TABLE yike_plans ADD COLUMN cycle ENUM(''month'',''year'') NOT NULL DEFAULT ''month''', 'DO 0');
PREPARE yike_stmt FROM @yike_ddl; EXECUTE yike_stmt; DEALLOCATE PREPARE yike_stmt;

SET @yike_ddl := IF((SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'yike_plans' AND COLUMN_NAME = 'max_devices') = 0,
  'ALTER TABLE yike_plans ADD COLUMN max_devices INT UNSIGNED NULL', 'DO 0');
PREPARE yike_stmt FROM @yike_ddl; EXECUTE yike_stmt; DEALLOCATE PREPARE yike_stmt;

SET @yike_ddl := IF((SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'yike_plans' AND COLUMN_NAME = 'max_products') = 0,
  'ALTER TABLE yike_plans ADD COLUMN max_products INT UNSIGNED NULL', 'DO 0');
PREPARE yike_stmt FROM @yike_ddl; EXECUTE yike_stmt; DEALLOCATE PREPARE yike_stmt;

SET @yike_ddl := IF((SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'yike_plans' AND COLUMN_NAME = 'max_detail_pages') = 0,
  'ALTER TABLE yike_plans ADD COLUMN max_detail_pages INT UNSIGNED NULL', 'DO 0');
PREPARE yike_stmt FROM @yike_ddl; EXECUTE yike_stmt; DEALLOCATE PREPARE yike_stmt;

-- services：逗号分隔的服务项键（fingerprint 指纹防关联、proxyIp 代理 IP —— 即将支持；specialist、seniorConfig、hosting、onsite —— 人工服务项）
SET @yike_ddl := IF((SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'yike_plans' AND COLUMN_NAME = 'services') = 0,
  'ALTER TABLE yike_plans ADD COLUMN services VARCHAR(255) CHARACTER SET ascii COLLATE ascii_bin NOT NULL DEFAULT ''''', 'DO 0');
PREPARE yike_stmt FROM @yike_ddl; EXECUTE yike_stmt; DEALLOCATE PREPARE yike_stmt;

SET @yike_ddl := IF((SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'yike_teams' AND COLUMN_NAME = 'custom_devices') = 0,
  'ALTER TABLE yike_teams ADD COLUMN custom_devices INT UNSIGNED NULL', 'DO 0');
PREPARE yike_stmt FROM @yike_ddl; EXECUTE yike_stmt; DEALLOCATE PREPARE yike_stmt;

SET @yike_ddl := IF((SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'yike_teams' AND COLUMN_NAME = 'custom_products') = 0,
  'ALTER TABLE yike_teams ADD COLUMN custom_products INT UNSIGNED NULL', 'DO 0');
PREPARE yike_stmt FROM @yike_ddl; EXECUTE yike_stmt; DEALLOCATE PREPARE yike_stmt;

SET @yike_ddl := IF((SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'yike_teams' AND COLUMN_NAME = 'custom_detail_pages') = 0,
  'ALTER TABLE yike_teams ADD COLUMN custom_detail_pages INT UNSIGNED NULL', 'DO 0');
PREPARE yike_stmt FROM @yike_ddl; EXECUTE yike_stmt; DEALLOCATE PREPARE yike_stmt;

SET @yike_ddl := NULL;

-- ---------- 新表 ----------
-- 电脑登录（设备）：device_key 是客户端本地随机 ID 的 SHA-256 摘要，不含任何硬件信息。30 天无心跳视为释放（brain 登记时删除）。
CREATE TABLE IF NOT EXISTS yike_team_devices (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  team_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  device_key VARCHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  name VARCHAR(64) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NULL,
  user_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL,
  first_at BIGINT NOT NULL,
  last_seen_at BIGINT NOT NULL,
  PRIMARY KEY(id),
  UNIQUE KEY yike_team_devices_key(team_id, device_key),
  KEY yike_team_devices_seen(team_id, last_seen_at),
  CONSTRAINT yike_team_devices_team FOREIGN KEY(team_id) REFERENCES yike_teams(id)
) ENGINE=InnoDB;

-- 商品学习 / 详情页学习计数：item_key 是客户端上报的不可逆摘要，按 (团队, 类型, 摘要) 去重。
CREATE TABLE IF NOT EXISTS yike_team_learned (
  team_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  kind ENUM('product','detail') NOT NULL,
  item_key VARCHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  learned_at BIGINT NOT NULL,
  PRIMARY KEY(team_id, kind, item_key),
  CONSTRAINT yike_team_learned_team FOREIGN KEY(team_id) REFERENCES yike_teams(id)
) ENGINE=InnoDB;

-- ---------- 套餐 ----------
-- 旧种子套餐下架并改名「旧·…」（已在用的团队不受影响，可在后台变更到新档位）。名称前缀是幂等标记：改过名的不再动，后台之后的修改不会被覆盖。
UPDATE yike_plans SET listed = FALSE, name = CONCAT('旧·', name), updated_at = CAST(UNIX_TIMESTAMP(NOW(3)) * 1000 AS SIGNED)
 WHERE id IN ('trial','std','pro','ent') AND name NOT LIKE '旧·%';

-- 新档位（INSERT IGNORE：已存在则不覆盖后台改过的值）。monthly_points = 每期发放的算力次数；max_seats = 账号总数（含主账号，员工子账号 = max_seats - 1）；NULL = 不限。
SET @yike_now := CAST(UNIX_TIMESTAMP(NOW(3)) * 1000 AS SIGNED);
INSERT IGNORE INTO yike_plans(id,name,description,price_cents,price_text,cycle,monthly_points,max_shops,max_devices,max_seats,max_products,max_detail_pages,features,services,trial_days,listed,sort,created_at,updated_at) VALUES
 ('free','免费体验','销售开通，天数与额度可设',0,'免费','month',300,1,1,1,100,100,'autoReply,agentTools,vision,offlineAlert,autoRelogin,refundIntercept,pddAfterSales,export','',7,TRUE,10,@yike_now,@yike_now),
 ('lite','轻享版','单店起步，仅主账号',36800,NULL,'month',6000,8,1,1,1000,1000,'autoReply,agentTools,offlineAlert,autoRelogin','',NULL,TRUE,20,@yike_now,@yike_now),
 ('pro-y','专业版','多店小团队',379000,NULL,'year',190000,NULL,5,6,10000,10000,'autoReply,agentTools,vision,offlineAlert,autoRelogin,refundIntercept,pddAfterSales,export','specialist',NULL,TRUE,30,@yike_now,@yike_now),
 ('ent-y','企业版','多品牌多团队（推荐）',899000,NULL,'year',600000,NULL,NULL,31,NULL,NULL,'autoReply,agentTools,vision,offlineAlert,autoRelogin,refundIntercept,pddAfterSales,export','fingerprint,proxyIp,specialist,seniorConfig',NULL,TRUE,40,@yike_now,@yike_now),
 ('vip-y','尊享版','大型团队',1499000,NULL,'year',1200000,NULL,NULL,201,NULL,NULL,'autoReply,agentTools,vision,offlineAlert,autoRelogin,refundIntercept,pddAfterSales,export','fingerprint,proxyIp,specialist,seniorConfig,hosting',NULL,TRUE,50,@yike_now,@yike_now),
 ('custom-y','定制版','集团与深度定制',3999000,NULL,'year',4000000,NULL,NULL,NULL,NULL,NULL,'autoReply,agentTools,vision,offlineAlert,autoRelogin,refundIntercept,pddAfterSales,export','fingerprint,proxyIp,specialist,seniorConfig,hosting,onsite',NULL,TRUE,60,@yike_now,@yike_now);

-- 内部无限套餐：补上新增的能力开关（只在还没有 offlineAlert 时追加一次）。「易客内部」团队仍是内部无限（monthly_points 等为 NULL）。
UPDATE yike_plans SET features = 'autoReply,agentTools,vision,offlineAlert,autoRelogin,refundIntercept,pddAfterSales,export', updated_at = @yike_now
 WHERE id = 'internal' AND FIND_IN_SET('offlineAlert', features) = 0;

-- 附加项：积分包改叫算力包（单位：次）；加坐席改叫加子账号。只改仍是旧种子名称的行。
UPDATE yike_addons SET name = '算力包 · 5,000 次', updated_at = @yike_now WHERE id = 'points-5k' AND name = '积分包 · 5,000';
UPDATE yike_addons SET name = '算力包 · 20,000 次', updated_at = @yike_now WHERE id = 'points-20k' AND name = '积分包 · 20,000';
UPDATE yike_addons SET name = '算力包 · 100,000 次', updated_at = @yike_now WHERE id = 'points-100k' AND name = '积分包 · 100,000';
UPDATE yike_addons SET name = '加子账号', unit = '个 / 月', updated_at = @yike_now WHERE id = 'seat-1' AND name = '加坐席';

-- ---------- 计费规则：按次 ----------
-- 后台保存过规则（有 id=1 行）且还没有欢迎语开关时，改为：回复 1、摘要 1、分拣 0、欢迎语 1，带图每次另加 1，不按 token 加档，欢迎语计费开启。
-- 已有 welcomeBilling 的行（已迁移或后台之后改过）不再动。没有这一行时 brain 用代码默认值，同样是上述规则。
UPDATE yike_billing_rules
 SET rules = CAST(JSON_SET(CAST(rules AS JSON),
   '$.purposes.reply', 1, '$.purposes.summary', 1, '$.purposes.triage', 0, '$.purposes.welcome', 1,
   '$.image', JSON_OBJECT('mode', 'call', 'add', 1), '$.tiers', JSON_ARRAY(), '$.welcomeBilling', CAST('true' AS JSON)) AS CHAR),
     updated_at = @yike_now
 WHERE id = 1 AND JSON_VALID(rules) AND JSON_EXTRACT(rules, '$.welcomeBilling') IS NULL;

SET @yike_now := NULL;

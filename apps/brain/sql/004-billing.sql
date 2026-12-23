-- MySQL 8.4, InnoDB。以迁移账号（root）在 yike_auth 库中执行；可重复执行（CREATE TABLE IF NOT EXISTS + INSERT IGNORE）。
-- 易客积分计费：套餐、附加项、计费规则、团队（订阅）、团队成员、团队店铺、加购积分批次、积分流水。
-- 前置：001-brain.sql、003-brain-admin.sql 已执行（yike_users 来自 apps/auth/sql/001-init.sql）。
-- 不含 DROP/ALTER/GRANT；应用账号已由 099-app-grants.sql 授予本库 SELECT/INSERT/UPDATE/DELETE。
-- 种子数值对齐官网 apps/site/assets/config.js，上线后都可在后台改；重复执行不会覆盖后台改过的值。

-- 套餐。price_cents 为 NULL 表示面议（price_text 显示「按需报价」）；monthly_points / max_shops / max_seats 为 NULL 表示不限。
-- features 为逗号分隔的能力键：vision 识图、autoReply 自动接待、agentTools Agent 工具、pddAfterSales 拼多多售后动作、export 后台与数据导出。
-- trial_days 非空表示试用套餐：只有一个 trial_days 天的周期，到期即过期。
CREATE TABLE IF NOT EXISTS yike_plans (
  id VARCHAR(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  name VARCHAR(32) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  description VARCHAR(64) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NULL,
  price_cents INT UNSIGNED NULL,
  price_text VARCHAR(16) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NULL,
  monthly_points INT UNSIGNED NULL,
  max_shops INT UNSIGNED NULL,
  max_seats INT UNSIGNED NULL,
  features VARCHAR(255) CHARACTER SET ascii COLLATE ascii_bin NOT NULL DEFAULT '',
  trial_days SMALLINT UNSIGNED NULL,
  listed BOOLEAN NOT NULL DEFAULT TRUE,
  sort INT NOT NULL DEFAULT 0,
  created_at BIGINT NOT NULL,
  updated_at BIGINT NOT NULL,
  PRIMARY KEY(id)
) ENGINE=InnoDB;

-- 附加项：points 积分包（quantity = 积分数，validity_days 为 NULL 表示永不过期）；shops / seats 加店铺、加坐席（quantity = 个数）。
CREATE TABLE IF NOT EXISTS yike_addons (
  id VARCHAR(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  kind ENUM('points','shops','seats') NOT NULL,
  name VARCHAR(32) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  price_cents INT UNSIGNED NULL,
  unit VARCHAR(16) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NULL,
  quantity INT UNSIGNED NOT NULL,
  validity_days SMALLINT UNSIGNED NULL,
  listed BOOLEAN NOT NULL DEFAULT TRUE,
  sort INT NOT NULL DEFAULT 0,
  created_at BIGINT NOT NULL,
  updated_at BIGINT NOT NULL,
  PRIMARY KEY(id)
) ENGINE=InnoDB;

-- 计费规则：单行 JSON（id 固定为 1）。没有行时 brain 用代码里的默认值（billing-core.js DEFAULT_RULES）。
CREATE TABLE IF NOT EXISTS yike_billing_rules (
  id TINYINT UNSIGNED NOT NULL,
  rules VARCHAR(2048) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  updated_at BIGINT NOT NULL,
  updated_by CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL,
  PRIMARY KEY(id)
) ENGINE=InnoDB;

-- 团队 = 订阅。monthly_balance 本期月度积分（周期末清零），addon_balance 加购积分合计（= 未到期批次 remaining 之和）。
-- anchor_at 订阅起点，周期按北京时间自然月从它推算；expires_at 为 NULL 表示长期有效（内部团队）。
-- custom_* 为团队自定义额度（企业版按客户设置），非 NULL 时覆盖套餐值；extra_* 为加购的店铺 / 坐席。
CREATE TABLE IF NOT EXISTS yike_teams (
  id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  name VARCHAR(48) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  plan_id VARCHAR(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  status ENUM('trial','active','expired','paused') NOT NULL,
  cycle ENUM('month','year') NOT NULL DEFAULT 'month',
  anchor_at BIGINT NOT NULL,
  period_start BIGINT NOT NULL,
  period_end BIGINT NULL,
  expires_at BIGINT NULL,
  monthly_balance BIGINT NOT NULL DEFAULT 0,
  addon_balance BIGINT NOT NULL DEFAULT 0,
  period_used BIGINT NOT NULL DEFAULT 0,
  extra_seats INT UNSIGNED NOT NULL DEFAULT 0,
  extra_shops INT UNSIGNED NOT NULL DEFAULT 0,
  custom_points INT UNSIGNED NULL,
  custom_seats INT UNSIGNED NULL,
  custom_shops INT UNSIGNED NULL,
  note VARCHAR(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NULL,
  created_at BIGINT NOT NULL,
  updated_at BIGINT NOT NULL,
  PRIMARY KEY(id),
  UNIQUE KEY yike_teams_name(name),
  KEY yike_teams_plan(plan_id),
  CONSTRAINT yike_teams_plan_fk FOREIGN KEY(plan_id) REFERENCES yike_plans(id),
  CONSTRAINT yike_teams_balance_nonneg CHECK (monthly_balance >= 0 AND addon_balance >= 0)
) ENGINE=InnoDB;

-- 团队成员：一个账号只属于一个团队。role：owner 所有者 / admin 管理员 / agent 客服。
CREATE TABLE IF NOT EXISTS yike_team_members (
  user_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  team_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  role ENUM('owner','admin','agent') NOT NULL,
  joined_at BIGINT NOT NULL,
  PRIMARY KEY(user_id),
  KEY yike_team_members_team(team_id),
  CONSTRAINT yike_team_members_user FOREIGN KEY(user_id) REFERENCES yike_users(id) ON DELETE CASCADE,
  CONSTRAINT yike_team_members_team_fk FOREIGN KEY(team_id) REFERENCES yike_teams(id)
) ENGINE=InnoDB;

-- 团队已登记的店铺。shop_key 是客户端生成的不可逆摘要（不存店铺账号、Cookie 或平台 ID 明文）。
CREATE TABLE IF NOT EXISTS yike_team_shops (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  team_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  shop_key VARCHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  platform VARCHAR(16) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  name VARCHAR(64) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NULL,
  bound_by CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL,
  bound_at BIGINT NOT NULL,
  PRIMARY KEY(id),
  UNIQUE KEY yike_team_shops_key(team_id, shop_key),
  CONSTRAINT yike_team_shops_team FOREIGN KEY(team_id) REFERENCES yike_teams(id)
) ENGINE=InnoDB;

-- 加购积分批次：每次开通积分包 / 管理员加分是一批，按到期时间先后扣（先月度后加购）。
CREATE TABLE IF NOT EXISTS yike_point_lots (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  team_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  points INT UNSIGNED NOT NULL,
  remaining INT UNSIGNED NOT NULL,
  expires_at BIGINT NULL,
  created_at BIGINT NOT NULL,
  ref VARCHAR(64) CHARACTER SET ascii COLLATE ascii_bin NULL,
  PRIMARY KEY(id),
  KEY yike_point_lots_team(team_id, remaining),
  CONSTRAINT yike_point_lots_team_fk FOREIGN KEY(team_id) REFERENCES yike_teams(id)
) ENGINE=InnoDB;

-- 积分流水：每一笔发放 / 消费 / 加购 / 调整 / 过期。delta 有正负；balance_after 为变动后团队总余额（月度 + 加购）。
-- ref 为关联调用 id（consume）或订单号等；operator_id 为后台操作人（消费为 NULL）。不含对话内容。
CREATE TABLE IF NOT EXISTS yike_point_ledger (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  team_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  user_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL,
  at BIGINT NOT NULL,
  type ENUM('grant','consume','topup','adjust','expire') NOT NULL,
  delta BIGINT NOT NULL,
  balance_after BIGINT NOT NULL,
  bucket ENUM('monthly','addon','both') NOT NULL,
  ref VARCHAR(64) CHARACTER SET ascii COLLATE ascii_bin NULL,
  note VARCHAR(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NULL,
  operator_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL,
  order_no VARCHAR(64) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NULL,
  PRIMARY KEY(id),
  KEY yike_point_ledger_team_at(team_id, at),
  KEY yike_point_ledger_at(at),
  KEY yike_point_ledger_type_at(type, at)
) ENGINE=InnoDB;

-- ---------- 种子数据（INSERT IGNORE：已存在则不覆盖后台的修改） ----------
SET @yike_now := CAST(UNIX_TIMESTAMP(NOW(3)) * 1000 AS SIGNED);
INSERT IGNORE INTO yike_plans(id,name,description,price_cents,price_text,monthly_points,max_shops,max_seats,features,trial_days,listed,sort,created_at,updated_at) VALUES
 ('trial','试用','先用一家店试流程',0,'免费',500,1,1,'vision,autoReply,agentTools',14,TRUE,10,@yike_now,@yike_now),
 ('std','标准版','单人运营的小店',19900,NULL,6000,3,2,'vision,autoReply,agentTools',NULL,TRUE,20,@yike_now,@yike_now),
 ('pro','专业版','有客服小组的多店商家',59900,NULL,30000,10,8,'vision,autoReply,agentTools,pddAfterSales',NULL,TRUE,30,@yike_now,@yike_now),
 ('ent','企业版','多品牌、多团队',NULL,'按需报价',100000,30,30,'vision,autoReply,agentTools,pddAfterSales,export',NULL,TRUE,40,@yike_now,@yike_now),
 ('internal','内部无限','易客内部使用',0,'内部',NULL,NULL,NULL,'vision,autoReply,agentTools,pddAfterSales,export',NULL,FALSE,90,@yike_now,@yike_now);
INSERT IGNORE INTO yike_addons(id,kind,name,price_cents,unit,quantity,validity_days,listed,sort,created_at,updated_at) VALUES
 ('shop-1','shops','加店铺',2900,'店 / 月',1,NULL,TRUE,10,@yike_now,@yike_now),
 ('seat-1','seats','加坐席',4900,'坐席 / 月',1,NULL,TRUE,20,@yike_now,@yike_now),
 ('points-5k','points','积分包 · 5,000',11900,'包',5000,365,TRUE,30,@yike_now,@yike_now),
 ('points-20k','points','积分包 · 20,000',42900,'包',20000,365,TRUE,40,@yike_now,@yike_now),
 ('points-100k','points','积分包 · 100,000',199000,'包',100000,365,TRUE,50,@yike_now,@yike_now);

-- 默认团队「易客内部」（内部无限套餐，长期有效），首次执行时把现有全部账号放进去：admin 账号为团队管理员，其余为客服。
-- 只在团队首次创建时迁移成员；之后重复执行不会把后台移出的账号再加回来。
SET @yike_team := '00000000-0000-4000-8000-000000000001';
SET @yike_fresh := (SELECT COUNT(*) = 0 FROM yike_teams WHERE id = @yike_team);
-- 周期终点 = 起点 + 1 个月（北京时间与 UTC 差固定 8 小时，按 UTC 加月与 brain 的结果最多差到月末对齐，下次结算即纠正）
INSERT IGNORE INTO yike_teams(id,name,plan_id,status,cycle,anchor_at,period_start,period_end,expires_at,monthly_balance,addon_balance,period_used,
  extra_seats,extra_shops,custom_points,custom_seats,custom_shops,note,created_at,updated_at)
 VALUES(@yike_team,'易客内部','internal','active','month',@yike_now,@yike_now,
  CAST(UNIX_TIMESTAMP(DATE_ADD(FROM_UNIXTIME(@yike_now/1000),INTERVAL 1 MONTH))*1000 AS SIGNED),NULL,0,0,0,0,0,NULL,NULL,NULL,'系统默认团队',@yike_now,@yike_now);
INSERT IGNORE INTO yike_team_members(user_id,team_id,role,joined_at)
 SELECT u.id,@yike_team,IF(u.role='admin','admin','agent'),@yike_now FROM yike_users u WHERE @yike_fresh = 1;
SET @yike_now := NULL, @yike_team := NULL, @yike_fresh := NULL;

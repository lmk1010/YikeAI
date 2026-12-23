# 易客大脑服务（yike-brain）

易客云端的 AI 后端：代理对话模型（DeepSeek，OpenAI 兼容）、按用户计算额度、记录调用用量。客户端只持有易客登录令牌，**模型密钥只在服务器上**，不会写进仓库、日志或任何响应。

- Node 24，无 Web 框架，唯一依赖 `mysql2`（与 `apps/auth` 同版本 3.26.4）。
- 默认端口 4816，只在 Docker 内部网络暴露，由网关 `location /v1/ai/` 代理。
- 不保存对话内容：数据库只记用户、时间、用途、店铺 ID、token 数、成功与否、错误码、耗时。

## 接口

所有 `/v1/ai/*` 需要 `Authorization: Bearer <易客令牌>`（与 `/v1/login` 返回的 `token` 相同）。服务用内部地址调账号服务 `/v1/me` 校验，结果按令牌摘要缓存最长 60 秒（且不超过会话到期）。所以退出登录后，令牌最多还能在大脑这边用 60 秒。

错误统一为 `{"error":{"code":"...","message":"中文说明"}}`，响应头均为 `Cache-Control: no-store`。

### `GET /healthz`
`200 {"ok":true,"service":"yike-brain"}`；用量存储不可用时 `503`。

### `POST /v1/ai/chat`
请求（`Content-Type: application/json`）。不带图片时请求体最大 256 KiB；带图片时最大 6 MiB（网关同样限制 6 MiB）。

```json
{
  "purpose": "reply",
  "shopId": "可选，≤64 字符",
  "messages": [
    {"role": "system", "content": "..."},
    {"role": "user", "content": "..."},
    {"role": "assistant", "content": null, "tool_calls": [{"id": "call_1", "type": "function", "function": {"name": "search_knowledge", "arguments": "{\"query\":\"尺码\"}"}}]},
    {"role": "tool", "tool_call_id": "call_1", "content": "工具结果文本"}
  ],
  "tools": [{"type": "function", "function": {"name": "search_knowledge", "description": "...", "parameters": {"type": "object"}}}],
  "temperature": 0.3,
  "max_tokens": 400
}
```

服务端约束：

| 项 | 限制 |
|---|---|
| 模型 | 固定 `deepseek-chat`，客户端传 `model` 会被忽略 |
| `purpose` | 必填，`reply` / `triage` / `summary` / `welcome`（欢迎语走模型） |
| `messages` | 1–40 条；角色 `system/user/assistant/tool`；`content` 与 `tool_calls[].function.arguments` 总字符 ≤ 24000 |
| 图片 | 仅 `user` 消息的 `content` 可为数组：`[{"type":"text","text":"..."},{"type":"image_url","image_url":{"url":"data:image/jpeg;base64,..."}}]`。只接受 `data:image/(jpeg\|png\|webp);base64,` 的 data URL（**不接受任何网络链接**，防 SSRF），并核对文件头与声明格式一致；单张解码后 ≤ 1.5 MiB，每次请求合计 ≤ 3 张；数组 ≤ 16 段；`detail` 等其他字段丢弃。图片字节不计入 24000 字符，`text` 分段计入 |
| `tools` | ≤ 12 个，名称 `^[A-Za-z0-9_-]{1,64}$` 且不重复，说明 ≤ 1024 字符 |
| `temperature` | 钳制到 0–0.7，默认 0.3 |
| `max_tokens` | 钳制到 1–600，默认 600 |
| 上游超时 | 25 秒，非流式 |

成功 `200`：

```json
{"message":{"role":"assistant","content":"文本或 null","tool_calls":[...可选]},"usage":{"prompt_tokens":100,"completion_tokens":20},"model":"deepseek-chat"}
```

错误：

| 状态 | code | 场景 |
|---|---|---|
| 400 | `invalid_request` / `limit_exceeded` | 格式错误 / 超过上表限制（含单张图片超 1.5MB、超过 3 张） |
| 400 | `invalid_image` | 图片不是允许格式的 base64 data URL（含 http/https 外链、gif/svg、文件头与声明不符） |
| 401 | `invalid_session` | 无令牌、令牌无效或已过期 |
| 402 | `points_insufficient` / `subscription_expired` | AI 算力余额不足（「余额不足,请及时充值,以免影响您正常使用」）/ 套餐到期；错误体另带 `rechargeUrl` |
| 403 | `device_required` / `device_not_registered` / `feature_disabled` / `no_team` / `team_paused` | 见下「AI 算力计费」 |
| 413 / 415 | `too_large` / `invalid_type` | 请求体过大 / 不是 JSON |
| 429 | `rate_limited` | 每分钟请求超限或同一用户并发 >4，带 `Retry-After` |
| 429 | `quota_exceeded` | 今日 token 额度用完，`Retry-After` 为距北京时间次日 0 点的秒数 |
| 502 | `upstream_error` / `upstream_invalid` | 上游 5xx、鉴权失败、网络错误或返回格式异常 |
| 503 | `upstream_busy` | 上游 429（带 `Retry-After: 5`） |
| 503 | `ai_unavailable` / `auth_unavailable` / `store_unavailable` / `busy` | 未配置密钥 / 账号服务不可达 / 用量库不可用 / 全局并发满 |
| 504 | `upstream_timeout` | 上游 25 秒未响应 |

### `GET /v1/ai/quota`
`200 {"usedTokens":1234,"limitTokens":200000,"resetAt":1765296000000}`。`resetAt` 为毫秒时间戳（北京时间次日 0 点）。

## 额度

- 每用户每日 token 上限：`BRAIN_DAILY_TOKENS`（默认 200000），按 `prompt_tokens + completion_tokens` 累计，北京时间自然日重置。在调用前检查，所以最后一次调用可能略超。
- 每用户每分钟请求上限：`BRAIN_PER_MINUTE`（默认 30），进程内计数。
- 失败调用也记一行（token 为 0，带 `error_code`），因额度/限流被拒绝的请求不记录。每行另记本次请求的图片张数 `images`（不存图片内容）。
- 后台可给单个用户设置每日上限（表 `yike_ai_quota`），覆盖默认值；设为 0 即禁止该用户使用 AI，删除覆盖则恢复默认。`/v1/ai/quota` 与 `/v1/ai/chat` 按覆盖值执行，改动立即生效。

## AI 算力计费与团队（`/v1/billing/*`、`/v1/ai/chat` 扣次）

与竞品智客一致：计量单位是「AI 算力（次）」，**没有 token 计量**。代码：`billing-core.js`（纯逻辑：结算、扣次、加购、调整、开通 / 续费、规则校验，不碰数据库与时钟）、`billing.js`（接到存储上，含电脑登录与学习计数）、`admin-billing.js`（后台接口）、`billing-seed.js`（种子，与 `sql/005-billing-zhike.sql` 一致）。历史原因，库表与兼容字段仍叫 `points` / `monthly_*`，含义均为「次」。

**数据模型**（`sql/004-billing.sql` + `sql/005-billing-zhike.sql`）：`yike_plans` 套餐（`cycle` 月付 / 年付、`monthly_points` 每期次数、`max_shops` / `max_devices` / `max_seats`（含主账号，员工子账号 = 它 − 1）/ `max_products` / `max_detail_pages`、`features` 能力开关、`services` 服务项）、`yike_addons` 附加项、`yike_billing_rules` 计费规则（单行 JSON）、`yike_teams` 团队即订阅（`monthly_balance` 本期次数余额、`addon_balance` 加购次数、`custom_*` 自定义额度覆盖套餐）、`yike_team_members`、`yike_team_shops` 店铺、`yike_team_devices` 电脑登录、`yike_team_learned` 商品 / 详情页学习计数、`yike_point_lots` 加购批次、`yike_point_ledger` 流水。

**档位种子**（全部后台可改）：

| 编号 | 名称 | 价格 | 周期 | 算力 | 店铺 | 电脑 | 子账号 | 商品学习 | 详情页学习 | 能力 / 服务项 |
|---|---|---|---|---|---|---|---|---|---|---|
| `free` | 免费体验 | 免费 | 体验期（默认 7 天，开通时可设 `trialDays`） | 300 | 1 | 1 | 0 | 100 | 100 | 销售开通，额度可在团队上自定义 |
| `lite` | 轻享版 | ¥368/月 | 月付 | 6,000 次/月 | 8 | 1 | 0（仅主账号） | 1,000 | 1,000 | 掉线提醒、掉线自动登录（自动重连一次）、AI 接待 |
| `pro-y` | 专业版 | ¥3,790/年 | 年付 | 19 万次/年 | 不限 | 5 | 5 | 10,000 | 10,000 | +图片识别、仅退款拦截（售后监控）；服务项：专员 1V1 配置 |
| `ent-y` | 企业版 | ¥8,990/年 | 年付 | 60 万次/年 | 不限 | 不限 | 30 | 不限 | 不限 | +指纹防关联、代理 IP（即将支持）、高级配置师（服务项） |
| `vip-y` | 尊享版 | ¥14,990/年 | 年付 | 120 万次/年 | 不限 | 不限 | 200 | 不限 | 不限 | +服务器托管（服务项） |
| `custom-y` | 定制版 | ¥39,990/年 | 年付 | 400 万次/年 | 不限 | 不限 | 不限 | 不限 | 不限 | +深度驻场（服务项） |
| `internal` | 内部无限 | — | — | 不限 | 不限 | 不限 | 不限 | 不限 | 不限 | 不上架；「易客内部」团队 |

旧种子 `trial/std/pro/ent` 由 005 下架并改名「旧·…」，在用的团队不受影响。服务项（`fingerprint`、`proxyIp` 标「即将支持」；`specialist`、`seniorConfig`、`hosting`、`onsite` 标「服务项」）只作为套餐属性保存与展示，易客没有对应的软件能力，不参与任何校验。

**规则**
- 扣次（后台「计费规则」可改，10 秒内生效）：`reply` 1、`summary` 1、`triage` 0、`welcome` 1；带图每次另加 1（即带图回复 2，可改为按张）；`welcomeBilling`「欢迎语计费」开关默认开，关掉后 `welcome` 不扣（带图仍按识图扣）。`tiers` 长对话加扣仅为兼容保留，默认空。原有每用户每日 token 上限只作安全阈值。旧版存储的规则读出时补齐 `welcome` 与开关。
- 周期跟套餐走：**月付**每月发放、月末清零；**年付**开通时一次发放一整年的次数池，不按月发放，满一年（或到期）清零，未到期则发放下一年。年付开通 / 续费的月数必须是 12 的倍数。中间空转的周期不补发。惰性结算：任何读写团队前在团队行锁内结算，没有定时任务。
- 扣次：调用**成功后**扣；调用前检查余额 ≥ 预估，不足 `402 points_insufficient`，`message` 为「余额不足,请及时充值,以免影响您正常使用」并带 `rechargeUrl`（默认 `https://203.0.113.10/pricing/?from=client`，可用 `BRAIN_RECHARGE_URL` 改）；失败的调用不扣。先扣本期、再扣加购（先到期的批次先扣）。并发下余额不会为负（行锁 + CHECK 约束）。
- 剩余百分比：`total = max(本期发放, 剩余 + 本期已用)`，`percent = 剩余 / total`（保留 1 位小数）；客户端只显示百分比与到期时间。
- 能力开关：`vision` 图片识别（带图请求）、`agentTools`（带 `tools`）、`autoReply`（`auto:true`）在 `/v1/ai/chat` 校验，不含时 `403 feature_disabled`（带 `feature`、`rechargeUrl`）；`offlineAlert`、`autoRelogin`、`refundIntercept`、`pddAfterSales`、`export` 由客户端按 `/v1/billing/me` 的 `features` 控制。
- **电脑登录**：客户端登录后上报 `deviceKey`（本机随机 ID 的 SHA-256 摘要）；超过上限 `403 device_limit`「当前版本最多允许 N 台电脑登录，请升级」。设备 30 天无心跳自动释放（登记时清理）；`/v1/billing/me` 与 `/v1/ai/chat` 带 `X-Yike-Device` 时记心跳（最多每分钟写一次）。`/v1/ai/chat`：带头时必须是已登记且未过期的设备，否则 `403 device_not_registered`；不带头只有电脑数不限的团队放行（内部账号、旧客户端），否则 `403 device_required`。后台踢下线 = 删除该设备行，被踢的电脑下次调用即被拒。
- **商品 / 详情页学习**：客户端学习时上报摘要，按（团队, 类型, 摘要）去重计数；新增部分超过上限时整批拒绝 `403 learning_limit`。
- 坐席（账号）：团队启用账号数 ≤ 上限（含主账号）；后台新建 / 启用 / 移入超限 `403 seat_limit`。店铺：超过上限 `403 shop_limit`「当前版本最多允许 N 家店铺，请升级或加购店铺」。
- 内部无限套餐（`monthly_points` 为 NULL）不扣次、不写消费流水，只累计本期已用。

**用户侧接口**（Bearer 易客令牌，可带 `X-Yike-Device`，网关代理 `/v1/billing/`）

| 请求 | 成功 | 说明 |
|---|---|---|
| `GET /v1/billing/me` | `{team,plan:{id,name,cycle,priceCents,priceText},subscription:{status,cycle,periodStart,periodEnd,expiresAt},quota:{unit:'次',unlimited,remaining,total,used,percent,periodGrant,low,cycle,periodEnd,expiresAt},points:{…兼容},shops,devices:{used,limit,percent,current:{registered}\|null},seats,subAccounts,products,detailPages,features:{…8 项},services:[{key,name,kind,kindName}],pricing:{unit,purposes,image,welcomeBilling,tiers},rechargeUrl}` | 占用项均为 `{used,limit,percent}`，`limit:null` 表示不限；时间为毫秒 |
| `GET /v1/billing/devices` | `{devices:[{id,name,userId,firstAt,lastSeenAt,current}],used,limit}` | 只列 30 天内有心跳的 |
| `POST /v1/billing/devices` `{deviceKey,name?}` | 新登记 `201`，已登记 `200`：`{created,device,used,limit}` | `deviceKey` 16–64 位 `[A-Za-z0-9_-]`；超限 `403 device_limit`（带 `limit,used,rechargeUrl`） |
| `DELETE /v1/billing/devices/{deviceKey}` | `{ok:true}` | 本机退出时释放；客服只能释放自己登录的 |
| `GET /v1/billing/learning` | `{products:{used,limit,percent},detailPages:{…}}` | |
| `POST /v1/billing/learning` `{kind:'product'\|'detail',keys:[…≤200]}` | `{kind,added,used,limit}` | 超限 `403 learning_limit` |
| `POST /v1/billing/learning/remove` `{kind,keys}` | `{kind,removed,used}` | |
| `GET /v1/billing/shops` | `{shops:[{id,shopKey,platform,name,boundAt}],used,limit}` | |
| `POST /v1/billing/shops` `{shopKey,platform,name?}` | 新登记 `201`，已登记 `200`：`{created,shop}` | 客户端 `shopKey` = 本机店铺 id 的 SHA-256；超限 `403 shop_limit` |
| `DELETE /v1/billing/shops/{shopKey}` | `{ok:true}` | 只有团队所有者 / 管理员可解绑 |

`POST /v1/ai/chat` 成功响应带 `billing:{callId,cost,points,balance}`（`points` 为兼容字段，与 `cost` 同为「次」；无限套餐 `balance` 为 `null`）。

**后台接口**（均需 admin，写操作进审计）：`GET /v1/admin/teams?days=30`、`GET /v1/admin/billing/summary`、`GET /v1/admin/teams/{id}`（另含 `devices[]`）、`POST /v1/admin/teams`（体验套餐可带 `trialDays`）、`POST /v1/admin/teams/{id}/profile|limits|subscription|renew|status|points|addons|members`、`DELETE /v1/admin/teams/{id}/members/{username}`、`DELETE /v1/admin/teams/{id}/shops/{shopId}`、`DELETE /v1/admin/teams/{id}/devices/{deviceId}`（踢下线）、`GET|POST /v1/admin/plans`、`POST|DELETE /v1/admin/plans/{id}`、`POST /v1/admin/addons`、`POST|DELETE /v1/admin/addons/{id}`、`GET|POST /v1/admin/billing/rules`、`POST /v1/admin/billing/rules/preview`、`GET /v1/admin/ledger?…`、`GET /v1/admin/ledger/stats?…`、`GET /v1/admin/ledger.csv`。套餐字段：`cycle,quota（=monthlyPoints）,maxShops,maxDevices,maxSubAccounts（或 maxSeats）,maxProducts,maxDetailPages,features[],services[],trialDays`；`limits` 新增 `customDevices,customProducts,customDetailPages`。人工调整次数、暂停 / 恢复、改额度、改规则必须带 `reason`。新审计动作：`device.kick`（另有 `team.*`、`points.adjust`、`addon.grant`、`member.set|remove`、`shop.unbind`、`plan.*`、`addon.*`、`rules.update`、`ledger.export`）。

## 易客后台（`/admin/` 与 `/v1/admin/*`）

**放在 brain 里而不是新建服务的理由：** 用量、额度、审计三张表本来就由 brain 读写，鉴权（调 auth `/v1/me`）也已有；新建服务要多一个容器、多一份数据库连接和出入口配置，攻击面更大。账号的写操作仍然由 auth 自己完成——brain 只能经 auth 的**内网管理接口**（独立端口 4817 + 共享密钥）发起，不直接写 `yike_users`/`yike_sessions`。

- 页面：`GET /admin/`（单页，原生 HTML/CSS + ES module，无构建、无 CDN、无外链字体）。用易客账号登录（调 `/v1/login`），令牌只存 `sessionStorage`（只有 `js/api.js` 读写）；`localStorage` 只在 `js/prefs.js` 里存界面偏好（主题、主色、表格密度、侧栏、概览模块顺序与显隐、通知已读时间）。所有服务端数据都用 `textContent` 输出，不拼 HTML，不设 `style` 属性（动态尺寸用 CSSOM）。
- 静态文件：启动时把 `admin-ui/` 下 `.html/.js/.css/.svg/.webp/.png/.txt` 读进内存，按相对路径精确匹配（最多 3 层，跳过隐藏文件与 `assets-src/` 素材源目录）；**改了界面需重启 brain**。图片可缓存 1 小时，页面、脚本、样式 `no-store`。
- 界面结构：`app.js`（登录、外壳、路由、全局搜索、通知）、`js/dom.js`（DOM 与格式化）、`js/api.js`、`js/prefs.js`、`js/ui.js`（toast、模态、抽屉、骨架屏、空状态、分页…）、`js/charts.js`（自绘 SVG：面积 / 柱状 / 环形 / 仪表 / sparkline，带坐标轴、tooltip、图例、动画并尊重 `prefers-reduced-motion`；选自绘而非 uPlot：需要环形与仪表、颜色全部走 CSS 变量便于深浅色与主色切换、无第三方样式注入）、`js/user-drawer.js`、`js/pages/*.js`（概览、用量分析、账号、额度、审计、设置）。设计 token 集中在 `app.css` 的 CSS 变量里，深浅两套，品牌主色 8 个预设。
- 素材：图标为本地化的 [Lucide](https://lucide.dev) SVG sprite（`icons.svg`，ISC，许可证 `LICENSE-lucide.txt`）；12 个插画头像（按用户 id 的 FNV 哈希稳定分配）与 3 张空状态插画为生成图，提示词与原图留档在 `admin-ui/assets-src/`（不对外提供）。
- 本机演示：`node test/demo-server.js`（真实 auth + 内存存储 + 同源网关，14 个账号、90 天用量、额度覆盖与审计；9 个团队覆盖试用 / 有效 / 即将到期 / 余额不足 / 暂停 / 过期，按历史用量回放的算力流水、电脑登录与商品学习数），打开 `http://127.0.0.1:4900/admin/`，账号 `boss.admin` / `demo-password-2026`。截图自查：`node test/ui-shots.js [输出目录] [基址] [宽] [高]`（headless Chrome，逐页深浅色，记录控制台报错）。响应头 `Content-Security-Policy: default-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'; object-src 'none'`、`X-Frame-Options: DENY`。
- 鉴权：所有 `/v1/admin/*` 需要 `Authorization: Bearer <易客令牌>`，**每次实时**调 auth `/v1/me`（不走 60 秒缓存），且 `role` 必须为 `admin`，否则 `403 forbidden`。每个管理员每分钟 ≤120 次。
- 自我保护：不能对当前登录的管理员自己执行停用、强制下线、重置密码（改自己的密码用 `/v1/password`）。

| 请求 | 成功 | 说明 |
|---|---|---|
| `GET /v1/admin/me` | `{user:{id,username,role}}` | 页面登录后确认管理员身份 |
| `GET /v1/admin/users` | `{defaultDailyTokens, users:[{id,username,role,enabled,createdAt,lastLoginAt,activeSessions,todayTokens,todayCalls,weekTokens,weekCalls,quotaOverride,dailyTokens}]}` | 时间为毫秒时间戳，未知为 `null`；`quotaOverride` 为 `null` 表示用默认 |
| `POST /v1/admin/users` `{username,password,role}` | `201 {user}` | 用户名 3–48 位 ASCII、密码 12–128；重名 `409 user_exists` |
| `POST /v1/admin/users/{username}/enable\|disable\|revoke` | `{ok:true}` | 停用会同时注销；revoke = 强制下线；不存在 `404 user_not_found` |
| `POST /v1/admin/users/{username}/password` `{password}` | `{ok:true}` | 重置密码并撤销该账号全部会话 |
| `POST /v1/admin/users/{username}/quota` `{dailyTokens:整数\|null}` | `{ok:true,quotaOverride,dailyTokens}` | 0–100000000；`null` 恢复默认 |
| `GET /v1/admin/usage?days=30` | `{days,from,to,totals,daily[],byUser[],byUserDay[]}` | `days` 1–90，默认 30；每项含 `calls,tokens,failed,failureRate,avgLatencyMs,images`；按北京时间自然日 |
| `GET /v1/admin/audit?limit=200` | `{entries:[{id,at,adminUserId,adminUsername,action,targetUserId,targetUsername,detail}]}` | `limit` 1–1000，默认 200，新的在前 |
| `GET /v1/admin/stats?days=30` | `{days,from,to,totals,previous,daily[],byPurpose[],byShop[],byHour[24],byError[],latency,byUser[]}` | 本期（最近 `days` 个自然日，含今天）与上期（之前同样长度，`previous` 含 `from,to`）对比；`totals/previous/daily[]` 另含 `activeUsers`；`byPurpose` 固定 reply/triage/summary 三项；`byShop` 按 token 降序最多 50 个（`shopId` 可为 `null`）；`byHour` 为北京时间 0–23 点；`byError:[{code,count}]`；`latency:{p50,p95,p99,buckets:[{from,to,count}]}` |
| `GET /v1/admin/users/{username}/stats?days=30` | `{user,defaultDailyTokens,…同上（无 byUser）,audit[]}` | 单账号详情：账号信息（同 `/users` 的一行）+ 该账号的多维统计 + 针对它的最近 50 条审计；不存在 `404` |
| `GET /v1/admin/quotas` | `{defaultDailyTokens,items:[{userId,username,role,enabled,quotaOverride,dailyTokens,todayTokens,usageRate,peak7dTokens,peak7dRate,updatedAt,updatedBy}]}` | 按今日使用率降序；上限为 0 时有用量记为 1 |
| `GET /v1/admin/system` | `{version,model,store,defaultDailyTokens,maxDailyTokens,perMinute,adminPerMinute,timezone,maxRangeDays,latencyBuckets}` | 只读系统参数，不含密钥与地址 |

新增读接口的查询参数只接受白名单内的键（多余键、非整数、越界一律 `400 invalid_request`），同样实时校验 admin。延迟分位数由分桶计数插值估算：桶上界 `50,100,200,300,500,800,1200,2000,3000,5000,8000,12000,20000,30000` 毫秒，桶 i 覆盖 `[上界i-1, 上界i)`，最后一桶无上界（分位数落在其中时取 30000）；内存存储与 MySQL（`INTERVAL(latency_ms, …)`）分桶一致。MySQL 的分布查询走 `yike_ai_usage_at` / `yike_ai_usage_user_at` 索引，无需新迁移。

审计动作：`user.create`、`user.enable`、`user.disable`、`user.revoke`、`user.reset_password`、`quota.set`、`quota.clear`。只在操作成功后记录，`detail` 不含密码。审计写入失败只记日志、不回滚已完成的账号操作（跨服务无法原子）。

后台不可用时（未配置 `INTERNAL_ADMIN_TOKEN_FILE` → `503 admin_unavailable`；密钥与 auth 不一致或 auth 不可达 → `503 auth_unavailable`），AI 接口不受影响。

## 配置

| 变量 | 说明 |
|---|---|
| `BRAIN_HOST` / `BRAIN_PORT` | 监听地址，默认 `127.0.0.1:4816`（镜像内为 `0.0.0.0`） |
| `AUTH_INTERNAL_ORIGIN` | 账号服务内部地址，默认 `http://auth:4815` |
| `DEEPSEEK_API_KEY_FILE` | 密钥文件绝对路径；未设置时 `/v1/ai/chat` 返回 503 |
| `DEEPSEEK_BASE` | 上游地址，默认 `https://api.deepseek.com/v1`；只允许 HTTPS（本机测试可用 `http://127.0.0.1`） |
| `BRAIN_DB` | `mysql` 或 `memory`；未设置时有 `MYSQL_HOST`/`MYSQL_SOCKET_PATH` 就用 MySQL，否则用内存 |
| `AUTH_INTERNAL_ADMIN_ORIGIN` | auth 内网管理接口地址，默认 `http://auth:4817` |
| `INTERNAL_ADMIN_TOKEN_FILE` | 与 auth 共享的内网管理密钥文件（≥32 字符）；未设置时后台返回 503 |
| `MYSQL_*` | 与 `apps/auth` 相同：`MYSQL_HOST`、`MYSQL_DATABASE`、`MYSQL_USER`、`MYSQL_PASSWORD_FILE`、`MYSQL_SOCKET_PATH` |

## 本机开发与测试

```sh
cd apps/brain
npm ci
npm test                       # 用假 auth 与假 DeepSeek，无需网络与 MySQL
BRAIN_PORT=4816 AUTH_INTERNAL_ORIGIN=http://127.0.0.1:4815 node server.js   # 内存存储
```

## 部署

表结构（`yike_auth` 库，均可重复执行）：`sql/001-brain.sql` 用量表；`sql/002-brain-images.sql` 给用量表加 `images` 列（MySQL 8.4 无 `ADD COLUMN IF NOT EXISTS`，脚本先查 `information_schema` 再决定是否 ALTER，表尾加列走 INSTANT，不锁表）；`sql/003-brain-admin.sql` 额度覆盖表 `yike_ai_quota` 与审计表 `yike_admin_audit`；`sql/004-billing.sql` 计费 8 张表 + 旧种子套餐 / 附加项 + 默认团队「易客内部」（首次执行时把现有全部账号放入，admin 为团队管理员、其余为客服）；`sql/005-billing-zhike.sql` 改为按次计费：套餐 / 团队加列、`yike_team_devices` 与 `yike_team_learned` 两张新表、旧种子下架并新增智客档位、已保存的计费规则补上欢迎语开关并改为按次（只改一次）。`/healthz` 会检查这些表和列，**须先执行迁移再升级 brain**，否则健康检查为 503。**执行 SQL 一律带 `--default-character-set=utf8mb4`**（005 开头另有 `SET NAMES utf8mb4` 兜底），否则中文会被双重编码。线上部署、在已有数据库上建表和更新服务的命令见 `deploy/cloud/README.md` 的「易客大脑服务」一节。

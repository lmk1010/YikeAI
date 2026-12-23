# 易客账号服务（本地演示）

这是**易客工作台**的准入服务，不是拼多多、抖店或其他商家平台的登录代理。不会保存平台密码、Cookie 或令牌。没有公开注册或默认密码。账号管理有两条路：服务器上的 `admin.js` 命令行，以及易客后台（`apps/brain` 的 `/admin/`）经本服务的**内网管理接口**发起。

## 本机起步

需要带内置 `node:sqlite` 的 Node.js（22.13 及以上，已用 v24.22.2 验证），无需安装第三方包。Mac/Linux，在项目根目录：

```sh
cd apps/auth
export AUTH_DATA_DIR="$HOME/.yike-demo-accounts"
node admin.js create operator.01 operator
node server.js
```

密码由操作者在终端输入两次，不显示。用户名 3–48 个 ASCII 字符，可以包含数字、字母、点、下划线、短横线；首字符必须是字母或数字，统一按小写存储。密码为 12–128 字符。不要将密码放入命令、环境变量、脚本或聊天。若不指定 `AUTH_DATA_DIR`，本机开发默认在本目录下的 `data/` 建库；所有管理员操作必须指向与服务一致的目录。

在另一个终端检查：

```sh
curl --fail --silent http://127.0.0.1:4815/healthz
# {"ok":true,"service":"yike-auth"}
```

在工作台的**易客账号**页登录，商家后台仍需由店主通过官方页面自行登录。用户拥有其 OS 账户、数据目录或代码写权限时，本服务不是抵御该用户修改本地客户端的安全边界。服务不承诺多租户商家数据隔离。

## 接口契约

| 请求 | 成功 | 未通过 |
|---|---|---|
| GET /healthz | 200 `{ok:true,service:"yike-auth"}` | 无须登录 |
| POST /v1/login，JSON `{username,password}` | 200 `{token,expiresAt,user:{id,username,role}}` | 401 invalid_credentials |
| GET /v1/me，Bearer | 200 `{user:{id,username,role},expiresAt}` | 401 invalid_session |
| POST /v1/logout，Bearer | 数据库确认当前令牌已撤销后，返回 200 `{ok:true}` | 401 invalid_session（已失效）；500 server_error（未确认，不视作成功） |
| POST /v1/password，Bearer，JSON `{oldPassword,newPassword}` | 200 `{ok:true}`；撤销该账号**其他**会话，当前令牌保留 | 401 invalid_session；403 wrong_password；400 invalid_request（新密码不足 12 位/超 128、与旧密码相同）；与登录共用限流 |

`expiresAt` 为 Unix 毫秒时间戳。响应不缓存。错误形如 `{"error":{"code":"rate_limited","message":"…"}}`。限流返回 429 和秒数 `Retry-After`。不存在的路由（含注册）返回 404。

当前角色 `operator`、`admin` 都可以登录；`admin` 是身份属性，不等于平台管理员，也不赋予对外的账号管理路由。账户管理限本机操作者。客户端只在主进程内存持有会话，不应把令牌或密码写入页面存储、日志或连接 URL。

## 内网管理接口（仅供易客后台）

设置 `AUTH_INTERNAL_TOKEN_FILE`（密钥文件绝对路径，≥32 字符）后，服务在**另一个端口** `AUTH_INTERNAL_PORT`（默认 4817）上监听 `/internal/admin/*`；未设置则不监听。公网监听器（4815）上没有这些路由。网关不代理 `/internal/`。每个请求必须带 `X-Yike-Internal-Token: <密钥>`（按 SHA-256 摘要定时比较）；缺失、错误或带有 `Forwarded`/`X-Forwarded-*`/`X-Real-IP`（说明经过了反向代理）的请求一律 `403 forbidden`。

| 请求 | 成功 | 失败 |
|---|---|---|
| GET /internal/admin/users | 200 `{users:[{id,username,role,enabled,createdAt,lastLoginAt,activeSessions}]}`（不含盐/摘要） | — |
| POST /internal/admin/users `{username,password,role}` | 201 `{user:{id,username,role}}` | 400 invalid_request；409 user_exists |
| POST /internal/admin/users/{username}/enable\|disable\|revoke | 200 `{ok:true}`（与 `admin.js` 同语义） | 404 user_not_found |
| POST /internal/admin/users/{username}/password `{password}` | 200 `{ok:true}`；重置密码并撤销该账号**全部**会话 | 400；404 |

`createdAt`/`lastLoginAt` 来自 `yike_user_meta`（`sql/002-user-meta.sql`，SQLite 自动建表）。该表是尽力写入：未迁移时登录/建号不受影响，后台这两列显示为空（`lastLoginAt` 回退为现存会话中最晚的创建时间）。

## 账号维护

```sh
node admin.js revoke operator.01   # 立即注销该账号的所有会话
node admin.js disable operator.01  # 停用并注销
node admin.js enable operator.01   # 允许重新登录，不恢复旧令牌
```

退出工作台只撤销当前令牌；会话默认 8 小时固定到期，单账号最多 8 个有效会话。密码按随机盐 scrypt，令牌为 32 字节随机数，数据库只保存令牌摘要。账号/登录成功/失败不打印秘密。持久目录含敏感认证记录，仅授权管理员访问和备份。限流按进程总量和实际 TCP 对端判断，不信任代理宣称的 IP；SSH 转发下多个调用方可能共用一份额度。限流在进程重启时清空，不是公网边缘防护。

桌面端「记住账号」只记账号名，最多保留 8 个，默认不保存密码；「记住密码」是另一个须主动选择的选项，仅在成功登录后用系统安全存储加密，按设备档案、服务地址和账号隔离。已保存的密码仅由主进程在用户点击登录时向原服务重新验证；不会回传给页面。移除账号时其密码也一并移除。「保持登录」独立于以上设置，经用户选择后保存的是服务端会话。遇到短时断网、限流或服务错误，工作台立即锁定，不丢弃尚未过期的已保存会话；联网后点「重试已保存的登录」，必须通过服务端验证才解锁。收到明确失效、权限变化或过期时必须重新登录。主动退出会立即锁定本机并移除已保存会话；如果服务端未确认退出，会单独提示，不把本机锁定等同于远端撤销成功。

## Docker（仅回环）

在本目录执行：

```sh
docker compose up -d --build
docker compose exec auth node admin.js create operator.01 operator
curl --fail --silent http://127.0.0.1:4815/healthz
docker compose stop
```

容器以非 root 用户运行，根文件系统只读，仅 `/data` 卷可写。`AUTH_PORT` 默认 4815，容器内允许接收容器网络流量，Compose **只发布到宿主 127.0.0.1**。不用开放防火墙；需要跨机演示时，另行批准 SSH 隧道或部署，不要直接暴露此 HTTP 服务。保留持久卷；不要用 `down -v` 作为常规停服方式。

## 验证

```sh
npm test
docker compose config -q
```

测试通过随机密码和临时目录创建合成账号，启动真实回环 HTTP 服务，验证注册被拒、登录、查询身份、退出、到期、管理员撤销/停用、存储重启一致性、限流和 CLI 拒绝非 TTY 密码；不使用现有账号数据。

## 云端 MySQL（可选）

仅切换**易客工作台账号和登录会话**的存储；不会把店铺内容、聊天、草稿或商家网页登录态同步上云。本机启动器继续使用 SQLite。切换数据库不会拷贝或覆盖旧 SQLite 账号，也不复用旧会话；需要管理员在新库创建账号。回退配置也不能把 MySQL 中的新账号带回 SQLite。

**部署顺序**

1. 选一个专用 MySQL 8.4 / InnoDB 数据库。用迁移管理员、以该库为默认库运行 [sql/001-init.sql](sql/001-init.sql)。新建官方 MySQL 容器可用初始化目录；已有数据卷不会自动重跑初始化脚本。脚本可在同一兼容库重复执行，不删除数据；未来升级须新增版本化迁移，不要覆盖版本标记。
2. 给独立**非 root**账号授权：`yike_auth_schema` 只读，`yike_users`、`yike_sessions` 按需 SELECT/INSERT/UPDATE/DELETE；不要授予建表、建库、授权或访问其他库的权限。不要把数据库管理员密码挂进认证服务。
3. 设置下表变量，在本目录 `npm ci --omit=dev` 后运行 `node server.js`（镜像已安装锁定依赖）。账号管理 CLI 使用**同一组配置**；运行 `node admin.js create <用户名> operator` 后按提示输入不回显的密码。
4. `GET /healthz` 应为 200。数据库未连通、缺表或版本不兼容时返回 503；业务请求不会回退到 SQLite。不要公开数据库端口。外部用户访问的是 HTTPS 反向代理，不是这里的数据库或裸 HTTP 监听器。

| 变量 | 设置 |
|---|---|
| `AUTH_DB` | 云端 `mysql`；默认 `sqlite`。未知值直接拒绝。 |
| `MYSQL_HOST`、`MYSQL_PORT` | 指定主机名；端口默认 3306。Docker 同机可填服务名 `db`。 |
| `MYSQL_DATABASE`、`MYSQL_USER` | 专用库名、低权限应用账号。无默认凭证。 |
| `MYSQL_PASSWORD_FILE` | **推荐**：挂载应用账号密码的绝对路径；未设置时才读 `MYSQL_PASSWORD`。 |
| `MYSQL_SOCKET_PATH` | **同机 Docker 推荐**：DB 写入的 Unix socket 命名卷只读挂给 auth，例如 `/run/yike-mysql/mysqld.sock`。不挂数据库数据卷；不需明文 TCP 或下载 RSA 公钥。 |
| `MYSQL_TLS_CA_FILE` | **外部托管库推荐**：使用与证书匹配的 DNS 名称。默认用 TLS + 系统信任根；私有 CA 时挂载 PEM。校验证书链与服务端主机名。 |
| `MYSQL_PRIVATE_NETWORK=1` + `MYSQL_SERVER_PUBLIC_KEY_FILE` | 仅限明确受控、无公网暴露的私网 TCP。在独立可信渠道核对并挂载数据库 RSA 公钥；不允许动态取公钥。此方式只保护密码交换，**不加密 SQL 数据流**；优先用 socket 或 TLS。 |

**验收：**`npm test` 默认执行 SQLite 和配置测试。对专门准备的**临时测试库**（库名必须以 `yike_test_` 开头）执行 001 初始化脚本，在同一组 MySQL 环境变量下运行 `YIKE_MYSQL_TEST=1 npm test`。这会创建随机合成账号和会话，勿用生产库。检查创建/登录/退出、并发会话上限、禁用/吊销/到期、账号隔离及数据层失效后的健康检查。建议验证数据库备份恢复并定期轮换应用账号密钥。

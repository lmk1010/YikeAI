# 易客云端账号 · IP:端口

> **当前 prod：** 腾讯云 `203.0.113.10`（4 核 16G，Ubuntu 22.04，SSH 用户 `ubuntu`），代码在 `/opt/YikeAI`，`.env` 设 `YIKE_HTTPS_PORT=443`（轻量服务器防火墙默认不放行 8443）。客户端默认连 `https://203.0.113.10`。该机无 snap：Certbot 装在 `/opt/certbot`（pip venv），续期由 `certbot-renew.timer`（systemd，每日两次）负责。更新服务：本机 `rsync`（**带 `--delete` 时必须 `--exclude .env`**，否则会删掉服务器上的 443 端口配置）同步 `deploy/cloud` 与 `apps/auth` 后在服务器 `sudo docker compose up -d --build auth`；大脑服务 brain 见第 5 节；易客后台与图片输入的升级见第 6 节。

目标环境：受支持的 Ubuntu LTS（建议 24.04）、Docker Engine、Compose v2、Certbot ≥5.4；**本说明不重装现有服务器**。整个公网入口是标准 HTTPS。业务流是 `Mac / Windows → Nginx:8443 → Node:4815 → 私有 Unix socket → MySQL`，Node 未发布宿主端口，MySQL 不加入任何网络，也不开 TCP。端口 80 只供证书挑战，其余请求返回 404，不接受登录。

以下命令由运维在目标 Ubuntu 上操作。示例假定项目位于 `/opt/YikeAI`、已确认该机的公网 IPv4 与使用权；不要把密码放进命令行或仓库。先检查云安全组、宿主端口和现有服务。若 80/8443 已被占用，**不要停止旧服务或关闭防火墙**；复用既有反向代理时由其负责人接入同样的挑战目录和 TLS 规则。本示例是独立部署，不适合直接覆盖既有 Nginx。

### 1. 准备密钥与公网证书

```sh
cd /opt/YikeAI/deploy/cloud
sudo ./prepare-secrets.sh
sudo install -d -m 0755 /var/lib/yike-acme/http
sudo docker compose config -q
sudo docker compose up -d acme
```

脚本只在 `/etc/yike-cloud/secrets/` 生成缺少的随机密码，永不输出或覆盖；宿主目录权限 0700，单个文件按容器所需只读挂载。API 看不到数据库 root 密码；数据库 root 限本机。不要放通 4815 或 3306。

从公网确认 TCP 80 可达：本方案用 HTTP-01（即使业务通过 8443）。用管理员的真实通知邮箱、实际公网地址运行，先测试后生产：

```sh
read -r -p '公网 IP：' PUBLIC_IP
read -r -p '证书到期告警邮箱：' ACME_EMAIL
sudo certbot certonly --staging --cert-name yike-ip-staging \
  --preferred-profile shortlived --webroot -w /var/lib/yike-acme/http \
  --ip-address "$PUBLIC_IP" --email "$ACME_EMAIL" --agree-tos \
  --config-dir /var/lib/yike-acme/staging/config \
  --work-dir /var/lib/yike-acme/staging/work --logs-dir /var/lib/yike-acme/staging/logs
sudo certbot certonly --cert-name yike-auth-ip \
  --preferred-profile shortlived --webroot -w /var/lib/yike-acme/http \
  --ip-address "$PUBLIC_IP" --email "$ACME_EMAIL" --agree-tos
```

公网 IP 证书必须包含该 IP 的 SAN；域名证书不能拿来验证 IP，内网/保留地址不能用于此方案。Let's Encrypt IP 证书有效期约六天；IP 只支持 HTTP-01 或 TLS-ALPN-01，不支持 DNS-01，本方案只实现 HTTP-01。**测试证书不受公共客户端信任，不能给用户使用；不要关闭证书校验。** 见 [Certbot 5.4+ 操作说明](https://letsencrypt.org/2026/03/11/shorter-certs-certbot)、[IP 证书挑战限制](https://letsencrypt.org/2025/07/01/issuing-our-first-ip-address-certificate) 和 [Nginx HTTPS 配置](https://nginx.org/en/docs/http/configuring_https_servers.html)。

### 2. 启动、建号、验收

```sh
cd /opt/YikeAI/deploy/cloud
sudo docker compose up -d --build db auth gateway
sudo docker compose ps
sudo docker compose exec -T gateway nginx -t
sudo docker compose exec auth node admin.js create operator.01 operator
curl --fail --silent --show-error "https://${PUBLIC_IP}:8443/healthz"
curl -sS -o /dev/null -w '%{http_code}\n' "https://${PUBLIC_IP}:8443/v1/me" # 未登录应是 401
```

密码在交互式终端里隐藏输入；没有默认账号，也不开放公共注册。HTTP 查询 `/v1/login` 应返回 404。公网测试不能使用 `-k`。健康检查需要 MySQL 可用；从宿主检查 `docker compose ps`，应只看到 Nginx 的 80、8443 有宿主映射。Nginx 配置仅代理健康检查与三条账号路由，不代理第三方商家内容。公网 IPv4 可以绑定不同 HTTPS 端口：在本目录 `.env` 中设 `YIKE_HTTPS_PORT=实际端口`，同步安全组、客户端与验收 URL；HTTP-01 的 80 不变。

本机容器间走 Unix socket，不用未加密 TCP、不从网络自动获取 MySQL RSA 公钥。[MySQL 官方 Docker 镜像](https://github.com/docker-library/mysql/blob/master/8.4/Dockerfile.oracle)中 mysql 的 UID/GID 为 999，socket 在 `/var/run/mysqld/mysqld.sock`。一次性 `socket-init` 将专属卷目录设为 mysql:mysql、0750；数据库可写，Node 以补充组 999、只读挂载到 `/run/yike-mysql`，只连接 `MYSQL_SOCKET_PATH`。非易客容器不挂该卷。数据库健康探针在最终 mysqld 接替 PID 1 后走 socket；Node 的 /healthz 另验证实际账号与表。首次冷启动可检查：
```sh
sudo docker compose exec db sh -ec 'stat -c "%u:%g %a %n" /var/run/mysqld; test -S /var/run/mysqld/mysqld.sock'
sudo docker compose exec auth node -e "const s=require('fs').statSync(process.env.MYSQL_SOCKET_PATH);if(!s.isSocket())process.exit(1)"
```

默认全新的 Docker 卷 `yike-cloud_mysql-data` 由 `apps/auth/sql/001-init.sql` 建表，紧接着 `099-app-grants.sql` 将应用账户权限限制到本库读写。脚本只在**空数据目录**初始化。升级前备份并演练恢复；旧卷由操作员审查迁移 SQL 后按版本维护，不删卷重建，不用 `down -v`。改 secrets 文件不会自动轮换已初始化的 MySQL 密码。不要为接入云服务上传本地旧账号、店铺记录或浏览器会话。

### 3. 确保证书会续期

为 Certbot 的自动续期安装部署钩子（假定项目路径固定在 `/opt/YikeAI`）。安装前检查目标文件名未被已有服务使用：

```sh
sudo install -d -m 0755 /etc/letsencrypt/renewal-hooks/deploy
sudo install -m 0755 ./reload-yike-nginx.sh /etc/letsencrypt/renewal-hooks/deploy/85-yike-auth-ip
sudo certbot renew --cert-name yike-auth-ip --dry-run --run-deploy-hooks
systemctl list-timers --all | grep -E 'certbot|snap.certbot'
```

必须看到可执行的自动任务；安装方式不同，systemd 单元也不同。没有任务就先按 Certbot 安装方式启用自动续期（每天至少检查两次），监控网关实际提供的证书到期时间，剩余不足两天时告警。只挂载这张证书的 live/archive 目录，不把 ACME 账户私钥或其他站点私钥送进容器。IP 变化须重新签发。若云商或网络政策不支持 80 的外部验证，选择有服务权的域名签证书改用域名 HTTPS，或保留 SSH 回环联调，不对外放行明文认证端口。

### 4. Mac / Windows 接入

服务器验收成功后，在**客户端项目根目录**运行（Node.js 不限具体版本，依赖从本机 `npm ci` 安装；Windows 用 `npm.cmd ci`）。不传地址即连 prod；连其他部署时传入其 HTTPS 地址。

```sh
node deploy/cloud/start-client.cjs                       # prod：https://203.0.113.10
node deploy/cloud/start-client.cjs https://<其他地址>:<端口>
```

同一命令适用于 macOS 终端和 Windows PowerShell。它仅为子进程设置实际的 `YIKE_AUTH_ORIGIN`，并为每个服务地址分开桌面资料目录，不会覆盖本地演示账号。先验证正确密码登录、退出后重新锁定、错误密码无法进入，再交付。云账号只管理**易客**，不是拼多多等平台的登录。原有本地/离线启动器不应用于云端。

### 5. 易客大脑服务（brain：AI 对话、额度、用量）

`apps/brain` 代理 DeepSeek 并按易客账号计额度，接口与限制见 `apps/brain/README.md`。网关把 `/v1/ai/` 前缀转给 `brain:4816`（超时 30 秒、请求体 ≤6 MiB 以容纳图片，按来源 IP 每分钟 120 次粗限流），后台路由见第 6 节。网络：brain 在内部网络 `api`（网关能访问它，它能访问 auth），另加入可出网的 `egress` 网络只为访问 `api.deepseek.com`；db 不在任何网络，auth、gateway 不在 `egress`。brain 不发布宿主端口，以非 root、只读根文件系统、`cap_drop: ALL` 运行，只读挂载 MySQL socket，用与 auth 相同的应用账号写 `yike_auth.yike_ai_usage`（不存对话内容）。

**密钥。** 模型密钥只放在服务器 `/etc/yike-cloud/secrets/deepseek_api_key`（一行，不带引号），不进仓库、不放命令行或 `.env`。容器内服务以 node 用户读取，文件权限与其他 secrets 一致（目录 0700 仅 root 可进）：

```sh
sudo test -s /etc/yike-cloud/secrets/deepseek_api_key && sudo chmod 0444 /etc/yike-cloud/secrets/deepseek_api_key
```

**在已有数据库上建表（只需一次，可重复执行）。** 全新空数据卷会由 `002-brain.sql` 自动建表；现有线上库须手动执行。先备份，再以数据库 root 经本机 socket 执行（密码从容器内 secret 读入环境变量，不出现在命令行参数中）：

```sh
cd /opt/YikeAI/deploy/cloud
sudo docker compose exec -T db sh -ec 'MYSQL_PWD="$(cat /run/secrets/mysql_root_password)" exec mysql --default-character-set=utf8mb4 --protocol=SOCKET --socket=/var/run/mysqld/mysqld.sock -uroot yike_auth' < ../../apps/brain/sql/001-brain.sql
echo 'DESCRIBE yike_auth.yike_ai_usage;' | sudo docker compose exec -T db sh -ec 'MYSQL_PWD="$(cat /run/secrets/mysql_root_password)" exec mysql --default-character-set=utf8mb4 --protocol=SOCKET --socket=/var/run/mysqld/mysqld.sock -uroot'
```

应用账号已有 `yike_auth.*` 的 SELECT/INSERT/UPDATE/DELETE（`099-app-grants.sql`），无需新增授权。

**更新/启动服务。** 本机同步代码（不同步 `node_modules`），在服务器构建并启动 brain，再重载网关配置：

```sh
# 本机
rsync -az --delete --exclude node_modules apps/brain/ ubuntu@203.0.113.10:/opt/YikeAI/apps/brain/
rsync -az deploy/cloud/ ubuntu@203.0.113.10:/opt/YikeAI/deploy/cloud/
# 服务器
cd /opt/YikeAI/deploy/cloud
sudo docker compose config -q
sudo docker compose up -d --build brain
sudo docker compose ps brain                     # 应为 healthy
sudo docker compose up -d gateway                # nginx.conf 为只读挂载，重建网关以加载新路由
sudo docker compose exec -T gateway nginx -t
curl -sS -o /dev/null -w '%{http_code}\n' https://203.0.113.10/v1/ai/quota   # 未登录应是 401
curl -sS -o /dev/null -w '%{http_code}\n' https://203.0.113.10/v1/me         # 账号路由不受影响，仍是 401
```

只调整额度时，在本目录 `.env` 设 `BRAIN_DAILY_TOKENS` / `BRAIN_PER_MINUTE` 后执行 `sudo docker compose up -d brain`。查看当日用量（按数据库时区 UTC 的自然日；只有计数，无对话内容）：

```sh
sudo docker compose exec -T db sh -ec 'MYSQL_PWD="$(cat /run/secrets/mysql_root_password)" exec mysql --default-character-set=utf8mb4 --protocol=SOCKET --socket=/var/run/mysqld/mysqld.sock -uroot -e "SELECT u.username,SUM(a.prompt_tokens+a.completion_tokens) tokens,COUNT(*) calls,SUM(NOT a.ok) failed FROM yike_auth.yike_ai_usage a JOIN yike_auth.yike_users u ON u.id=a.user_id WHERE a.at>=UNIX_TIMESTAMP(CURDATE())*1000 GROUP BY u.username"'
```

brain 的日志只含错误码，不含密钥、对话或上游返回正文。轮换密钥：覆盖密钥文件后 `sudo docker compose up -d --force-recreate brain`。

**运维边界：** 网关按来源 IP 限制登录请求，Node 保留自己的限流。Node 的 TCP 对端是 Nginx，因此应用内按对端的额度可能由多个用户共享；不要仅为放宽额度就信任客户端传来的 X-Forwarded-For。按使用规模在预发压测阈值。升级前固定并验证镜像摘要，备份 MySQL，并测试 TLS 续期和数据库恢复。

### 6. 易客后台 + 图片输入（升级步骤）

本次升级内容：
- **图片输入**：`/v1/ai/chat` 的 user 消息可带 base64 图片（只收 data URL，不收外链）；网关 `/v1/ai/` 请求体上限 256k → 6m，用量表新增 `images` 列。
- **易客后台**：`https://203.0.113.10/admin/`，只有 `role=admin` 的易客账号能进；账号管理（新建/停用/启用/强制下线/重置密码）、每用户每日额度、用量统计、操作审计。页面与接口由 brain 提供；账号写操作由 brain 调 auth 的**内网管理接口**（auth 独立端口 4817，只在内部网络 `api` 上，要求共享密钥头），网关对 `/internal/` 一律 404。
- **用户自助改密**：`POST /v1/password`（网关新增该路由，与登录共用限流）。

网关路由（完整）：`/healthz`、`/v1/login`、`/v1/me`、`/v1/logout`、`/v1/password` → auth:4815；`/v1/ai/`、`/v1/admin/`、`/admin/` → brain:4816；其余（含 `/internal/`）404。`/admin/` 带 `Content-Security-Policy: default-src 'self'; …`、`X-Frame-Options: DENY`、`Referrer-Policy: no-referrer`。

**按顺序执行**（先迁移数据库，再升级服务；新表/新列对旧代码无影响，反过来新 brain 在迁移前健康检查会是 503）：

```sh
# ① 本机：同步代码。带 --delete 时必须 --exclude .env（否则删掉服务器的 443 端口配置），并排除 node_modules / 本地数据
rsync -az --delete --exclude node_modules --exclude data apps/auth/  ubuntu@203.0.113.10:/opt/YikeAI/apps/auth/
rsync -az --delete --exclude node_modules apps/brain/ ubuntu@203.0.113.10:/opt/YikeAI/apps/brain/
rsync -az --delete --exclude .env deploy/cloud/ ubuntu@203.0.113.10:/opt/YikeAI/deploy/cloud/

# 以下在服务器
cd /opt/YikeAI/deploy/cloud

# ② 备份数据库（0600，仅 root 可读）
sudo docker compose exec -T db sh -ec 'MYSQL_PWD="$(cat /run/secrets/mysql_root_password)" exec mysqldump --default-character-set=utf8mb4 --protocol=SOCKET --socket=/var/run/mysqld/mysqld.sock -uroot --single-transaction yike_auth' \
  | sudo install -m 0600 /dev/stdin /root/yike_auth-$(date +%Y%m%d-%H%M).sql

# ③ 生成内网管理密钥（只补缺失的文件，不覆盖、不输出已有密钥）
sudo ./prepare-secrets.sh
sudo ls -l /etc/yike-cloud/secrets/internal_admin_token     # 应为 -r--r--r-- root
#   不用脚本时的等价手动命令：
#   sudo sh -c 'umask 077; f=/etc/yike-cloud/secrets/internal_admin_token; [ -e "$f" ] || { openssl rand -hex 32 > "$f"; chmod 0444 "$f"; }'

# ④ 执行迁移（root 经本机 socket；三个脚本都可重复执行）
for f in ../../apps/brain/sql/002-brain-images.sql ../../apps/brain/sql/003-brain-admin.sql ../../apps/auth/sql/002-user-meta.sql; do
  sudo docker compose exec -T db sh -ec 'MYSQL_PWD="$(cat /run/secrets/mysql_root_password)" exec mysql --default-character-set=utf8mb4 --protocol=SOCKET --socket=/var/run/mysqld/mysqld.sock -uroot yike_auth' < "$f" || break
done
echo "SHOW COLUMNS FROM yike_auth.yike_ai_usage LIKE 'images'; SHOW TABLES FROM yike_auth LIKE 'yike\_%';" \
  | sudo docker compose exec -T db sh -ec 'MYSQL_PWD="$(cat /run/secrets/mysql_root_password)" exec mysql --default-character-set=utf8mb4 --protocol=SOCKET --socket=/var/run/mysqld/mysqld.sock -uroot'
#   应看到 images 列，以及 yike_ai_quota、yike_admin_audit、yike_user_meta 三张新表

# ⑤ 先离线校验新网关配置，再升级 auth、brain，最后重建网关（nginx.conf 是只读挂载，rsync 换了文件须重建容器）
sudo docker compose config -q
sudo docker compose run --rm --no-deps --entrypoint nginx gateway -t
sudo docker compose up -d --build auth brain
sudo docker compose ps auth brain                  # 均应 healthy
sudo docker compose up -d --force-recreate gateway
sudo docker compose exec -T gateway nginx -t

# ⑥ 建第一个后台管理员（交互输入密码，不回显）；已有 admin 角色账号可跳过
sudo docker compose exec auth node admin.js create boss.admin admin

# ⑦ 验收
curl -sS -o /dev/null -w '%{http_code}\n' https://203.0.113.10/admin/                 # 200
curl -sSI https://203.0.113.10/admin/ | grep -i content-security-policy                 # default-src 'self'; …
curl -sS -o /dev/null -w '%{http_code}\n' https://203.0.113.10/v1/admin/users         # 401（未登录）
curl -sS -o /dev/null -w '%{http_code}\n' https://203.0.113.10/internal/admin/users   # 404（网关不代理）
curl -sS -o /dev/null -w '%{http_code}\n' -X POST https://203.0.113.10/v1/password    # 401（未登录）
curl -sS -o /dev/null -w '%{http_code}\n' https://203.0.113.10/v1/me                  # 401，原有路由不受影响
```

然后浏览器打开 `https://203.0.113.10/admin/`，用管理员账号登录：检查账号列表、给一个测试账号设额度、看「审计」里出现记录；用普通操作员账号登录后台应提示「不是管理员」。

**说明与边界：**
- 内网管理密钥只在 `/etc/yike-cloud/secrets/internal_admin_token`，auth 与 brain 以 Docker secret 只读挂载。轮换：覆盖该文件后 `sudo docker compose up -d --force-recreate auth brain`（两边须同时重启）。
- 4817 不发布宿主端口；gateway 虽然也在 `api` 网络，但配置里不代理该端口，且 auth 会拒绝带转发头或没有密钥的请求。
- 停用/强制下线/重置密码在 auth 侧立即生效；brain 对 AI 接口的令牌缓存最长 60 秒，所以被下线账号的 AI 调用最多还能持续 60 秒。后台接口本身每次实时校验。
- 额度覆盖与每日默认值（`.env` 的 `BRAIN_DAILY_TOKENS`）并存：没有覆盖的用户用默认值。
- 回滚：旧版 brain/auth 代码可直接跑在迁移后的库上（新列有默认值、新表不被使用）；回滚只需同步旧代码并 `up -d --build auth brain`、`--force-recreate gateway`，无需回退 SQL。

### 7. 官网（静态站 `apps/site`）

官网是纯静态文件（HTML/CSS/少量 JS/webp，无构建、无外部 CDN），由现有 gateway 直接提供：`compose.yaml` 把 `../../apps/site` 只读挂载到 gateway 的 `/srv/site`，`nginx.conf` 的 `location /` 用 `try_files $uri $uri/ =404` 提供。访问地址 `https://203.0.113.10/`（`/product/`、`/pricing/`、`/download/`、`/help/`）。

网关路由（完整）：`/healthz`、`/v1/login`、`/v1/me`、`/v1/logout`、`/v1/password` → auth:4815；`/v1/ai/`、`/v1/admin/`、`/admin/` → brain:4816；`/internal/` 与其余 `/v1/*` 一律 404；其余路径 → 官网静态文件（不存在则 404）。

- 安全头：`location /` 内有 `add_header`，server 级的不再继承，因此在该 location（以及其中的 `/assets/`）里重写了全部安全头：`Content-Security-Policy: default-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'; object-src 'none'`、`X-Frame-Options: DENY`、`Referrer-Policy: strict-origin-when-cross-origin`、`X-Content-Type-Options: nosniff`。页面不能写内联 `style=""` / `<script>`（CSP 会拦）。
- 缓存：HTML `Cache-Control: no-cache`（每次协商，改版立即生效）；`/assets/` 下 `public, max-age=86400`（文件名不带哈希，改了图片/样式最长 1 天生效；急用可改文件名）。
- 只允许 GET/HEAD；`/assets-src/`（截图原图、生图提示词与脚本）和隐藏文件一律 404。
- 目录补斜杠（`/product` → `/product/`）用相对地址重定向（`absolute_redirect off`），不会带出容器端口 8443。
- 联系方式、备案号、套餐价格与积分规则集中在 `apps/site/assets/config.js`，改完同步即可。

**首次启用**（改了 compose 与 nginx.conf，网关须重建一次）：

```sh
# 本机。带 --delete 时必须 --exclude .env（否则删掉服务器的 443 端口配置）
rsync -az --delete --exclude .env deploy/cloud/ ubuntu@203.0.113.10:/opt/YikeAI/deploy/cloud/
rsync -az --delete --exclude assets-src apps/site/ ubuntu@203.0.113.10:/opt/YikeAI/apps/site/

# 服务器
cd /opt/YikeAI/deploy/cloud
sudo docker compose config -q
sudo docker compose run --rm --no-deps --entrypoint nginx gateway -t
sudo docker compose up -d --force-recreate gateway

# 验收
curl -sS -o /dev/null -w '%{http_code}\n' https://203.0.113.10/                       # 200
curl -sSI https://203.0.113.10/ | grep -i content-security-policy                       # default-src 'self'; …
curl -sSI https://203.0.113.10/assets/site.css | grep -i -e content-type -e cache-control   # text/css；max-age=86400
curl -sS -o /dev/null -w '%{http_code}\n' https://203.0.113.10/assets-src/jobs.json   # 404
curl -sS -o /dev/null -w '%{http_code}\n' https://203.0.113.10/v1/nope                # 404
curl -sS -o /dev/null -w '%{http_code}\n' https://203.0.113.10/v1/me                  # 401，原有路由不受影响
curl -sS -o /dev/null -w '%{http_code}\n' https://203.0.113.10/admin/                 # 200，后台不受影响
```

**日常更新官网内容**：只需同步 `apps/site`，不用重启任何容器（目录是 bind mount，nginx 每次读文件）：

```sh
rsync -az --delete --exclude assets-src apps/site/ ubuntu@203.0.113.10:/opt/YikeAI/apps/site/
```

注意：同步整个仓库或 `deploy/cloud/` 时如果带 `--delete`，必须 `--exclude .env`。`apps/site` 目录本身没有 `.env`，但不要把 rsync 目标写成 `/opt/YikeAI/` 再带 `--delete`。

**重做截图 / 配图：** 设计 token 与对标测量见 `apps/site/assets-src/benchmark.md`。截图用离线演示与虚构数据：`PLAYWRIGHT_CORE_PATH=$PWD/scripts/qa/node_modules/playwright-core CAP_SCRIPT=$PWD/apps/site/assets-src/shots.cjs node apps/site/assets-src/capture.cjs apps/site/assets-src/shots`（手机版窄窗用 `shots-narrow.cjs`）；照片与图标提示词在 `apps/site/assets-src/jobs.json`（`gen.mjs` 出图到 `raw/`，图标表用 handmade-ui-design 的 `slice-sheet.py` 切到 `icons/`）；最后 `apps/site/assets-src/build-assets.sh` 生成 webp。

### 8. AI 算力按次计费（与智客一致，`sql/005-billing-zhike.sql`）

计量改为「次」、套餐增加周期 / 电脑登录 / 商品学习 / 服务项、新增电脑登记与学习计数（详见 `apps/brain/README.md`「AI 算力计费与团队」）。**执行顺序：备份 → 005 迁移 → 升级 brain → 重建网关（billing 请求体上限 8k→32k）→ 发新版客户端。** 005 可重复执行；旧版 brain 也能跑在迁移后的库上（新列有默认值），但旧版客户端不带 `X-Yike-Device`，对「电脑数有上限」的团队会被 `403 device_required` 拒绝 AI 调用（内部团队与电脑数不限的团队不受影响），所以新客户端应与 brain 同批上线。

```sh
# 本机：同步代码（同第 6 节，注意 --exclude .env）
rsync -az --delete --exclude node_modules apps/brain/ ubuntu@203.0.113.10:/opt/YikeAI/apps/brain/
rsync -az --delete --exclude .env deploy/cloud/ ubuntu@203.0.113.10:/opt/YikeAI/deploy/cloud/

# 以下在服务器
cd /opt/YikeAI/deploy/cloud
# ① 备份
sudo docker compose exec -T db sh -ec 'MYSQL_PWD="$(cat /run/secrets/mysql_root_password)" exec mysqldump --default-character-set=utf8mb4 --protocol=SOCKET --socket=/var/run/mysqld/mysqld.sock -uroot --single-transaction yike_auth' \
  | sudo install -m 0600 /dev/stdin /root/yike_auth-$(date +%Y%m%d-%H%M).sql
# ② 迁移（必须带 --default-character-set=utf8mb4）
sudo docker compose exec -T db sh -ec 'MYSQL_PWD="$(cat /run/secrets/mysql_root_password)" exec mysql --default-character-set=utf8mb4 --protocol=SOCKET --socket=/var/run/mysqld/mysqld.sock -uroot yike_auth' < ../../apps/brain/sql/005-billing-zhike.sql
# ③ 核对：新档位中文不乱码、旧档位已下架、内部团队仍是 internal
echo "SELECT id,name,cycle,monthly_points,max_devices,max_seats,services,listed FROM yike_auth.yike_plans ORDER BY sort; SELECT name,plan_id FROM yike_auth.yike_teams WHERE id='00000000-0000-4000-8000-000000000001'; SHOW TABLES FROM yike_auth LIKE 'yike\_team\_%';" \
  | sudo docker compose exec -T db sh -ec 'MYSQL_PWD="$(cat /run/secrets/mysql_root_password)" exec mysql --default-character-set=utf8mb4 --protocol=SOCKET --socket=/var/run/mysqld/mysqld.sock -uroot'
# ④ 升级 brain，重建网关
sudo docker compose up -d --build brain && sudo docker compose ps brain      # healthy
sudo docker compose run --rm --no-deps --entrypoint nginx gateway -t && sudo docker compose up -d --force-recreate gateway
# ⑤ 验收
curl -sS -o /dev/null -w '%{http_code}\n' https://203.0.113.10/v1/billing/devices   # 401（未登录）
```

回滚：同步旧版 brain 与 `deploy/cloud/nginx.conf` 后 `up -d --build brain`、`--force-recreate gateway`；无需回退 SQL（新表不被旧版使用）。已发放的次数余额与流水保留。

# AGENTS.md · 易客 AI 协作规则

## 子代理 / 多 agent

- **默认不开子代理（subagent / 后台 agent / workflow）。** 所有工作由主会话自己完成。
- 只有用户**明确要求**「开 agent / 并行 / 用 workflow」时才开，且开之前说明要开几个、做什么。
- 原因：多开 agent 浪费额度（用户 2026-12-10 明确要求）。

## 生产环境

- 线上服务器 `203.0.113.10`（SSH `ubuntu`），代码 `/opt/YikeAI`，部署见 `deploy/cloud/README.md`。
- rsync 带 `--delete` 同步 `deploy/cloud` 时必须 `--exclude .env`（否则删掉 443 端口配置）。
- 执行 SQL / mysqldump 必须带 `--default-character-set=utf8mb4`（否则中文双重编码）。
- 改数据库前先 mysqldump 备份到服务器 `/root/`。
- brain 镜像 `COPY *.js`：新增顶层模块无需改 Dockerfile；新增目录要同步 `.dockerignore` 白名单。

## 官网

- 改了 `apps/site/assets/site.css`、`site.js`、`config.js` 后必须运行 `sh apps/site/assets-src/bump-version.sh` 再部署（静态资源缓存 1 天，不换版本号用户会看到错乱的旧样式）。
- 验收截图要模拟「有旧缓存的浏览器」，不能只用全新环境截图。

## 抖店真实店铺

- 账号下多家生产店。只有「示例车衣旗舰店」可上线测试，且只给用户本人测试号（抖音昵称 测试买家）发消息；「示例汽车养护旗舰店」绝不能上线；其他店只读。
- 示例客服号常驻在线，不要改它的在线状态；该号上另有自动回复工具在运行。
- 写操作（退款、备注、转接、改状态）未经用户同意不得调用。

## 提交

- 只提交自己改的文件；工作区里别人未提交的改动不要带上。

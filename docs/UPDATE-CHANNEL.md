# 易客自动更新通道（https + sha256 + ed25519）

- 日期：2026-12-10
- 对照：智客用明文 HTTP（`203.0.113.20:8111` + bcebos 裸包 + Update.exe）——供应链攻击面，**不抄**。
- 实现：`src/main/updater.js`；签名工具 `scripts/make-update-manifest.cjs`；回归 `scripts/test-updater.cjs`。

## 通道设计

| 环节 | 规则 |
|---|---|
| 更新源 | 仅 https，且 manifest/包地址必须与配置源同 origin（默认官网 `https://203.0.113.10`，可用 `YIKE_UPDATE_ORIGIN` 覆盖） |
| manifest | `/update/manifest.json`：`{app:{version,notes,url}, scripts:{version,url,sha256,signature}}` |
| 脚本热更包 | JSON envelope `{version, platforms:{douyin:源码, pdd:源码}}`，≤2MB |
| 校验 | sha256 全量比对 + ed25519 签名（签的是 sha256 hex）；公钥钉死在 `updater.js` |
| 落盘 | 原子 rename；`updates/state.json` 记指针（0600） |
| 加载 | 注入层 `adapterSource(platform)` 取签名包内适配器；哈希不符/损坏/缺失**回退内置**，绝不执行未校验内容 |
| 应用更新 | 只提醒（每版本一次）+ 官网下载引导；**不静默安装**（当前无打包/签名流水线） |
| 频率 | 启动一次 + 每 6 小时；失败静默记日志 |
| 回滚 | 删 `updates/state.json` 的 scripts 指针或包文件 → 立即回退内置适配器 |

## 密钥管理

- 私钥：`~/.neox/yike-update/signing-key.pem`（0600，**不进仓库、不上服务器**）。
- 公钥：钉死在 `src/main/updater.js` `PINNED_PUBLIC_KEY`；换钥=发新版客户端，旧客户端拒收新钥签名包（防换钥攻击）。
- 测试用临时钥对注入 `publicKey` 参数，不碰钉死公钥。

## 发布步骤（部署侧）

1. 改适配器源码后组装 envelope：`{"version":"0.1.1","platforms":{"douyin":<douyin.js 全文>,"pdd":<pdd.js 全文>}}`。
2. `node scripts/make-update-manifest.cjs --envelope pkg.json --key ~/.neox/yike-update/signing-key.pem --out dist-update --base-url https://203.0.113.10/update`。
3. rsync `dist-update/` 到服务器官网静态目录 `update/`（**https 证书必须有效**；自签证书会导致客户端校验失败=安全失败，不会降级放行）。
4. 客户端下次检查自动热更并通知「接待脚本已热更到 vX」；应用新版本另发安装包+manifest.app。

## 边界

- 热更只覆盖**注入适配器**，不覆盖主进程代码（主进程更新走应用安装包）。
- vendor 段（智客快照）不在热更范围：其漂移靠 diagnose + 重新 vendorize 发版。
- 无打包流水线前，应用更新=提醒+引导下载；接 electron-builder 后再评估签名安装包自动更新。
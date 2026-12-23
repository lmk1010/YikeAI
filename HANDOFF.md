# 交接：给 Codex 的界面全流程

> 代码在 `~/AI/MK/YikeAI`，远程 `http://github.com/lmk1010/YikeAI`（分支 `master`）。
> 目标：真实上线给商家用。界面与交互归你，注入层与平台接入已经做完，改之前先读这一页。

## 1. 已经能跑的部分

| 能力 | 位置 | 状态 |
|---|---|---|
| 逆向脚本按平台分组注入 | `src/injected/vendor/` + `scripts/build-vendor.js` | 完成，真实拼多多页验证 76 段加载 |
| 平台适配器（采集/发送/诊断） | `src/injected/pdd.js` | 完成，同一份适配器服务所有平台 |
| 官方渠道浏览器视图 | `src/main/channel-view.js` | 完成，含导航白名单、权限拒绝、下载拦截 |
| 账号隔离工作区 | `src/main/account-session.js` / `workspace.js` | 完成 |
| 平台入口 URL | `src/main/platform/registry.js` | 7 个平台已填，未逐个实测 |

真实页面验证（未登录）：

```
vendor : ready:common=61,pdd=18,douyin=14,xhs=6,kuaishou=2,taobao=2,jd=2,wechat=2
loaded : 76                      ← common 61 + pdd 18（去重后）
errors : 3（都是未登录页面缺少 webpack/token/聊天组件）
```

## 2. 注入链路（不要绕过它另写一套）

```mermaid
flowchart LR
  A[channel-view 页面 ready] --> B[vendor.bundle.js<br/>只注册分组，不执行]
  B --> C[__yikeVendor.load common]
  C --> D[__yikeVendor.load 当前平台]
  D --> E[写入 __YIKE_PLATFORM / __YIKE_SELECTORS]
  E --> F[注入 pdd.js 适配器 → window.__sp]
```

- 触发点：`channel-view.js` 的 `inject(entry)`，在 `did-stop-loading` 和 `loadURL` 成功后各调一次；
- 跳转（登录、切换路由）会清空页面上下文，所以每次 `ready` 都重跑；
- 单个 vendor 片段报错不影响其他片段，也不影响适配器。

## 3. 适配器接口（`window.__sp`）

| 方法 | 返回 | 说明 |
|---|---|---|
| `collect()` | `{ok, platform, conversations:[{id,title,last,unread}]}` | 读会话列表快照 |
| `open(chatId)` | `{ok}` | 切到指定会话 |
| `messages()` | `{ok, chatId, messages:[{role:'buyer'\|'seller'\|'unknown', text}]}` | 读当前会话消息 |
| `send({chatId,text})` | `{ok, confirmed}` | 填输入框并发送，3 秒内等回显 |
| `diagnose()` | `{ok, url, selectors:{key:{hit,count}}}` | 选择器命中情况，标定用 |
| `configure({...})` | `diagnose()` | 现场追加选择器 |

**标定流程**：登录后打开会话页 → 在渠道窗口控制台执行 `__sp.diagnose()` → 把命中的选择器写进
`channel-view.js` 顶部的 `SELECTOR_PRESETS[platform]`，不用改适配器代码。

## 4. 主进程 IPC（渲染进程只能通过这些）

`app:info` `auth:state` `auth:login` `auth:demo` `auth:logout`
`shops:list` `shops:add` `shops:remove` `shops:login`
`channel:layout` `channel:hide` `channel:command` `channel:diagnose`
`state:collect` `workspace:view` `workspace:add` `workspace:remove` `workspace:ticket` `workspace:settings` `workspace:report`
`chat:open` `chat:append` `chat:send` `ai:draft`

全部经 `bind()` 注册，要求调用方是本地工作台（`e.sender===ui.webContents` 且 URL 匹配），不要新增绕过 `bind` 的通道。

## 5. 硬约束（上线前必须保持）

1. **导航白名单**：`allowedTop()` 只放行当前平台 origin 的 https；不要为了方便放宽。
2. **不开新窗口**：`setWindowOpenHandler` 一律 deny；平台要求新窗口时提示用户。
3. **不存账号密码**：登录靠用户扫码，凭证只在 `persist:` 分区里。
4. **发送必须自证**：`send()` 只有拿到页面回显才返回 `confirmed:true`，界面不要把它显示成"已发送"以外的措辞。
5. **真实模式不假装采集成功**：拿不到数据就显示失败原因，不要把空列表当成功。

## 6. 你要补的界面流程

1. 登录 → 选渠道 → 打开官方后台（当前 `shops:login` 在真实模式下抛错，需要接到 `channel:layout` 的官方入口流程）；
2. 会话列表 → 打开会话 → 消息流 → AI 草稿 → 编辑 → 发送（`chat:open` / `ai:draft` / `chat:send` 已通）；
3. 失败态：未登录、页面加载失败、选择器 0 命中、发送未确认——四种都要有明确文案和重试入口；
4. 标定入口（内部）：在渠道视图里能一键跑 `channel:diagnose` 并把 JSON 显示出来。

## 7. 已知坑

| 坑 | 说明 |
|---|---|
| 登录页选择器全 0 | 正常，登录后才有会话 DOM |
| 模板片段 14 个未注入 | 带 `@IDX` / `@TARGET@` 占位符，需要宿主传参，别当成坏文件 |
| 平台改版 | 选择器失效时先跑 `diagnose()`，再补 `SELECTOR_PRESETS` |
| 各平台入口未实测 | `registry.js` 里的 url 逐个打开确认，被 `allowedTop` 拦就改 domain |
| 抖音/小红书等未验证 | 目前只有拼多多跑过真实页面，其余平台只验证了脚本加载 |

## 8. 命令

```bash
npm run vendor     # 从逆向证据重新导入并打包 vendor
npm run probe      # 用真实拼多多页面验证注入（不需要登录）
npm test           # 工作区 + jsdom 端到端
npm start          # 真实模式
npm run start:mock # 离线演示
```

## 9. 环境伪装（stealth）与抖店

- `src/main/stealth.js`：通过 CDP `addScriptToEvaluateOnNewDocument` 在页面脚本前修补指纹
  （`userAgentData.brands` → Google Chrome、`navigator.languages` → zh-CN、`Notification.permission` → default、`window.chrome.runtime`）。
- **顺序不能反**：必须 `loadURL('about:blank')` → `await applyStealth(wc)` → 再导航到目标站，
  否则 `Page.enable` 会一直挂起（`addScriptToEvaluateOnNewDocument` 只对之后的文档生效）。
- 登录/风控页不注入 vendor 脚本，登录跳转后自动注入。
- 抖店入口：`https://fxg.jinritemai.com/login/common`，登录页已验证可正常打开（标题「抖店登录-抖店后台-抖音电商后台」），无 402。
- 待办：抖店登录后，用 `channel:diagnose` 标定会话列表/输入框选择器，填进 `SELECTOR_PRESETS.douyin`。

## 10. 高级能力（拼多多，来自 vendor）

适配器上已挂统一入口，界面可直接用：

| API | 说明 |
|---|---|
| `__sp.capabilities()` | `{aftersale, guard, vendor:{平台:段数}}`，判断能力是否就绪 |
| `__sp.aftersale()` 返回 `null` 表示未加载；否则含 `inspect/apply/refund/returnRefund/replenishment/exchange/repair`、`type`、`reasons` |
| `__sp.guard()` | `{start, stop, status}`，弹窗守卫 |

**售后默认只预览**：`inspect(订单号)` 返回可做的动作与金额校验，真正提交要显式传 `submit:true`——这是他们脚本里的原始约定，保留了。

主进程 IPC：
- `chat:capabilities(shopId)`
- `chat:aftersale({shopId, action, args})`，action 限 `inspect|apply|refund|returnRefund|replenishment|exchange|repair`

验证：`npm test` 里对 pdd 断言了 `aftersale` 与 `guard` 初始化成功、七个动作齐全。

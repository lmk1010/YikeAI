# 智客 1:1 推进台账（loop 专用）

> 基准清单：`docs/ZHIKE-PARITY.md`（127 个功能点，8 平台）
> 目标：智客有的，易客要有；智客没有的，不做。
> 更新时间：2026-12-10 03:05

## 推进规则（连续执行，不按固定间隔等）

1. 一次唤醒/回复里**连续做 2–3 项**，每项做完立刻跑测试，不要做完一项就等下一次定时。
2. 每项完成后更新本文件：移到「已完成」（文件 + 测试结果）、顶上下一个可做项。
3. 一项不通过就修到通过；连续两次修不好 → 标「阻塞」并写清卡点，换下一项，不要反复试同一种做法。
4. 「可自动推进」全部清空、只剩「阻塞 / 需决策」时，才**停下来汇总一次**；此时不挂空转的定时任务。
5. 只有需要等外部条件（用户跑标定、登录店铺、前端钩子）时，才用定时唤醒，并说明在等什么。
6. 禁止：开子代理、提交 git、对真实店铺发任何写操作、把未标定功能标成 ✅。

## 已完成

| 时间 | 内容 | 验证 |
|---|---|---|
| 12-21 | 资金动作链路打通（用户决定开放资金动作）：修复 `fund:candidates` 的工单来源（原来读不存在的 `view.tickets`，改为 `view.ticket` + 售后监控 `decorate` 的平台售后映射）；设置→智能工单新增按渠道的「资金自动处理」开关（`fundAuto`，默认关、开启需确认、可随时关闭）；售后页对候选单显示资金动作按钮（显式确认 → `fundSubmit` → 回读平台状态核对）。抖店/京东仍无提交协议：抖店后台接口路径 `/v1/aftersale/refund/shopProcess` 已从官方前端定位，请求体未标定，不盲写 | `test-fund-actions` 9/9、`test-settings-center` 3/3、`test-business-lifecycle` 13/13 |
| 12-21 | 抖店接待适配补齐（真店联调中发现的问题）：① 抖店工具层补 `track_logistics`（物流轨迹走飞鸽页内 fxg 框架 `/api/order/getOrderLogistics`，框架未加载时等待最多 4.8 秒，未就绪如实返回查不到）；② `get_orders` 字段归一到与拼多多同口径（orderSn/statusText/goodsName/amountYuan/unpaid/goodsId/orderDate/remark）；③ `douyinExtras` 接入 fxg 通道；④ 自动接待退回路径补齐动作队列（`actions` 传入 + 文字送达后执行，和并行路径一致）；⑤ 提示词：动作类工具必须调用并确认 `ok:true` 才能在文字里说已发送，转人工收紧为投诉/明确要人工/订单售后工具办不了/无法给出有用回应 | `test-channel-tools` 8/8（新增抖店工具用例）、`test-ai-agent` 12/12、`npm test` 全过 |
| 12-17 | 售前链路与接待模式完善：店铺三档接待模式（自主接待 / AI 辅助 / 纯人工）；会话级人工接管与交回 AI（`takeovers` 状态 + 按钮 + 自动接待跳过）；开启自动接待时人工回复/发图/发视频后自动接管；AI 辅助模式补齐欢迎语与转人工规则 | `test-business-lifecycle` 13/13、`test-settings-center` 3/3、`test-pdd-reception` 90/90、`npm test` 全量通过 |
| 12-17 | 抖店自动业务闭环补全：多买家并行接待（thread/receptionQueue + 800ms 快速队列）、通用工具层接入（商品/详情/订单/商品卡片动作）、买家浏览商品与商品目录进上下文、转人工自动转接开关 `autoTransfer`、弹窗清障接入自动接待、视频发送界面链路、全店待催付入口（带会话 ID）、写动作能力开关开放（资金动作仍关闭） | `npm test` 全量通过（用户要求跳过真店测试） |
| 12-10 02:50 | 127 个功能点提取，归并为能力矩阵 → `docs/ZHIKE-PARITY.md` | 文档评审 |
| 12-10 03:00 | `queryOriginUid` 售后→买家会话兜底（智客 061 同款协议） | `test-aftersale-monitor` 15/15 |
| 12-10 03:05 | 标定脚本新增 `queryOriginUid` / 接待状态探针 | `node --check` |
| 12-10 02:40 | 抖店写动作（备注/关机器人/在线状态）适配器 + IPC + 预加载 | `test-douyin-adapter` 25/25 |
| 12-10 03:20 | 商品同步入库：`src/main/product-sync.js` + IPC `shop:sync-products` + 预加载 + 测试 | `test-product-sync` 5/5，`npm test` 全过 |
| 12-10 03:28 | 自学习存储层：`src/main/self-learning.js` + 5 个 IPC + 预加载 + 测试（未接自动钩子） | `test-self-learning` 7/7 |
| 12-10 03:33 | 能力开关补 `findBuyerByOrder`；新增导出完整性测试 | `test-douyin-adapter` 26/26 |
| 12-10 03:45 | 弹窗清障：只关引导类，资金/售后/地址弹窗整块跳过 | `test-douyin-adapter` 28/28 |
| 12-10 03:52 | 催付任务：`src/main/payment-reminder.js` + 3 个 IPC + 预加载 + 测试（只出草稿） | `test-payment-reminder` 6/6 |
| 12-10 03:58 | 视频发送接口层：`sendVideo`（20MB 上限、找不到入口安全失败、等回执） | `test-douyin-adapter` 28/28 |
| 12-10 04:06 | 自学习接入 AI 起草：命中话术进模型提示词（脱敏、最多 3 条、只作口径参考） | `test-ai-agent` 12/12 |
| 12-10 04:20 | 备注界面兜底：文案定位「修改备注」→ 抽屉 → 保存；任一步找不到就降级接口 | `test-douyin-adapter` 29/29 |
| 12-10 04:26 | PDD 售后调研：接口/请求体/字段全部扒到；`anti-content` 无生成方案，标阻塞 | 文档 |
| 12-10 04:32 | 商品登录后自动同步：延迟 30 秒、逐店串行、只同步抖店、失败静默 | 调度未单测（Electron 生命周期） |
| 12-10 09:05 | 自学习自动沉淀钩子：`createAutoLearn`（offer/settle，30 分钟时效）+ `ai:draft`/`chat:send` 接入 | `test-auto-learn` 8/8 |
| 12-10 09:05 | 掉线 Webhook 通知：`src/main/notify.js`（仅 https、同店 5 分钟去重、5 秒超时、失败静默）+ notify:get/set/test + 预加载 | `test-notify` 8/8 |
| 12-10 09:05 | 测试矩阵落盘 `docs/DOUYIN-TEST-MATRIX.md`（26 项 + 测试店资质结论：自研类目仅企业+软著，推荐公司执照自注册试运营店） | 文档 |
| 12-10 09:25 | 自学习召回方向修复：原按回复文本匹配买家消息（几乎不命中），改为起草时记买家问题、按问题相似召回（互含/字符集重合≥0.6），旧数据降级旧口径 | `test-self-learning` 7/7 + `test-auto-learn` 10/10 |
| 12-10 09:45 | 全店催付：`pay:scan-store` 聚合≤30 会话只读订单→草稿（证据：cmpoent/order/query tab_type，智客同口径，无需新接口） | 催付 6/6 + 全量 |
| 12-10 09:45 | 资金动作开关：`fundAuto` 默认关 + 每次显式确认 + 回读校验（fund-actions.js）；PDD 协议层 117 同款路径、anti-content 未就绪安全失败；**抖店智客亦无提交协议** | `test-fund-actions` 9/9 |
| 12-10 09:45 | 小时达通道：registry xsd（jsls IM workspace）+ 适配器复用 + 售后列表 instant_retail 源 + monitor 纳入 | 全量；真店标定待跑 |
| 12-10 09:45 | 买家浏览商品解读：消息 ext consulting_product → AI 知识上下文（智客资源回调同款） | `test-douyin-adapter` 31/31 |
| 12-10 09:55 | 自动更新通道：https manifest + sha256 + ed25519 钉死公钥；脚本热更原子落盘/损坏回退内置；应用更新只提醒不静默安装；启动+6h 轮询；签名工具+部署文档 | `test-updater` 9/9 + 真包签名端到端 |
| 12-16 12:00 | 京东／京麦全能力对齐智客 REA（`jd-2` 适配器 + `jd-api.js` 同源桥接）：待回复去重队列、WS 在线状态+DOM 降级、发图/发视频、买家识图、转接子账号、关闭官方机器人、只读售后监控与提醒、弹窗/快捷回复清障、商品同步入库、halley 浏览/订单/物流观察器及 `channel-tools` 工具绑定、长会话合并；UI 与 IPC 全量放行 | `test-jd-adapter` 10/10 + `test-jd-api` 5/5 + `npm test` 全过（待真店标定） |
| 12-16 13:40 | 拼多多（PDD）全能力对齐智客 REA（第 1+2 部分）：Vue `$axios` 优先+同源 XHR/fetch `anti-content` 捕获（无外部反爬服务，未就绪返回 `anti_unavailable`）、`aftersaleList`+`workOrders` 接入 `aftersale-monitor`、买家 `imageData` 识图+发图/发视频、子账号转接+店铺游标轮询、订单备注、改地址/同意改地址/小额打款（`fundAuto`+`confirm`+订单三重门禁）、三态在线切换（在线/小休/离线）、弹窗清障（强制清空 `autoConfirmOn`）、`chatHistory`+会话合并与脱敏导出 | `test-pdd-rea-parity` 10/10（待真店标定，标 🟡） |

## 下一步（按顺序取第一项）

### 下一批（仍可自动推进）

**后端可自动推进项：** 商品云端知识（P2，涉及商家数据出域需决策）。自动更新已完成（见上）；表单抽象层留到 PDD 启动；其余为真店验收项与二期平台。

### 阻塞（需真实店标定 / 前端钩子 / 决策）

1. **[阻塞] 在线状态小休**：需真实枚举值（智客 `@STATUS@` 为宿主注入，日志无法反推；12-21 在飞鸽 1.0.1.7579 页面模块里检索 `uponlineservice`/小休文案仍未拿到可靠枚举，保持只支持在线 1 / 离线 2，不猜）。
2. **[阻塞] 视频发送实测**：接口层在，需真实店确认入口与回执。
3. **[阻塞] 转接 / 关平台机器人**：代码在，未实测。
4. **[阻塞] 全店催付**：现有 `orders()` 只覆盖当前会话，全店待付款要平台接口。
5. **[待真店标定] 拼多多售后与 REA 写动作**：适配器/IPC/门禁/单测已全部就位（`test-pdd-rea-parity` 10/10），仅待真实店铺确认页面 `$axios`、`anti-content` 捕获及各 DOM 节点实测。
6. **[需决策] 资金动作**（同意退款/打款）：默认不做，只提醒。

## 标定入口（用户跑一次即可解锁 6–10 / 京东真店标定）

```bash
# 抖店标定：
node_modules/.bin/electron scripts/probe-douyin-api.cjs
# 写操作验证（需店主同意，指定一笔测试订单）：
node_modules/.bin/electron scripts/probe-douyin-api.cjs --write --order=<订单号> --remark=测试

# 京东／京麦标定（默认零写操作，--write 可选测切换客服状态并回读恢复）：
node_modules/.bin/electron scripts/probe-jd.cjs
```

## 当前状态

- 循环轮次：6（连续执行，不按间隔空转）
- 下一项：表单动作抽象层 / 全店催付接口调研
- 阻塞项：6 项（在线状态小休、视频实测、转接/关机器人、全店催付、PDD 售后 anti-content、资金动作）——前 4 项等测试店按 `docs/DOUYIN-TEST-MATRIX.md` 验收
- 已完成：清单、queryOriginUid 兜底、商品同步、自学习（存储+接入起草+自动沉淀钩子）、催付草稿、弹窗清障、视频/备注/状态接口层、掉线 Webhook、测试矩阵、导出完整性测试
- 恢复条件：用户跑完 `scripts/probe-douyin-api.cjs` 并把输出回填 `docs/DOUYIN-CALIBRATION.md`
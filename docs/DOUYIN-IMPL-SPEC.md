# 抖店售后闭环与表单动作 · 实现规格（开发任务书）

- 依据：智客 AI v3.0.75 逆向证据（`~/AI/Project/text/zhike-rea/`）+ 易客现有代码实测标定（`docs/DOUYIN-CALIBRATION.md`）
- 对照缺口清单：`docs/ZHIKE-GAP-ANALYSIS.md`
- 本文档的用途：**开发照着写**。标「已核实」的协议可直接抄；标「待标定」的必须先跑 `scripts/probe-douyin-api.cjs` 拿到真实返回，再回填本文档。
- 原则：只补"接待之后"的脏活，不做资金动作（不自动同意退款、不代付款、不自动改地址）。

---

## 实现状态（2026-12-10 更新）

| 任务 | 状态 | 位置 / 说明 |
|---|---|---|
| T1 售后拉单 | ✅ 已实现，有回归测试 | `src/injected/douyin.js` `fxgMode()`、`src/main/aftersale-monitor.js`；`scripts/test-aftersale-monitor.cjs` 13 项 |
| T2 售后监控常驻 | ✅ 已实现 | 同上：3 分钟节流、10005 掉线判定、到期/超时通知、平台状态回写工单 |
| 售后 → 买家会话 | ✅ 按 `buyerId` 同格式匹配已有会话 | `findConversations()`；未做 `queryOriginUid` 兜底（需要 aqb，待标定） |
| 飞鸽服务工单 | 🟡 只接了「待处理数」 | `workOrders()`；列表依赖 ISV 工单插件，测试店未装，无法标定 |
| T3 订单备注 | 🟡 接口层已写，**未在真实店标定** | 适配器 `remark()`、主进程 `chat:remark`（订单号必须来自当前会话订单列表） |
| T4 平台机器人开关 | 🟡 接口层已写，**未标定** | 适配器 `robotClose()`、主进程 `chat:robot-close`（必须 confirm） |
| T5 在线状态 | 🟡 接口层已写，**未标定**；转接代码在、未实测 | 适配器 `setStatus()`（仅 1/2）、主进程 `shop:online-status`；小休取值未知不开放 |
| T6 视频发送 | ❌ 未做 | `sendVideo` 参数待 `probe-douyin-api.cjs` 标定（§2.3） |
| 工单拆分 / 合并 / 交班 | ❌ 未做 | 见 `PRODUCT-QUALITY-EXTENSION.md` 183–187 |

写动作的对外开放口径：`capabilities()` 里 `remark / robotClose / setStatus` 目前都是 `false`——接口已实现，但真实店没验证过，UI 不应展示入口。标定通过后改这一行即可（`douyin.js` `capabilities()`），**不要跳过标定直接置 true**。

---

## 0. 先读：三条硬约束

### 0.1 三个域，各管一段

抖店后台不是一个域，接口分散在三处。**通道选错，代码写完就是 CORS 报错。**

| 域 | 承载 | 易客当前状态 | 该走哪条通道 |
|---|---|---|---|
| `im.jinritemai.com` | 飞鸽 IM 页面（会话、发送） | 唯一视图，适配器注入在这里 | `window.__sp` / 页面内 `executeJavaScript` |
| `pigeon.jinritemai.com` | 接口网关：快捷短语、订单查询、可转接客服、订单备注、在线状态、平台机器人、订单反查买家 | **未覆盖** | 飞鸽页面里拿到的 `http()` 模块（`get/post`）；接口路径都是 `/backstage/...`，`phrases` / `orders` / `staff` 三个已实测通过，说明该封装打的就是 pigeon 网关（由探测脚本 2.2 最终确认） |
| `fxg.jinritemai.com` | 商家后台：售后列表、物流轨迹 | **未覆盖** | 飞鸽的 `http()` 打不到。必须在 **fxg 域的页面里** fetch，或主进程 `session.fetch` |

证据：智客抓到的售后请求 `Origin/Referer` 是 `https://fxg.jinritemai.com/ffa/mshop/aftersale/list`，备注/状态/机器人请求是 `https://pigeon.jinritemai.com/...`。它是在对应域页面里发的，不是从飞鸽跨域发。

**结论（开发必须遵守）**：

- P1 全部（备注、状态、机器人、反查买家）→ 加在 `douyin.js` 里，走已有 `http()`，**不要新开通道**。
- P0 售后（列表 + 物流）→ 新增一个 **fxg 域的隐藏视图**，同分区、不注入适配器、不跳飞鸽。

### 0.2 分区必须复用

店铺页面分区是 `persist:yike-passive-<sha256([namespace,shopId,preview])>`（`workbench-browser.js:97`）。售后视图必须用**同一个 partition**，否则没有登录态，一切 401。

### 0.3 写动作的纪律

- 所有写：幂等参数 + 提交后回读 + **失败不重试**（智客的经验：半提交比失败更糟）。
- 高风险写（关平台机器人、改在线状态、转接）默认 `dry-run`，UI 二次确认后才发。
- 批量拉单节流：单店 ≥30s 一次，不遍历全量分页（飞鸽对 `sendMessage` 系列记录调用栈，拉单接口也别打成扫描器）。

---

## 1. 已核实的协议（可直接实现）

### 1.1 售后列表（P0）

```http
POST https://fxg.jinritemai.com/after_sale/pc/list?appid=1&__token=&_bid=ffa_aftersale&aid=4272&aftersale_platform_source=fxg&_lid=
Content-Type: application/json;charset=UTF-8
Origin: https://fxg.jinritemai.com
Referer: https://fxg.jinritemai.com/ffa/mshop/aftersale/list

{"pageSize":10,"page":1,"order_by":["status_deadline asc"],"conf_version":"v13",
 "search_receiver":"","after_sale_status":"after_sale_audit","after_sale_type":"","reason":"",
 "negotiate_status":"","order_flag":[],"order_logistics_state":[],
 "appid":1,"__token":"","_bid":"ffa_aftersale","aid":4272,
 "aftersale_platform_source":"fxg","_lid":""}
```

- `after_sale_status: "after_sale_audit"` = 待审核；传 `""` = 全部（智客两个版本都用过，v10/v13 的 `conf_version` 都要能跑）。
- `order_by: ["status_deadline asc"]` = 快到期的排前面，这是智客的"倒计时提醒"来源。
- 响应取值路径（智客用 JSONPath，下同）：

| 字段 | 路径 | 用途 |
|---|---|---|
| 售后单号 | `data.items[].after_sale_info.after_sale_id` | 本地主键、去重 |
| 售后类型 | `after_sale_info.after_sale_type` | 仅退款 / 退货退款 / 换货… |
| 状态文案 | `after_sale_info.after_sale_status_tag.text` | 列表展示 |
| 标签 | `after_sale_info.after_sale_tags[0].text` | 展示 |
| 退款金额 | `after_sale_info.refund_amount` | **单位分** |
| 截止时间 | `after_sale_info.status_deadline` | 倒计时、超期标红 |
| 关联订单 | `after_sale_info.related_id` | 跳订单/物流 |
| 创建时间 | `after_sale_info.create_time` | |
| 店铺 | `after_sale_info.shop_id` | 多店核对 |
| 商品 | `order_info.related_order_info[0].{product_name,product_image,product_id,shop_spec_code,pay_amount,return_quantity}` | 卡片 |
| 买家原因 | `text_part.reason_text` | 展示、AI 参考 |
| 仅退款标记 | `dyRefundonly` | 智客用它给"仅退款上报"分流 |

- 登录失效：响应 `code/st` 为 `10005`（智客日志 `"st":10005` / `登录过期` / `抖店已跳转登录页`）。**必须识别**，否则会把空列表当成"没有售后"。

### 1.2 物流轨迹（P0 附属）

```http
GET https://fxg.jinritemai.com/api/order/getOrderLogistics?order_id=<orderId>
```

响应：`data.logistics[0].{logistics_name, logistics_code, trace[0].{time_fmt, state_desc}}`。
售后卡片要展示"到哪了"，这是买家最常追问的。

### 1.3 订单备注（P1）

```http
POST https://pigeon.jinritemai.com/backstage/workshop/addRemark?PIGEON_BIZ_TYPE=2&_pms=1
Content-Type: application/json;charset=UTF-8
x-secsdk-csrf-token: DOWNGRADE

{"order_id":"<orderId>",
 "remark_info":{"is_add_remark":true,"is_add_star":true,"remark":"<文本>","star":4},
 "order_remark_auto_expand":false}
```

返回 `{code,msg}`，`code===0` 成功。`star:4` 是智客写死的星标等级。
在 `douyin.js` 里应优先用 `http().post(...)`（自动带签名）；`x-secsdk-csrf-token` 是否仍需要，由探测脚本判定（飞鸽封装可能已代填）。**无论走哪条，`order_id` 必须来自订单查询的真实返回，不能猜。**

### 1.4 在线状态（P1）

```http
POST https://pigeon.jinritemai.com/backstage/uponlineservice?biz_type=4&_pms=1&device_platform=web&FUSION=true
Content-Type: application/json

{"status":<n>,"cid":<number>,"cid_str":"<string>"}
```

- `cid`（客服 ID）来源优先级：`st().selfInfo.id` → 页面 URL `?selfId=` → `GET /backstage/currentuser?biz_type=4&PIGEON_BIZ_TYPE=2&_pms=1&FUSION=true` 的返回。
- `status` 枚举**待标定**：飞鸽 `uiState.customerServiceData.onlineStatus` 实测 1=在线、2=离线；小休值未知。先用 `1/2`，把小休留成"仅当接口返回 code 0 且 uiState 跟随才认为生效"。

### 1.5 平台机器人开关（P1，双答风险）

```http
POST https://pigeon.jinritemai.com/backstage/intelligence_robot/close?biz_type=4&PIGEON_BIZ_TYPE=2
Content-Type: application/json

{"reasons":[{"reason":"暂不需要"}],"close_type":1}
```

用途：易客自动接待与平台机器人同时在线时，买家会收到两条回复。开启易客「AI 接待」时，若 `status().robot === true`，提示用户关闭平台机器人；用户确认后才发这个请求。
**不自动关**——这是改客户店铺配置。

### 1.6 订单反查买家（P1，售后→会话跳转的地基）

```http
GET https://pigeon.jinritemai.com/backstage/queryOriginUid?user_id=<aqb>&from_order=<orderId>
    &biz_type=4&PIGEON_BIZ_TYPE=2&_pms=1&device_platform=web&FUSION=true
```

返回 `data.security_user_id` 与 `data.ext.service_entity_id`。智客拿到后用 `Garfish.channel.emit('openConversation', {user_id, securityUid, serviceEntityId})` 无刷新切会话。
一期只用于"从售后单跳到该买家会话"；`user_id`（第一个 AQB）从哪来**待标定**（见 2.4）。

---

## 2. 待标定（先跑脚本，再写代码）

运行（登录态复用，登录一次即可）：

```bash
node_modules/.bin/electron scripts/probe-douyin-api.cjs
# 需要验证备注写入时：
node_modules/.bin/electron scripts/probe-douyin-api.cjs --write --order=<真实订单号> --remark=易客标定
```

脚本会开两个窗口（fxg / 飞鸽），共用 `persist:probe-douyin` 分区，逐项打印 JSON。要钉死四件事：

| # | 问题 | 判定标准 | 影响 |
|---|---|---|---|
| 2.1 | fxg 页里能否直接 POST `/after_sale/pc/list` | `http:200` 且 `code:0`、`count>0` | 决定 T1 的通道 |
| 2.2 | 飞鸽页 `http()` 能否打到 `currentuser` / 备注 | `via:"feige-http"` 有 `data` | 决定 P1 全部走 `http()` 是否成立 |
| 2.3 | `im.sendVideo` 的参数与源码片段 | 脚本输出 `methods.sendVideo` 前 260 字符 | 决定 T6 怎么调 |
| 2.4 | 售后单里有没有能直接定位买家的字段 | `sample[0]` 里是否有 `security_user_id` / buyer id | 决定"售后→会话"要不要查 UID |

补充（脚本未覆盖，需人工看一眼）：
- `orders()` 返回是否含 `order_id`（`scrub` 的 PII 正则不匹配它，但字段名要确认）。备注功能强依赖。
- `staff()` 返回的 `status` 与 `transfer` 的 `pre_check` 响应（`/backstage/conversation/transfer/pre_check`）。

**脚本跑完后，把输出回填到这一节，标「已核实」。在此之前，T3/T5/T6 只写接口层、不开 UI。**

---

## 3. 任务拆解

### T1 · 抖店售后拉单（P0，3–5 人日）

**目标**：售后页不再靠人盯。拉到"待审核"售后单 → 本地留档 → 列表展示 + 到期倒计时 → 点击打开官方售后页/买家会话。

**改动**

1. `src/main/workbench-browser.js`
   - `create(id,target,preview,key)` 增加 `opts = {role:'chat'|'aftersale'}`，`role:'aftersale'` 时：
     - target 固定 `https://fxg.jinritemai.com/ffa/mshop/aftersale/list`
     - **跳过** `inject()`（不注入适配器）
     - **跳过** `feigeHop()` 的强制跳转（`workbench-browser.js:70`）—— 这是最容易踩的坑，fxg 会被自动踢到飞鸽
     - 不注册 `watch()` 健康轮询里的 `__sp` 逻辑
   - 新增 `runIn(shopId, role, expr)`，与现有 `run()` 同语义
   - 新增 `aftersale(shopId)` 便捷入口：懒创建 + 返回是否就绪
2. 新增 `src/main/douyin-aftersale.js`
   ```js
   createAftersaleStore(dir) // 读/写 <dir>/aftersale/<shopId>.json
     .read(shopId) .merge(shopId, rows) .list(shopId) .close(shopId, id)
   createAftersalePoller({channels, store, getShop, onItems})
     .refresh(shopId)   // 拉一页，合并
     .start(ms) .stop()
   ```
   - `refresh`：`channels.runIn(shopId,'aftersale', <1.1 的 fetch 表达式>)`，解析 `data.items`，映射成内部结构（见 §4）。
   - 识别 `code/st === 10005` → 抛 `LOGIN_EXPIRED`，不写空列表。
3. `src/main/workbench-main.js`
   - `bind('aftersale:list', shopId => store.list(shopId))`
   - `bind('aftersale:refresh', shopId => poller.refresh(shopId))`
   - `bind('aftersale:open-official', shopId => channels.project(...) 或 shell.openExternal(售后列表 URL))`
   - `livePoll` 里每 4 个 tick 拉一次（≈60s），失败累计 3 次 → 店铺状态 `aftersale-dropped`
4. `src/preload/preload.js`：暴露 `aftersaleList / aftersaleRefresh / aftersaleOpen`。
5. `src/renderer/business-pages.js`（工单页）：顶部加"平台售后"区块，字段：类型、商品、金额（分转元）、截止倒计时、状态；**只读**，操作按钮"去处理"= 打开官方售后页。
   - 复用现有 `frames/empty/btn`，不要新造一套样式。

**验收**
- 真实测试店，售后列表有单 → 工单页出现同样的单，数量一致。
- 截止时间按 `status_deadline` 倒计时，过期标红。
- 手动处理掉一单 → 下次刷新该单从"待处理"消失（按 `missingAt` 归档，不立即删）。
- 退出登录/掉线 → 状态显示"售后监控掉线"，**不显示"没有售后单"**。
- 断网 30s 不重复请求（节流生效）。

**不做**：不点"同意退款/拒绝/协商"任何按钮，不发资金请求。

### T2 · 售后监控常驻（P0，2–3 人日）

与 T1 同模块，差别在"常驻"：
- 未打开渠道页也保持售后视图存活（复用 `warm()` 的思路，`entries` 里 role 维度）。
- 掉线检测复用 `status().loginExpired` + 售后接口 10005 双判据。
- 到期待处理（deadline - now < 2h）→ 系统通知，5 分钟去重（复用 `dropAlert` 的节流写法）。
- 恢复：掉线后一次自动重载；仍失败则停在"需重新登录"，不无限重试。

**验收**：关闭工作台窗口再打开，售后单还在；断网重连后自动恢复；到期提醒只响一次/5 分钟。

### T3 · 订单备注（P1，1–2 人日）

- `douyin.js` 新增：
  ```js
  function remark({orderId, text, star}) {
    if (!orderId || !text) return Promise.resolve({ok:false, error:'缺少订单或备注'});
    return wrap(http().post('/backstage/workshop/addRemark?PIGEON_BIZ_TYPE=2&_pms=1',
      {order_id:String(orderId), remark_info:{is_add_remark:true,is_add_star:true,remark:String(text).slice(0,200),star:Number(star)||4},
       order_remark_auto_expand:false}).then(r=>{ if(Number(r&&r.code)!==0) throw new Error((r&&r.msg)||'备注失败'); return {code:0}; }));
  }
  ```
  - `capabilities()` 增加 `remark:true`（标定通过前为 `false`）。
  - 写完**回读**：`orders()` 里没有备注字段就调订单详情接口（待标定），拿不到就返回 `{ok:true, verified:false}`，UI 显示"已提交，未回读"。
- `workbench-main.js`：`bind('chat:remark', ...)`，要求 `orderId` 来自当前会话的 `orders()` 返回，禁止前端自由输入订单号。
- UI：会话操作菜单加"加订单备注"，预置短语（"AI已答/待人工/买家诉求"）。

**验收**：备注后飞鸽订单详情能看到同一条；重复提交同文本不产生两条（幂等靠先查后写）；失败不重试、提示原文。

### T4 · 平台机器人开关（P1，1 人日）

- `douyin.js`：`robotClose()` → `http().post('/backstage/intelligence_robot/close?biz_type=4&PIGEON_BIZ_TYPE=2', {reasons:[{reason:'暂不需要'}],close_type:1})`。
- 触发时机：开启 AI 接待的确认框里，若 `status().robot` 为真，追加一句"该店平台机器人仍开启，可能双答，是否一并关闭？"。
- **默认不勾选**；不关也能正常用。

### T5 · 在线状态 + 转接（P1，2–3 人日，含验收）

- `douyin.js`：
  - `setStatus(n)`：拿 cid（见 §1.4）→ POST `uponlineservice` → 1500ms 后回读 `status().onlineStatus` 一致性，不一致返回 `{ok:false,error:'状态未生效'}`。
  - `staff()` 已有；`transfer()` 已有，补 `pre_check`（`POST /backstage/conversation/transfer/pre_check`，body 待标定）。
- UI：渠道头部显示 在线/离线，切换需二次确认；转接列出在线客服（`staff().status===1`），选人后 `transfer({chatId, staffId, confirm:true})`。
- **验收必须用第二个在线客服账号**做一次真实转接（智客也是这么验的）。没有第二账号就标"未验收"，不要写成"已完成"。

### T6 · 视频发送（P1，1 人日）

- 复用 `sendImage` 的整套套路：`focusConversation` → 找到 `input[type=file]` 且 `accept` 含 `video` → 构造 File → 预览弹层确认（`[data-qa-id="qa-send-img-popup-submit"]` 同类选择器，视频的 data-qa-id 待标定）→ 轮询 `flightStatus`。
- 前提：§2.3 拿到 `sendVideo` 签名；拿不到就只做 UI 上传通道，不做 SDK 直调。

---

## 4. 数据模型

售后单**不要塞进 `workspace.json`**（它每次 mutate 全量重写，会和"发送一条消息"抢写放大）。独立文件：

`<userData>/accounts/<ns>/aftersale/<shopId>.json`

```json
{
  "shopId": "uuid",
  "updatedAt": 1733740000000,
  "items": {
    "7391234567890": {
      "id": "7391234567890",
      "orderId": "6938123456789",
      "type": 1,
      "typeLabel": "仅退款",
      "statusLabel": "待商家处理",
      "deadline": 1733750000000,
      "amount": 5900,
      "reason": "商品破损",
      "productName": "隐形车衣 9mil",
      "productImage": "https://...",
      "refundOnly": true,
      "firstSeenAt": 1733740000000,
      "lastSeenAt": 1733740000000,
      "missingAt": null,
      "closedAt": null
    }
  }
}
```

- `amount` 存**分**，展示时 `/100`。
- `missingAt`：本次拉取里消失 → 记时间，7 天后清理；不立刻删，防抖。
- `closedAt`：本地人工标记"已处理"。
- 上限 2000 条，超出按 `lastSeenAt` 淘汰最旧。

**与工单（workspace.ticket）的关系**：一期**不合并**。平台售后是只读镜像，工单是人工记录。二期如果需要"售后单→会话"，改 `workspace.linkTicket` 支持 `live:` 前缀（现在 `linkTicket` 只允许 `manualChat`，`workspace.js:121`），并给 ticket 加 `source:'platform' | 'manual'`。

---

## 5. 风控与安全

| 风险 | 处置 |
|---|---|
| 飞鸽记录 `sendMessage` 调用栈，第三方直调可能被识别 | 拉单与写动作都节流；不在页面里留 `window.__sp` 以外的全局；不批量遍历历史 |
| `a_bogus / msToken / verifyFp` 签名 | fxg 页面内 fetch 由页面自身补齐；不要自己拼签名 |
| 备注含 PII | 只允许预置短语 + 短文本（≤200 字），前端不给"自由长文本"，防止把地址电话写进备注 |
| 关平台机器人 / 改在线状态误伤 | 二次确认 + 改后回读 + 不自动执行 |
| 掉线误报 | 10005 与 `loginExpired` 双判据；空列表不等于没售后 |
| 售后数据出境 | 售后单只存本地；如要送云端模型，按 PII 规则剔除收件人/电话/地址（现有 `scrub` 可复用） |

---

## 6. 交付顺序与验收基线

| 顺序 | 任务 | 前置 | 验收 |
|---|---|---|---|
| 1 | 跑探测脚本、回填 §2 | 一个已登录的真实店 | 四问都有 JSON 答案 |
| 2 | T1 拉单 + 工单页展示 | §2.1 通过 | 数量一致、倒计时对、掉线不误判 |
| 3 | T2 常驻监控 | T1 | 重启不丢、到期提醒一次 |
| 4 | T3 备注 | §2.2 通过 + 订单号确认 | 平台可见、幂等、失败不重试 |
| 5 | T4 机器人开关 | 同上 | 关闭后 `status().robot === false` |
| 6 | T5 状态/转接 | 第二客服账号 | 真实转接成功 |
| 7 | T6 视频 | §2.3 通过 | 回执 3/4 |

**全局红线**：任何一步失败，宁可停在"未完成"，也不要把"已提交未回读"写成"成功"。这与易客现有 `flightStatus` 的口径一致。

---

## 7. 证据索引

| 结论 | 位置 |
|---|---|
| 售后列表请求体 / 响应路径 / 10005 | `zhike-rea/evidence/strings-utf16.txt` L276472-276500（小时达 `jsls.` 变体）、L278955-279040（抖店 `fxg.` 变体，**以实现这条为准**） |
| 物流接口 | 同上 L279032 |
| 订单备注完整请求 | `zhike-rea/evidence/js/092-window..js` |
| 在线状态完整请求 | `zhike-rea/evidence/js/042-script.js`、`strings-utf16.txt` L277123 |
| 平台机器人关闭 | `strings-utf16.txt` L278980 |
| 订单反查买家 + 切会话 | `zhike-rea/evidence/js/061-window..js` |
| IM 模块取法 / `_2` 读状态 | `zhike-rea/evidence/js/079-window..js`、`docs/DOUYIN-CALIBRATION.md` §2 |
| 易客现有通道 | `src/injected/douyin.js`（`http()` L171、`orders()` L208、`capabilities()` L317） |
| 页面生命周期 / 分区 | `src/main/workbench-browser.js` L97、L70、L128 |
| 本地数据模型 | `src/main/workspace.js` L14、L106、L121 |
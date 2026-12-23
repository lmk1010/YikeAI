# 抖店 / 飞鸽 真实页面标定

**标定日：** 2026-12-09，真实生产店（只读：未发送、未点会话、未改状态、未调写接口）。飞鸽版本 `@ecom-vmok/pigeon-im-pc:1.0.1.7447`、工作台 `pigeon_im_workstation 1.0.0.3380`。
**工具：** `electron scripts/probe-douyin.cjs`（可见窗口，独立分区 `persist:probe-douyin`，CDP 仅 127.0.0.1:9339）+ `node scripts/cdp.cjs`。

## 1. 登录与选店

| 项 | 值 |
|---|---|
| 登录页 | `https://fxg.jinritemai.com/login/common`，默认「手机登录」：`input[name=mobile]`、`input[name=mobilecaptcha]`、协议 `input[type=checkbox]`、发送按钮 `div.account-center-code-captcha`（文本「发送验证码」）。本次未出现滑块。 |
| 选店页 | 同一 URL，文本「请选择店铺」。卡片 `div[class^=index_roleItem]`，店名 `div[class^=index_introName]`（CSS Modules 哈希后缀，按前缀 + 文本匹配）。子账号可挂多店（本账号多家）。 |
| 飞鸽入口 | `https://im.jinritemai.com/pc_seller_v2/main/workspace?selfId=<客服ID>`。**从后台以新窗口打开**：产品 `workbench-browser.js` 的 `setWindowOpenHandler` 目前一律 deny，需改为同视图内跳转（标定窗口已这样做）。 |

## 2. 拿到飞鸽内部模块（无需写死 ID 的方式）

- 主应用是 Module Federation 远程模块，webpack 5 chunk 数组挂在 `window['@ecom-vmok/pigeon-im-pc:<版本>']`（按前缀 `@ecom-vmok/pigeon-im-pc` 找）。
- `push([[唯一id],{},req=>…])` 得到 `__webpack_require__`；`req.c` 是已执行模块缓存（本次 5263/5727）。**只读 `req.c[id].exports`，不调用 `req(id)`**，避免执行未加载模块。
- `window.webpackJsonp` 是 webpack 4 异步 chunk（只安装不执行），拿不到 require；`webpackJsonp_1.0.0.1300_light` 只有 366 个外围模块。智客的 `__pigeonWebpackRequire` 取法在当前版本不再直接适用。
- 模块 ID 当前与智客一致，但须按**导出形状**定位，ID 仅作首选：

| 用途 | 当前 ID | 识别特征 |
|---|---|---|
| IM SDK | 435149 | `exports.im` 含 `sendText`、`chatWithUid` |
| 全局状态库 | 653005 | `exports.yh.instance` 含 `buyerMap`、`conversationsInfo`；`_2` 读、`Kw` 写 |
| 买家列表模型 | 960730 | `Mk` 含 `waitReplyBuyers`、`servicingBuyers` |
| 在线状态接口 | 108723 / 356360 | 源码含 `uponlineservice` |
| 安全 UID | 485336 | 源码含 `queryOriginUid` |

## 3. IM SDK（`im`）方法（按用途）

- **读**：`getConversation`、`getMessagesByConversation(Id)`、`getLatestMessageListByConversationId`、`getHistoryMessages`、`getAllServicingBuyers`、`pullServicingConversations`、`pullCurrentConversationList`、`getMessageByServerId`
- **会话**：`chatWithUid`、`chatWithUidOrOrderId`、`ensureConversation`、`createConversation`、`markReadConversation`、`markReadMessage`
- **发**：`sendText`、`sendImage`、`sendVideo`、`sendDocument`、`sendGoodsCard`、`sendOrderCard`、`sendCard`、`sendCustomCard`、`sendEmotionMessage`、`resendMessage`、`withdrawMessage`、`checkCanSendMessage`
- **业务卡片**：`sendLogisticsCard`、`sendCheckOrderCard`、`sendApplyForRefundCard`、`sendApplyForAfterSalesCard`、`sendAfterSalesProgressCard`、`sendGoodsSendBackCard`、`sendEditChangeAddress`、`sendShipTimeCard`、`sendCouponCard`、`sendPaymentCard`、`sendGoodsCommentCard`、`sendOrderCommentCard`、`sendMemberBenefitsCard`、`sendInviteMemberCard`
- **转接/结束**：`sendTransferService`、`sendCloseConversationByCustomer`
- **事件**：`onMessage`、`onMessageChange`、`onConversationChange`、`onSomeConversationsChange`、`onBatchConvAndMsgUpsert`（可替代轮询）
- **机器人发送**：`sendTextByRobot`、`sendImageByRobot`、`sendCustomCardByRobot`

## 4. 状态库字段（`yh.instance`）

- `selfInfo`：`id`、`screenName`、`maxServiceNum`、`shopRobotSwitch`、`hostingInfo`、**`loginExpired`、`networkError`**（掉线判定直接用）。
- `uiState.customerServiceData.onlineStatus`：离线时观测为 **2**（在线/小休取值待上线时标定）。
- `conversationsInfo`：`conversationMap`（Map）、`messagesByConversationId`（Map→数组）、`conversationListConfig.sortType`（观测 `wait`）、`workOrder`、`todo`、`conversationSmartSummary`。
- 会话字段：`id`、`shortId`、`buyerId`、`openId`、`unreadCount`、`countdownTime`、`originCountdown`、`openTime`、`closed`、`chattingWithOther(Reason)`、`alreadyHosting`、`canHosting`、`isMute`、`source`、`bizType`、`serviceEntityId/Type`。
- `buyerMap`：`value`（Map）、`currentTalkingBuyerId`、`servicingBuyers`、`waitReplyBuyers`、`overThreeBuyers`、`aiServerBuyers`、`autoReplyBuyers`、`humanReplyBuyers`、`systemConvList`。买家字段：`id`、`name`、`avatar`、`_conversationId`、`lastMessage`、`blockStatus`、`starTag`。
- `talkerMap`：`buyerValue`、`sellerValue`、`bizRoleValue`。
- `setting`：`convenientPhrase`（快捷短语）、`commonProblem`（常见问题、`welcomeText`）、`robot`、`serviceGroup`（分流）、`robotRouterSetting`。
- 其他可用：`goodInfo`（SKU）、`sessionDetails`、`intelligentCustomer`（平台智能客服开关）、`leaveMsg`、`taskOrder`、`historyConversationData`。

## 5. 上线标定（2026-12-10，示例车衣旗舰店，测试买家为用户本人个人号）

- **在线状态**：`uiState.customerServiceData.onlineStatus` 1 = 在线，2 = 离线。
- **消息容器**：`messagesByConversationId.get(会话ID)` → `{id, map(Map<消息id,消息>), serviceReadIndex, buyerReadIndex, messageListVersion}`；排序用 `indexInConversationV2`。
- **消息字段**：`id`、`serverId`、`conversationId`、`content`、`sender`、`createTime`、`flightStatus`、`indexInConversationV2`、`msgFrom`、`ext`（JSON 字符串）。
- **发送方角色**：`ext['s:sender_biz_role']` ∈ `Buyer` / `CurrentServer` / `Shop`；`ext.type` ∈ `text` / `template_card` / `allocated_service`（系统分配通知，biz_role 也是 Buyer，必须用 type 排除）；`ext.auto_welcome_tag==='1'` 为平台自动欢迎语。
- **发送**：`im.sendText(会话ID完整键, 文本, ext?, 引用?, 选项?)`，会话ID 是 `conversationMap` 的键（形如 `<buyerId>:<shopId>::2:1:pigeon`）。返回消息对象（含 `serverId`、`flightStatus`）。
- **送达回执**：消息 `flightStatus` 枚举（模块 110744 `b3`）：0 Created、1 Preparing、2 Inflight、**3 Succeeded（已发出）**、**4 Received（对方已收到）**、-1 Failed、-2 Rejected。实测测试消息为 4。
- **风控注意**：飞鸽对 `sendMessage/sendText/sendImage/sendVideo/sendCard/resendMessage` 做「IM发消息调用来源采集」（记录调用栈）。智客同样直调，存在被识别为第三方调用的可能。
- **同号多工具**：示例客服号上另有自动回复工具在线（测试买家发消息 6 秒后由客户端回复）。智客的做法只是「最后一条是买家才处理 + 已处理消息ID去重」，先回者胜。我们另加：**发送前回读，最后一条仍是同一买家消息才发**；监听 `im.onMessage` 新消息事件，被抢先即取消草稿。

## 6. 仍待标定

1. `uponlineservice` 请求体（本店客服保持在线，不改状态）。
2. 待回复判定：`waitReplyBuyers` 与 `countdownTime` 的关系（需另一条未被他工具抢答的买家消息）。
3. `sendTransferService` 参数（需第二个在线客服）。

## 7. 业务接口（2026-12-10 实测，经飞鸽请求封装模块 272545 `get/post` 调用，自动带业务参数与签名，风控 PASS）

| 用途 | 接口 | 参数 | 实测 |
|---|---|---|---|
| 买家订单 | `POST /backstage/cmpoent/order/query` | `security_user_id`=会话 buyerId，`page_no`、`page_size`、`tab_type`(0 全部)、`biz_type:2`、`version:'1.0'`、`workstation_opt_version:'v2'` | code 0，`check_spam_resp.decision=PASS` |
| 快捷短语 | `GET /backstage/quickreply/replylist` | `{}` | 89 条：`code`、`content`、`group_name`、`keyword`、`group_status` |
| 店铺商品 | `POST /backstage/workstation/get_product_list` | `PIGEON_BIZ_TYPE:2,business_type:4,biz_type:4,search_words,page,size` | 13 个；价格字段单位为**分** |
| 商品属性 | `GET /backstage/workstation/get_product_properties` | `product_id` | 未实测 |
| 可转接客服 | `GET /backstage/getCanAssignStaffList` | `{}` | 5 人：`staffId`、`staffName`、`status`(1 在线)、`currServiceNum`、`maxServiceNum` |
| 转接 | `im.sendTransferService(会话ID, staffId)` → `pigeonIM.transferConversation` | 另有 `/backstage/conversation/transfer/pre_check` | **未实测**（需接收客服同意） |
| 商品卡片 | `im.sendGoodsCard(会话ID, productId)` | | 已实测：发给测试买家，消息 type=template_card，flightStatus 3 |

源码中另见（未调用）：`/backstage/workshop/confirm_refund`、`/backstage/agreeAftersaleDetail`、`/backstage/represent_user_biz/aftersale/apply_pre_check`（售后处理）、`/backstage/uponlineservice(_precheck)`（状态）、`/backstage/workstation/get_user_footprint`（浏览足迹）、`/backstage/intelligence_robot/*`（平台机器人）。物流与订单备注在订单子应用内，待标定。

2026-12-10 补充（来自智客产物交叉验证）：
- `intelligence_robot/close` 的请求体已确认：`{"reasons":[{"reason":"暂不需要"}],"close_type":1}`，与 `douyin.js` 实现一致；仍缺真实店返回。
- `uponlineservice` 的 status 取值仍未知：智客脚本用 `var status=@STATUS@`，值是宿主运行时注入的，日志只能看到「正在受理用户咨询」这类文案，不能反推数字。**不要猜 1/2/3。**
- 拼多多售后接口 `mms.pinduoduo.com/mercury/mms/afterSales/queryList` 需要 `anti-content` 头，智客注入脚本里没有生成逻辑，暂不接入。

- **系统通知**：消息 `type===1005`（如「您超时未回复，系统关闭会话」），`ext.sender_role` 为 3；平台自动欢迎语同为 sender_role 3 但 type 1000，仍视作客服消息。

## 8. 售后与工单接口（2026-12-10 实测，示例车衣旗舰店，只读；本节不含任何个人信息）

### 8.1 调用上下文

- `fxg.jinritemai.com` 的售后/物流接口**不对飞鸽开放 CORS**：从 `im.jinritemai.com` 直接 `fetch`（含/不含 credentials）均 `Failed to fetch`。飞鸽内部也没有店铺级售后列表（飞鸽模块里只有单买家维度的 `/get_after_sale_list`、`/represent_user_biz/aftersale/get`，属于风控名单 EcomGuard 路径，且所在子应用懒加载）。
- 可行做法：在飞鸽页内建**隐藏 iframe** 加载 `https://fxg.jinritemai.com/ffa/mshop/aftersale/list`。im 与 fxg 同站（jinritemai.com），同一分区共享登录态；iframe 内同源调用即可。fxg 页里的 secsdk 会给同源 fetch/XHR 自动加 `x-secsdk-csrf-token` 头；不会自动加 `a_bogus/msToken`，但接口照常 `code 0`（智客同样不带）。
- 产品实现：适配器 `__sp.fxgFrame()` 建框架；主进程用 `webFrameMain.executeJavaScript` 在该框架内注入同一份 `douyin.js`（fxg 模式）并调用 `aftersaleList / aftersaleDetail / logistics`。框架加载到登录页即判定「售后监控掉线」。
- 风控/登录判定：`code`、`st` 必须为 0；响应带 `check_spam_resp` 时必须 `decision=PASS`；`data.verify_type/verify_data` 视为要求验证；`code/st=10005` 或提示含「登录」视为掉线。任一不满足整轮不写入。

### 8.2 待审核售后列表

`POST /after_sale/pc/list?appid=1&__token=&_bid=ffa_aftersale&aid=4272&aftersale_platform_source=fxg&_lid=`

请求体（JSON）：`pageSize`、`page`（从 1 起）、`order_by:["status_deadline asc"]`、`conf_version:"v13"`、`search_receiver:""`、`after_sale_status`（`"after_sale_audit"` 待商家处理；`""` 全部）、`after_sale_type:""`、`reason:""`、`negotiate_status:""`、`order_flag:[]`、`order_logistics_state:[]`、`appid:1`、`__token:""`、`_bid:"ffa_aftersale"`、`aid:4272`、`aftersale_platform_source:"fxg"`、`_lid:""`。

- `order_by:["update_time desc"]` 返回 `5199999 参数错误`；`after_sale_id / order_id / shop_order_id` 等键会被忽略（不能按单号过滤）——单号查询改用 8.3 详情接口。
- 响应：`{code, st, msg, total, page, size, data:{items[], has_more}}`。`items[]` 主要字段：

| 路径 | 说明 |
|---|---|
| `after_sale_info.after_sale_id` | 售后单号（18 位数字串） |
| `after_sale_info.after_sale_type` | 1 = 已发货仅退款（实测，文案「已发货退款」）；开放平台枚举 0 退货退款、2 未发货仅退款、3 换货、6 价保、7 补寄、8 维修 |
| `after_sale_info.after_sale_status` | 6 = 待商家处理（实测）；12 = 同意退款/退款成功（实测，全部列表中） |
| `after_sale_info.status_deadline` | 处理截止，**秒**级时间戳；`deadline_text.item_list` 第二段文案为「后自动同意」——**到期平台自动同意** |
| `after_sale_info.refund_amount` / `order_info.related_order_info[0].pay_amount` | 申请金额 / 实付，单位**分** |
| `after_sale_info.after_sale_status_tag.text`、`after_sale_tags[].text` | 状态文案（「待商家处理」）、类型标签 |
| `after_sale_info.detail_link` | `https://fxg.jinritemai.com/ffa/maftersale/aftersale/detail-v3?aftersale_id=<售后单号>`（「去抖店后台处理」用） |
| `after_sale_info.user_id` | 实测为空串 |
| `order_info.shop_order_id`、`related_id`、`related_order_info[0].sku_order_id` | 单商品订单三者相同（19 位） |
| `order_info.related_order_info[0].product_name / product_id / product_image / quantity` | 商品 |
| `text_part.*` | `after_sale_type_text`、`after_sale_status_text`、`reason_text`（如「不想要了」）、`logistics_shipped_text`（如「1/1待取件」）、`return_logistics_shipped_text`、`intercept_logistics_tip_text`（如「需商家拦截快递」）、`arbitrate_status_text` |
| `buttons[]` | `{button,text,server_url}`；实测 `logistics_intercept` 拦截快递并退款、`refund_audit` 直接退款、`im_contact_user` 联系买家、`order_ship_logistics`、`handle`。**只读取，不调用** |
| `buttons[button=im_contact_user].server_url` | 飞鸽链接，`otherSideId` = 买家安全 ID（88 位 `AQ…`），与飞鸽会话 `buyerId` 同格式，用于关联会话 |
| **个人信息（适配器丢弃）** | `order_info.receiver_info{receiver,tel_sec,address_sec}`、`after_sale_info.post_receiver`、`storeTel`、`return_book_info.addr`、`encrypted_buyer_info{nickname,avatar}`、`seller_logs[]`（商家备注与操作人） |

### 8.3 售后详情（按单号查状态）

`GET /v1/aftersale/pc/detail?appid=1&_bid=ffa_aftersale&aid=4272&aftersale_platform_source=fxg&after_sale_id=<售后单号>`（官方详情页另带 `extra`、`msToken/a_bogus`，不带也 `code 0`）。

- `data.after_sale_info.after_sale_status`（数字，同 8.2）、`update_time`（秒）；`data.title_info.text`（如「买家申请已发货退款，待商家审核」）、`title_info.count_down.status_deadline`。
- 其余：`title_info / actions / order_info / refund_records / after_sale_logs / after_sale_negotiation(_v2) / contact_list …`；`after_sale_logistic.*` 含 `aftersale_address / deliver_name / deliver_mobile`（个人信息，不读）。

### 8.4 订单物流

`GET /api/order/getOrderLogistics?order_id=<shop_order_id>`

- `data.logistics[]`：`logistics_name`（如「京东物流」）、`logistics_code`（运单号，只留后 4 位）、`logistics_send_time`（秒）、`trace[]`（**新→旧**）：`time`（秒）、`time_fmt`、`state`、`state_desc`、`desc`；`deliver_name / deliver_mobile` 为快递员信息（丢弃）。另有 `logistics_list[].logistics_item[]` 同构。
- `trace.state` 实测：`RECEIVE_ORDER` 商品准备中、`60200` 打印拣货、`50100` 仓库已打印快递单、`13` 已发货、`1` 已揽件、`0` 运输中、`5` 派件中、`12` 待取件。
- `desc` 含驿站/网点地址、快递员姓名电话：适配器去掉括号内地点与含「电话/快递员/取件码/联系…」的分句并打码数字，最多 60 字。

### 8.5 飞鸽服务工单

| 接口 | 参数 | 实测 |
|---|---|---|
| `GET /backstage/task_order/cnt`（模块 195681，经 272545） | `shop_id`=`shopInfo.id`、`status:0` | `code 0`、`check_spam_resp.decision=PASS`、`data.total`（店铺待处理服务工单数，本店 0） |
| `GET /backstage/task_order/count` | `securityUserId`（按买家）、`queryForMixTaskOrder` | `code 0`，`data.count / countList[4]` |
| `GET /backstage/open/get_work_order_list`（模块 506237） | `security_user_id`、`plugin_id`、`open_app_id` | 仅当店铺装了 ISV 工单插件（`uiState.workstation.plugin.isvWorkOrderPlugin`）才可用；本店未装，缺参返回「参数错误」。字段：`work_order_id/title/work_order_type/work_order_status(_desc)/link_url/cost_time` |

服务工单**列表**在懒加载子应用 `/pc_seller_v2/main/task-order/pigeon` 内（未加载，未标定）；在 iframe 里再开一份飞鸽可能触发第二个 IM 连接，故未尝试。

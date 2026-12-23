# 工作台 UI 换成 v6 · 推进台账（loop 用）

设计稿：`design/v6/index.html`（①–⑥）、`design/v6/more.html`（⑦–⑮）、`design/v6/FEATURES.md`。
目标：真实工作台（`src/renderer`）的**框架和每一页**都和设计稿一致；老框架（图标窄列 + 功能列表 + 渠道列表 + 顶栏搜索）连 DOM 带 CSS 删掉，不在上面叠皮。
用户原话：「以前的 ui 框架都没改啊」「该删除删除」。

## 规则

- 每次唤醒连续推进 1–2 项；每项做完：本地工作台截图核对（`/tmp/start-local-dbg.cjs` 起本地账号 ui.design，CDP 9335，`scripts/cdp.cjs`），再跑相关 e2e。
- 保留功能脚本依赖的 id（见下）；删老 CSS 前确认对应页面已由 `v6.css` 覆盖，删后截图核对。
- 不提交 git，不碰生产店铺写操作，不开子代理。
- 全部完成后：截图汇报，停止 loop。

## 脚本依赖的 id（新 DOM 必须保留）

`rail-width`（收起店铺列）· `inbox-search` `search-shortcut`（搜索，挪进会话页）· `mode` · `shell-actions` · `auth-logout` · `hub-functions` `nav-fold`（channel-desk 用，可放隐藏占位）· `channel-disclosure` `rail-channel-count` `channel-filter-toggle` `add-shop` `channel-filter-line` `channel-filter` `channel-filter-clear` `shops` `archived-shops`（店铺列）· `account-card` · `sidebar-splitter` · 所有 `[data-view]`。
脚本里写死的选择器：`shell.js`（.icon-rail / .hub-context / rail-home / rail-search）、`channel-identity.js`（.hub-rail .tabs）、`billing-meter.js`（.hub-context .hub-account）、`settings-center.js`（.tabs [data-view=inbox]）——改框架时一起改。

## 任务

| # | 项 | 状态 |
|---|---|---|
| 1 | ✅ 新框架 DOM：顶栏只留品牌 + 窗口按钮；左侧 72px 导航列（值守 / 店铺 / 会话 / 售后 / 知识 / 数据 / 最近，底部设置 + 头像）；店铺列（定制店铺行 + 小易当班页脚）；适配 shell.js / channel-identity.js / billing-meter.js / settings-center.js | 完成 |
| 2 | 值守页：`duty.js` + app.js 新视图 `duty`（默认首页）：需要你（转人工 / 待核草稿 / 待确认发送，点开进会话）、今日接待、时段柱、店铺状态（掉线可重新登录）、待处理工单 | 完成 |
| 3 | ✅ 删老框架样式：index.html 去掉只服务老框架的样式表，组件样式并入 `v6.css`；删除无引用的 CSS 文件 | 完成：共删 8 个（shell / sidebar-splitter / skin / desktop-shell / workbench-finish / channel-browser / polish / brand-shell） |
| 4 | ✅ 店铺页（⑦）：店铺列 + 官方页 + 浏览器工具条收简；空态 | 完成 |
| 5 | ✅ 会话页（AI 客服）对齐：列表、对话、输入区、右侧资料 | 完成 |
| 6 | ✅ 售后（工单）、知识、数据（经营大屏）、最近访问 四页对齐 v6 | 完成 |
| 7 | ✅ 设置页（⑨）对齐：左侧分类 + 行式设置 | 完成 |
| 8 | ✅ 登录页 Windows 版细节（⑤），深色主题全页复核 | 完成 |
| 9 | ✅ e2e 更新并通过（settings-center 为旧有失败，单独标注）；`npm test` 通过 | 完成 |
| 10 | ✅ 收尾：全页截图汇报，停 loop | 完成 |

## 记录

- 12-11：已有 `src/renderer/v6.css`（皮肤层：令牌、按钮、输入、登录、店铺外圈、AI 牌子、会话统计）。用户反馈框架没换，开本台账。
- 12-11 11:50：完成 #1 #2。新导航列（值守/店铺/会话/售后/知识/数据/最近 + 设置/头像/退出）、店铺列（外圈状态、AI 牌子、小易当班页脚、可拖宽 200–420，默认 248）、值守首页（默认）。搜索只在会话页出现在标题栏，Ctrl/⌘K 从任意页跳到会话页。删 3 个老样式文件。e2e 跟新框架更新（入口改 .yk-nav、登录后先进店铺页、宽度 248），desktop 9/10，仅 settings-center 旧有失败（窗口可见性断言，与 UI 无关）。
- 12-11 12:05：完成 #4。店铺页工具条一行（店名/平台 + 前进后退刷新主页 + 页面来源胶囊 + 收起浏览器），窄窗口可收缩不溢出；启动/占位/加载/错误状态与来源弹窗规则并入 v6.css。再删 desktop-shell、workbench-finish、channel-browser。e2e：channel-desk / sidebar-splitter / workbench-bounds / live-channel / product-audit 全过。
- 12-11 12:20：完成 #5。会话页：标题改「会话」；渠道范围黑底胶囊；会话行白卡 + 左蓝条；气泡细线；输入区合成一行无边框工具（状态标签 / 查看依据 / 转人工 · 快捷话术 / 重新生成 / 建工单）+ 无框草稿 + 底栏发送。删 polish.css（备份 /tmp/polish.css.bak；其中 #editor / #module / 设置返回 的规则在 #6 #7 复核）。desktop e2e 9/10（settings-center 旧有失败）。演示实例：SHOP_PILOT_MOCK=1，CDP 9336。
- 12-11 12:35：完成 #6。页标题与导航一致（售后与工单 / 知识 / 数据 / 最近访问）；页头 20px；数据页指标与区块去卡片改分隔线。删 polish.css 后四页核对无损。e2e：product-audit、business-lifecycle 通过。
- 12-11 12:45：完成 #7。设置页：分类菜单常规字重、选中白底蓝条；「返回工作台」改文字链接（原 polish 规则重写）；设置区块去卡片改分隔线行；开关改 Win11 样式；主按钮纯色。settings-center e2e 仍只在第 49 行旧断言失败（与改前基线同位置）。
- 12-11 13:00：完成 #3 #8。删 brand-shell.css（备份 /tmp/brand-shell.css.bak），登录页必要规则重写进 v6.css；logo 居中、环境标签在 logo 下；历史账号下拉核对。深色主题复核值守 / 会话 / 数据 / 设置。e2e：login-accounts（测试样式列表改为 theme + v6 + login-accounts）、persistent-session、workbench-bounds 通过。
- 12-11 13:20：完成 #9。npm test 全过（test-cloud-billing 夹具改为 #hub-context）；QA unit 11/11；QA desktop 9/10（settings-center 第 49 行旧断言，HEAD 基线同样失败）。test-shell-layout 按新框架重写并通过（72px 导航 + 248 店铺列、收起/展开、⌘K 跳会话）。test-compact-workbench 在 HEAD 基线即失败、不在任何测试集，未改。顺带修：Windows 标题栏右侧 140px 安全区被覆盖；原生窗口底色改为 v6（#eef1f6 / #1f2024，登录 #ffffff / #26272b）。
- 12-11 13:30：完成 #10。真实界面截图在 design/v6/real/（overview.png 为总览）。loop 已停，测试实例已关。

## 第二轮打磨（12-11 晚，用户截图反馈：添加渠道弹窗、会话列表头、系统下拉菜单、没有套餐页）

- 原生组件清零：所有 `<select>` 改为自绘弹层（Chromium customizable select，`appearance:base-select`），外观切换、快捷话术、弹窗里的类型选择都不再弹系统菜单；9 处 `window.confirm` 换成自绘确认框 `ykUI.confirm`（`yk-ui.js`）。
- 弹窗统一：标题行 56px、关闭为 32px 图标钮、底栏右对齐；「添加店铺」去掉说明文字，抖音小时达用抖音标识。
- 会话列表头：范围按钮细线胶囊（切到单店时蓝色），未读 / 待核 / 待人工改为分段筛选。
- 空状态：线框图标换成小易插画，一屏只出现一个插画和一个主按钮；去掉解释性副标题（设置页副标题、知识 / 售后 / 最近访问的说明行）。
- 选中态统一：导航 = 浅蓝底，列表 = 浅灰底，不再画框和左侧竖条。
- 新增 设置 › 套餐与算力：当前版本、有效期、AI 算力余量、店铺 / 电脑 / 子账号 / 学习额度、已开通权限、服务项、五档版本对比；侧栏算力条点开直达。本机开发账号显示「本机开发 · 不计费」。
- 修正：`body[data-view]` 与测试选择器 `[data-view=…]` 冲突，改为 `body[data-page]`；浅色次要文字加深到 #6B717D（对比度 ≥ 4.5）。
- 测试：QA unit 11/11，desktop 10/10（settings-center 也通过了），npm test 通过，test-shell-layout 通过。不在测试集里的 e2e-business-pages / e2e-business-entry（等「新建售后待办」按钮）、e2e-channel-surface（等 #cb-manual）引用的元素在 HEAD 就不存在，未改。

## 第三、四轮（12-11 夜，用户反馈：导航底部大小不一、添加店铺还是卡片、没有动画、文字挤、去掉本机模式、技术细节外露、套餐页字太多）

- 导航底部只留「设置」，与上面导航项同尺寸；主题切换移到 设置 › 外观，退出登录移到设置导航底部。
- 添加店铺：改为一列，平台 4×2 宫格（选中蓝框 + 勾），下面是店铺名称，无说明文字。
- 动效：视图切换淡入、页面内容上浮进入、设置各段依次进入、弹窗进出场、菜单从锚点展开、悬停 / 按下反馈、主题切换渐变；值守页数据刷新不重播。官方页所在面板只淡入不位移。
- 文字：会话列表加宽到 256–300，范围胶囊与分段筛选不再裁切；按钮、标签一律不换行。
- 去掉本机模式：删除 start:local、本地联调 / 创建本地账号启动器、start-local-account.cjs，Windows 启动器只剩 工作台 / 离线演示 / 检查；新增 `npm run dev`（本地代码 + 生产账号与数据，调试端口 9335）。README / WINDOWS / ARCHITECTURE 同步。
- 不暴露技术细节：设置删掉「AI 与模型」「数据与隐私」「成员与权限」；AI 接待去掉云模型开关与「始终生效」；账号页去掉系统安全存储；关于页只显示版本 + 一句话状态（一切正常 / 有几项需要处理 + 白话处理办法）；界面文案去掉「本机 / 本地 / 回显 / 模型」等词，「渠道」统一为「店铺」。
- 套餐与算力重做：版本徽章（新生成 5 个）+ 到期天数环 + AI 算力大环 + 额度图标块（店铺 / 电脑 / 子账号 / 商品学习 / 详情页学习）+ 权益图标宫格（未开通置灰带锁）+ 五档版本列（徽章、价格、额度、识图 / 仅退款拦截 / 导出、专属服务）。档位与额度对齐官网与后端种子（参照智客套餐）。素材提示词在 design/v6/src/jobs-plan.json，原图 design/v6/raw/plan-icons.png。
- 测试：QA unit 11/11，desktop 10/10，npm test 通过。测试脚本跟着改：主题改用 yikeAppearance.setTheme，退出前先进设置，确认框、文案、Toast 断言更新，channel-desk 重试步骤去掉竞态。

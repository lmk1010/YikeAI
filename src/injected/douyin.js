/*
 * 易客 · 抖店（飞鸽 IM）页面适配器
 *
 * 与 pdd.js 同一套接口（window.__sp）：collect / open / messages / send / presence / status / diagnose。
 * 不点页面：读写飞鸽自身的状态库与 IM SDK。标定见 docs/DOUYIN-CALIBRATION.md。
 *  - 模块按「导出形状」定位，ID 只作首选；只读已执行模块缓存（req.c），从不调用 req(id) 执行新模块。
 *  - 自动发送前回读：最后一条仍是买家消息才发，被其他客服/工具抢先则跳过。
 *  - 送达以消息 flightStatus 判定：3 已发出，4 对方已收到；-1/-2 失败。
 * 本文件是一个表达式脚本，executeJavaScript 的返回值为 'ok:<版本>'。
 * 双模式：在飞鸽页（im.jinritemai.com）装 __sp；在飞鸽页内隐藏的抖店后台框架（fxg.jinritemai.com，同站同分区）
 * 里装售后只读查询（aftersaleList / aftersaleDetail / logistics），返回 'fxg:<版本>'。fxg 不对飞鸽开放 CORS，
 * 故售后接口只能在 fxg 同源上下文调用；主进程用 webFrameMain 在该框架内执行（见 src/main/aftersale-monitor.js）。
 */
(function () {
  'use strict';
  var VERSION = 'dy-9';
  if (location.hostname === 'fxg.jinritemai.com') return fxgMode();
  if (window.__sp && window.__sp.platform === 'douyin' && window.__sp.version === VERSION) return 'already:' + VERSION;

  var CHUNK_PREFIX = '@ecom-vmok/pigeon-im-pc';
  var PREFER = { im: '435149', store: '653005', http: '272545' };
  var FLIGHT = { SENT: 3, RECEIVED: 4, FAILED: -1, REJECTED: -2 };
  var hooked = null;

  // ---------- 内部模块 ----------
  function capture() {
    var key = Object.keys(window).find(function (k) { return k.indexOf(CHUNK_PREFIX) === 0; });
    if (!key || !Array.isArray(window[key])) return null;
    var req = null;
    try { window[key].push([['yike_dy_' + Date.now()], {}, function (r) { req = r; }]); } catch (e) { return null; }
    return req && req.c ? req : null;
  }
  function exportsOf(req, id) { var m = req.c[id]; return m && m.exports; }
  function isIm(e) { return !!(e && e.im && typeof e.im.sendText === 'function' && typeof e.im.chatWithUid === 'function'); }
  function isHttp(e) { return !!(e && typeof e.get === 'function' && typeof e.post === 'function' && e.instance); }
  function isStore(e) { var i = e && e.yh && e.yh.instance; return !!(i && i.buyerMap && i.conversationsInfo); }
  function locate(req, test, prefer) {
    var e = exportsOf(req, prefer);
    if (test(e)) return e;
    var ids = Object.keys(req.c);
    for (var n = 0; n < ids.length; n++) { var x; try { x = req.c[ids[n]].exports; } catch (err) { continue; } try { if (test(x)) return x; } catch (err) {} }
    return null;
  }
  function hook() {
    if (hooked && isIm(hooked.imMod) && isStore(hooked.storeMod)) return hooked;
    var req = capture();
    if (!req) return null;
    var imMod = locate(req, isIm, PREFER.im), storeMod = locate(req, isStore, PREFER.store);
    if (!imMod || !storeMod) return null;
    hooked = { req: req, imMod: imMod, storeMod: storeMod, httpMod: locate(req, isHttp, PREFER.http) };
    return hooked;
  }
  function ready() { var h = hook(); if (!h) throw new Error('飞鸽尚未就绪'); return h; }
  function st() { return ready().storeMod.yh.instance; }
  function im() { return ready().imMod.im; }

  // ---------- 消息与会话 ----------
  function extOf(m) { var e = m && m.ext; if (typeof e === 'string') { try { return JSON.parse(e); } catch (err) { return {}; } } return e || {}; }
  // buyer / seller / system。系统分配通知的 biz_role 也是 Buyer，必须先看 type。
  function roleOf(m) {
    var e = extOf(m), type = String(e.type || ''), biz = String(e['s:sender_biz_role'] || '');
    if (Number(m.type) === 1005) return 'system'; // 系统通知（如「您超时未回复，系统关闭会话」）
    if (type && type !== 'text' && type !== 'image' && type !== 'video' && type !== 'file_image' && type !== 'template_card') return 'system';
    if (biz === 'Buyer') return 'buyer';
    if (biz === 'CurrentServer' || biz === 'Server' || biz === 'Shop' || biz === 'Robot') return 'seller';
    var role = String(e.sender_role || e.im_sender_role || '');
    if (role === '1') return 'buyer';
    return role ? 'seller' : 'system';
  }
  function textOf(m) {
    var e = extOf(m), type = String(e.type || '');
    if (type === 'template_card') return '[卡片]';
    if (type === 'image' || type === 'file_image') return '[图片]';
    if (type === 'video') return '[视频]';
    return String(m.content == null ? '' : m.content);
  }
  function consultingOf(m) { var e = extOf(m), list = e && e.consulting_product; if (!Array.isArray(list) || !list[0]) return null; var p = list[0]; var id = String(p.product_id || '').slice(0, 40), name = String(p.product_name || '').slice(0, 100); if (!id && !name) return null; return { id: id, name: name, promotion: String(p.promotion || '').slice(0, 100) }; }
  function imageUrlOf(m) { var e = extOf(m), t = String(e.type || ''); if (t !== 'file_image' && t !== 'image') return ''; var u = String(e.imageUrl || e.image_url || ''); return /^https:\/\//.test(u) ? u : ''; }
  function seq(m) { var v = Number(m.indexInConversationV2); return isFinite(v) ? v : Number(m.createTime) || 0; }
  function rawMessages(cid) {
    var box = st().conversationsInfo.messagesByConversationId.get(cid);
    var map = box && box.map;
    var list = map && typeof map.values === 'function' ? Array.from(map.values()) : (Array.isArray(box) ? box.slice() : []);
    return list.sort(function (a, b) { return seq(a) - seq(b); });
  }
  function meaningful(cid) { return rawMessages(cid).filter(function (m) { return roleOf(m) !== 'system'; }); }
  function lastMeaningful(cid) { var l = meaningful(cid); return l[l.length - 1] || null; }
  function conv(cid) { return st().conversationsInfo.conversationMap.get(cid) || null; }
  function buyerName(c) {
    var s = st(), id = c && c.buyerId, t = null;
    try { t = s.talkerMap.buyerValue.get(id); } catch (err) {}
    if (!t) { try { t = s.buyerMap.value.get(id); } catch (err) {} }
    return (t && (t.name || t.screenName)) || '';
  }

  // 接待归属：飞鸽把每个买家分给店里某一个在线客服号。分给别的号时，本号的会话对象带 chattingWithOther，
  // 原因文案即页面底部的「【车丫丫...】正在服务该用户，可刷新查看聊天内容」。此时本号不能也不应回复。
  function ownerOf(c) {
    if (c && c.chattingWithOther) {
      var note = String(c.chattingWithOtherReason || '').replace(/[，,]?\s*可刷新查看聊天内容\s*$/, '').slice(0, 80);
      return { owner: 'other', ownerNote: note || '其他客服正在服务该用户' };
    }
    return { owner: 'self', ownerNote: '' };
  }

  var currentChat = null, RECENT_MS = 3 * 24 * 3600 * 1000;

  function collect() {
    try {
      var s = st(), out = [];
      s.conversationsInfo.conversationMap.forEach(function (c, cid) {
        if (!c) return;
        var who = ownerOf(c);
        var last = lastMeaningful(cid), lastAt = last ? Number(last.createTime) || 0 : Number(c.versionTime) || 0;
        // 已结束的会话（飞鸽「最近联系」）也列出来，标「已结束」，只看最近 3 天；被其他客服接走的标「他人接待中」。
        if (c.closed && who.owner !== 'other' && (!lastAt || Date.now() - lastAt > RECENT_MS)) return;
        var closed = !!c.closed && who.owner !== 'other';
        var waiting = who.owner === 'self' && !closed && !!(last && roleOf(last) === 'buyer');
        out.push({
          owner: who.owner,
          ownerNote: who.ownerNote,
          closed: closed,
          lastAt: lastAt,
          id: cid,
          title: buyerName(c) || '抖音买家',
          last: last ? textOf(last).slice(0, 200) : '',
          // 主进程以 unread>0 识别待回复：飞鸽未读数之外，最后一条是买家也算待回复。
          unread: Math.max(Number(c.unreadCount) || 0, waiting ? 1 : 0),
          lastBuyerId: waiting ? String(last.serverId || last.id) : '',
          countdown: Number(c.countdownTime) || 0
        });
      });
      // 进行中在前（按倒计时），已结束 / 他人接待的按最后一条消息时间倒序；最多 80 条。
      out.sort(function (a, b) { var ga = a.closed || a.owner === 'other' ? 1 : 0, gb = b.closed || b.owner === 'other' ? 1 : 0; if (ga !== gb) return ga - gb; if (!ga) return (a.countdown || Infinity) - (b.countdown || Infinity); return (b.lastAt || 0) - (a.lastAt || 0); });
      return { ok: true, platform: 'douyin', version: VERSION, at: Date.now(), conversations: out.slice(0, 80) };
    } catch (err) { return { ok: false, error: String(err && err.message || err) }; }
  }

  function open(chatId) {
    try {
      var c = conv(chatId);
      if (!c) return { ok: false, error: '会话缺失' };
      // 已结束、他人接待中的会话都允许打开查看聊天记录（只读），发送由 send() 拒绝。
      currentChat = chatId;
      return { ok: true, chatId: chatId };
    } catch (err) { return { ok: false, error: String(err && err.message || err) }; }
  }

  function msgOf(m) {
    var o = { role: roleOf(m), text: textOf(m), id: String(m.serverId || m.id) }, u = imageUrlOf(m);
    if (u) o.image = u;
    var cp = consultingOf(m);
    if (cp) o.consulting = cp;
    return o;
  }
  // 只读某个会话（不切换当前会话）：自动接待并行起草时按会话分别读取。
  function thread(chatId) {
    try {
      var cur = conv(chatId);
      if (!cur) return { ok: false, error: '会话缺失' };
      var who = ownerOf(cur), list = meaningful(chatId), last = list[list.length - 1] || null;
      return { ok: true, chatId: chatId, owner: who.owner, ownerNote: who.ownerNote, closed: !!cur.closed && who.owner !== 'other',
        lastBuyerId: last && roleOf(last) === 'buyer' ? String(last.serverId || last.id) : '',
        messages: list.map(msgOf).filter(function (m) { return m.text; }) };
    } catch (err) { return { ok: false, error: String(err && err.message || err) }; }
  }
  // 待回复队列（只读飞鸽状态库）：只含本号接待、未结束、最后一条为买家的会话，按倒计时升序。
  // 主进程用于快速接待和抖店并行起草；mid 为末条买家消息 ID，发送前回读核对。
  function receptionQueue() {
    try {
      var s = st(), rows = [];
      s.conversationsInfo.conversationMap.forEach(function (c, cid) {
        if (!c) return;
        if (ownerOf(c).owner === 'other' || c.closed) return;
        var last = lastMeaningful(cid);
        if (!last || roleOf(last) !== 'buyer') return;
        var mid = String(last.serverId || last.id || '');
        if (!mid) return;
        rows.push({ uid: cid, mid: mid, countdown: Number(c.countdownTime) || 0, at: Number(last.createTime) || 0, unread: Number(c.unreadCount) || 0 });
      });
      rows.sort(function (a, b) { return (a.countdown || Infinity) - (b.countdown || Infinity) || a.at - b.at; });
      return { ok: true, rows: rows.slice(0, 50) };
    } catch (err) { return { ok: false, error: String(err && err.message || err) }; }
  }
  function messages() {
    try {
      if (!currentChat) return { ok: false, error: '当前会话未确认' };
      var r = thread(currentChat);
      if (!r.ok) return { ok: false, error: '当前会话不存在' };
      return r;
    } catch (err) { return { ok: false, error: String(err && err.message || err) }; }
  }

  // ---------- 避让人工（与 pdd.js 相同：只计 isTrusted 的真实操作）----------
  var lastHumanAt = 0, HUMAN_IDLE_MS = 4000;
  ['mousemove', 'mousedown', 'keydown', 'wheel', 'touchstart'].forEach(function (type) {
    try { document.addEventListener(type, function (e) { if (e && e.isTrusted) lastHumanAt = Date.now(); }, { capture: true, passive: true }); } catch (err) {}
  });
  function presence() { var idle = lastHumanAt ? Date.now() - lastHumanAt : Infinity; return { lastHumanAt: lastHumanAt, idleMs: idle, humanActive: idle < HUMAN_IDLE_MS }; }

  // ---------- 发送 ----------
  // payload: { chatId, text, respectHuman, onlyIfBuyerLast, expectLastBuyerId }
  function send(payload) {
    var chatId = payload && payload.chatId, value = String(payload && payload.text || '').trim();
    if (!value) return { ok: false, error: 'empty text' };
    try {
      var c = conv(chatId);
      if (!c) return { ok: false, error: '会话缺失，没有发送' };
      if (c.chattingWithOther) return { ok: false, skipped: true, owner: 'other', error: '他人接待中（' + ownerOf(c).ownerNote + '），没有发送' };
      if (c.closed) return { ok: false, error: '会话已结束，没有发送' };
      if (payload.respectHuman !== false && presence().humanActive) return { ok: false, skipped: true, error: '检测到人工正在操作，本轮已避让' };
      if (payload.onlyIfBuyerLast) {
        var last = lastMeaningful(chatId);
        if (!last || roleOf(last) !== 'buyer') return { ok: false, skipped: true, error: '已有客服或其他工具回复，本轮跳过' };
        if (payload.expectLastBuyerId && String(last.serverId || last.id) !== String(payload.expectLastBuyerId)) return { ok: false, skipped: true, error: '买家又发了新消息，本轮跳过' };
      }
      return Promise.resolve(im().sendText(chatId, value)).then(function (sent) {
        var started = Date.now();
        return new Promise(function (resolve) {
          (function poll() {
            var mine = rawMessages(chatId).filter(function (m) { return (sent && sent.serverId && String(m.serverId) === String(sent.serverId)) || (roleOf(m) === 'seller' && String(m.content) === value && Number(m.createTime) >= started - 60000); });
            var m = mine[mine.length - 1] || sent || {}, f = Number(m.flightStatus);
            if (f === FLIGHT.SENT || f === FLIGHT.RECEIVED) return resolve({ ok: true, confirmed: true, delivered: f === FLIGHT.RECEIVED, serverId: String(m.serverId || ''), elapsed: Date.now() - started });
            if (f === FLIGHT.FAILED || f === FLIGHT.REJECTED) return resolve({ ok: false, confirmed: false, error: f === FLIGHT.REJECTED ? '平台拒绝发送' : '发送失败' });
            if (Date.now() - started > 6000) return resolve({ ok: false, confirmed: false, error: '已提交，6 秒内未收到发送回执，请在飞鸽核对' });
            setTimeout(poll, 150);
          })();
        });
      }, function (err) { return { ok: false, confirmed: false, error: '发送调用失败：' + String(err && err.message || err) }; });
    } catch (err) { return { ok: false, error: String(err && err.message || err) }; }
  }

  // ---------- 业务查询（飞鸽自身请求封装，自动带业务参数与签名；只读）----------
  function http() { var h = ready().httpMod; if (!h) throw new Error('飞鸽请求模块未就绪'); return h; }
  function okData(res) {
    if (!res || String(res.st) !== '0' && String(res.code) !== '0') throw new Error((res && (res.msg || res.message)) || '平台接口返回异常');
    if (res.check_spam_resp && res.check_spam_resp.decision && res.check_spam_resp.decision !== 'PASS') throw new Error('平台风控拦截，请稍后再试');
    return res.data;
  }
  function wrap(p) { return Promise.resolve(p).then(function (d) { return { ok: true, data: d }; }, function (err) { return { ok: false, error: String(err && err.message || err) }; }); }
  // 店铺快捷短语（智客「学习话术」）
  function phrases() {
    return wrap(http().get('/backstage/quickreply/replylist', {}).then(okData).then(function (list) {
      return (list || []).filter(function (x) { return x && x.content && x.group_status !== 1; }).slice(0, 500).map(function (x) {
        return { code: String(x.code || ''), content: String(x.content).slice(0, 1000), group: String(x.group_name || ''), keyword: String(x.keyword || '') };
      });
    }));
  }
  // 价格单位是分。
  function yuan(min, max) { var f = function (n) { n = Number(n); return isFinite(n) && n > 0 ? String(Math.round(n) / 100) : ''; }; var a = f(min), b = f(max); return a && b && a !== b ? a + '-' + b + ' 元' : (a || b) ? (a || b) + ' 元' : ''; }
  // 店铺商品（智客「商品学习」）。search 为空时返回在售列表。
  function products(search) {
    return wrap(http().post('/backstage/workstation/get_product_list', { PIGEON_BIZ_TYPE: 2, hot_style: 0, is_channel: 0, business_type: 4, biz_type: 4, search_words: String(search || '').slice(0, 50), page: 0, size: 20 }).then(okData).then(function (list) {
      return (list || []).slice(0, 50).map(function (x) {
        return { id: String(x.product_id), name: String(x.product_name || ''), price: yuan(x.sku_min_price, x.sku_max_price),
          stock: Number(x.stock_num) || 0, sold: String(x.sell_num_str || x.sell_num || ''), onSale: x.status === 0 || x.status === 1, campaign: !!(x.campaign_info && x.campaign_info.campaign_id), url: String(x.frontend_url || '') };
      });
    }));
  }
  function productDetail(productId) {
    return wrap(http().get('/backstage/workstation/get_product_properties', { product_id: String(productId) }).then(okData));
  }
  // 买家订单。只返回客服需要的字段，去掉收件人、电话、地址。
  var PII = /address|addr|phone|mobile|tel|receiver|post_name|encrypt|id_card|idcard/i;
  function scrub(v, d) {
    if (v == null || typeof v !== 'object') return v;
    if (d > 4) return undefined;
    if (Array.isArray(v)) return v.slice(0, 10).map(function (x) { return scrub(x, d + 1); });
    var o = {}; Object.keys(v).forEach(function (k) { if (!PII.test(k)) { var x = scrub(v[k], d + 1); if (x !== undefined && x !== '') o[k] = x; } }); return o;
  }
  function orders(chatId, tab) {
    var c = conv(chatId); if (!c) return Promise.resolve({ ok: false, error: '会话缺失' });
    return wrap(http().post('/backstage/cmpoent/order/query', { security_user_id: c.buyerId, page_no: 0, page_size: 5, tab_type: Number(tab) || 0, search_words: '', is_init_tab: 0, biz_type: 2, version: '1.0', open_params: {}, workstation_opt_version: 'v2', service_entity_id: '', workstation_opt_gray: true }).then(function (res) {
      if (!res || String(res.code) !== '0') throw new Error((res && res.msg) || '订单查询失败');
      if (res.check_spam_resp && res.check_spam_resp.decision !== 'PASS') throw new Error('平台风控拦截，请稍后再试');
      return { total: Number(res.total) || 0, orders: scrub(res.data || [], 0) };
    }));
  }
  // 可转接客服（智客「多账号轮转」的候选）
  function staff() {
    return wrap(http().get('/backstage/getCanAssignStaffList', {}).then(okData).then(function (list) {
      var me = ''; try { me = String(st().selfInfo.id || ''); } catch (e) {}
      return (list || []).map(function (x) { return { id: String(x.staffId), name: String(x.staffName || ''), status: Number(x.status), current: Number(x.currServiceNum) || 0, max: Number(x.maxServiceNum) || 0, dispatch: !!x.disPatch, self: !!me && String(x.staffId) === me }; });
    }));
  }
  // 转接：须显式 confirm。目标客服须在线（由主进程从 staff() 选择）。
  function transfer(payload) {
    var chatId = payload && payload.chatId, to = payload && payload.staffId;
    if (!payload || payload.confirm !== true) return Promise.resolve({ ok: false, error: '转接需要确认' });
    var c = conv(chatId); if (!c || c.closed) return Promise.resolve({ ok: false, error: '会话缺失或已结束' }); if (c.chattingWithOther) return Promise.resolve({ ok: false, owner: 'other', error: '他人接待中，本号不能操作' });
    if (!to) return Promise.resolve({ ok: false, error: '没有指定接收客服' });
    return wrap(Promise.resolve(im().sendTransferService(chatId, String(to))).then(function () {
      return new Promise(function (resolve) { setTimeout(function () { var after = conv(chatId); resolve({ transferred: !after || !!after.closed }); }, 1500); });
    }));
  }
  // 商品卡片（智客 sendGoodsCard）
  function sendGoodsCard(payload) {
    var c = conv(payload && payload.chatId); if (!c || c.closed) return Promise.resolve({ ok: false, error: '会话缺失或已结束' }); if (c.chattingWithOther) return Promise.resolve({ ok: false, owner: 'other', error: '他人接待中，本号不能操作' });
    if (!payload.productId) return Promise.resolve({ ok: false, error: '缺少商品' });
    return wrap(im().sendGoodsCard(payload.chatId, String(payload.productId)));
  }

  // ---------- 售后监控（飞鸽侧，只读）----------
  // 抖店后台框架：隐藏 iframe，同站同分区，带同一登录态。只用于在 fxg 同源上下文里执行查询，不展示、不点击。
  var IS_XSD = location.hostname === 'jsls.jinritemai.com';
  var FXG_FRAME = (IS_XSD ? 'https://jsls.jinritemai.com' : 'https://fxg.jinritemai.com') + '/ffa/mshop/aftersale/list', FRAME_ID = 'yike-fxg-frame', fxgState = { loaded: false, at: 0 };
  function fxgFrame(opts) {
    try {
      var f = document.getElementById(FRAME_ID);
      if (f && opts && opts.reload) { f.parentNode.removeChild(f); f = null; }
      if (!f) {
        f = document.createElement('iframe');
        f.id = FRAME_ID; f.tabIndex = -1; f.setAttribute('aria-hidden', 'true');
        f.style.cssText = 'position:fixed;left:-10000px;top:0;width:1280px;height:800px;border:0;opacity:0;pointer-events:none;visibility:hidden';
        fxgState = { loaded: false, at: Date.now() };
        f.addEventListener('load', function () { fxgState.loaded = true; fxgState.at = Date.now(); });
        f.src = FXG_FRAME;
        (document.body || document.documentElement).appendChild(f);
        return { ok: true, created: true, loaded: false };
      }
      return { ok: true, created: false, loaded: fxgState.loaded, since: fxgState.at };
    } catch (err) { return { ok: false, error: String(err && err.message || err) }; }
  }
  // 售后单里的买家安全 ID 与飞鸽会话 buyerId 同格式（标定：88 位 AQ… 串）。只匹配已有会话，不新建会话。
  function findConversations(buyerIds) {
    try {
      var want = {}, out = {};
      (Array.isArray(buyerIds) ? buyerIds : []).slice(0, 200).forEach(function (b) { if (typeof b === 'string' && b) want[b] = 1; });
      st().conversationsInfo.conversationMap.forEach(function (c, cid) { if (c && want[c.buyerId] && (!out[c.buyerId] || !c.closed)) out[c.buyerId] = cid; });
      return { ok: true, data: out };
    } catch (err) { return { ok: false, error: String(err && err.message || err) }; }
  }
  // 售后单 → 买家会话兜底：售后单里的 AQB 在飞鸽没有现成会话时，用订单号反查买家安全 ID。
    // 协议 1:1 取自智客 061-window..js（GET /backstage/queryOriginUid，取 data.security_user_id）。
    function findBuyerByOrder(payload) {
      var aqb = String(payload && payload.aqb || ''), orderId = String(payload && payload.orderId || '');
      if (!/^[A-Za-z0-9_\-]{20,200}$/.test(aqb)) return Promise.resolve({ ok: false, error: 'AQB 无效' });
      if (!/^\d{6,30}$/.test(orderId)) return Promise.resolve({ ok: false, error: '订单号无效' });
      return wrap(http().get('/backstage/queryOriginUid', { user_id: aqb, from_order: orderId, biz_type: 4, PIGEON_BIZ_TYPE: 2, _pms: 1, device_platform: 'web', FUSION: 'true' }).then(function (res) {
        var d = res && res.data, uid = d && String(d.security_user_id || '');
        if (!uid) throw new Error((res && (res.msg || res.message)) || '该订单查不到买家会话');
        var ext = d.ext || {};
        return { securityUid: uid, serviceEntityId: ext.service_entity_id || ext.serviceEntityId || null };
      }));
    }
    // 平台服务工单：店铺待处理数（/backstage/task_order/cnt，标定可用）。按买家的 ISV 工单列表仅在店铺装了工单插件时可用。
  function workOrders(payload) {
    var s, shopId;
    try { s = st(); shopId = s.shopInfo && s.shopInfo.id; } catch (err) { return Promise.resolve({ ok: false, error: String(err && err.message || err) }); }
    if (!shopId) return Promise.resolve({ ok: false, error: '店铺信息未就绪' });
    var plugin = null; try { plugin = s.uiState.workstation.plugin.isvWorkOrderPlugin; } catch (err) {}
    var buyerId = payload && payload.buyerId;
    return wrap(http().get('/backstage/task_order/cnt', { shop_id: String(shopId), status: 0 }).then(function (res) {
      if (!res || String(res.code) !== '0') throw new Error((res && res.msg) || '工单查询失败');
      if (!res.check_spam_resp || res.check_spam_resp.decision !== 'PASS') throw new Error('平台风控未通过，本轮不读取');
      var out = { pending: Number(res.data && res.data.total) || 0, list: null, listSupported: !!(plugin && plugin.pluginIdStr && plugin.appId) };
      if (!out.listSupported || !buyerId) return out;
      return http().get('/backstage/open/get_work_order_list', { security_user_id: String(buyerId), plugin_id: plugin.pluginIdStr, open_app_id: plugin.appId }).then(function (r) {
        var d = r && String(r.code) === '0' && r.data;
        out.list = d && d.show && Array.isArray(d.data) ? d.data.slice(0, 20).map(function (x) {
          return { id: String(x.work_order_id || ''), title: String(x.title || '').slice(0, 100), type: String(x.work_order_type || ''), status: Number(x.work_order_status), statusText: String(x.work_order_status_desc || ''), cost: String(x.cost_time || '') };
        }) : [];
        return out;
      }, function () { return out; });
    }));
  }

  // 发视频（智客「抖店_上传视频」同构）：走飞鸽自己的视频入口，上传后点确认发送，等回执。
    // 视频走 dataUrl 传进页面，限制 20MB；找不到入口或确认按钮就安全失败，不盲点。
    function sendVideo(payload) {
      var chatId = payload && payload.chatId, dataUrl = String(payload && payload.dataUrl || '');
      var timeout = Math.max(300, Math.min(20000, Number(payload && payload.timeoutMs) || 15000));
      var m = /^data:video\/(mp4|quicktime);base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl);
      if (!m) return Promise.resolve({ ok: false, error: '视频格式不支持（mp4/mov）' });
      if (m[2].length > 28 * 1024 * 1024) return Promise.resolve({ ok: false, error: '视频超过 20MB，请压缩后再发' });
      var c = conv(chatId); if (!c || c.closed) return Promise.resolve({ ok: false, error: '会话缺失或已结束' }); if (c.chattingWithOther) return Promise.resolve({ ok: false, owner: 'other', error: '他人接待中，本号不能操作' });
      if (payload.respectHuman !== false && presence().humanActive) return Promise.resolve({ ok: false, skipped: true, error: '检测到人工正在操作，本轮已避让' });
      return focusConversation(chatId).then(function (okFocus) {
        if (!okFocus) return { ok: false, error: '无法切换到目标会话，没有发送' };
        var input = Array.prototype.find.call(document.querySelectorAll('input[type=file]'), function (i) { return /video|mp4|mov/i.test(String(i.accept || '')); });
        if (!input) return { ok: false, error: '没有找到视频发送入口' };
        var type = m[1] === 'quicktime' ? 'mov' : m[1];
        var bin = atob(m[2]), u = new Uint8Array(bin.length); for (var k = 0; k < bin.length; k++) u[k] = bin.charCodeAt(k);
        var dt = new DataTransfer();
        dt.items.add(new File([u], 'video.' + type, { type: 'video/' + (type === 'mov' ? 'quicktime' : type) }));
        var before = rawMessages(chatId).length, started = Date.now();
        input.files = dt.files; input.dispatchEvent(new Event('change', { bubbles: true }));
        return new Promise(function (resolve) {
          (function waitPopup() {
            var btn = document.querySelector('[data-qa-id*="send-video"]') || document.querySelector('[data-qa-id="qa-send-video-popup-submit"]');
            if (!btn) {
              var all = document.querySelectorAll('button');
              for (var i = 0; i < all.length; i++) {
                var t = String(all[i].innerText || all[i].textContent || '').replace(/\s+/g, '');
                if ((t === '发送' || t === '确认发送') && popupVisible(all[i])) { btn = all[i]; break; }
              }
            }
            if (btn) {
              if (uiCurrent() !== c.buyerId) return resolve({ ok: false, error: '会话已切换，没有发送' });
              btn.click(); return waitSent();
            }
            if (Date.now() - started > 5000) return resolve({ ok: false, error: '视频预览未出现，没有发送' });
            setTimeout(waitPopup, 150);
          })();
          function waitSent() {
            var list = rawMessages(chatId).slice(before).filter(function (x) { return roleOf(x) === 'seller'; });
            var last = list[list.length - 1], f = last ? Number(last.flightStatus) : NaN;
            if (f === FLIGHT.SENT || f === FLIGHT.RECEIVED) return resolve({ ok: true, confirmed: true, delivered: f === FLIGHT.RECEIVED });
            if (f === FLIGHT.FAILED || f === FLIGHT.REJECTED) return resolve({ ok: false, confirmed: false, error: '视频发送失败' });
            if (Date.now() - started > timeout) return resolve({ ok: false, confirmed: false, error: '视频已提交，未收到回执，请在飞鸽核对' });
            setTimeout(waitSent, 300);
          }
        });
      });
    }

    // ---------- 弹窗清障（智客「抖店_弹窗障碍检测」）----------
    // 只关「引导/公告」类提示，降低挡住会话列表的概率。
    // 硬规则：弹窗文案里出现资金、售后、地址、授权等字样，整块跳过——宁可不关，也不误点。
    function popupVisible(el) { try { var r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0; } catch (err) { return false; } }
    function clearPopups(payload) {
      if (!payload || payload.confirm !== true) return { ok: false, error: '清理弹窗需要确认' };
      var SAFE = /^(我知道了|知道了|不再提示|跳过|下次再说|关闭)$/;
      var DANGER = /退款|售后|退货|换货|地址|收件|支付|打款|授权|同意|拒绝|修改|拦截|取消订单|价保|补发/;
      var closed = [];
      try {
        var nodes = document.querySelectorAll('[role="dialog"],[class*="modal"],[class*="dialog"],[class*="popup"],[class*="guide"],[class*="notice"]');
        for (var i = 0; i < nodes.length && closed.length < 3; i++) {
          var node = nodes[i];
          if (!popupVisible(node)) continue;
          var text = String(node.innerText || node.textContent || '').slice(0, 800);
          if (!text || DANGER.test(text)) continue;
          var btns = node.querySelectorAll('button,a,[role="button"]');
          for (var k = 0; k < btns.length; k++) {
            var label = String(btns[k].innerText || btns[k].textContent || '').replace(/\s+/g, '').trim();
            if (!SAFE.test(label) || !popupVisible(btns[k])) continue;
            btns[k].click(); closed.push(label); break;
          }
        }
        return { ok: true, closed: closed };
      } catch (err) { return { ok: false, error: String(err && err.message || err) }; }
    }

    // ---------- 写动作（P1，全部要求 confirm；改后回读，回读不到就如实返回未验证）----------
  // 订单备注：订单号由主进程用当前会话的订单列表校验过，这里再校验一次格式，不接受任意字符串。
  // 标定见 docs/DOUYIN-IMPL-SPEC.md §1.3；真实店尚未调用（写操作需店主同意）。
  // 备注的界面路径：智客的做法是「UI 备注成功」优先，失败才改用接口。
    // 这里只做保守尝试：找不到入口/输入框/保存按钮立刻返回失败，由调用方降级，绝不盲点。
    function remarkUi(payload) {
      if (!payload || payload.confirm !== true) return Promise.resolve({ ok: false, error: '备注需要确认' });
      var text = String(payload.text || '').trim();
      if (!text) return Promise.resolve({ ok: false, error: '备注不能为空' });
      var visible = function (el) { try { var r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0; } catch (e) { return false; } };
      var label = function (el) { return String(el.innerText || el.textContent || el.getAttribute('aria-label') || '').replace(/\s+/g, '').trim(); };
      var findBtn = function (re) {
        var all = document.querySelectorAll('button,a,[role="button"]'), i;
        for (i = 0; i < all.length; i++) if (visible(all[i]) && re.test(label(all[i]))) return all[i];
        return null;
      };
      var setValue = function (el, v) {
        var proto = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
        try { Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, v); } catch (e) { el.value = v; }
        el.dispatchEvent(new Event('input', { bubbles: true }));
        el.dispatchEvent(new Event('change', { bubbles: true }));
      };
      var findBox = function () {
        return Array.prototype.find.call(document.querySelectorAll('textarea,input[type=text]'), function (el) {
          return visible(el) && /备注/.test(String(el.placeholder || ''));
        }) || null;
      };
      return new Promise(function (resolve) {
        var started = Date.now(), box = null;
        var btn = findBtn(/^(修改备注|添加备注|备注)$/);
        if (!btn) return resolve({ ok: false, error: '没有找到备注入口' });
        btn.click();
        (function waitBox() {
          box = findBox();
          if (box) { setValue(box, text); return save(); }
          if (Date.now() - started > 4000) return resolve({ ok: false, error: '备注输入框未出现' });
          setTimeout(waitBox, 150);
        })();
        function save() {
          var submit = findBtn(/^(保存|确定|提交|确认修改|保存备注)$/);
          if (!submit) return resolve({ ok: false, error: '没有找到保存按钮' });
          submit.click();
          (function waitDone() {
            var still = findBox();
            if (!still || String(still.value || '') !== text) return resolve({ ok: true, verified: true });
            if (Date.now() - started > 8000) return resolve({ ok: true, verified: false });
            setTimeout(waitDone, 200);
          })();
        }
      });
    }

    function remark(payload) {
    if (!payload || payload.confirm !== true) return Promise.resolve({ ok: false, error: '备注需要确认' });
    var orderId = String(payload.orderId || ''), text = String(payload.text || '').trim();
    if (!/^\d{6,30}$/.test(orderId)) return Promise.resolve({ ok: false, error: '订单号无效' });
    if (!text) return Promise.resolve({ ok: false, error: '备注不能为空' });
    var star = Number(payload.star); star = star >= 1 && star <= 5 ? Math.floor(star) : 4;
    var body = { order_id: orderId, remark_info: { is_add_remark: true, is_add_star: true, remark: text.slice(0, 200), star: star }, order_remark_auto_expand: false };
    return wrap(http().post('/backstage/workshop/addRemark?PIGEON_BIZ_TYPE=2&_pms=1', body).then(function (res) {
      if (!res || String(res.code) !== '0') throw new Error((res && (res.msg || res.message)) || '备注提交失败');
      var out = { code: 0, verified: false };
      var chatId = payload.chatId;
      if (!chatId || !conv(chatId)) return out;
      // 回读：订单列表里能看到同一条备注文本才算已验证；看不到就返回 verified:false，不冒充成功。
      return orders(chatId).then(function (o) {
        if (o && o.ok) { try { out.verified = JSON.stringify(o.data || {}).indexOf(text) >= 0; } catch (err) {} }
        return out;
      }, function () { return out; });
    }));
  }
  // 关闭平台机器人：只用于「易客 AI 接待 + 平台机器人同时在飞鸽里」会双答的场景，必须由人确认。
  function robotClose(payload) {
    if (!payload || payload.confirm !== true) return Promise.resolve({ ok: false, error: '关闭平台机器人需要确认' });
    return wrap(http().post('/backstage/intelligence_robot/close?biz_type=4&PIGEON_BIZ_TYPE=2', { reasons: [{ reason: '暂不需要' }], close_type: 1 }).then(function (res) {
      if (!res || (String(res.code) !== '0' && String(res.st) !== '0')) throw new Error((res && (res.msg || res.message)) || '关闭平台机器人失败');
      return new Promise(function (resolve) {
        setTimeout(function () {
          var on = false; try { on = !!st().selfInfo.shopRobotSwitch; } catch (err) {}
          resolve({ closed: true, robot: on, effective: !on });
        }, 600);
      });
    }));
  }
  // 在线状态：标定只确认 1=在线、2=离线；小休取值未知，不开放。cid 取 selfInfo.id（calibration §1.4）。
  function setStatus(payload) {
    if (!payload || payload.confirm !== true) return Promise.resolve({ ok: false, error: '切换在线状态需要确认' });
    var n = Number(payload.status);
    if (n !== 1 && n !== 2) return Promise.resolve({ ok: false, error: '目前只支持在线（1）与离线（2）' });
    var s; try { s = st(); } catch (err) { return Promise.resolve({ ok: false, error: String(err && err.message || err) }); }
    var id = s.selfInfo && s.selfInfo.id;
    if (!id) return Promise.resolve({ ok: false, error: '没有拿到当前客服 ID' });
    // 客服 ID 是 19 位数字串：超出安全整数时保留字符串，避免 Number 丢精度。
    var cidNum = Number(id), body = { status: n, cid: Number.isSafeInteger(cidNum) ? cidNum : id, cid_str: String(id) };
    return wrap(http().post('/backstage/uponlineservice?biz_type=4&_pms=1&device_platform=web&FUSION=true', body).then(function (res) {
      if (!res || (String(res.code) !== '0' && String(res.st) !== '0')) throw new Error((res && (res.msg || res.message)) || '在线状态切换失败');
      return new Promise(function (resolve) {
        setTimeout(function () {
          var now = null; try { now = st().uiState.customerServiceData.onlineStatus; } catch (err) {}
          resolve({ requested: n, onlineStatus: now, effective: now === n });
        }, 600);
      });
    }));
  }

  // ---------- 图片 ----------
  var IMG_HOST = /(^|\.)(ecombdimg\.com|byteimg\.com|ecukwai\.com|douyinpic\.com)$/i;
  // 读买家图片并压缩为 JPEG data URL（最长边 1024），供云端模型识图。只接受字节系图片 CDN。
  function imageData(url) {
    try { var u = new URL(String(url)); if (u.protocol !== 'https:' || !IMG_HOST.test(u.hostname)) return Promise.resolve({ ok: false, error: '不支持的图片地址' }); } catch (err) { return Promise.resolve({ ok: false, error: '图片地址无效' }); }
    return wrap(fetch(String(url), { credentials: 'omit' }).then(function (r) { if (!r.ok) throw new Error('图片下载失败'); return r.blob(); }).then(function (b) {
      if (b.size > 15 * 1024 * 1024) throw new Error('图片过大');
      return createImageBitmap(b);
    }).then(function (bmp) {
      var k = Math.min(1, 1024 / Math.max(bmp.width, bmp.height)), c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(bmp.width * k)); c.height = Math.max(1, Math.round(bmp.height * k));
      c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
      var q = 0.82, d = c.toDataURL('image/jpeg', q);
      while (d.length > 1.4 * 1024 * 1024 * 4 / 3 && q > 0.4) { q -= 0.15; d = c.toDataURL('image/jpeg', q); }
      return d;
    }));
  }
  // 发图片：走飞鸽自己的「发送图片」入口（上传 + 预览确认），须先确认界面当前会话就是目标会话。
  function uiCurrent() { try { return st().buyerMap.currentTalkingBuyerId || ''; } catch (err) { return ''; } }
  function focusConversation(chatId) {
    var c = conv(chatId); if (!c) return Promise.resolve(false);
    if (uiCurrent() === c.buyerId) return Promise.resolve(true);
    try { ready().storeMod.Kw(function (x) { var b = x.buyerMap; if (b.setCurrentTalkingBuyerByNewId) b.setCurrentTalkingBuyerByNewId(c.buyerId); else if (b.setCurrentTalkingBuyer) b.setCurrentTalkingBuyer(c.buyerId); }); } catch (err) {}
    return new Promise(function (resolve) { setTimeout(function () { resolve(uiCurrent() === c.buyerId); }, 900); });
  }
  function sendImage(payload) {
    var chatId = payload && payload.chatId, dataUrl = String(payload && payload.dataUrl || '');
    var m = /^data:image\/(png|jpe?g|gif);base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl);
    if (!m) return Promise.resolve({ ok: false, error: '图片格式不支持（png/jpg/gif）' });
    var c = conv(chatId); if (!c || c.closed) return Promise.resolve({ ok: false, error: '会话缺失或已结束' }); if (c.chattingWithOther) return Promise.resolve({ ok: false, owner: 'other', error: '他人接待中，本号不能操作' });
    if (payload.respectHuman !== false && presence().humanActive) return Promise.resolve({ ok: false, skipped: true, error: '检测到人工正在操作，本轮已避让' });
    return focusConversation(chatId).then(function (okFocus) {
      if (!okFocus) return { ok: false, error: '无法切换到目标会话，没有发送' };
      var input = Array.prototype.find.call(document.querySelectorAll('input[type=file]'), function (i) { return i.accept === '.png,.jpg,.jpeg,.gif'; });
      if (!input) return { ok: false, error: '没有找到图片发送入口' };
      var bin = atob(m[2]), u = new Uint8Array(bin.length); for (var k = 0; k < bin.length; k++) u[k] = bin.charCodeAt(k);
      var type = m[1] === 'jpg' ? 'jpeg' : m[1], dt = new DataTransfer();
      dt.items.add(new File([u], 'image.' + (type === 'jpeg' ? 'jpg' : type), { type: 'image/' + type }));
      var before = rawMessages(chatId).length, started = Date.now();
      input.files = dt.files; input.dispatchEvent(new Event('change', { bubbles: true }));
      return new Promise(function (resolve) {
        (function waitPopup() {
          var btn = document.querySelector('[data-qa-id="qa-send-img-popup-submit"]');
          if (btn) {
            if (uiCurrent() !== c.buyerId) return resolve({ ok: false, error: '会话已切换，没有发送' });
            btn.click(); return waitSent();
          }
          if (Date.now() - started > 5000) return resolve({ ok: false, error: '图片预览未出现，没有发送' });
          setTimeout(waitPopup, 150);
        })();
        function waitSent() {
          var list = rawMessages(chatId).slice(before).filter(function (x) { return imageUrlOf(x) && roleOf(x) === 'seller'; });
          var f = list.length ? Number(list[list.length - 1].flightStatus) : NaN;
          if (f === FLIGHT.SENT || f === FLIGHT.RECEIVED) return resolve({ ok: true, confirmed: true, delivered: f === FLIGHT.RECEIVED });
          if (f === FLIGHT.FAILED || f === FLIGHT.REJECTED) return resolve({ ok: false, confirmed: false, error: '图片发送失败' });
          if (Date.now() - started > 15000) return resolve({ ok: false, confirmed: false, error: '图片已提交，15 秒内未收到回执，请在飞鸽核对' });
          setTimeout(waitSent, 200);
        }
      });
    });
  }

  // ---------- 状态 ----------
  function shopInfo() {
    try {
      var s = st(), info = (s && s.shopInfo) || {};
      var id = String(info.id || info.shopId || '').trim().slice(0, 80);
      var name = String(info.name || info.shopName || '').trim().slice(0, 80);
      return { ok: !!(id || name), data: { shopId: id, shopName: name } };
    } catch (err) { return { ok: false, error: String(err && err.message || err) }; }
  }
  function status() {
    try {
      var s = st(), self = s.selfInfo || {}, online = s.uiState && s.uiState.customerServiceData && s.uiState.customerServiceData.onlineStatus;
      return { ok: true, shop: s.shopInfo && s.shopInfo.name || '', online: online === 1, onlineStatus: online, loginExpired: !!self.loginExpired, networkError: !!self.networkError, robot: !!self.shopRobotSwitch };
    } catch (err) { return { ok: false, error: String(err && err.message || err) }; }
  }
  function welcomeNeeded() {
    if (!currentChat) return false;
    var l = meaningful(currentChat);
    return l.some(function (m) { return roleOf(m) === 'buyer'; }) && !l.some(function (m) { return roleOf(m) === 'seller' && !extOf(m).auto_welcome_tag && extOf(m).type === 'text'; });
  }
  function diagnose() {
    var h = hook();
    return { ok: !!h, url: location.href, hooked: !!h, status: h ? status() : null, chat: currentChat };
  }
  // 写动作（remark / robotClose / setStatus / sendVideo）均已接入主进程与界面，每次提交都需显式确认并回读；
  // 资金类售后（同意/拒绝退款）仍为红线，aftersale / fundActions 保持 false。
  function capabilities() { var h = hook(); return { aftersale: false, aftersaleMonitor: true, workOrders: !!(h && h.httpMod), guard: true, im: !!h, http: !!(h && h.httpMod), orders: true, products: true, phrases: true, transfer: true, goodsCard: true, images: true, remark: true, robotClose: true, setStatus: true, popups: true, video: true, findBuyerByOrder: true, fundActions: false }; }

  // ---------- 抖店后台框架模式（fxg.jinritemai.com，只读）----------
  // 标定见 docs/DOUYIN-CALIBRATION.md §8。只回传白名单字段：不含收件人、电话、地址、买家昵称/头像、商家备注。
  function fxgMode() {
    if (window.__sp && window.__sp.platform === 'douyin-fxg' && window.__sp.version === VERSION) return 'already-fxg:' + VERSION;
    var SRC = location.hostname === 'jsls.jinritemai.com' ? 'instant_retail' : 'fxg';
    var LIST = '/after_sale/pc/list?appid=1&__token=&_bid=ffa_aftersale&aid=4272&aftersale_platform_source=' + SRC + '&_lid=';
    var DETAIL = '/v1/aftersale/pc/detail?appid=1&_bid=ffa_aftersale&aid=4272&aftersale_platform_source=' + SRC + '&after_sale_id=';
    var STATUS = { audit: 'after_sale_audit', all: '' };
    // after_sale_type（开放平台枚举，标定见到 1=已发货仅退款）。1、2 为「仅退款」。
    var TYPE = { 0: '退货退款', 1: '已发货仅退款', 2: '未发货仅退款', 3: '换货', 6: '价保', 7: '补寄', 8: '维修' };
    var ID = /^\d{6,30}$/, SEC = /^[A-Za-z0-9_\-]{20,200}$/;
    function str(v, n) { return v == null ? '' : String(v).slice(0, n || 200); }
    function num(v) { v = Number(v); return isFinite(v) ? v : 0; }
    // 物流轨迹含驿站/网点地址、快递员姓名电话：去掉括号内地点、含联系人信息的分句，数字打码，最多 60 字。
    var CONTACT = /电话|手机|快递员|派件员|配送员|小哥|签收人|代收|联系|投诉|取件码|地址/;
    function mask(t) {
      var s = str(t, 400).replace(/【[^】]*】|\[[^\]]*\]|（[^）]*）|\([^)]*\)/g, '【…】');
      s = s.split(/[，,。；;！!]/).filter(function (x) { return x && !CONTACT.test(x); }).join('，');
      return s.replace(/1[3-9]\d[\s\-*]?\d{4}[\s\-*]?\d{4}/g, '1**********').replace(/\d{5,}/g, function (x) { return '*'.repeat(Math.min(x.length, 12)); }).slice(0, 60);
    }
    function call(method, url, body) {
      var ctl = typeof AbortController === 'function' ? new AbortController() : null, timer = ctl && setTimeout(function () { ctl.abort(); }, 15000);
      return fetch(url, { method: method, credentials: 'include', headers: body ? { 'Content-Type': 'application/json;charset=UTF-8', Accept: 'application/json, text/plain, */*' } : { Accept: 'application/json, text/plain, */*' }, body: body ? JSON.stringify(body) : undefined, signal: ctl ? ctl.signal : undefined })
        .then(function (r) { if (r.status === 401 || r.status === 403) { var e = new Error('抖店后台登录已失效'); e.code = 'login'; throw e; } return r.json(); })
        .then(checked).finally(function () { if (timer) clearTimeout(timer); });
    }
    // 风控与登录：code/st 必须为 0；出现风控判定时必须 PASS；10005 / 登录类提示视为掉线。
    function checked(res) {
      if (!res || typeof res !== 'object') throw new Error('抖店后台返回异常');
      var code = Number(res.code), st = res.st == null ? 0 : Number(res.st), msg = str(res.msg || res.message, 120);
      if (code === 10005 || st === 10005 || /登录|login/i.test(msg)) { var e = new Error('抖店后台登录已失效'); e.code = 'login'; throw e; }
      var spam = res.check_spam_resp || (res.data && res.data.check_spam_resp);
      if (spam && spam.decision && spam.decision !== 'PASS') { var s = new Error('平台风控未通过，本轮不读取'); s.code = 'risk'; throw s; }
      if (res.data && (res.data.verify_type || res.data.verify_data)) { var v = new Error('平台要求验证，本轮不读取'); v.code = 'risk'; throw v; }
      if (code !== 0 || st !== 0) throw new Error(msg || '抖店后台接口返回异常（' + code + '）');
      return res;
    }
    function deadlineAction(a) { try { return a.deadline_text.item_list.map(function (x) { return x.content && x.content.ui_type !== 4 ? String(x.content.content || '') : ''; }).join('').slice(0, 30); } catch (err) { return ''; } }
    function buyerOf(item) {
      var b = (item.buttons || []).filter(function (x) { return x && x.button === 'im_contact_user'; })[0];
      try { var v = new URL(b.server_url).searchParams.get('otherSideId'); return SEC.test(v || '') ? v : ''; } catch (err) { return ''; }
    }
    function detailUrl(id) { return (IS_XSD ? 'https://jsls.jinritemai.com' : 'https://fxg.jinritemai.com') + '/ffa/maftersale/aftersale/detail-v3?aftersale_id=' + id; }
    function item(x) {
      var a = x && x.after_sale_info || {}, o = x && x.order_info || {}, p = (o.related_order_info || [])[0] || {}, t = x && x.text_part || {};
      var id = str(a.after_sale_id, 40); if (!ID.test(id)) return null;
      var type = num(a.after_sale_type), orderId = str(o.shop_order_id || a.related_id, 40);
      return {
        id: id, orderId: ID.test(orderId) ? orderId : '', skuOrderId: ID.test(str(p.sku_order_id, 40)) ? str(p.sku_order_id, 40) : '',
        type: type, typeText: str(t.after_sale_type_text || TYPE[type] || '售后', 30), refundOnly: type === 1 || type === 2,
        status: num(a.after_sale_status), statusText: str((a.after_sale_status_tag && a.after_sale_status_tag.text) || t.after_sale_status_text, 40),
        reason: str(t.reason_text, 80), amount: num(a.refund_amount), payAmount: num(p.pay_amount), quantity: num(a.after_sale_quantity) || num(p.return_quantity),
        applyAt: num(a.apply_time) * 1000, deadline: num(a.status_deadline) * 1000, deadlineAction: deadlineAction(a),
        product: str(p.product_name, 100), productId: str(p.product_id, 40),
        logisticsText: str(t.logistics_shipped_text, 40), returnLogisticsText: str(t.return_logistics_shipped_text, 40), interceptTip: str(t.intercept_logistics_tip_text, 60), arbitrate: str(t.arbitrate_status_text, 30),
        buyerId: buyerOf(x), detailUrl: detailUrl(id)
      };
    }
    function aftersaleList(q) {
      q = q || {}; var status = Object.prototype.hasOwnProperty.call(STATUS, q.status) ? STATUS[q.status] : STATUS.audit;
      var page = Math.max(1, Math.min(50, Math.floor(num(q.page)) || 1)), size = Math.max(1, Math.min(50, Math.floor(num(q.size)) || 20));
      var body = { pageSize: size, page: page, order_by: ['status_deadline asc'], conf_version: 'v13', search_receiver: '', after_sale_status: status, after_sale_type: '', reason: '', negotiate_status: '', order_flag: [], order_logistics_state: [], appid: 1, __token: '', _bid: 'ffa_aftersale', aid: 4272, aftersale_platform_source: SRC, _lid: '' };
      return call('POST', LIST, body).then(function (res) {
        var d = res.data || {}; var items = (d.items || []).slice(0, size).map(item).filter(Boolean);
        return { ok: true, data: { total: num(res.total), page: page, hasMore: !!d.has_more, items: items } };
      }, fail);
    }
    function aftersaleDetail(id) {
      id = str(id, 40); if (!ID.test(id)) return Promise.resolve({ ok: false, error: '售后单号无效' });
      return call('GET', DETAIL + id).then(function (res) {
        var d = res.data || {}, a = d.after_sale_info || {}, tt = d.title_info || {}, cd = tt.count_down || {};
        return { ok: true, data: { id: id, status: num(a.after_sale_status), statusText: str(tt.text, 60), deadline: num(cd.status_deadline) * 1000, updateAt: num(a.update_time) * 1000 } };
      }, fail);
    }
    function logistics(orderId) {
      orderId = str(orderId, 40); if (!ID.test(orderId)) return Promise.resolve({ ok: false, error: '订单号无效' });
      return call('GET', '/api/order/getOrderLogistics?order_id=' + orderId).then(function (res) {
        var list = (res.data && res.data.logistics || []).slice(0, 5).map(function (l) {
          var tr = (l.trace || []).slice().sort(function (a, b) { return num(b.time) - num(a.time); }), last = tr[0] || {}, code = str(l.logistics_code, 40);
          return { company: str(l.logistics_name, 30), trackingTail: code ? code.slice(-4) : '', state: str(last.state_desc, 20), stateCode: str(last.state, 20), latest: mask(last.desc), latestAt: num(last.time) * 1000, sentAt: num(l.logistics_send_time) * 1000 };
        });
        return { ok: true, data: list };
      }, fail);
    }
    function fail(err) { return { ok: false, error: String(err && err.message || err), code: err && err.code || '' }; }
    function shopInfo() {
    try {
      var s = st(), info = (s && s.shopInfo) || {};
      var id = String(info.id || info.shopId || '').trim().slice(0, 80);
      var name = String(info.name || info.shopName || '').trim().slice(0, 80);
      return { ok: !!(id || name), data: { shopId: id, shopName: name } };
    } catch (err) { return { ok: false, error: String(err && err.message || err) }; }
  }
  function status() { return { ok: true, platform: 'douyin-fxg', login: !/\/login/.test(location.pathname) }; }
    window.__sp = { version: VERSION, platform: 'douyin-fxg', aftersaleList: aftersaleList, aftersaleDetail: aftersaleDetail, logistics: logistics, status: status };
    return 'fxg:' + VERSION;
  }

  window.__sp = {
    version: VERSION, platform: 'douyin',
    collect: collect, open: open, messages: messages, thread: thread, receptionQueue: receptionQueue, send: send, presence: presence,
    shopInfo: shopInfo, status: status, welcomeNeeded: welcomeNeeded,
    phrases: phrases, products: products, productDetail: productDetail, orders: orders, staff: staff, transfer: transfer, sendGoodsCard: sendGoodsCard, imageData: imageData, sendImage: sendImage, capabilities: capabilities, diagnose: diagnose,
    remark: remark, remarkUi: remarkUi, robotClose: robotClose, setStatus: setStatus, clearPopups: clearPopups, sendVideo: sendVideo,
    fxgFrame: fxgFrame, findConversations: findConversations, findBuyerByOrder: findBuyerByOrder, workOrders: workOrders,
    // 资金类售后动作（同意/拒绝退款）不接入：只监控与提醒，处理在抖店后台由人完成。
    aftersale: function () { return { ok: false, error: '抖店售后处理请在抖店后台人工完成' }; },
    guard: function () { return { available: true, start: function () { return clearPopups({ confirm: true }); }, stop: function () { return null; }, status: function () { return null; } }; }
  };
  return 'ok:' + VERSION;
})();

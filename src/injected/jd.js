/*
 * 易客 · 京东／京麦（咚咚工作台）页面适配器
 *
 * 与 douyin.js / pdd.js 同一套接口（window.__sp）：
 *   collect / open / messages / send / sendImage / sendVideo / imageData /
 *   presence / status / setStatus / staff / transfer / dismissPopups /
 *   orders / browsing / logistics / products / productDetail /
 *   refreshAssistant / openGoodsTab / markPendingHandled / capabilities / diagnose
 *
 * 页面是 https://dongdong.jd.com/ 咚咚工作台；选择器与协议参考智客AI v3.0.75
 * （vendor/jd 005/012/015/016/157/171 及 halleyQueryUserPage / halleyOrderList /
 *   halleyOrderDetail / halleyProductPage / transfer / media upload）。
 * 本文件是一个表达式脚本，executeJavaScript 的返回值为 'ok:<版本>'。
 */
(function () {
  'use strict';
  var VERSION = 'jd-2';
  if (!/^dongdong\.jd\.com$/i.test(location.hostname)) return 'skip';
  if (window.__sp && window.__sp.platform === 'jd' && window.__sp.version === VERSION) return 'already:' + VERSION;

  var STORE_FILTERED = 'zk_jd_filtered_msg_keys';
  var MAX_FILTERED = 1800;
  var MAX_SESSION_CACHE = 50;
  var MAX_PRODUCTS = 500;
  var MAX_IMAGE_BYTES = 5 * 1024 * 1024;
  var MAX_VIDEO_BYTES = 20 * 1024 * 1024;
  var HUMAN_IDLE_MS = 4000;
  var POPUP_THROTTLE_MS = 10000;

  var currentChat = null;
  var lastHumanAt = 0;
  var lastPopupRunAt = 0;

  // 会话上下文缓存（由只读观察器捕获客服助手响应填充）：key = norm(uid)
  var sessionCtxMap = Object.create(null);
  var sessionCtxOrder = [];
  // 本店商品缓存：key = pid
  var productMap = Object.create(null);
  var productOrder = [];

  ['mousemove', 'mousedown', 'keydown', 'wheel', 'touchstart'].forEach(function (type) {
    try {
      document.addEventListener(type, function (e) {
        if (e && e.isTrusted) lastHumanAt = Date.now();
      }, { capture: true, passive: true });
    } catch (e) {}
  });

  function T(v) { return v === undefined || v === null ? '' : String(v).trim(); }
  function S(v) { return T(v).replace(/\s+/g, ' '); }
  function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  function visible(el) {
    try {
      if (!el || !el.isConnected) return false;
      var r = el.getBoundingClientRect(), s = getComputedStyle(el);
      return r.width > 0 && r.height > 0 && s.display !== 'none' && s.visibility !== 'hidden' && s.opacity !== '0';
    } catch (e) { return false; }
  }
  function fire(el) {
    if (!el) return false;
    try { el.scrollIntoView({ block: 'center', inline: 'nearest' }); } catch (e) {}
    var r = el.getBoundingClientRect();
    var opt = {
      bubbles: true, cancelable: true, composed: true, view: window, button: 0,
      clientX: r.left + Math.min(40, Math.max(1, r.width / 2)),
      clientY: r.top + Math.min(20, Math.max(1, r.height / 2))
    };
    function one(type, down) {
      try {
        var o = Object.assign({}, opt, { buttons: down ? 1 : 0, detail: type === 'click' ? 1 : 0 });
        if (type.indexOf('pointer') === 0 && typeof window.PointerEvent === 'function') {
          o.pointerId = 1; o.pointerType = 'mouse'; o.isPrimary = true;
          el.dispatchEvent(new PointerEvent(type, o));
        } else {
          el.dispatchEvent(new MouseEvent(type, o));
        }
      } catch (e) {}
    }
    ['pointerover', 'mouseover', 'pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click'].forEach(function (t) {
      one(t, t === 'pointerdown' || t === 'mousedown');
    });
    return true;
  }
  function setNativeInput(el, value) {
    if (!el) return false;
    try { el.focus(); } catch (e) {}
    if (el.readOnly) { try { el.removeAttribute('readonly'); } catch (e) {} }
    try {
      var proto = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
      Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, value);
    } catch (e) { el.value = value; }
    try {
      el.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
      el.dispatchEvent(new Event('change', { bubbles: true, composed: true }));
    } catch (e) {}
    return true;
  }
  function hash(s) {
    var h = 5381;
    s = String(s || '');
    for (var i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) >>> 0;
    return h.toString(36);
  }
  // 与智客 005/157 相同：会话 DOM id（u_xxx）与 window.session.customer 的 sessionId 归一化后比对。
  function norm(s) { return T(s).replace(/^u_/, '').replace(/^jd_/, '').replace(/:im\.customer:/g, 'imcustomer'); }
  function sameUid(a, b) {
    var x = norm(a), y = norm(b);
    if (!x || !y) return false;
    if (x === y) return true;
    return (x.length >= 6 && y.indexOf(x) >= 0) || (y.length >= 6 && x.indexOf(y) >= 0);
  }

  // ---------- 1. 只读 WebSocket 与客服助手接口响应观察器 ----------
  function installWsCapture() {
    if (window.__jdWsOriginalSend) return;
    try {
      window.__jdWsOriginalSend = WebSocket.prototype.send;
      if (window.__jdWsActive === undefined) window.__jdWsActive = null;
      WebSocket.prototype.send = function () {
        try {
          if (this && this.url && this.url.indexOf('dongdong.jd.com/workbench/websocket') >= 0 && this.readyState === WebSocket.OPEN) {
            window.__jdWsActive = this;
          }
        } catch (e) {}
        return window.__jdWsOriginalSend.apply(this, arguments);
      };
    } catch (e) {}
  }

  function currentCtxKey() {
    var cid = customerId() || currentChat;
    return norm(cid) || '__default__';
  }
  function ensureCtx(key) {
    var k = key || currentCtxKey();
    if (!sessionCtxMap[k]) {
      sessionCtxMap[k] = { orders: [], browsing: [], currentProduct: null, user: null, updatedAt: 0 };
      sessionCtxOrder.push(k);
      while (sessionCtxOrder.length > MAX_SESSION_CACHE) {
        var old = sessionCtxOrder.shift();
        delete sessionCtxMap[old];
      }
    }
    return sessionCtxMap[k];
  }

  // PII 严格清洗：绝不保留姓名、手机号、收货地址、身份证等敏感字段
  function sanitizeProduct(raw) {
    if (!raw || typeof raw !== 'object') return null;
    var pid = T(raw.pid || raw.skuId || raw.id || raw.wareId);
    var name = S(raw.name || raw.title || raw.skuName || raw.productName).slice(0, 120);
    if (!pid && !name) return null;
    var price = T(raw.price3 || raw.price || raw.jdPrice || raw.salePrice);
    var props = [];
    var groups = [].concat(Array.isArray(raw.propGroups) ? raw.propGroups : [], Array.isArray(raw.expandGroups) ? raw.expandGroups : []);
    for (var i = 0; i < groups.length && props.length < 24; i++) {
      var g = groups[i];
      if (!g) continue;
      if (Array.isArray(g.attrs)) {
        for (var j = 0; j < g.attrs.length && props.length < 24; j++) {
          var a = g.attrs[j];
          if (a && (a.attrName || a.attrVal)) props.push(S(a.attrName) + '：' + S(a.attrVal));
        }
      } else if (g.attrName || g.attrVal) {
        props.push(S(g.attrName) + '：' + S(g.attrVal));
      }
    }
    return {
      id: pid.slice(0, 40),
      pid: pid.slice(0, 40),
      name: name,
      price: price.slice(0, 30),
      color: S(raw.color).slice(0, 40),
      size: S(raw.size).slice(0, 40),
      brandName: S(raw.brandName).slice(0, 50),
      stock: Number.isFinite(Number(raw.stock)) ? Number(raw.stock) : 1,
      sold: T(raw.sold).slice(0, 20),
      onSale: raw.onSale !== false,
      props: props,
      url: /^\d{1,30}$/.test(pid) ? ('https://item.jd.com/' + pid + '.html') : ''
    };
  }
  function saveProduct(raw) {
    var p = sanitizeProduct(raw);
    if (!p || !p.id) return null;
    var prev = productMap[p.id];
    productMap[p.id] = prev ? Object.assign({}, prev, p, { props: p.props.length ? p.props : prev.props }) : p;
    if (!prev) {
      productOrder.push(p.id);
      while (productOrder.length > MAX_PRODUCTS) {
        var old = productOrder.shift();
        delete productMap[old];
      }
    }
    return productMap[p.id];
  }
  function sanitizeOrder(raw) {
    if (!raw || typeof raw !== 'object') return null;
    var oid = T(raw.orderId || raw.id);
    if (!oid) return null;
    var items = Array.isArray(raw.orderProductDtos) ? raw.orderProductDtos : (Array.isArray(raw.products) ? raw.products : []);
    var products = items.slice(0, 10).map(function (it) {
      return {
        pid: T(it && (it.pid || it.skuId)).slice(0, 40),
        name: S(it && (it.name || it.skuName)).slice(0, 100),
        color: S(it && it.color).slice(0, 40),
        size: S(it && it.size).slice(0, 40)
      };
    }).filter(function (x) { return x.name || x.pid; });
    var td = raw.trackDto && typeof raw.trackDto === 'object' ? raw.trackDto : {};
    var info = Array.isArray(td.info) ? td.info : [];
    var traces = info.slice(0, 15).map(function (t) {
      return { time: S(t && t.dt).slice(0, 40), content: S(t && t.content).slice(0, 200) };
    }).filter(function (x) { return x.content; });
    return {
      orderId: oid.slice(0, 40),
      status: T(raw.status).slice(0, 30),
      statusText: S(raw.newOrderStateName || raw.statusName || raw.status).slice(0, 40),
      price: T(raw.price).slice(0, 30),
      time: S(raw.time || raw.orderTime).slice(0, 40),
      quantity: Number.isFinite(Number(raw.allNum)) ? Number(raw.allNum) : (products.length || 1),
      company: S(raw.company || td.company).slice(0, 40),
      trackingNumber: T(td.trackNum || raw.trackNum).slice(0, 50),
      latestTrack: traces[0] || null,
      tracks: traces,
      products: products
    };
  }
  function ingestHalley(url, payload) {
    try {
      if (!payload || typeof payload !== 'object') return;
      var data = payload.data && typeof payload.data === 'object' ? payload.data : payload;
      var u = String(url || '');
      if (u.indexOf('halleyQueryUserPage') >= 0) {
        var ctx = ensureCtx();
        if (data.user && typeof data.user === 'object') {
          ctx.user = { nick: S(data.user.nick).slice(0, 60), region: S(data.user.region).slice(0, 40) };
        }
        if (data.product && typeof data.product === 'object') {
          var cur = saveProduct(data.product) || sanitizeProduct(data.product);
          if (cur) ctx.currentProduct = cur;
        }
        var browseList = data.browse && Array.isArray(data.browse.data) ? data.browse.data : (Array.isArray(data.browse) ? data.browse : []);
        if (browseList.length) {
          ctx.browsing = browseList.slice(0, 10).map(function (b) {
            return saveProduct(b) || sanitizeProduct(b);
          }).filter(Boolean);
        }
        ctx.updatedAt = Date.now();
      } else if (u.indexOf('halleyOrderList') >= 0) {
        var ctx2 = ensureCtx();
        var rawOrders = Array.isArray(data.data) ? data.data : (Array.isArray(data.list) ? data.list : []);
        var list = rawOrders.map(sanitizeOrder).filter(Boolean);
        if (list.length || Array.isArray(data.data)) {
          ctx2.orders = list.slice(0, 20);
          ctx2.updatedAt = Date.now();
        }
      } else if (u.indexOf('halleyOrderDetail') >= 0) {
        var ctx3 = ensureCtx();
        var one = sanitizeOrder(data.data || data);
        if (one) {
          var rest = ctx3.orders.filter(function (o) { return o.orderId !== one.orderId; });
          ctx3.orders = [one].concat(rest).slice(0, 20);
          ctx3.updatedAt = Date.now();
        }
      } else if (u.indexOf('halleyProductPage') >= 0) {
        var arr = Array.isArray(data) ? data : (Array.isArray(data.data) ? data.data : (Array.isArray(data.list) ? data.list : (Array.isArray(data.products) ? data.products : [])));
        if (!arr.length && data.pid) arr = [data];
        for (var i = 0; i < arr.length; i++) saveProduct(arr[i]);
      }
      return { ok: true, count: productOrder.length };
    } catch (e) { return { ok: false }; }
  }
  function isHalleyUrl(url) {
    var u = String(url || '');
    return u.indexOf('halleyQueryUserPage') >= 0 || u.indexOf('halleyOrderList') >= 0 ||
      u.indexOf('halleyOrderDetail') >= 0 || u.indexOf('halleyProductPage') >= 0;
  }
  function installHalleyOnWindow(win) {
    if (!win || win.__yikeJdHalleyObserved) return;
    win.__yikeJdHalleyObserved = true;
    try {
      if (typeof win.fetch === 'function' && !win.fetch.__yikeJdWrapped) {
        var origFetch = win.fetch;
        var wrappedFetch = function (input) {
          var url = '';
          try { url = String((input && input.url) || input || ''); } catch (e) {}
          var p = origFetch.apply(this, arguments);
          if (isHalleyUrl(url) && p && typeof p.then === 'function') {
            p.then(function (res) {
              try {
                if (res && typeof res.clone === 'function') {
                  res.clone().json().then(function (j) { ingestHalley(url, j); }).catch(function () {});
                }
              } catch (e) {}
            }).catch(function () {});
          }
          return p;
        };
        wrappedFetch.__yikeJdWrapped = true;
        win.fetch = wrappedFetch;
      }
    } catch (e) {}
    try {
      var XHR = win.XMLHttpRequest;
      if (typeof XHR !== 'undefined' && XHR.prototype && !XHR.prototype.__yikeJdWrapped) {
        var origOpen = XHR.prototype.open;
        var origSend = XHR.prototype.send;
        XHR.prototype.open = function (_method, url) {
          try { this.__yikeJdUrl = String(url || ''); } catch (e) {}
          return origOpen.apply(this, arguments);
        };
        XHR.prototype.send = function () {
          var xhr = this;
          try {
            if (isHalleyUrl(xhr.__yikeJdUrl) && !xhr.__yikeJdListen) {
              xhr.__yikeJdListen = true;
              xhr.addEventListener('load', function () {
                try {
                  var j = JSON.parse(xhr.responseText || '{}');
                  ingestHalley(xhr.__yikeJdUrl, j);
                } catch (e) {}
              });
            }
          } catch (e) {}
          return origSend.apply(this, arguments);
        };
        XHR.prototype.__yikeJdWrapped = true;
      }
    } catch (e) {}
  }
  function installHalleyObserver() {
    installHalleyOnWindow(window);
    try {
      var frames = document.querySelectorAll ? document.querySelectorAll('iframe') : [];
      for (var i = 0; i < frames.length; i++) {
        try {
          if (frames[i] && frames[i].contentWindow) installHalleyOnWindow(frames[i].contentWindow);
        } catch (e) {}
      }
    } catch (e) {}
  }

  installWsCapture();
  installHalleyObserver();

  // ---------- 2. 待回复过滤队列（兼容 vendor/jd/012 & 015）----------
  function loadFiltered() {
    try {
      var arr = JSON.parse(sessionStorage.getItem(STORE_FILTERED) || '[]');
      return new Set(Array.isArray(arr) ? arr : []);
    } catch (e) { return new Set(); }
  }
  function saveFiltered(set) {
    try { sessionStorage.setItem(STORE_FILTERED, JSON.stringify(Array.from(set).slice(-MAX_FILTERED))); } catch (e) {}
  }
  function rowSig(row) {
    var pv = row.querySelector('.alluser-item-breifmsg-w,.alluser-item-briefmsg-w,[class*="briefmsg"],[class*="breifmsg"]');
    var tm = row.querySelector('.alluser-item-date-w,[class*="date"]');
    return S(pv ? (pv.innerText || pv.textContent) : '').replace(/\s*NEW$/i, '') + '::' + S(tm ? (tm.innerText || tm.textContent) : '');
  }
  function rowPendingKey(row, id) {
    var uid = norm(id || T(row && row.id));
    if (!uid || !row) return '';
    return uid + '::' + rowSig(row);
  }
  function markPendingHandled(chatId, key) {
    try {
      var k = T(key);
      if (!k && chatId) {
        var row = rowById(chatId);
        k = row ? rowPendingKey(row, chatId) : (norm(chatId) + '::');
      }
      if (!k) return { ok: false, reason: 'key_missing' };
      var s = loadFiltered();
      s.add(k);
      saveFiltered(s);
      if (window.__jdPendingQueue && typeof window.__jdPendingQueue.mark === 'function') {
        try { window.__jdPendingQueue.mark(k); } catch (e) {}
      }
      return { ok: true, key: k, count: s.size };
    } catch (e) { return { ok: false, error: String(e && e.message || e) }; }
  }

  // ---------- 3. 会话列表 ----------
  function listRows() {
    var nodes = Array.prototype.slice.call(document.querySelectorAll('div.alluser-item,div[class~="alluser-item"]'));
    return nodes.filter(visible);
  }
  function rowById(chatId) {
    var all = listRows(), want = T(chatId), n = norm(chatId);
    for (var i = 0; i < all.length; i++) {
      var id = T(all[i].id);
      if (id === want || id === 'u_' + want || norm(id) === n) return all[i];
    }
    return null;
  }
  function rowByTitle(title) {
    var want = S(title);
    if (!want) return null;
    var rows = listRows();
    for (var i = 0; i < rows.length; i++) {
      var ns = rows[i].querySelector('span.alluser-item-name,[class*="alluser-item-name"]');
      if (ns && (T(ns.getAttribute('title')) === want || S(ns.innerText || ns.textContent).indexOf(want) >= 0)) return rows[i];
    }
    for (var j = 0; j < rows.length; j++) {
      if (S(rows[j].innerText || rows[j].textContent).indexOf(want) >= 0) return rows[j];
    }
    return null;
  }
  function rowName(row) {
    var el = row.querySelector('span.alluser-item-name,[class*="alluser-item-name"]');
    return S((el && (el.innerText || el.textContent || el.getAttribute('title'))) || row.getAttribute('title') || '') || '京东客户';
  }
  function rowLast(row) {
    var el = row.querySelector('.alluser-item-briefmsg-w,.alluser-item-breifmsg-w,[class*="briefmsg"],[class*="breifmsg"]');
    return S(el ? (el.innerText || el.textContent) : '').replace(/\s*NEW$/i, '').slice(0, 200);
  }
  function rowPending(row) {
    var badge = row.querySelector('.alluser-item-nonereadmsg,[class*="noneread"]');
    if (badge && parseInt(T(badge.innerText || badge.textContent).replace(/[^\d]/g, ''), 10) > 0) return true;
    var h = row.outerHTML || '', t = T(row.innerText || row.textContent);
    if (h.indexOf('back-icon user-none-reply') >= 0 || h.indexOf('alluser-item-newicon') >= 0 || h.indexOf('unread') >= 0 || h.indexOf('noneread') >= 0) return true;
    return /待回复|未读|NEW/.test(t);
  }
  function rowUnread(row) {
    var badge = row.querySelector('.alluser-item-nonereadmsg,[class*="noneread"]');
    var n = parseInt(T(badge && (badge.innerText || badge.textContent)).replace(/[^\d]/g, ''), 10) || 0;
    if (rowPending(row) && n <= 0) n = 1;
    return Math.min(n, 999);
  }
  function rowAt(row) {
    var el = row.querySelector('.alluser-item-date-w,[class*="date"]');
    var t = S(el && (el.innerText || el.textContent));
    var now = new Date();
    var m = t.match(/^(\d{1,2}):(\d{2})$/);
    if (m) {
      var d = new Date(now);
      d.setHours(+m[1], +m[2], 0, 0);
      if (d.getTime() > Date.now() + 60000) d.setDate(d.getDate() - 1);
      return d.getTime();
    }
    var md = t.match(/^(\d{1,2})[-\/月](\d{1,2})/);
    if (md) {
      var d2 = new Date(now.getFullYear(), +md[1] - 1, +md[2]);
      if (d2.getTime() > Date.now() + 86400000) d2.setFullYear(d2.getFullYear() - 1);
      return d2.getTime();
    }
    return Date.now();
  }
  function activeLastBuyerKey(id) {
    try {
      var c = window.session && window.session.customer;
      if (!c) return '';
      var sid = T(c.sessionId || c.id);
      if (!sameUid(sid, id)) return '';
      var mid = T(c.lastMid || (c.lastMsg && c.lastMsg.mid) || '');
      var last = c.lastMsg || {}, from = last.from || {}, app = T(from.app), pin = T(from.pin), cp = T(c.pin);
      if (!sid || !mid) return '';
      if (app && app !== 'im.customer' && (!pin || pin !== cp)) return '';
      return sid + '::' + mid;
    } catch (e) { return ''; }
  }
  function collect() {
    try {
      if (Date.now() - lastPopupRunAt > POPUP_THROTTLE_MS) {
        lastPopupRunAt = Date.now();
        dismissPopups();
      }
      var rows = listRows(), seen = Object.create(null), out = [], filtered = loadFiltered();
      rows.forEach(function (row) {
        var id = T(row.id) || rowName(row);
        if (!id || seen[id]) return;
        seen[id] = 1;
        var title = rowName(row);
        var pKey = rowPendingKey(row, id);
        var unread = rowUnread(row);
        if (unread > 0 && pKey && filtered.has(pKey)) unread = 0;
        var item = {
          id: id,
          title: title,
          last: rowLast(row),
          unread: unread,
          lastAt: rowAt(row),
          owner: 'self',
          closed: false,
          identityConfirmed: true
        };
        if (pKey) item.pendingKey = pKey;
        var lb = activeLastBuyerKey(id);
        if (lb) item.lastBuyerId = lb;
        out.push(item);
      });
      return { ok: true, platform: 'jd', version: VERSION, at: Date.now(), conversations: out.slice(0, 200) };
    } catch (e) { return { ok: false, error: String(e && e.message || e) }; }
  }

  // ---------- 4. 打开 / 切换会话 ----------
  function customerId() {
    try {
      var s = window.session && window.session.customer;
      if (s && (s.sessionId || s.id)) return String(s.sessionId || s.id);
    } catch (e) {}
    return '';
  }
  function chatHeadName() {
    try {
      var el = document.querySelector('.chat-head-title .chat-head-name,.chat-head-name > span,.chat-head-name');
      return S(el ? (el.innerText || el.textContent) : '');
    } catch (e) { return ''; }
  }
  function isActive(chatId, expectTitle) {
    var cid = customerId();
    if (cid) return sameUid(cid, chatId);
    var row = rowById(chatId) || (expectTitle ? rowByTitle(expectTitle) : null);
    if (!row) return false;
    if (/(^|\s)[a-z0-9_-]*current[a-z0-9_-]*(\s|$)/i.test(String(row.className || ''))) return true;
    var head = chatHeadName(), name = rowName(row);
    return !!(head && name && (head === name || head.indexOf(name) >= 0 || name.indexOf(head) >= 0));
  }
  function open(chatId, options) {
    try {
      var want = T(chatId), opts = options || {};
      if (!want) return Promise.resolve({ ok: false, error: '会话标识为空' });
      var row = rowById(want) || (opts.title ? rowByTitle(opts.title) : null);
      var title = row ? rowName(row) : T(opts.title);
      if (isActive(want, title) && (!customerId() || sameUid(customerId(), want))) {
        currentChat = want;
        return Promise.resolve({ ok: true, chatId: want, already: true });
      }
      if (!row) return Promise.resolve({ ok: false, error: '未找到会话' });
      Array.prototype.slice.call(document.querySelectorAll('div.alluser-item[data-zk-hit]')).forEach(function (n) {
        try { n.removeAttribute('data-zk-hit'); } catch (e) {}
      });
      try { row.setAttribute('data-zk-hit', '1'); } catch (e) {}
      fire(row);
      var started = Date.now();
      return (function poll() {
        var rowId = T(row.id) || want;
        var ok = isActive(want, title) || (rowId !== want && isActive(rowId, title));
        if (ok || (!customerId() && Date.now() - started > 500)) {
          currentChat = T(row.id) || want;
          return Promise.resolve({ ok: true, chatId: currentChat });
        }
        if (Date.now() - started > 3000) return Promise.resolve({ ok: false, error: '会话没有切换成功' });
        return sleep(120).then(poll);
      })();
    } catch (e) { return Promise.resolve({ ok: false, error: String(e && e.message || e) }); }
  }

  // ---------- 5. 消息读取 & 图片抓取 ----------
  function isMsgRow(el) {
    var cs = String(el.className || '');
    return /(^|\s)[a-z0-9_-]*(message[_-]+(left|right)|message_componet-left)/i.test(cs) && visible(el);
  }
  function messageRows() {
    var cands = Array.prototype.slice.call(document.querySelectorAll(
      '[class*="message_left"],[class*="message_right"],[class*="message-left"],[class*="message-right"],[class*="message_componet-left"]'
    ));
    var rows = cands.filter(isMsgRow);
    return rows.filter(function (el) {
      var p = el.parentElement;
      while (p && p !== document.body && p !== document.documentElement) {
        if (isMsgRow(p)) return false;
        p = p.parentElement;
      }
      return true;
    });
  }
  function msgRole(el) {
    var cs = String(el.className || '');
    if (/system|notice|tips?(\b|[-_])/i.test(cs)) return 'system';
    if (/message[_-]+right/i.test(cs)) return 'seller';
    if (/message[_-]+left|message_componet-left/i.test(cs)) return 'buyer';
    var n = el.querySelector('.message__nickname,[class*="nickname"]');
    if (n && /(我|客服|官方|旗舰店)/.test(T(n.innerText || n.textContent))) return 'seller';
    return 'buyer';
  }
  function msgImage(el) {
    var img = el.querySelector('.message__image-wrap img,[class*="message__image"] img,img');
    if (!img) return '';
    var src = T(img.getAttribute('src') || img.src || '');
    return /^https:\/\//.test(src) && src.length <= 2000 ? src : '';
  }
  function msgConsulting(el) {
    var cardPrice = el.querySelector('.CardPrice,[class*="CardPrice"]');
    if (!cardPrice) return null;
    var cardText = S(el.innerText || el.textContent).slice(0, 160);
    if (!cardText) return null;
    return { id: '', name: cardText, promotion: S(cardPrice.innerText || cardPrice.textContent).slice(0, 40) };
  }
  function msgText(el, img, hasEmoji, consulting) {
    var content = el.querySelector('.message__content,[class*="message__content"],[class*="message_content"],[class*="msg-content"]');
    var text = content ? S(content.innerText || content.textContent) : '';
    if (!text) {
      try {
        var clone = el.cloneNode(true);
        Array.prototype.slice.call(clone.querySelectorAll('.message__nickname,.message__time_str,[class*="nickname"],[class*="time"]')).forEach(function (n) { n.remove(); });
        Array.prototype.slice.call(clone.querySelectorAll('img')).forEach(function (n) { n.remove(); });
        text = S(clone.innerText || clone.textContent);
      } catch (e) { text = ''; }
    }
    if (!text && consulting) text = '[商品卡片] ' + consulting.name;
    if (!text && img) text = '[图片]';
    if (!text && hasEmoji) text = '[表情]';
    if (text && img && /^\[?(图片|image)\]?$/i.test(text)) text = '[图片]';
    return text.slice(0, 4000);
  }
  function messages() {
    try {
      if (!currentChat) return { ok: false, error: '当前会话未确认' };
      var cid = customerId();
      if (cid && !sameUid(cid, currentChat)) return { ok: false, error: '当前会话不是所选买家' };
      var rows = messageRows(), out = [];
      var lastBuyerMid = '';
      try {
        var c = window.session && window.session.customer;
        if (c && sameUid(c.sessionId || c.id, currentChat)) lastBuyerMid = T(c.lastMid || (c.lastMsg && c.lastMsg.mid) || '');
      } catch (e) {}
      rows.forEach(function (el, i) {
        var role = msgRole(el), img = msgImage(el);
        if (role === 'system') return;
        var hasEmoji = !!el.querySelector('.message__emoticon,[class*="emoticon"]');
        var consulting = msgConsulting(el);
        var text = msgText(el, img, hasEmoji, consulting);
        if (!text && !img && !consulting) return;
        var attrId = T(el.getAttribute('data-mid') || el.getAttribute('data-msg-id') || el.getAttribute('data-message-id') || el.getAttribute('data-id') || '');
        var id = attrId ? attrId.slice(0, 80) : ('m' + i + '_' + hash(role + ':' + text));
        var o = { role: role, text: text || '[图片]', id: id };
        if (img) o.image = img;
        if (consulting) o.consulting = consulting;
        out.push(o);
      });
      if (lastBuyerMid) {
        for (var j = out.length - 1; j >= 0; j--) {
          if (out[j].role === 'buyer') { out[j].id = lastBuyerMid.slice(0, 80); break; }
        }
      }
      return { ok: true, chatId: currentChat, owner: 'self', messages: out.slice(-80) };
    } catch (e) { return { ok: false, error: String(e && e.message || e) }; }
  }

  function imageData(url) {
    var src = T(url);
    if (!/^https:\/\//.test(src)) return Promise.resolve({ ok: false, error: '只支持 https 图片地址' });
    return fetch(src, { credentials: 'include' }).then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.blob();
    }).then(function (blob) {
      if (blob.size > 8 * 1024 * 1024) throw new Error('图片体积过大');
      return new Promise(function (resolve, reject) {
        var fr = new FileReader();
        fr.onload = function () {
          var raw = String(fr.result || '');
          if (raw.length <= 1400 * 1024) return resolve({ ok: true, data: raw });
          try {
            var img = new Image();
            img.onload = function () {
              var scale = Math.min(1, 1024 / Math.max(img.width || 1, img.height || 1));
              var cw = Math.max(1, Math.round((img.width || 512) * scale));
              var ch = Math.max(1, Math.round((img.height || 512) * scale));
              var canvas = document.createElement('canvas');
              canvas.width = cw; canvas.height = ch;
              var ctx = canvas.getContext('2d');
              ctx.drawImage(img, 0, 0, cw, ch);
              resolve({ ok: true, data: canvas.toDataURL('image/jpeg', 0.85) });
            };
            img.onerror = function () { resolve({ ok: true, data: raw }); };
            img.src = raw;
          } catch (e) { resolve({ ok: true, data: raw }); }
        };
        fr.onerror = function () { reject(new Error('读取图片失败')); };
        fr.readAsDataURL(blob);
      });
    }).catch(function (e) {
      return { ok: false, error: String(e && e.message || e) };
    });
  }

  // ---------- 6. 发送文本 ----------
  function findEditor() {
    var sels = ['.EditorContent[contenteditable="true"]', '[contenteditable="true"]', 'div.pell-editor-wrapper > div', 'textarea'];
    for (var s = 0; s < sels.length; s++) {
      var list = Array.prototype.slice.call(document.querySelectorAll(sels[s]));
      for (var i = 0; i < list.length; i++) if (visible(list[i])) return list[i];
    }
    return null;
  }
  function findSendButton() {
    var b = document.querySelector('span.send-button,[class*="send-button"]');
    if (b && visible(b)) return b;
    var cands = Array.prototype.slice.call(document.querySelectorAll('button,span,div'));
    for (var i = 0; i < cands.length; i++) {
      var x = cands[i];
      if (!visible(x)) continue;
      var t = T(x.innerText || x.textContent || x.title || x.getAttribute('aria-label') || '');
      if (t === '发送' || t === '回复' || t === 'Send') return x;
    }
    return null;
  }
  function fillEditor(el, value) {
    if (!el) return false;
    try { el.focus(); } catch (e) {}
    if (el.tagName === 'TEXTAREA' || el.tagName === 'INPUT') return setNativeInput(el, value);
    try {
      var sel = window.getSelection(), range = document.createRange();
      range.selectNodeContents(el); sel.removeAllRanges(); sel.addRange(range);
    } catch (e) {}
    try { document.execCommand('insertText', false, value); } catch (e) {}
    var now = T(el.innerText || el.textContent || '');
    if (now.replace(/\s+/g, '') !== value.replace(/\s+/g, '')) {
      try {
        el.textContent = value;
        el.dispatchEvent(new InputEvent('input', { bubbles: true, composed: true, inputType: 'insertText', data: value }));
      } catch (e) { try { el.dispatchEvent(new Event('input', { bubbles: true })); } catch (e2) {} }
    }
    return true;
  }
  function send(payload) {
    payload = payload || {};
    var chatId = T(payload.chatId), value = String(payload.text == null ? '' : payload.text).trim();
    if (!value) return Promise.resolve({ ok: false, error: '回复内容为空' });
    if (value.length > 4000) return Promise.resolve({ ok: false, error: '回复内容超过 4000 字' });
    if (payload.respectHuman !== false && presence().humanActive) return Promise.resolve({ ok: false, skipped: true, error: '检测到人工正在操作，本轮已避让' });
    var prepare = (chatId && !sameUid(chatId, currentChat)) ? open(chatId) : Promise.resolve({ ok: true, chatId: currentChat });
    return prepare.then(function (opened) {
      if (!opened || !opened.ok) return { ok: false, confirmed: false, error: (opened && opened.error) || '会话未确认' };
      if (!sameUid(chatId || currentChat, currentChat)) return { ok: false, confirmed: false, error: '当前会话不是所选买家' };
      var before = messages();
      if (!before.ok) return { ok: false, confirmed: false, error: before.error || '无法读取当前会话' };
      var list = before.messages || [], last = list[list.length - 1];
      if (payload.onlyIfBuyerLast) {
        if (!last || last.role !== 'buyer') return { ok: false, confirmed: false, skipped: true, error: '已有客服或其他工具回复，本轮跳过' };
        if (payload.expectLastBuyerId && String(last.id) !== String(payload.expectLastBuyerId)) return { ok: false, confirmed: false, skipped: true, error: '买家又发了新消息，本轮跳过' };
        if (payload.expectLastBuyerText && String(last.text) !== String(payload.expectLastBuyerText)) return { ok: false, confirmed: false, skipped: true, error: '买家消息已变化，本轮跳过' };
      }
      var editor = findEditor();
      if (!editor) return { ok: false, confirmed: false, error: '未找到输入框' };
      if (!fillEditor(editor, value)) return { ok: false, confirmed: false, error: '无法填写输入框' };
      return sleep(120).then(function () {
        var btn = findSendButton();
        if (!btn) return { ok: false, confirmed: false, error: '未找到发送按钮' };
        fire(btn);
        var started = Date.now(), countBefore = list.length;
        return (function poll() {
          var now = messages();
          var arr = now.ok ? (now.messages || []) : [];
          var tail = arr[arr.length - 1];
          var echo = arr.some(function (m) {
            return m.role === 'seller' && String(m.text).indexOf(value.slice(0, 60)) >= 0 && arr.indexOf(m) >= Math.max(0, countBefore - 1);
          });
          if (echo || (arr.length > countBefore && tail && tail.role === 'seller')) {
            return { ok: true, confirmed: true, elapsed: Date.now() - started };
          }
          if (Date.now() - started > 8000) return { ok: false, confirmed: false, error: '发送后 8 秒内没有检测到回显' };
          return sleep(300).then(poll);
        })();
      });
    });
  }

  // ---------- 7. 发送图片 & 视频 ----------
  function parseDataUrl(dataUrl, maxBytes) {
    var m = /^data:([^;]+);base64,([A-Za-z0-9+/=]+)$/.exec(T(dataUrl));
    if (!m) return { error: '媒体数据格式无效' };
    var approx = Math.floor(m[2].length * 3 / 4);
    if (approx > maxBytes) return { error: '文件超出大小限制' };
    var bin = atob(m[2]), n = bin.length, u8 = new Uint8Array(n);
    for (var i = 0; i < n; i++) u8[i] = bin.charCodeAt(i);
    if (u8.length > maxBytes) return { error: '文件超出大小限制' };
    var mime = m[1].toLowerCase(), ext = 'bin';
    if (u8[0] === 255 && u8[1] === 216) { mime = 'image/jpeg'; ext = 'jpg'; }
    else if (u8[0] === 137 && u8[1] === 80 && u8[2] === 78) { mime = 'image/png'; ext = 'png'; }
    else if (u8[0] === 71 && u8[1] === 73 && u8[2] === 70) { mime = 'image/gif'; ext = 'gif'; }
    else if (u8[0] === 66 && u8[1] === 77) { mime = 'image/bmp'; ext = 'bmp'; }
    else if (u8[0] === 82 && u8[1] === 73 && u8[2] === 70) { mime = 'image/webp'; ext = 'webp'; }
    else if (u8.length > 7 && u8[4] === 102 && u8[5] === 116 && u8[6] === 121 && u8[7] === 112) { mime = 'video/mp4'; ext = 'mp4'; }
    else if (mime === 'video/quicktime') { ext = 'mov'; }
    else if (mime === 'video/mp4') { ext = 'mp4'; }
    else if (mime === 'image/jpeg') { ext = 'jpg'; }
    else if (mime === 'image/png') { ext = 'png'; }
    else if (mime === 'image/gif') { ext = 'gif'; }
    return { u8: u8, mime: mime, ext: ext };
  }
  function findMediaTool(kind) {
    var foot = document.querySelector('div.chat-foot-tool');
    var icons = foot ? Array.prototype.slice.call(foot.querySelectorAll('span.tool-icon[clstag],span.tool-icon')) : [];
    var kw = kind === 'video' ? /video|视频/i : /image|pic|photo|图片/i;
    for (var i = 0; i < icons.length; i++) {
      var x = icons[i];
      var sig = T(x.getAttribute('clstag')) + ' ' + T(x.title) + ' ' + T(x.getAttribute('aria-label')) + ' ' + T(x.innerText);
      if (kw.test(sig)) return x;
    }
    var idx = kind === 'video' ? 2 : 1;
    if (icons[idx]) return icons[idx];
    return null;
  }
  function findMediaInput(kind) {
    var fi = document.querySelector('input.FORM_INPUT');
    if (fi) return fi;
    var all = Array.prototype.slice.call(document.querySelectorAll('input[type="file"]'));
    var kw = kind === 'video' ? /video|mp4|mov/i : /image|png|jpe?g|gif/i;
    for (var i = 0; i < all.length; i++) {
      if (kw.test(String(all[i].accept || ''))) return all[i];
    }
    return all[0] || null;
  }
  function injectFileToFormInput(opts) {
    var parsed = parseDataUrl(opts.dataUrl, opts.maxBytes);
    if (parsed.error) return Promise.resolve({ ok: false, confirmed: false, error: parsed.error });
    var isVideo = opts.kind === 'video';
    if (isVideo && parsed.mime !== 'video/mp4' && parsed.mime !== 'video/quicktime') {
      return Promise.resolve({ ok: false, confirmed: false, error: '只支持 mp4/mov 视频' });
    }
    if (!isVideo && parsed.mime.indexOf('image/') !== 0) {
      return Promise.resolve({ ok: false, confirmed: false, error: '只支持常见图片格式' });
    }
    var before = messages();
    var countBefore = before.ok ? (before.messages || []).length : 0;
    var tool = findMediaTool(opts.kind);
    var input = findMediaInput(opts.kind);
    if (!tool && !input) {
      return Promise.resolve({ ok: false, confirmed: false, error: isVideo ? '未找到视频上传入口' : '未找到图片上传入口' });
    }

    var proto = HTMLInputElement.prototype;
    var origClick = proto.click;
    var restored = false;
    function restoreClick() {
      if (restored) return;
      restored = true;
      try { proto.click = origClick; } catch (e) {}
    }
    var guardTimer = setTimeout(restoreClick, 8000);
    try {
      if (tool) {
        proto.click = function () {
          try {
            if (this && ((this.classList && this.classList.contains('FORM_INPUT')) || this.type === 'file')) return;
          } catch (e) {}
          return origClick.apply(this, arguments);
        };
        fire(tool);
      }
      return sleep(120).then(function () {
        var ins = findMediaInput(opts.kind);
        if (!ins) {
          clearTimeout(guardTimer);
          restoreClick();
          return { ok: false, confirmed: false, error: isVideo ? '未找到视频文件控件' : '未找到图片文件控件' };
        }
        var baseName = T(opts.fileName).replace(/\.[^.]+$/, '') || (isVideo ? '京东_视频' : '京东_图片');
        var file = new File([parsed.u8], baseName + '.' + parsed.ext, { type: parsed.mime });
        var dt = null;
        try { dt = new DataTransfer(); } catch (e) { dt = null; }
        if (dt) {
          dt.items.add(file);
          ins.files = dt.files;
        } else {
          try { Object.defineProperty(ins, 'files', { value: { 0: file, length: 1 }, configurable: true }); } catch (e) {}
        }
        clearTimeout(guardTimer);
        restoreClick();
        ins.dispatchEvent(new Event('change', { bubbles: true }));
        var started = Date.now();
        return (function poll() {
          var now = messages();
          var arr = now.ok ? (now.messages || []) : [];
          var tail = arr[arr.length - 1];
          if (arr.length > countBefore && tail && tail.role === 'seller') {
            return { ok: true, confirmed: true, delivered: true, via: 'form', elapsed: Date.now() - started };
          }
          if (Date.now() - started > 8000) {
            return { ok: false, confirmed: false, error: '媒体上传后 8 秒内未检测到回显' };
          }
          return sleep(300).then(poll);
        })();
      });
    } catch (e) {
      clearTimeout(guardTimer);
      restoreClick();
      return Promise.resolve({ ok: false, confirmed: false, error: String(e && e.message || e) });
    }
  }
  function sendImage(payload) {
    payload = payload || {};
    var chatId = T(payload.chatId);
    if (payload.respectHuman !== false && presence().humanActive) {
      return Promise.resolve({ ok: false, skipped: true, error: '检测到人工正在操作，本轮已避让' });
    }
    var prepare = (chatId && !sameUid(chatId, currentChat)) ? open(chatId) : Promise.resolve({ ok: true, chatId: currentChat });
    return prepare.then(function (opened) {
      if (!opened || !opened.ok) return { ok: false, confirmed: false, error: (opened && opened.error) || '会话未确认' };
      var url = T(payload.url);
      if (url && /^https:\/\//.test(url) && window.session && typeof window.session.createMessage === 'function' && typeof window.session.send === 'function') {
        var cid = customerId() || currentChat;
        var mid = 'm' + Date.now() + Math.floor(Math.random() * 1000);
        var body = { process: 100, error: false, folder: '', status: 'up', url: url, width: 150, height: 150 };
        var m = window.session.createMessage('image', body, { id: mid }, cid);
        if (!m) return { ok: false, confirmed: false, error: 'createMessage 返回为空' };
        return Promise.resolve(window.session.send(m)).then(function (r) {
          return { ok: true, confirmed: true, delivered: true, via: 'sdk', raw: r };
        }).catch(function (e) {
          return { ok: false, confirmed: false, error: String(e && e.message || e) };
        });
      }
      if (!payload.dataUrl) return { ok: false, confirmed: false, error: '缺少图片内容' };
      return injectFileToFormInput({ kind: 'image', dataUrl: payload.dataUrl, fileName: payload.fileName || '京东_图片', maxBytes: MAX_IMAGE_BYTES });
    });
  }
  function sendVideo(payload) {
    payload = payload || {};
    var chatId = T(payload.chatId);
    if (payload.respectHuman !== false && presence().humanActive) {
      return Promise.resolve({ ok: false, skipped: true, error: '检测到人工正在操作，本轮已避让' });
    }
    if (!payload.dataUrl) return Promise.resolve({ ok: false, confirmed: false, error: '缺少视频内容' });
    var prepare = (chatId && !sameUid(chatId, currentChat)) ? open(chatId) : Promise.resolve({ ok: true, chatId: currentChat });
    return prepare.then(function (opened) {
      if (!opened || !opened.ok) return { ok: false, confirmed: false, error: (opened && opened.error) || '会话未确认' };
      return injectFileToFormInput({ kind: 'video', dataUrl: payload.dataUrl, fileName: payload.fileName || '京东_视频', maxBytes: MAX_VIDEO_BYTES });
    });
  }

  // ---------- 8. 避让人工 ----------
  function presence() {
    var idle = lastHumanAt ? Date.now() - lastHumanAt : Infinity;
    return { lastHumanAt: lastHumanAt, idleMs: idle, humanActive: idle < HUMAN_IDLE_MS };
  }

  // ---------- 9. 接待状态（WebSocket 协议优先 + DOM 兜底，对齐 vendor/jd/171）----------
  function statusInfo() {
    var el = document.querySelector('.ehead-user-status,.user-status-wrap,[class*="user-status"]');
    var raw = S((el && (String(el.className || '') + ' ' + (el.innerText || el.textContent || ''))) || '');
    var body = '';
    try { body = S(document.body ? String(document.body.innerText || document.body.textContent || '').slice(0, 800) : ''); } catch (e) {}
    var href = String(location.href || '');
    var loginExpired = /passport\.jd\.com|\/uc\/login/i.test(href) || /登录已失效|请重新登录|扫码登录/.test(body);
    var loadFailed = !loginExpired && /由于网络原因.{0,12}页面加载失败|页面加载失败.{0,12}请刷新页面重试|加载失败，请刷新/.test(body);
    var networkError = loadFailed || /网络异常|连接已断开|重连失败/.test(body);
    var offline = /挂起状态无法接收消息|挂起|离线|忙碌|offline|busy|suspend/i.test(raw) || /挂起状态无法接收消息/.test(body);
    return { onlineStatus: offline ? 2 : 1, raw: raw.slice(0, 80), loginExpired: loginExpired, loadFailed: loadFailed, networkError: networkError };
  }
  function clickRefresh() {
    try {
      var st = statusInfo();
      if (!st.loadFailed) return { ok: false, reason: 'not_load_failed' };
      var nodes = document.querySelectorAll ? Array.prototype.slice.call(document.querySelectorAll('button, a, [role="button"], span, div')) : [];
      var best = null, bestArea = Infinity;
      for (var i = 0; i < nodes.length; i++) {
        var el = nodes[i];
        if (!visible(el)) continue;
        var txt = S(el.innerText || el.textContent || '');
        if (!/^(刷新|刷新页面|重新加载)$/.test(txt)) continue;
        var r = el.getBoundingClientRect ? el.getBoundingClientRect() : { width: 100, height: 40 };
        var area = (r.width || 0) * (r.height || 0);
        if (!best || (area > 0 && area < bestArea)) {
          best = el;
          bestArea = area > 0 ? area : bestArea;
        }
      }
      if (!best) return { ok: false, reason: 'no_button' };
      fire(best);
      return { ok: true, clicked: true };
    } catch (e) { return { ok: false, error: String(e && e.message || e) }; }
  }
  function status() {
    try {
      var s = statusInfo();
      var ws = window.__jdWsActive;
      return {
        ok: true,
        online: s.onlineStatus === 1,
        onlineStatus: s.onlineStatus,
        raw: s.raw,
        loginExpired: s.loginExpired,
        loadFailed: s.loadFailed,
        networkError: s.networkError,
        wsReady: !!(ws && ws.readyState === 1)
      };
    } catch (e) { return { ok: false, error: String(e && e.message || e) }; }
  }
  function rid() {
    try { if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') return crypto.randomUUID().replace(/-/g, ''); } catch (e) {}
    return String(Date.now()) + Math.floor(Math.random() * 1e9);
  }
  function parseWsData(data) {
    if (typeof data === 'string') return Promise.resolve(JSON.parse(data));
    if (typeof Blob !== 'undefined' && data instanceof Blob) return data.text().then(function (txt) { return JSON.parse(txt); });
    if (typeof ArrayBuffer !== 'undefined' && data instanceof ArrayBuffer) return Promise.resolve(JSON.parse(new TextDecoder().decode(data)));
    return Promise.resolve(JSON.parse(String(data)));
  }
  function waitWsMessage(socket, match, timeout) {
    return new Promise(function (resolve, reject) {
      var finished = false;
      var timer = setTimeout(function () {
        if (finished) return;
        finished = true;
        socket.removeEventListener('message', onMsg);
        reject(new Error('等待京东WebSocket返回超时'));
      }, timeout);
      function onMsg(ev) {
        parseWsData(ev.data).then(function (msg) {
          if (finished || !match(msg)) return;
          finished = true;
          clearTimeout(timer);
          socket.removeEventListener('message', onMsg);
          resolve(msg);
        }).catch(function () {});
      }
      socket.addEventListener('message', onMsg);
    });
  }
  function wsGetCheckin() {
    return fetch('/workbench/checkin.json?presence=1&client=openweb&version=2.6.3', {
      method: 'GET', credentials: 'include', cache: 'no-store',
      headers: { Accept: 'application/json, text/plain, */*', 'X-Requested-With': 'XMLHttpRequest' }
    }).then(function (r) {
      return r.text().then(function (text) {
        var j = null;
        try { j = JSON.parse(text); } catch (e) {}
        if (!r.ok || !j || Number(j.code) !== 412000 || !j.data) throw new Error('checkin失败');
        return j.data;
      });
    });
  }
  function wsReadStatus(socket, pin, aid) {
    var mid = rid();
    var p = waitWsMessage(socket, function (m) {
      return m && m.type === 'status' && m.id === mid && Array.isArray(m.body);
    }, 2000);
    socket.send(JSON.stringify({
      id: mid, aid: aid, lang: 'zh_CN', timestamp: Date.now(),
      from: { app: 'im.waiter', pin: pin, art: 'customerGroupMsg', clientType: 'comet' },
      type: 'status', body: [{ app: 'im.waiter', pin: pin }]
    }));
    return p.then(function (res) {
      var cur = null;
      for (var i = 0; i < res.body.length; i++) {
        if (res.body[i] && res.body[i].pin === pin) { cur = res.body[i]; break; }
      }
      if (!cur || cur.status === undefined) throw new Error('京东状态查询未返回当前客服status');
      return Number(cur.status);
    });
  }
  function setStatusViaWs(want) {
    var socket = window.__jdWsActive;
    if (!socket || socket.readyState !== 1) return Promise.resolve(null);
    return wsGetCheckin().then(function (checkin) {
      var pin = T(checkin.pin), aid = T(checkin.aid);
      if (!pin || !aid) throw new Error('checkin缺少pin或aid');
      return wsReadStatus(socket, pin, aid).then(function (before) {
        if (Number(before) === want) {
          return { ok: true, data: { effective: true, already: true, before: before, onlineStatus: before, via: 'ws' } };
        }
        var switchId = rid();
        var ackP = waitWsMessage(socket, function (m) {
          return m && m.type === 'shop_message_ack' && m.id === switchId && m.body && m.body.type === 'waiter_status_switch';
        }, 2000);
        socket.send(JSON.stringify({
          id: switchId, aid: aid, lang: 'zh_CN', timestamp: Date.now(),
          from: { app: 'im.waiter', pin: pin, art: 'customerGroupMsg', clientType: 'comet' },
          type: 'waiter_status_switch', body: { s: want }
        }));
        return ackP.then(function () { return sleep(500); }).then(function () {
          return wsReadStatus(socket, pin, aid);
        }).then(function (after) {
          var ok = Number(after) === want;
          return {
            ok: ok,
            data: { effective: ok, before: before, onlineStatus: Number(after), via: 'ws' },
            error: ok ? null : '状态回读不一致'
          };
        });
      });
    }).catch(function () { return null; });
  }
  function setStatusViaDom(want) {
    var cur = statusInfo();
    if (cur.onlineStatus === want) return Promise.resolve({ ok: true, data: { effective: true, already: true, onlineStatus: want, via: 'dom' } });
    var trigger = document.querySelector('#t-body_header .user-status-wrap img,.ehead-user-status img,.user-status-wrap img,span.menu-item-icon img,.user-status-wrap,.ehead-user-status');
    if (!trigger) return Promise.resolve({ ok: false, error: '未找到客服状态入口' });
    fire(trigger);
    return sleep(400).then(function () {
      var label = want === 1 ? '在线' : '离线';
      var cands = Array.prototype.slice.call(document.querySelectorAll('span,div,li,button,a')).filter(visible);
      var hit = cands.find(function (x) { var t = T(x.innerText || x.textContent); return t === label || t === '设为' + label || t === '切换' + label; });
      if (!hit && want === 2) hit = cands.find(function (x) { var t = T(x.innerText || x.textContent); return t === '挂起'; });
      if (!hit) {
        var icons = document.querySelectorAll('span.menu-item-icon img');
        hit = want === 1 ? icons[0] : (icons[1] || icons[icons.length - 1]);
      }
      if (!hit) return { ok: false, error: '未找到状态选项：' + label };
      fire(hit);
      return sleep(600).then(function () {
        var after = statusInfo();
        var ok = after.onlineStatus === want;
        return { ok: ok, data: { effective: ok, before: cur.onlineStatus, onlineStatus: after.onlineStatus, via: 'dom' }, error: ok ? null : '状态切换未生效' };
      });
    });
  }
  function setStatus(payload) {
    try {
      if (!payload || payload.confirm !== true) return Promise.resolve({ ok: false, error: '切换在线状态需要确认' });
      var want = (payload.status === 1 || payload.status === '1' || payload.status === 'online') ? 1 : 2;
      return setStatusViaWs(want).then(function (wsRes) {
        if (wsRes) return wsRes;
        return setStatusViaDom(want);
      });
    } catch (e) { return Promise.resolve({ ok: false, error: String(e && e.message || e) }); }
  }

  // ---------- 10. 转接子账号（对齐 zhike-rea L34166-34183）----------
  function closeTransferModal() {
    try {
      var m = document.querySelector('#t-c_model');
      if (!m) return false;
      if (!(m.querySelector('.m-transfer-suc') || m.querySelector('.m-transfer-fail') || m.querySelector('.m-transfer-w'))) return false;
      var btn = m.querySelector('#t-btn');
      if (btn) fire(btn);
      return true;
    } catch (e) { return false; }
  }
  function findTransferButton() {
    var b = document.querySelector('div.chat-head-function > span > span');
    if (b && visible(b)) return b;
    var all = Array.prototype.slice.call(document.querySelectorAll('span,div,button,a')).filter(visible);
    return all.find(function (e) {
      var t = S(e.innerText || e.textContent).replace(/\s+/g, '');
      return t === '转接客户' || t === '转接账号' || t === '转接';
    }) || null;
  }
  function openTransferPanel() {
    closeTransferModal();
    var p = document.querySelector('.chat-transfer-w');
    if (p && visible(p)) return Promise.resolve({ panel: p, openedByUs: false });
    var btn = findTransferButton();
    if (!btn) return Promise.resolve({ panel: null, error: '未找到转接入口' });
    fire(btn);
    var started = Date.now();
    return (function poll() {
      var panel = document.querySelector('.chat-transfer-w');
      if (panel && visible(panel)) return Promise.resolve({ panel: panel, openedByUs: true });
      if (Date.now() - started > 2000) return Promise.resolve({ panel: null, error: '转接面板未打开' });
      return sleep(100).then(poll);
    })();
  }
  function closeTransferPanel() {
    var closeBtn = document.querySelector('.chat-transfer-w .close,.chat-transfer-w [class*="close"],#t-c_model .close');
    if (closeBtn && visible(closeBtn)) fire(closeBtn);
  }
  function staff() {
    return openTransferPanel().then(function (r) {
      if (!r.panel) return { ok: false, error: r.error || '无法读取转接客服列表' };
      var rows = Array.prototype.slice.call(r.panel.querySelectorAll('.transfer-list-item'));
      var out = [], seen = Object.create(null);
      for (var i = 0; i < rows.length; i++) {
        var row = rows[i];
        var name = S(row.getAttribute('data-name') || row.innerText || row.textContent).slice(0, 40);
        if (!name) continue;
        var id = T(row.getAttribute('data-id') || row.getAttribute('data-pin') || name).slice(0, 60);
        if (seen[id]) continue;
        seen[id] = 1;
        var offline = String(row.className || '').indexOf('transfer-list-item__grey') >= 0;
        out.push({ id: id, name: name, status: offline ? 0 : 1, current: 0, max: 0, self: false });
      }
      if (r.openedByUs) closeTransferPanel();
      return { ok: true, data: out };
    });
  }
  function transfer(payload) {
    payload = payload || {};
    if (payload.confirm !== true) return Promise.resolve({ ok: false, error: '转接需要确认' });
    var chatId = T(payload.chatId);
    var targetName = S(payload.staffName || payload.staffId).replace(/\s+/g, '');
    if (!targetName) return Promise.resolve({ ok: false, error: '目标客服不能为空' });
    var prepare = (chatId && !sameUid(chatId, currentChat)) ? open(chatId) : Promise.resolve({ ok: true, chatId: currentChat });
    return prepare.then(function (opened) {
      if (!opened || !opened.ok) return { ok: false, error: (opened && opened.error) || '会话未确认' };
      return openTransferPanel();
    }).then(function (r) {
      if (!r || !r.panel) return { ok: false, error: (r && r.error) || '打开转接面板失败' };
      var panel = r.panel;
      var ins = Array.prototype.slice.call(panel.querySelectorAll('input'));
      var input = ins.find(function (e) {
        var ph = T(e.getAttribute('placeholder'));
        return ph.indexOf('客服账号') >= 0 || ph.indexOf('账号') >= 0;
      }) || ins.find(function (e) {
        return String(e.className || '').indexOf('m_input-spec') >= 0;
      }) || ins[0];
      if (input) setNativeInput(input, targetName);
      return sleep(150).then(function () {
        var rows = Array.prototype.slice.call(panel.querySelectorAll('.transfer-list-item'));
        var hit = null, greyHit = null;
        for (var i = 0; i < rows.length; i++) {
          var txt = S(rows[i].innerText || rows[i].textContent).replace(/\s+/g, '');
          var idAttr = T(rows[i].getAttribute('data-id') || rows[i].getAttribute('data-pin')).replace(/\s+/g, '');
          if (txt.indexOf(targetName) < 0 && idAttr !== targetName) continue;
          if (String(rows[i].className || '').indexOf('transfer-list-item__grey') >= 0) {
            if (!greyHit) greyHit = rows[i];
            continue;
          }
          hit = rows[i];
          break;
        }
        if (!hit && greyHit) return { ok: false, error: '目标客服忙碌或不在线（列表灰色），已跳过' };
        if (!hit) {
          var nodes = Array.prototype.slice.call((panel.querySelector('.chat-transfer-list') || panel).querySelectorAll('div,span,li,button,a,label'));
          var textNode = nodes.find(function (n) { return S(n.innerText || n.textContent).replace(/\s+/g, '').indexOf(targetName) >= 0; });
          if (textNode) {
            var cur = textNode;
            while (cur && cur.parentElement && !(cur.classList && (cur.classList.contains('transfer-list-item') || cur.classList.contains('m-transfer-item') || cur.classList.contains('c_collaspse-item')))) {
              cur = cur.parentElement;
            }
            hit = cur || textNode;
          }
        }
        if (!hit) return { ok: false, error: '转接列表里找不到该账号' };
        fire(hit);
        var waitConfirmStarted = Date.now();
        return (function waitConfirm() {
          var root = document.querySelector('#t-c_model') || document;
          var okBtn = Array.prototype.slice.call(root.querySelectorAll('button,span,div,a')).find(function (n) {
            return visible(n) && S(n.innerText || n.textContent).replace(/\s+/g, '') === '确定';
          });
          if (okBtn) {
            fire(okBtn);
            var resStarted = Date.now();
            return (function waitResult() {
              if (document.querySelector('.m-transfer-suc')) {
                closeTransferModal();
                return { ok: true, data: { transferred: true } };
              }
              var fail = document.querySelector('.m-transfer-fail');
              if (fail) {
                var ft = S(fail.innerText || fail.textContent);
                if (ft && ft.slice(-3) !== '...') {
                  closeTransferModal();
                  return { ok: false, error: ft };
                }
              }
              if (Date.now() - resStarted > 5000) return { ok: false, error: '等待转接结果超时' };
              return sleep(120).then(waitResult);
            })();
          }
          if (Date.now() - waitConfirmStarted > 2500) return { ok: false, error: '未出现转接确定按钮' };
          return sleep(100).then(waitConfirm);
        })();
      });
    });
  }

  // ---------- 11. 弹窗清障 & 收起快捷回复板块（对齐 L34108 / L34310 / L34327）----------
  function dismissPopups() {
    var closed = 0;
    var DANGER = /退款|售后|退货|换货|打款|改地址|地址|收件|转接|确认提交|删除|下架|同意|拒绝|支付|授权|拦截|取消订单/;
    var SAFE = /^(知道了|我知道了|不再提示|跳过|下次再说|关闭|暂不开启)$/;
    try {
      // 1) 收起右侧快捷回复板块（当分割线可视时点击工具栏 svg）
      var divider = document.querySelector('.resize-divider.phrase-divider');
      if (divider && visible(divider)) {
        var svg = document.querySelector('div.chat-foot-tool_right span > i > svg, div.chat-foot-tool_right svg');
        if (svg && visible(svg)) {
          fire(svg);
          closed++;
        }
      }
      // 2) 关闭转接残留结果弹层
      if (closeTransferModal()) closed++;
      // 3) 仅关闭白名单引导/公告浮层；遇到资金/售后/地址/转接文本整块跳过
      var dialogs = Array.prototype.slice.call(document.querySelectorAll('[role="dialog"],[class*="modal"],[class*="dialog"],[class*="popup"],[class*="guide"],[class*="notice"]'));
      for (var i = 0; i < dialogs.length && closed < 4; i++) {
        var d = dialogs[i];
        if (!visible(d)) continue;
        var text = S(d.innerText || d.textContent).slice(0, 800);
        if (!text || DANGER.test(text)) continue;
        var btns = Array.prototype.slice.call(d.querySelectorAll('button,a,span,[role="button"]'));
        for (var j = 0; j < btns.length; j++) {
          var label = S(btns[j].innerText || btns[j].textContent).replace(/\s+/g, '');
          if (visible(btns[j]) && SAFE.test(label)) {
            fire(btns[j]);
            closed++;
            break;
          }
        }
      }
      return { ok: true, closed: closed };
    } catch (e) { return { ok: false, error: String(e && e.message || e) }; }
  }

  // ---------- 12. 订单 / 浏览足迹 / 物流 / 商品 / 助手刷新 ----------
  function ctxFor(chatId) {
    var key = norm(chatId) || currentCtxKey();
    return sessionCtxMap[key] || sessionCtxMap[currentCtxKey()] || { orders: [], browsing: [], currentProduct: null, user: null };
  }
  function orders(chatId) {
    try {
      var ctx = ctxFor(chatId);
      return { ok: true, data: { total: ctx.orders.length, orders: ctx.orders.slice(0, 20) } };
    } catch (e) { return { ok: false, error: String(e && e.message || e) }; }
  }
  function browsing(chatId) {
    try {
      var ctx = ctxFor(chatId);
      return { ok: true, data: { browsing: ctx.browsing.slice(0, 10), currentProduct: ctx.currentProduct, user: ctx.user } };
    } catch (e) { return { ok: false, error: String(e && e.message || e) }; }
  }
  function logistics(orderId) {
    try {
      var want = T(orderId);
      if (!want) return { ok: false, error: '订单号为空' };
      var keys = Object.keys(sessionCtxMap);
      for (var i = 0; i < keys.length; i++) {
        var arr = sessionCtxMap[keys[i]].orders || [];
        for (var j = 0; j < arr.length; j++) {
          if (arr[j].orderId === want) {
            var o = arr[j];
            return {
              ok: true,
              data: {
                orderId: o.orderId,
                shipped: !!(o.trackingNumber || (o.tracks && o.tracks.length)),
                company: o.company || '',
                trackingNumber: o.trackingNumber || '',
                traces: o.tracks || []
              }
            };
          }
        }
      }
      return { ok: true, data: { orderId: want, shipped: false, company: '', trackingNumber: '', traces: [] } };
    } catch (e) { return { ok: false, error: String(e && e.message || e) }; }
  }
  function collectGoodsFromDocs() {
    var docs = [document];
    Array.prototype.slice.call(document.querySelectorAll('iframe')).forEach(function (f) {
      try { if (f.contentDocument) docs.push(f.contentDocument); } catch (e) {}
    });
    for (var d = 0; d < docs.length; d++) {
      try {
        var box = docs[d].querySelector('div.goods');
        if (!box) continue;
        var items = Array.prototype.slice.call(box.querySelectorAll('[data-pid],[data-sku],[class*="goods-item"],li,tr'));
        for (var i = 0; i < items.length; i++) {
          var el = items[i];
          var pid = T(el.getAttribute('data-pid') || el.getAttribute('data-sku') || '');
          if (!pid) {
            var link = el.querySelector('a[href*="item.jd.com"]');
            var m = link && String(link.href || '').match(/item\.jd\.com\/(\d+)/);
            if (m) pid = m[1];
          }
          var nameEl = el.querySelector('[class*="name"],[class*="title"],a') || el;
          var priceEl = el.querySelector('[class*="price"]');
          var name = S(nameEl.innerText || nameEl.textContent).slice(0, 120);
          var price = S(priceEl ? (priceEl.innerText || priceEl.textContent) : '').slice(0, 30);
          if (pid && name) saveProduct({ pid: pid, name: name, price: price });
        }
      } catch (e) {}
    }
  }
  function products(keyword) {
    try {
      collectGoodsFromDocs();
      var kw = S(keyword).toLowerCase();
      var list = productOrder.map(function (id) { return productMap[id]; }).filter(Boolean);
      if (kw) {
        list = list.filter(function (p) {
          return p.name.toLowerCase().indexOf(kw) >= 0 || p.id.toLowerCase().indexOf(kw) >= 0 ||
            (p.brandName && p.brandName.toLowerCase().indexOf(kw) >= 0);
        });
      }
      return { ok: true, data: list.slice(0, 50) };
    } catch (e) { return { ok: false, error: String(e && e.message || e) }; }
  }
  function productDetail(pid) {
    try {
      var p = productMap[T(pid)];
      if (!p) return { ok: false, error: '未找到该商品详情（请先在工作台查看或同步商品）' };
      return { ok: true, data: p };
    } catch (e) { return { ok: false, error: String(e && e.message || e) }; }
  }
  function refreshAssistant() {
    try {
      var list = Array.prototype.slice.call(document.querySelectorAll('span.plugin-name-refresh')).filter(visible);
      if (!list[0]) return { ok: false, error: '未找到客服助手刷新按钮' };
      fire(list[0]);
      return { ok: true };
    } catch (e) { return { ok: false, error: String(e && e.message || e) }; }
  }
  var assistantOpening = null;
  function openAssistant() {
    if (assistantOpening) return assistantOpening;
    try {
      var existing = document.querySelector('div[title="客服助手"], [title="客服助手"]');
      if (existing) {
        var cls = String(existing.className || '') + ' ' + String((existing.parentElement && existing.parentElement.className) || '');
        if (visible(existing) && !/(active|current|select)/i.test(cls)) fire(existing);
        installHalleyObserver();
        return Promise.resolve({ ok: true, already: true });
      }
      var addBtn = document.querySelector('span.plugin-name-add, [class*="plugin-name-add"]');
      if (!addBtn) {
        var expandBtn = document.querySelector('[class*="plugin"][class*="expand"], [class*="plug"][class*="toggle"], [title*="展开插件"], [title*="展开助手"]');
        if (expandBtn && visible(expandBtn)) {
          fire(expandBtn);
          return Promise.resolve({ ok: false, reason: 'not_ready', expanded: true });
        }
        return Promise.resolve({ ok: false, reason: 'not_ready', error: '未找到客服助手添加入口' });
      }
      fire(addBtn);
      var p = sleep(600).then(function () {
        var items = Array.prototype.slice.call(document.querySelectorAll('div.allplug-list-name.line-clamp-2, [class*="allplug-list-name"], [class*="plug-list-name"], [class*="plugin-list"] div'));
        var hit = items.find(function (x) { return S(x.innerText || x.textContent) === '客服助手' && /allplug-list-name/i.test(String(x.className || '')); }) ||
          items.find(function (x) { return S(x.innerText || x.textContent) === '客服助手'; });
        if (hit) fire(hit);
        return sleep(450).then(function () {
          var closeBtn = document.querySelector('div.c_model-head-close > svg') ||
            document.querySelector('div.c_model-head-close') ||
            document.querySelector('[class*="model-head-close"] svg') ||
            document.querySelector('[class*="model-head-close"]');
          if (closeBtn) fire(closeBtn);
          installHalleyObserver();
          return { ok: !!hit, added: !!hit, reason: hit ? '' : 'not_found' };
        });
      }).then(function (res) {
        if (assistantOpening === p) assistantOpening = null;
        return res;
      }, function (err) {
        if (assistantOpening === p) assistantOpening = null;
        return { ok: false, error: String(err && err.message || err) };
      });
      assistantOpening = p;
      return p;
    } catch (e) {
      assistantOpening = null;
      return Promise.resolve({ ok: false, error: String(e && e.message || e) });
    }
  }
  function openGoodsTab() {
    try {
      installHalleyObserver();
      if (document.querySelector('div.goods')) return { ok: true, already: true };
      var docs = [document];
      Array.prototype.slice.call(document.querySelectorAll('iframe')).forEach(function (f) {
        try { if (f.contentDocument) docs.push(f.contentDocument); } catch (e) {}
      });
      for (var d = 0; d < docs.length; d++) {
        var links = Array.prototype.slice.call(docs[d].querySelectorAll('div.tab .tab-item a'));
        var hit = links.find(function (el) {
          var t = S(el.innerText || el.textContent).replace(/\s+/g, '');
          var href = el.getAttribute('href') || el.href || '';
          return t === '商品' || /\/newGoods(?:[?#]|$)/.test(href);
        });
        if (hit) { fire(hit); return { ok: true }; }
      }
      for (var r = 0; r < docs.length; r++) {
        try {
          var app = docs[r].querySelector('#app');
          var vm = app && app.__vue__;
          if (vm && vm.$router && typeof vm.$router.push === 'function') {
            vm.$router.push('/newGoods');
            return { ok: true, routed: true };
          }
        } catch (e) {}
      }
      return { ok: false, error: '未找到商品标签页' };
    } catch (e) { return { ok: false, error: String(e && e.message || e) }; }
  }
  function tryPaginateGoods() {
    var docs = [document];
    Array.prototype.slice.call(document.querySelectorAll('iframe')).forEach(function (f) {
      try { if (f.contentDocument) docs.push(f.contentDocument); } catch (e) {}
    });
    for (var d = 0; d < docs.length; d++) {
      try {
        var box = docs[d].querySelector('div.goods') || docs[d];
        var next = box.querySelector('.ant-pagination-next:not(.ant-pagination-disabled) button, .ant-pagination-next:not(.ant-pagination-disabled), [class*="page-next"]:not([class*="disabled"]), [aria-label="下一页"]:not(:disabled)');
        if (next && !next.disabled) { fire(next); return true; }
        var scroller = docs[d].querySelector('div.goods');
        if (scroller && scroller.scrollHeight > scroller.clientHeight + 40 && scroller.scrollTop + scroller.clientHeight < scroller.scrollHeight - 10) {
          scroller.scrollTop = scroller.scrollHeight;
          return true;
        }
      } catch (e) {}
    }
    return false;
  }
  function syncProducts(opts) {
    try {
      var o = opts && typeof opts === 'object' ? opts : {};
      var limit = Math.max(1, Math.min(50, Number(o.limit) || 20));
      var paginate = o.paginate !== false;
      var maxPages = Math.max(1, Math.min(5, Number(o.maxPages) || 2));
      var callStartedAt = Date.now();
      var diag = { limit: limit, refresh: !!o.refresh, cacheHit: false, cacheCount: productOrder.length, openedGoodsTab: false, pages: 0, paginationTried: false, timedOut: false, reason: '' };
      function packResult(out, reason) {
        var data = Array.isArray(out) ? out : [];
        diag.reason = reason;
        diag.resultCount = productOrder.length;
        diag.returned = Math.min(data.length, limit);
        diag.elapsedMs = Date.now() - callStartedAt;
        return { ok: true, data: data.slice(0, limit), diag: diag };
      }
      installHalleyObserver();
      collectGoodsFromDocs();
      if (productOrder.length > 0 && !o.refresh) {
        var cached = productOrder.map(function (id) { return productMap[id]; }).filter(Boolean);
        diag.cacheHit = true;
        return Promise.resolve(packResult(cached, 'cache'));
      }
      var ensureReady = o.openAssistant === true ? openAssistant().catch(function () { return null; }) : Promise.resolve(null);
      return ensureReady.then(function () {
        installHalleyObserver();
        var opened = openGoodsTab();
        diag.openedGoodsTab = !!(opened && opened.ok);
        diag.goodsRouted = !!(opened && opened.routed);
        if (opened && opened.error) diag.goodsTabError = String(opened.error).slice(0, 120);
        var waitMs = Math.max(800, Math.min(8000, Number(o.waitMs) || 4500));
        var startedAt = Date.now(), deadline = startedAt + waitMs, refreshed = false;
        return new Promise(function (resolve) {
          function finishWithPagination() {
            var pagesDone = 1;
            diag.pages = pagesDone;
            function stepPage() {
              try { installHalleyObserver(); collectGoodsFromDocs(); } catch (e) {}
              if (!paginate || pagesDone >= maxPages || productOrder.length >= limit) {
                var out = productOrder.map(function (id) { return productMap[id]; }).filter(Boolean);
                resolve(packResult(out, productOrder.length >= limit ? 'limit' : (!paginate ? 'paginate-off' : 'max-pages')));
                return;
              }
              var prevCount = productOrder.length;
              diag.paginationTried = true;
              if (!tryPaginateGoods()) {
                var out2 = productOrder.map(function (id) { return productMap[id]; }).filter(Boolean);
                resolve(packResult(out2, 'no-next-page'));
                return;
              }
              pagesDone++;
              diag.pages = pagesDone;
              setTimeout(function () {
                try { installHalleyObserver(); collectGoodsFromDocs(); } catch (e) {}
                if (productOrder.length <= prevCount) {
                  var out3 = productOrder.map(function (id) { return productMap[id]; }).filter(Boolean);
                  resolve(packResult(out3, 'no-new-items'));
                  return;
                }
                stepPage();
              }, 600);
            }
            stepPage();
          }
          function tick() {
            try { installHalleyObserver(); collectGoodsFromDocs(); } catch (e) {}
            if (productOrder.length > 0) { finishWithPagination(); return; }
            if (Date.now() >= deadline) {
              var emptyOut = productOrder.map(function (id) { return productMap[id]; }).filter(Boolean);
              diag.timedOut = true;
              resolve(packResult(emptyOut, 'timeout'));
              return;
            }
            if (!refreshed && Date.now() - startedAt >= Math.min(1600, Math.floor(waitMs / 2))) {
              refreshed = true;
              diag.refreshed = true;
              try {
                refreshAssistant();
                var reopened = openGoodsTab();
                if (reopened && reopened.error) diag.goodsTabError = String(reopened.error).slice(0, 120);
              } catch (e) {}
            }
            setTimeout(tick, 400);
          }
          setTimeout(tick, 400);
        });
      });
    } catch (e) { return Promise.resolve({ ok: false, error: String(e && e.message || e) }); }
  }

  // ---------- 13. 能力 / 诊断 ----------
  function capabilities() {
    return {
      aftersale: false,
      aftersaleMonitor: true,
      workOrders: false,
      guard: true,
      im: true,
      http: false,
      orders: true,
      products: true,
      phrases: false,
      transfer: true,
      goodsCard: false,
      images: true,
      remark: false,
      robotClose: true,
      setStatus: true,
      popups: true,
      video: true,
      findBuyerByOrder: false,
      fundActions: false,
      browsing: true,
      logistics: true
    };
  }
  function diagnose() {
    try {
      return {
        ok: true,
        url: location.href,
        version: VERSION,
        list: listRows().length,
        messages: messageRows().length,
        input: !!findEditor(),
        sendBtn: !!findSendButton(),
        status: statusInfo(),
        wsReady: !!(window.__jdWsActive && window.__jdWsActive.readyState === 1),
        current: currentChat,
        customer: customerId() ? 'ok' : 'empty',
        cachedProducts: productOrder.length
      };
    } catch (e) { return { ok: false, error: String(e && e.message || e) }; }
  }

  function shopInfo() {
    var domName = '';
    try {
      var el = document.querySelector('.shop-name,.mall-name,[class*="shopName"],[class*="mallName"]');
      if (el) domName = String(el.innerText || el.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 80);
    } catch (e) {}
    return wsGetCheckin().then(function (c) {
      var pid = String((c && (c.shopId || c.venderId || c.mallId || c.pin)) || '').trim().slice(0, 80);
      var pname = String((c && (c.shopName || c.venderName || c.mallName)) || domName || '').trim().slice(0, 80);
      return { ok: !!(pid || pname), data: { shopId: pid, shopName: pname } };
    }).catch(function () {
      return { ok: !!domName, data: { shopId: '', shopName: domName } };
    });
  }

  window.__sp = {
    version: VERSION,
    platform: 'jd',
    shopInfo: shopInfo,
    collect: collect,
    open: open,
    messages: messages,
    send: send,
    sendImage: sendImage,
    sendVideo: sendVideo,
    imageData: imageData,
    presence: presence,
    status: status,
    clickRefresh: clickRefresh,
    setStatus: setStatus,
    staff: staff,
    transfer: transfer,
    dismissPopups: dismissPopups,
    orders: orders,
    browsing: browsing,
    logistics: logistics,
    products: products,
    syncProducts: syncProducts,
    openAssistant: openAssistant,
    ingestHalley: ingestHalley,
    productDetail: productDetail,
    refreshAssistant: refreshAssistant,
    openGoodsTab: openGoodsTab,
    markPendingHandled: markPendingHandled,
    capabilities: capabilities,
    diagnose: diagnose
  };
  return 'ok:' + VERSION;
})();

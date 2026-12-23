/**
 * 易客 AI · 拼多多页面适配器（注入到平台页面执行）
 *
 * 只做三件事：读会话列表、读当前会话消息、在输入框里发送。
 * 所有选择器都是候选数组，真实页面标定时只需要在控制台调
 *   __sp.configure({ input: ['#真实选择器'] })
 * 然后 __sp.diagnose() 看哪一条命中，不用改代码。
 */
(function () {
  if (window.__sp && window.__sp.version) return 'already:' + window.__sp.version;

  var VERSION = '0.1.0';
  // 平台名与选择器预设由宿主在注入前写入；同一份适配器服务所有平台
  var PLATFORM = window.__YIKE_PLATFORM || 'pdd';
  var PRESETS = window.__YIKE_SELECTORS || {};

  var DEFAULT_SELECTORS = {
    convItem: ['[data-sp="conv"]', '.conversation-item', 'li[class*="conversation"]', '[class*="session-item"]'],
    convTitle: ['[data-sp="conv-title"]', '.conv-title', '[class*="nickname"]', '[class*="user-name"]'],
    convLast: ['[data-sp="conv-last"]', '.conv-last', '[class*="last-msg"]', '[class*="content"]'],
    convUnread: ['[data-sp="conv-unread"]', '.unread', '[class*="unread"]', '[class*="badge"]'],
    msgList: ['[data-sp="messages"]', '.message-list', '[class*="message-list"]', '[class*="chat-content"]'],
    msgItem: ['[data-sp="msg"]', '.msg-item', '[class*="message-item"]', '[class*="msg-item"]'],
    input: ['[data-sp="input"]', 'textarea', '[contenteditable="true"]'],
    sendBtn: ['[data-sp="send"]', '.send-btn', 'button[class*="send"]', '[class*="send-btn"]']
  };

  var SEL = JSON.parse(JSON.stringify(DEFAULT_SELECTORS));
  Object.keys(PRESETS).forEach(function (k) { if (Array.isArray(PRESETS[k])) SEL[k] = PRESETS[k].concat(SEL[k] || []); });
  var currentChat = null;
  // 当前会话在页面上的真实标识（uid/属性），可能和主进程传下来的逻辑 id 不同
  var currentElId = null;
  // 校验时用页面标识：collect 的 id 可能是 uid，也可能是标题，两者都要能对上
  function expectPageId(chatId) { return currentChat === chatId && currentElId ? currentElId : chatId; }
  function selectedChat() {
    var matches = pickAll(SEL.convItem).filter(function(el) {
      return el.classList.contains('active') || el.getAttribute('aria-selected') === 'true';
    });
    return matches.length === 1 ? convId(matches[0]) : null;
  }

  function pick(list) {
    for (var i = 0; i < list.length; i++) {
      var el = document.querySelector(list[i]);
      if (el) return el;
    }
    return null;
  }

  function pickAll(list) {
    for (var i = 0; i < list.length; i++) {
      var els = document.querySelectorAll(list[i]);
      if (els && els.length) return Array.prototype.slice.call(els);
    }
    return [];
  }

  function textOf(root, list) {
    if (!root) return '';
    for (var i = 0; i < list.length; i++) {
      var el = root.querySelector(list[i]);
      if (el && el.textContent) return el.textContent.trim();
    }
    return '';
  }

  // 拼多多客服页是 Vue 应用：chatList 里有真正的会话 uid。按昵称把 uid 对回 DOM 行，
  // 重名买家也能区分；取不到 store 时退回原有属性/昵称逻辑。
  function vueChats() {
    try {
      var root = document.querySelector('#app'), vm = root && root.__vue__;
      var store = vm && vm.$store, state = store && store.state;
      var list = state && (state.chatList || (state.chat && state.chat.chatList));
      return Array.isArray(list) ? list : [];
    } catch (e) { return []; }
  }
  function chatUid(item) {
    var u = item && item.userInfo;
    var id = item && ((u && u.uid) || item.uid || item.chatId || item.id);
    return id == null ? '' : String(id);
  }
  function itemName(item) {
    var u = item && item.userInfo || {}, v = u.nickname || u.nick_name || u.nickName || u.name || '';
    return String(v).replace(/\s+/g, ' ').trim();
  }
  function itemLast(item) {
    var m = item && item.lastMessage || {}, v = m.content || m.summary || '';
    return String(v).replace(/\s+/g, ' ').trim();
  }
  // DOM 标题常带附加标签（如「杨**蕾 下单数(5)」），平台数据里的 nickname 只有「杨**蕾」。
  // 用「相等或互为前缀」判断，避免因标签文本导致匹配不上、会话被当成缺失或重名。
  function nameMatch(domName, listName) {
    var a = String(domName || '').replace(/\s+/g, ' ').trim(), b = String(listName || '').replace(/\s+/g, ' ').trim();
    if (!a || !b) return false;
    return a === b || a.indexOf(b) === 0 || b.indexOf(a) === 0;
  }
  // Native identities are the only authority for reading or sending a PDD thread.
  // Store names and previews can label a list, never authorize an action.
  var uncertainRows = new WeakMap(), uncertainSeq = 0;
  // 真实拼多多客服页（2026-12 标定）：会话行没有 data-uid，平台原生标识在 data-random="<买家uid>-<序号>-<列表名>"；
  // 选中会话在 store.l.selectingChatUid 中是同一个值。消息行是 ul.msg-list > li.onemsg#middlePanel_list_<msg_id>，
  // 每条消息内的组件根带原生 currentuid="<买家uid>"，msg_id 同时存在于 store.chatList[买家].messageList。
  var PDD_RANDOM = /^(\d{1,40})-\d+-\w{1,40}$/;
  function pddRandomUid(value) { var m = typeof value === 'string' && PDD_RANDOM.exec(value); return m ? m[1] : ''; }
  function pddStoreState() {
    try { var root = document.querySelector('#app'), vm = root && root.__vue__; return vm && vm.$store && vm.$store.state || null; } catch (e) { return null; }
  }
  // 中间聊天面板组件（middlePanel）持有平台当前会话 currentUid；store.l.selectingChatUid 只是切换中的临时值，不用。
  function pddPanelVm() {
    var starts = [document.querySelector('#replyTextarea'), document.querySelector('ul.msg-list')];
    for (var i = 0; i < starts.length; i++) for (var n = starts[i]; n; n = n.parentElement) {
      var v = n.__vue__;
      if (v && v.$options && v.$options.name === 'middlePanel') return v;
    }
    return null;
  }
  // 平台自己记录的当前会话；取不到（或格式未知）时返回 null，只作为额外否决证据，不单独授权。
  function pddSelectedUid() {
    try {
      var vm = pddPanelVm(), v = vm && vm.currentUid;
      if (v == null || v === '') return null;
      v = String(v);
      return /^\d{1,40}$/.test(v) ? v : (pddRandomUid(v) || null);
    } catch (e) { return null; }
  }
  // 拼多多「发送」按钮会丢弃非用户点击（isTrusted=false）；输入框回车走平台自己的发送逻辑。
  // Mac 环境下平台按设置只接受 Enter 或 ⌘Enter 之一，两个都派发也只会有一个生效。
  function pddEnter(input, meta) {
    var ev = new KeyboardEvent('keydown', {bubbles:true,cancelable:true,key:'Enter',code:'Enter',keyCode:13,which:13,metaKey:!!meta});
    try { if (ev.keyCode !== 13) Object.defineProperty(ev, 'keyCode', {get:function(){return 13;}}); } catch (e) {}
    try { if (ev.which !== 13) Object.defineProperty(ev, 'which', {get:function(){return 13;}}); } catch (e) {}
    input.dispatchEvent(ev);
  }
  function pddSubmit(input, btn) {
    var vm = pddPanelVm(), text = function() { return String(input.value != null ? input.value : input.textContent || ''); }, before = text();
    if (!vm) { btn.click(); return; }
    try { input.focus({preventScroll:true}); } catch (e) {}
    pddEnter(input, false);
    if (vm.isMacEnv && text() === before) pddEnter(input, true);
  }
  function pddStoreChat(uid) {
    if (!uid) return null;
    var list = vueChats();
    for (var i = 0; i < list.length; i++) if (list[i] && chatUid(list[i]) === uid) return list[i];
    return null;
  }
  function pddStoreMessageIn(chat, mid) {
    var list = chat && Array.isArray(chat.messageList) ? chat.messageList : [];
    for (var i = list.length - 1; i >= 0; i--) if (list[i] && mid && list[i].msg_id != null && list[i].msg_id !== '' && String(list[i].msg_id) === mid) return list[i];
    return null;
  }
  function pddMessageOwners(row) {
    var owners = new Set();
    if (!row || !row.querySelectorAll) return owners;
    [row].concat(Array.from(row.querySelectorAll('[currentuid]'))).forEach(function(n) {
      if (n.hasAttribute('currentuid')) owners.add(n.getAttribute('currentuid'));
    });
    return owners;
  }
  // 一次扫描平台 store 建 msg_id → 买家 uid 索引，避免每条消息都遍历全部会话历史。
  // 同一 msg_id 出现在不同买家下记为 null（冲突），按 mismatch 处理。
  function pddMidOwnerIndex() {
    var index = new Map();
    vueChats().forEach(function(chat) {
      var uid = chatUid(chat), list = chat && Array.isArray(chat.messageList) ? chat.messageList : [];
      if (!uid) return;
      for (var i = 0; i < list.length; i++) {
        var m = list[i];
        if (!m || m.msg_id == null || m.msg_id === '') continue;
        var k = String(m.msg_id);
        if (index.has(k)) { if (index.get(k) !== uid) index.set(k, null); }
        else index.set(k, uid);
      }
    });
    return index;
  }
  // 'ok'：消息内原生 currentuid 或平台 store 证明属于 id；'mismatch'：任一原生证据指向别的买家；'none'：没有原生证据。
  function pddMessageOwnership(row, id, mid, index) {
    if (PLATFORM !== 'pdd') return 'none';
    var owners = pddMessageOwners(row), mine = false;
    if (owners.size && (owners.size !== 1 || !owners.has(id))) return 'mismatch';
    if (mid) {
      if (index) {
        if (index.has(mid)) {
          if (index.get(mid) !== id) return 'mismatch';
          mine = true;
        }
      } else {
        var chats = vueChats();
        for (var i = 0; i < chats.length; i++) {
          if (!pddStoreMessageIn(chats[i], mid)) continue;
          if (chatUid(chats[i]) !== id) return 'mismatch';
          mine = true;
        }
      }
    }
    return owners.size || mine ? 'ok' : 'none';
  }
  function pddStoreMessage(row) {
    var mid = messageId(row), owners = pddMessageOwners(row);
    return mid && owners.size === 1 ? pddStoreMessageIn(pddStoreChat(owners.values().next().value), mid) : null;
  }
  // 拼多多会话行在 mousedown 后才接受 click；只用 click 不会切换会话。合成事件 isTrusted=false，不计为人工操作。
  function pddClick(el) {
    var r = el.getBoundingClientRect ? el.getBoundingClientRect() : {left:0,top:0,width:0,height:0};
    var o = {bubbles:true,cancelable:true,view:window,button:0,clientX:r.left+r.width/2,clientY:r.top+r.height/2};
    ['mousedown','mouseup','click'].forEach(function(type) { el.dispatchEvent(new MouseEvent(type, o)); });
  }
  function stableRowId(el) {
    return el && (el.getAttribute('data-uid') || el.getAttribute('data-chat-id') ||
      el.getAttribute('data-user-id') || el.getAttribute('data-id') ||
      (PLATFORM === 'pdd' ? pddRandomUid(el.getAttribute('data-random')) : '')) || '';
  }
  function pddTags(rows) {
    var people = vueChats().filter(function(v){return v&&typeof v==='object';}).map(function (v) {
      return { uid: chatUid(v), title: itemName(v), last: itemLast(v), skip: Number(v.chat_type_id || v.chatTypeId) === 9 };
    });
    rows.forEach(function (el) {
      el.removeAttribute('data-yike-uid'); el.removeAttribute('data-yike-skip');
      var native = stableRowId(el), title = textOf(el, SEL.convTitle), last = textOf(el, SEL.convLast);
      var matches = people.filter(function (p) { return p.uid && (native ? p.uid === native : nameMatch(title,p.title)); });
      if (!native && matches.length > 1 && last) matches = matches.filter(function (p) { return p.last === last; });
      var unique = new Set(matches.map(function(p){return p.uid;}));
      if (matches.length && matches.every(function(p){return p.skip;})) el.setAttribute('data-yike-skip','1');
      var id = native || (unique.size === 1 ? matches[0].uid : '');
      if (!id) {
        var row = uncertainRows.get(el);
        if (!row || row.title !== title || row.last !== last) {
          row = { id: 'unresolved:' + (++uncertainSeq), title: title, last: last }; uncertainRows.set(el,row);
        }
        id = row.id;
      }
      el.setAttribute('data-yike-uid',id);
    });
    return rows;
  }
  function pddActive(id) {
    if (!id) return false;
    var active = visibleMatches(SEL.convItem).filter(function(el) { return el.classList.contains('active') || el.getAttribute('aria-selected') === 'true'; });
    var platformSelected = pddSelectedUid();
    if (platformSelected && platformSelected !== id) return false;
    return active.length > 0 && active.every(function(el){ return stableRowId(el) === id; });
  }
  // PDD can place an explicit UID on a child of a conversation row (e.g. the avatar).
  // Additional evidence is deliberately for manual reading only, not queue discovery or delivery.
  var pddManualRowSelector = ['div.chat-item-box.transition','[data-sp="conv"]','.conversation-item','li[class*="conversation"]','[class*="session-item"]'].join(',');
  var pddNativeKeys = ['data-uid','data-user-id','data-chat-id','data-conversation-id','data-buyer-uid'];
  var pddNativeSelector = pddNativeKeys.map(function(k) {return '['+k+']';}).join(',');
  function validPddId(id) {
    return typeof id === 'string' && !!id && id.length <= 150 && id.trim() === id && !id.startsWith('unresolved:');
  }
  function pddRowClaims(row, cache) {
    var claims = new Set(), randomUid = pddRandomUid(row.getAttribute('data-random'));
    if (randomUid) claims.add(randomUid);
    [row].concat(Array.from(row.querySelectorAll(pddNativeSelector))).forEach(function(el) {
      if (!shownInPage(el, cache) || el.closest(pddManualRowSelector) !== row) return;
      pddNativeKeys.forEach(function(k) {if (el.hasAttribute(k)) claims.add(el.getAttribute(k));});
    });
    return claims;
  }
  function countBucket(n) {return n > 1 ? 2 : n;}
  function stopPddProof(probe, reason) {if (probe) probe.reason = reason; return null;}
  function verifiedPddActiveRow(expected, probe) {
    var cache = new WeakMap(), candidates = Array.from(document.querySelectorAll(pddManualRowSelector)).filter(function(row) {
      return !row.parentElement?.closest(pddManualRowSelector);
    });
    var rows = candidates.filter(function(row) {return shownInPage(row, cache);});
    var selected = rows.filter(function(row) {
      return row.classList.contains('active') || row.getAttribute('aria-selected') === 'true' || row.getAttribute('data-active') === 'true';
    });
    if (probe) {probe.rows = countBucket(candidates.length); probe.visible = countBucket(rows.length); probe.selected = countBucket(selected.length);}
    if (!candidates.length) return stopPddProof(probe, 'ROWS_UNRECOGNIZED');
    if (!rows.length) return stopPddProof(probe, 'ROWS_HIDDEN');
    if (!selected.length) return stopPddProof(probe, 'ACTIVE_ROW_MISSING');
    if (selected.length !== 1) return stopPddProof(probe, 'ACTIVE_ROWS_MULTIPLE');
    if (selected[0].getAttribute('data-yike-skip') === '1') return stopPddProof(probe, 'UNSUPPORTED_ROW');
    var row = selected[0], claims = pddRowClaims(row, cache), id = claims.values().next().value;
    if (probe) {probe.identities = countBucket(claims.size);probe.activeRow = row;}
    if (!claims.size) return stopPddProof(probe, 'ROW_ID_MISSING');
    if (claims.size > 1) return stopPddProof(probe, 'ROW_IDS_CONFLICT');
    if (!validPddId(id)) return stopPddProof(probe, 'ROW_ID_INVALID');
    var platformSelected = pddSelectedUid();
    if (platformSelected && platformSelected !== id) return stopPddProof(probe, 'ACTIVE_CHANGED');
    if (expected !== undefined && id !== expected) return stopPddProof(probe, 'ACTIVE_NOT_REQUESTED');
    if (rows.some(function(other) {return other !== row && pddRowClaims(other, cache).has(id);})) return stopPddProof(probe, 'ROW_ID_DUPLICATED');
    return {row:row,id:id};
  }
  function messageId(el) {
    var native = el && PLATFORM === 'pdd' && /^middlePanel_list_([\w-]{1,80})$/.exec(el.id || '');
    if (native && /^(undefined|null|NaN)$/.test(native[1])) native = null;
    return el && (el.getAttribute('data-server-id') || el.getAttribute('data-message-id') || el.getAttribute('data-msg-id') || (native ? native[1] : '')) || '';
  }
  // 平台 store 中同一 msg_id 是本店客服发给该买家的、内容一致且未处于失败/发送中状态，才算原生回执。
  function pddSentConfirmed(uid, mid, value) {
    if (PLATFORM !== 'pdd' || !uid || !mid) return false;
    var m = pddStoreMessageIn(pddStoreChat(uid), mid);
    if (!m || !m.from || m.from.role !== 'mall_cs' || (m.to && m.to.uid != null && String(m.to.uid) !== uid)) return false;
    if (/fail|error|reject|sending|pending|queue/i.test(String(m.status == null ? '' : m.status))) return false;
    return typeof m.content === 'string' && m.content.replace(/\r\n/g,'\n').trim() === String(value == null ? '' : value).replace(/\r\n/g,'\n').trim();
  }
  // 平台消息转成给人和模型看的文字：商品卡片显示为「[商品卡片] 名称 价格」，不是一串链接。
  function storeText(m) {
    if (!m) return '';
    var info = m.info && typeof m.info === 'object' ? m.info : null;
    if (info && (info.goodsName || info.goodsID) && (m.template_name === 'goods_info_card' || info.goodsID)) {
      var price = info.goodsPrice || info.defaultPriceStr;
      return ('[商品卡片] ' + String(info.goodsName || '').slice(0, 60) + (price ? ' ' + price + '元' : '')).trim();
    }
    var labels = {substitute_order_v2:'邀请下单卡片', substitute_order:'邀请下单卡片'};
    if (labels[m.template_name]) return '[' + labels[m.template_name] + ']';
    if (m.template_name && /coupon/i.test(m.template_name)) return '[优惠券卡片]';
    return Number(m.type) === 0 && typeof m.content === 'string' ? m.content.trim() : '';
  }
  // 拼多多消息行的 textContent 含时间和「复制」按钮：文本消息取平台 store 原文，其它取消息气泡内容。
  function msgImage(el, native) {
    if (native && native.info && typeof native.info.imageUrl === 'string' && /^https:\/\//.test(native.info.imageUrl)) return native.info.imageUrl.slice(0, 2000);
    if (native && Number(native.type) === 1 && typeof native.content === 'string' && /^https:\/\//.test(native.content)) return native.content.trim().slice(0, 2000);
    if (el && el.querySelector) {
      var img = el.querySelector('.msg-content-box img,img[src^="https://"]');
      if (img) {
        var src = String(img.getAttribute('src') || img.src || '').trim();
        if (/^https:\/\//.test(src) && src.length <= 2000) return src;
      }
    }
    return '';
  }
  function msgText(el) {
    if (!el) return '';
    if (PLATFORM === 'pdd' && el.querySelectorAll) {
      var native = pddStoreMessage(el), nativeText = storeText(native);
      if (nativeText) return nativeText;
      var boxes = el.querySelectorAll('.msg-content-box');
      if (boxes.length) {
        var boxTxt = Array.from(boxes).map(function(b) { return (b.textContent || '').trim(); }).join('\n').trim();
        if (boxTxt) return boxTxt;
      }
      if (msgImage(el, native)) return '[图片]';
    }
    return (el.textContent || '').trim();
  }
  // 页面实例按账号/店铺隔离。列表高亮只证明点击目标，不能给尚未刷新的旧消息区赋予新身份。
  function shownInPage(node, cache) {
    if (!node || !node.isConnected) return false;
    if (cache.has(node)) return cache.get(node);
    var style = window.getComputedStyle(node);
    var shown = !node.hidden && !node.hasAttribute('inert') && node.getAttribute('aria-hidden') !== 'true' &&
      style.display !== 'none' && style.visibility !== 'hidden' && style.visibility !== 'collapse' &&
      style.opacity !== '0' && style.contentVisibility !== 'hidden' &&
      (!node.parentElement || shownInPage(node.parentElement, cache));
    cache.set(node, shown);
    return shown;
  }
  function visibleMatches(list) {
    var cache = new WeakMap();
    for (var i = 0; i < list.length; i++) {
      var nodes = Array.from(document.querySelectorAll(list[i])).filter(function(n) { return shownInPage(n, cache); });
      if (nodes.length) return nodes;
    }
    return [];
  }

  // 「今日接待」只显示当天的会话；要打开的买家不在其中时，自动切到「全部会话」页签，
  // 并逐次点击「加载更多会话」直到目标行出现。
  // 真实页面的页签/加载更多没有稳定 class，按可见文字定位（取最内层元素，点击会冒泡到页签容器）。
  function pddFindTextMatch(test) {
    var hits = [], cache = new WeakMap(), groups = new Map();
    try {
      // 只读文本节点，不读元素 textContent（消息正文在失败路径上必须保持未读）。
      var walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT), node;
      while ((node = walker.nextNode())) {
        var raw = String(node.nodeValue || '').replace(/\s+/g, ' ').trim();
        if (!raw) continue;
        var el = node.parentElement;
        if (!el) continue;
        var rec = groups.get(el);
        if (!rec) { rec = {text: '', el: el}; groups.set(el, rec); }
        rec.text = (rec.text ? rec.text + ' ' : '') + raw;
      }
      groups.forEach(function(rec) {
        var text = rec.text.replace(/\s+/g, ' ').trim();
        if (!text || text.length > 24 || !test(text)) return;
        if (shownInPage(rec.el, cache)) hits.push(rec.el);
      });
    } catch (e) {}
    hits = hits.filter(function(h) { return !hits.some(function(o) { return o !== h && h.contains(o); }); });
    return hits[0] || null;
  }
  function pddTabLabel(text) {
    return String(text || '').replace(/\s+/g, ' ').trim().replace(/\s*[（(]\s*\d+\+?\s*[)）]\s*$/, '').trim();
  }
  function pddFindTab(label) {
    return pddFindTextMatch(function(text) { return pddTabLabel(text) === label; });
  }
  function pddAllChatShown() {
    var lists = document.querySelectorAll('.all-chat-list'), cache = new WeakMap();
    for (var i = 0; i < lists.length; i++) if (shownInPage(lists[i], cache)) return true;
    var today = document.querySelectorAll('ul.five-minute'), seen = false;
    for (var j = 0; j < today.length; j++) { seen = true; if (shownInPage(today[j], cache)) return false; }
    return seen;
  }
  function pddFindLoadMore() {
    return pddFindTextMatch(function(text) {
      var t = String(text || '').replace(/\s+/g, '').replace(/[»>》.。…]+$/, '');
      return t.length <= 16 && /^(加载更多|查看更多).*会话$/.test(t);
    });
  }
  function pddClickNav(el) {
    var a = el && el.closest ? el.closest('a[href]') : null;
    if (a) a.addEventListener('click', function(e) { e.preventDefault(); }, {once: true, capture: true});
    pddClick(el);
  }
  function pddVisibleTargets(id) {
    return visibleMatches(SEL.convItem).filter(function(el) { return stableRowId(el) === id; });
  }
  async function switchToAllChat(id) {
    var switched = false, n, load, w, more, before, grew;
    if (!pddAllChatShown()) {
      var tab = pddFindTab('全部会话');
      if (!tab) return null;
      pddClickNav(tab); switched = true;
      for (n = 0; n < 40; n++) {
        if (pddVisibleTargets(id).length) return true;
        if (n >= 6 && pddFindLoadMore()) break;
        await new Promise(function(resolve) { setTimeout(resolve, 50); });
      }
    }
    for (load = 0; load < 5; load++) {
      if (pddVisibleTargets(id).length) return true;
      more = pddFindLoadMore();
      if (!more) break;
      before = visibleMatches(SEL.convItem).length;
      pddClickNav(more);
      grew = false;
      for (w = 0; w < 30; w++) {
        await new Promise(function(resolve) { setTimeout(resolve, 50); });
        if (pddVisibleTargets(id).length || visibleMatches(SEL.convItem).length > before) { grew = true; break; }
      }
      if (!grew) break;
    }
    if (pddVisibleTargets(id).length) return true;
    if (switched) { var back = pddFindTab('今日接待'); if (back) pddClick(back); }
    return null;
  }
  var messageOwnerKeys = ['data-chat-id','data-conversation-id','data-buyer-uid'];
  function collectOwnerClaims(node, keys, into) {
    var exists = false;
    keys.forEach(function(key) {
      var value = node.getAttribute(key);
      if (value !== null) {exists = true; into.add(value);}
    });
    return exists;
  }
  function ownerBucket(claims, complete, oneScope) {
    if (!claims.size) return 0;
    return complete && oneScope && claims.size === 1 && validPddId(claims.values().next().value) ? 1 : 2;
  }
  function uniqueDomId(id, expected) {
    return !!id && id === id.trim() && !/\s/.test(id) &&
      Array.from(document.querySelectorAll('[id]')).filter(function(node) {return node.id === id;}).length === 1 &&
      document.getElementById(id) === expected;
  }
  function samplePddPane(probe, expected) {
    // Diagnose only: no text, data copied from DOM, action, or permission comes from this probe.
    // Pane ownership and explicit per-message ownership are independent; a common ancestor counts only once.
    var rows = visibleMatches(SEL.msgItem), info = Object.assign({},probe,{paneChecked:true,messages:countBucket(rows.length)});
    if (!rows.length) return info;
    var ancestors = new Set(), direct = new Set(), roots = new Set(), outerCovered = 0, rowCovered = 0;
    rows.forEach(function(row) {
      var nativeOwners = PLATFORM === 'pdd' ? pddMessageOwners(row) : new Set();
      nativeOwners.forEach(function(v) {direct.add(v);});
      if (collectOwnerClaims(row,messageOwnerKeys,direct) || nativeOwners.size) rowCovered++;
      var root = null;
      for (var n = row.parentElement; n && n !== document.body && n !== document.documentElement; n = n.parentElement) {
        var keys = SEL.msgList.some(function(sel) {return n.matches(sel);}) ? messageOwnerKeys.concat('data-uid') : messageOwnerKeys;
        if (collectOwnerClaims(n,keys,ancestors) && !root) root = n;
      }
      if (root) {roots.add(root);outerCovered++;}
    });
    var outer = info.paneOwner = ownerBucket(ancestors,outerCovered === rows.length,roots.size === 1);
    var own = info.messageOwner = ownerBucket(direct,rowCovered === rows.length,true);
    var ancestorId = outer === 1 ? ancestors.values().next().value : null;
    if (outer === 1 && own === 1) info.ownersAgree = ancestorId === direct.values().next().value ? 1 : 0;
    if (outer === 1 && validPddId(expected)) info.requestedMatches = ancestorId === expected ? 1 : 0;
    // A public semantic linkage, if the platform exposes it, is noted as a boolean only.
    var selectedNow = {};
    if (probe?.activeRow) verifiedPddActiveRow(undefined,selectedNow);
    if (probe?.activeRow && selectedNow.activeRow === probe.activeRow) {
      var row = selectedNow.activeRow, controlId = row.getAttribute('aria-controls'),
        panel = controlId && document.getElementById(controlId), cache = new WeakMap();
      info.selectionLink = panel && ['tabpanel','region','log'].includes(panel.getAttribute('role')) &&
        shownInPage(row,cache) && shownInPage(panel,cache) && uniqueDomId(controlId,panel) && uniqueDomId(row.id,row) &&
        panel.getAttribute('aria-labelledby') === row.id && rows.every(function(item) {return panel.contains(item);}) ? 1 : 0;
    }
    return info;
  }
  // 不用昵称、预览、当前高亮行或自己写入的标签推断消息归属。只认消息/消息区的原生会话标识。
  var seenMessageOwner = new WeakMap();
  function pddHistory(id, scope) {
    return id === currentChat ? ownedPddRows(id, scope) : null;
  }
  function ownedPddRows(id, scope, previousRows, manualRow) {
    if (!id || (manualRow ? verifiedPddActiveRow(id)?.row !== manualRow : !pddActive(id))) return stopPddProof(scope, 'ACTIVE_CHANGED');
    var rows = visibleMatches(SEL.msgItem), pane = null, midIndex = pddMidOwnerIndex();
    if (scope) scope.messages = countBucket(rows.length);
    if (!rows.length) return stopPddProof(scope, 'MESSAGES_NOT_VISIBLE');
    for (var i = 0; i < rows.length; i++) {
      var row = rows[i], root = null, previous = seenMessageOwner.get(row), mid = messageId(row);
      // Determine actual missing/conflicting ownership first so it is not obscured by the cache guard.
      var nativeOwner = pddMessageOwnership(row, id, mid, midIndex);
      if (nativeOwner === 'mismatch') return stopPddProof(scope, 'PANE_OWNER_MISMATCH');
      if (nativeOwner === 'ok') root = row.parentElement;
      for (var n = row; n; n = n.parentElement) {
        var keys = ['data-chat-id', 'data-conversation-id', 'data-buyer-uid'];
        if (n !== row && SEL.msgList.some(function(sel) { return n.matches(sel); })) keys.push('data-uid');
        for (var j = 0; j < keys.length; j++) {
          var value = n.getAttribute(keys[j]);
          if (value === null) continue;
          if (value !== id) return stopPddProof(scope, 'PANE_OWNER_MISMATCH');
          if (!root) root = n === row ? row.parentElement : n;
        }
      }
      if (!root) return stopPddProof(scope, 'PANE_OWNER_MISSING');
      if (pane && root !== pane) return stopPddProof(scope, 'PANES_AMBIGUOUS');
      if ((previousRows && previousRows.has(row) && (!mid || mid === previousRows.get(row))) ||
        (previous && previous.chat !== id && (!mid || mid === previous.mid))) return stopPddProof(scope, 'PANE_OLD_MESSAGES');
      pane = root;
    }
    if (scope) scope.pane = pane;
    rows.forEach(function(row) { seenMessageOwner.set(row, {chat:id,mid:messageId(row)}); });
    return rows;
  }
  function pddControl(selectors, id) {
    var nodes = visibleMatches(selectors);
    if (nodes.length !== 1) return null;
    for (var n = nodes[0]; n; n = n.parentElement) {
      if (['data-chat-id','data-conversation-id','data-buyer-uid'].some(function(key) {
        return n.hasAttribute(key) && n.getAttribute(key) !== id;
      })) return null;
    }
    return nodes[0];
  }
  function tagRows() { var rows = pickAll(SEL.convItem);return PLATFORM==='pdd'?pddTags(rows):rows; }
  function convId(el) {
    // 拼多多原生标识优先：自动接待可能在 collect() 打标之前就切换会话。
    var native = PLATFORM === 'pdd' ? stableRowId(el) : '';
    if (native) return native;
    var yike = el.getAttribute('data-yike-uid');
    if (yike) return yike;
    return el.getAttribute('data-id') ||
      el.getAttribute('data-chat-id') ||
      el.getAttribute('data-uid') ||
      el.getAttribute('data-user-id') ||
      el.getAttribute('data-key') ||
      textOf(el, SEL.convTitle) ||
      '';
  }

  function roleOf(el) {
    if (PLATFORM === 'pdd' && el.querySelector) {
      // 拼多多：买家气泡 .buyer-item，客服气泡 .cs-item
      var buyer = !!el.querySelector('.buyer-item'), seller = !!el.querySelector('.cs-item');
      if (buyer !== seller) return buyer ? 'buyer' : 'seller';
    }
    var raw = (el.getAttribute('data-role') || el.getAttribute('data-from') || el.className || '').toLowerCase();
    if (/buyer|customer|left|other|receive/.test(raw)) return 'buyer';
    if (/seller|self|right|mine|send|(^|\\s)me($|\\s)/.test(raw)) return 'seller';
    return 'unknown';
  }

  // 把他们宿主的队列喂上我们的采集结果：
  // vendor 里的脚本会包 q.next() 并读 .uid / .name，空队列时它们等于空转。
  function seedQueue(list) {
    var q = window.__zkPddPositionQueue;
    if (!q || typeof q !== 'object') return;
    q.__items = list.map(function (c) {
      return { uid: c.id, name: c.title, id: c.id, title: c.title, last: c.last, unread: c.unread };
    });
    if (!q.__producer) {
      q.__producer = function () {
        var items = this.__items || [];
        for (var i = 0; i < items.length; i++) if (items[i].unread) return items[i];
        return items[0] || null;
      };
    }
  }

  var lastPopupGuardAt = 0;
  function collect() {
    try {
      if (PLATFORM === 'pdd' && Date.now() - lastPopupGuardAt > 10000) {
        lastPopupGuardAt = Date.now();
        try { dismissPopups(); } catch (e) {}
      }
      var items = tagRows(), seen = Object.create(null), conversations = [];
      items.forEach(function (el) {
        if (el.getAttribute('data-yike-skip') === '1') return;
        var unreadText = textOf(el, SEL.convUnread).replace(/[^\d]/g, '');
        var c = { id: convId(el), title: textOf(el, SEL.convTitle) || convId(el), last: textOf(el, SEL.convLast), unread: parseInt(unreadText, 10) || 0 };
        if (!c.id) return;
        if (PLATFORM === 'pdd') c.identityConfirmed = !!stableRowId(el);
        // 同一会话在列表里出现多次（置顶区/普通区重复渲染）时合并成一条。
        if (seen[c.id]) { seen[c.id].unread = Math.max(seen[c.id].unread, c.unread); if (c.identityConfirmed) seen[c.id].identityConfirmed = true; return; }
        seen[c.id] = c; conversations.push(c);
      });
      seedQueue(conversations);
      var out = { ok: true, platform: PLATFORM, version: VERSION, at: Date.now(), conversations: conversations }, blocked = pddBlock();
      if (blocked) out.blocked = blocked;
      return out;
    } catch (err) {
      return { ok: false, error: String(err && err.message || err) };
    }
  }
  function open(chatId, options) {
    try {
      if (PLATFORM === 'pdd' && options && options.background) {
        if (options.autoReply === true && options.ticket) return openPending(chatId, options.ticket);
        if (!pddActive(chatId) || presence().humanActive) return {ok:false,skipped:true,error:'未授权自动切换或人工正在操作'};
      }
      var items = tagRows();
      if (PLATFORM === 'pdd') {
        if (!options || !options.background) operatorRevision++;
        currentChat = null; currentElId = null;
        var row = items.find(function(el){return stableRowId(el) === chatId && el.getAttribute('data-yike-skip') !== '1';});
        if (!row) return {ok:false,error:'无法唯一核对买家，请在官方页面人工核对；未读取或发送'};
        if (!pddActive(chatId)) pddClick(row);
        if (!pddActive(chatId)) return {ok:false,error:'当前会话尚未确认；未读取或发送'};
        currentChat = currentElId = chatId; return {ok:true,chatId:chatId};
      }
      if (items.filter(function (el) { return convId(el) === chatId; }).length !== 1) return {ok:false,error:'会话缺失或名称重复'};
      for (var i = 0; i < items.length; i++) {
        if (convId(items[i]) === chatId) {
          items[i].click();
          // 平台不一定给当前会话加高亮类：取不到就信任点击目标，取到但不同才报错
          var sel = selectedChat();
          if (sel && sel !== chatId) return {ok:false,error:'打开后会话不一致'};
          currentChat = currentElId = sel || chatId;
          return { ok: true, chatId: chatId };
        }
      }
      return { ok: false, error: 'conversation not found: ' + chatId };
    } catch (err) {
      return { ok: false, error: String(err && err.message || err) };
    }
  }

  var openingThread = null;
  function rememberPreviousRows(id, manualRow, active) {
    var previousRows = new WeakMap();
    // A panel can be relabelled before its message nodes are replaced, even on a first read.
    if (!active || !ownedPddRows(id, null, null, manualRow))
      visibleMatches(SEL.msgItem).forEach(function(row) {previousRows.set(row, messageId(row));});
    return previousRows;
  }
  var identityUnconfirmed = '无法唯一核对买家。请在官方页面打开这条会话，并让对应买家留在可见列表内；未读取或发送。';
  function pddReadFailure(reason, error, a, b) {
    // Never export DOM elements/values, page/account identifiers, text or unbounded counts.
    var diagnostic = {reason:reason};
    if (a?.paneChecked === true) diagnostic.paneChecked = true;
    ['rows','visible','selected','identities','targets','messages','paneOwner','messageOwner','ownersAgree','selectionLink','requestedMatches'].forEach(function(key) {
      var value = b?.[key] ?? a?.[key];
      if (value === 0 || value === 1 || value === 2) diagnostic[key] = value;
    });
    return {ok:false,error:error,diagnostic:diagnostic};
  }
  async function confirmRead(id, request, previousRows, manualRow) {
    // 点击会话行后平台先切高亮/currentUid，再异步刷新消息区；先等选中态切到目标再开始稳定性计时。
    if (request.clicked === true) {
      for (var w = 0; w < 12 && !pddActive(id); w++) {
        if (openingThread !== request || window.__sp !== request.adapter || operatorRevision !== request.revision)
          return pddReadFailure('ACTIVE_CHANGED','会话选择或人工操作已变化，请重新读取',request.probe,{});
        await new Promise(function(resolve) { setTimeout(resolve, 45); });
      }
    }
    var deadline = Date.now() + 3000, first = null, scope = {};
    for (var n = 0; n < 100 && Date.now() <= deadline; n++) {
      if (openingThread !== request || window.__sp !== request.adapter || operatorRevision !== request.revision)
        return pddReadFailure('ACTIVE_CHANGED','会话选择或人工操作已变化，请重新读取',request.probe,scope);
      scope = {};
      var owned = ownedPddRows(id, scope, previousRows, manualRow);
      if (owned) {
        // 稳定性只比消息区、条数、各条 msg_id；已读状态/时间等文本仍会异步变动，不参与判定。
        var mids = owned.map(function(row) {return messageId(row) || '';});
        if (first && first.pane === scope.pane && first.mids.length === mids.length && mids.every(function(mid, i) {
          return first.mids[i] === mid && (mid || first.rows[i] === owned[i]);
        })) {
          if (!manualRow) currentChat = currentElId = id;
          var result = threadMessages(id, request.preview ? owned.slice(-60) : owned);
          if (manualRow) result.readOnly = true;
          return result;
        }
        first = {pane:scope.pane,mids:mids,rows:owned};
      } else first = null;
      await new Promise(function(resolve) {setTimeout(resolve,45);});
    }
    return pddReadFailure(scope.reason || 'PANE_NOT_STABLE',request.preview?'无法核对消息区属于当前买家。请在官方页面确认会话行可见、消息已加载；仍不能核对时请直接在官方页面处理。':'尚未确认这条会话的消息区，请在官方页面核对后重试',samplePddPane(request.probe,request.preview?null:id));
  }
  async function readThread(id, background) {
    if (PLATFORM !== 'pdd' || !validPddId(id)) return pddReadFailure('ORIGINAL_REF_UNRESOLVED',identityUnconfirmed);
    if (background === true) {
      // Refreshes and drafts can only read the original strict proof, without changing selection.
      var scope = {}, existing = !openingThread && ownedPddRows(id,scope);
      if (!existing) return pddReadFailure(scope.reason || 'ACTIVE_CHANGED','官方页面未就绪或不在这条会话，未自动切换',scope);
      currentChat = currentElId = id;
      return threadMessages(id, existing);
    }

    var request = {adapter:window.__sp,revision:++operatorRevision,probe:{}};
    openingThread = request;
    try {
      var rows = pddTags(visibleMatches(SEL.convItem));
      var targets = rows.filter(function(el) {return stableRowId(el) === id && el.getAttribute('data-yike-skip') !== '1';});
      var active = pddActive(id);
      // Extra native evidence can verify an already-open thread against an exact requested ID.
      // Never use descendant evidence to click a row, or reuse a synthetic/legacy alias.
      var manualRow = !active && verifiedPddActiveRow(id,request.probe)?.row;
      if (!active && !manualRow && !targets.length) {
        var fellBack = await switchToAllChat(id);
        if (openingThread !== request || window.__sp !== request.adapter || operatorRevision !== request.revision)
          return pddReadFailure('ACTIVE_CHANGED','会话选择或人工操作已变化，请重新读取',request.probe);
        if (fellBack) {
          rows = pddTags(visibleMatches(SEL.convItem));
          targets = rows.filter(function(el) {return stableRowId(el) === id && el.getAttribute('data-yike-skip') !== '1';});
          active = pddActive(id);
          manualRow = !active && verifiedPddActiveRow(id,request.probe)?.row;
        }
      }
      request.probe.targets = countBucket(targets.length);
      currentChat = currentElId = null;
      if (!manualRow && (!targets.length || (!active && targets.length !== 1)))
        return pddReadFailure(targets.length > 1 ? 'TARGET_ROWS_MULTIPLE' : (request.probe.reason || 'TARGET_ROW_MISSING'),
          identityUnconfirmed,samplePddPane(request.probe,id));
      var previousRows = rememberPreviousRows(id, manualRow, active || !!manualRow);
      if (!active && !manualRow) {
        if (visibleMatches(SEL.input).some(function(input) {return (input.value != null ? input.value : input.textContent) !== '';}))
          return pddReadFailure('OFFICIAL_DRAFT_PRESENT','已保留官方页面中的草稿，请先处理草稿再重试',request.probe);
        pddClick(targets[0]);
        request.clicked = true;
      }
      return await confirmRead(id, request, previousRows, manualRow);
    } finally {
      if (openingThread === request) openingThread = null;
    }
  }
  async function previewCurrentThread() {
    if (PLATFORM !== 'pdd') return pddReadFailure('UNSUPPORTED_ROW',identityUnconfirmed);
    var request = {adapter:window.__sp,revision:++operatorRevision,preview:true,probe:{}};
    openingThread = request;
    try {
      // No passed buyer ID, no row click, no capability to change drafts or the human queue.
      var active = verifiedPddActiveRow(undefined,request.probe);
      if (!active) return pddReadFailure(request.probe.reason || 'ACTIVE_ROW_MISSING',identityUnconfirmed,samplePddPane(request.probe));
      return await confirmRead(active.id, request, rememberPreviousRows(active.id, active.row, true), active.row);
    } finally {
      if (openingThread === request) openingThread = null;
    }
  }

  function threadMessages(id, items) {
    var out = items.map(function (el) {
      var native = PLATFORM === 'pdd' ? pddStoreMessage(el) : null;
      var img = PLATFORM === 'pdd' ? msgImage(el, native) : '';
      var text = PLATFORM === 'pdd' ? msgText(el) : (el.textContent || '').trim();
      var m = { role: roleOf(el), text: text || (img ? '[图片]' : '') };
      if (PLATFORM === 'pdd' && messageId(el)) m.id = messageId(el);
      if (img) m.image = img;
      return m;
    }).filter(function (m) { return m.text; });
    return { ok: true, chatId: id, messages: out };
  }

  function messages(expectedId) {
    try {
      if (!currentChat || (PLATFORM === 'pdd' && expectedId != null && expectedId !== currentChat)) return {ok:false,error:'当前会话未确认'};
      // 平台不一定给“当前会话”打高亮类，取不到就信任 open() 记录的目标；
      // 取到了但与目标不一致，说明用户切走了，拒绝返回错误会话的消息。
      var sel = selectedChat();
      if (sel && (currentElId || currentChat) && sel !== (currentElId || currentChat)) return {ok:false,error:'当前会话与预期不一致'};
      var items = PLATFORM === 'pdd' ? pddHistory(currentChat) : pickAll(SEL.msgItem);
      if (!items) return {ok:false, error:'消息区尚未就绪或无法核对所属买家，未读取'};
      return threadMessages(currentChat, items);
    } catch (err) {
      return { ok: false, error: String(err && err.message || err) };
    }
  }

  function setInputValue(el, value) {
    if (!el) return false;
    try { el.focus({preventScroll:true}); } catch (e) {}
    if (el.tagName === 'TEXTAREA' || el.tagName === 'INPUT') {
      var proto = el.tagName === 'TEXTAREA' ? window.HTMLTextAreaElement.prototype : window.HTMLInputElement.prototype;
      var setter = Object.getOwnPropertyDescriptor(proto, 'value').set;
      if (setter) setter.call(el, value); else el.value = value;
    } else if (el.isContentEditable || (el.getAttribute && (el.getAttribute('contenteditable') === 'true' || el.getAttribute('contenteditable') === ''))) {
      // 拼多多输入框是富文本编辑器：直接改 textContent 不会触发它的内部状态，必须走真实插入命令
      try {
        document.execCommand('selectAll');
        document.execCommand('insertText', false, value);
      } catch (e) { el.textContent = value; }
    } else {
      return false;
    }
    try {
      el.dispatchEvent(new InputEvent('input', { bubbles: true, composed: true, data: value }));
    } catch (e) {
      el.dispatchEvent(new Event('input', { bubbles: true }));
    }
    el.dispatchEvent(new Event('change', { bubbles: true }));
    return true;
  }

  function legacySend(payload) {
    var chatId = payload && payload.chatId;
    var value = payload && payload.text;
    if (!value) return { ok: false, error: 'empty text' };

    try {
      // 平台没有高亮类时 selectedChat() 为 null，此时信任 open() 记录的目标
      if (!chatId || (selectedChat() && selectedChat() !== chatId)) { var target = open(chatId); if (!target.ok) return target; }
      var now = selectedChat();
      if (now && now !== chatId) return {ok:false,error:'会话未确认，没有发送'};
      function echoes() { return pickAll(SEL.msgItem).filter(function(n){ return roleOf(n)==='seller' && (n.textContent||'').trim()===value.trim(); }).length; }
      var before = echoes();
      var input = pick(SEL.input);
      if (!input) return { ok: false, error: 'input not found' };
      if (!setInputValue(input, value)) return { ok: false, error: 'input not editable' };

      if (payload.respectHuman !== false && presence().humanActive) {
        return { ok: false, skipped: true, error: '检测到人工正在操作，本轮已避让' };
      }
      var btn = pick(SEL.sendBtn);
      var selBtn = selectedChat();
      if (!btn || btn.disabled || (selBtn && selBtn !== chatId)) return {ok:false,error:'未确认发送控件或会话，未发送'};
      btn.click();

      return new Promise(function (resolve) {
        var started = Date.now();
        var timer = setInterval(function () {
          var cur = selectedChat();
          if (cur && cur !== chatId) { clearInterval(timer); resolve({ok:false,confirmed:false,error:'会话已切换，发送未确认，请核对页面'}); return; }
          if (echoes() > before) {
            clearInterval(timer);
            resolve({ ok: true, confirmed: true, elapsed: Date.now() - started });
          } else if (Date.now() - started > 3000) {
            clearInterval(timer);
            resolve({ ok: false, error: 'sent but not confirmed within 3s', confirmed: false });
          }
        }, 120);
      });
    } catch (err) {
      return { ok: false, error: String(err && err.message || err) };
    }
  }

  function send(payload) {
    if (PLATFORM !== 'pdd') return legacySend(payload);
    var chatId = payload && payload.chatId, value = payload && payload.text;
    var timeoutMs = Number(payload && payload.timeoutMs) || 8000;
    if (!value) return {ok:false,confirmed:false,submitted:false,skipped:true,error:'渠道或回复内容无效，未发送'};
    var posted = false, baseNodes, baseIds, oldTail, oldTailId;
    var receiptScope = {}, originalRole, originalText, postingRevision = operatorRevision, postingAdapter = window.__sp;
    var exactText = function(s){return String(s == null ? '' : s).replace(/\r\n/g,'\n').trim();};
    function refused(why) {return {ok:false,confirmed:false,submitted:false,skipped:true,error:why};}
    function pending(why) {return {ok:false,confirmed:false,submitted:true,state:'unconfirmed',error:why+'；请人工核对，不要重复发送'};}
    function checkPdd() {
      if (!chatId || currentChat !== chatId || !pddActive(chatId)) return refused('当前买家身份无法确认，未发送');
      if (presence().humanActive) return refused('人工正在操作，已避让');
      var blocked = pddBlock();
      if (blocked) return refused('拼多多客服页异常（' + blocked.reason + '），未发送');
      var history = pddHistory(chatId);
      if (!history) return refused('消息区尚未就绪或会话归属不明，未发送');
      if (payload.expectTail) {
        var end=history[history.length-1], expected=payload.expectTail;
        if (!end || !expected.id || messageId(end)!==expected.id || roleOf(end)!==expected.role || exactText(msgText(end))!==exactText(expected.text)) return refused('已核对的会话内容有变化，未发送');
      }
      if (payload.onlyIfBuyerLast) {
        var proof = pendingEvidence(chatId, payload.ticket);
        if (!proof || (proof.mid && proof.mid !== payload.expectLastBuyerId)) return refused('待回复状态、页面或人工操作已变化，未发送');
        var last = history[history.length-1];
        if (!last || roleOf(last) !== 'buyer' || !payload.expectLastBuyerId ||
            messageId(last) !== String(payload.expectLastBuyerId) ||
            (typeof payload.expectLastBuyerText === 'string' && exactText(msgText(last)) !== exactText(payload.expectLastBuyerText)))
          return refused('原买家消息已变化或未能核对，已停止');
      }
      return null;
    }
    function nodeIds(n) {
      var ids = ['data-server-id','data-message-id','data-msg-id'].map(function(k){return n.getAttribute(k);}).filter(Boolean), native = messageId(n);
      if (native && ids.indexOf(native) < 0) ids.push(native);
      return ids;
    }
    function snapshotReceipt() {
      var rows = pddHistory(chatId, receiptScope);
      if (!rows || postingRevision !== operatorRevision || postingAdapter !== window.__sp) return false;
      oldTail = rows[rows.length-1]; oldTailId = messageId(oldTail);
      originalRole = roleOf(oldTail); originalText = exactText(msgText(oldTail));
      // 只记录既有节点和标识，不读取其他面板正文。隐藏的旧消息移入当前面板也不能算本次回执。
      baseNodes = new Set(document.querySelectorAll(SEL.msgItem.join(','))); baseIds = new Set();
      baseNodes.forEach(function(n){nodeIds(n).forEach(function(id){baseIds.add(id);});});
      return true;
    }
    function matchingReceipt() {
      var scope = {}, rows = pddHistory(chatId, scope);
      if (!rows || scope.pane !== receiptScope.pane || rows.length < 2) return null;
      // 旧末条必须仍可唯一定位；多条相同回复、插入别人的消息或尾行被原地改写都不是可靠回执。
      var boundary = rows.length-2, prior = rows[boundary], n = rows[boundary+1];
      if (oldTailId ? messageId(prior)!==oldTailId || rows.filter(function(m){return messageId(m)===oldTailId;}).length!==1 : prior!==oldTail) return null;
      if (roleOf(prior)!==originalRole || exactText(msgText(prior))!==originalText) return null;
      var id = messageId(n), states = ['data-status','data-send-status'].map(function(k){return n.getAttribute(k);}).filter(Boolean);
      if (!id || id.trim()!==id || id.length>160 || baseNodes.has(n) || nodeIds(n).some(function(k){return baseIds.has(k);}) ||
          roleOf(n)!=='seller' || exactText(msgText(n))!==exactText(value)) return null;
      if (/(?:^|[-_\s])(failed|error|rejected|pending|queued|sending|unsent)(?:$|[-_\s])/i.test(String(n.className||''))) return null;
      if (!states.length && !n.getAttribute('data-server-id') && !pddSentConfirmed(chatId, id, value)) return null;
      if (!states.every(function(s){return ['ok','sent','success','received','delivered','read','confirmed'].includes(s.toLowerCase());})) return null;
      return {attempt:payload.deliveryId,uid:chatId,mid:oldTailId,role:originalRole,outgoingId:id,
        text:exactText(msgText(n)),page:receptionPage,revision:postingRevision};
    }

    try {
      var pre = checkPdd(); if (pre) return pre;
      var input = pddControl(SEL.input, chatId), btn = pddControl(SEL.sendBtn, chatId);
      if (!input || !btn || btn.disabled || /disabled/.test(String(btn.className||''))) return refused('发送控件不可用，未更改编辑框');
      function inputText() { return String(input.value != null ? input.value : input.textContent || ''); }
      if (inputText() !== '') return refused('编辑框已有草稿，未覆盖、未发送');
      if (!setInputValue(input, value)) return refused('输入框不可编辑，未发送');
      var lastGuard = checkPdd(); if (lastGuard) return lastGuard;
      if (btn !== pddControl(SEL.sendBtn, chatId) || input !== pddControl(SEL.input, chatId) || btn.disabled || /disabled/.test(String(btn.className||''))) return refused('编辑控件已切换，未发送');
      if (exactText(inputText()) !== exactText(value)) return refused('编辑内容已变化，未发送');
      if (!snapshotReceipt()) return refused('消息区或人工操作已变化，未发送');
      posted = true;
      pddSubmit(input, btn);
      return new Promise(function (resolve) {
        var started = Date.now();
        var timer = setInterval(function () {
          try {
            if (postingAdapter!==window.__sp || postingRevision!==operatorRevision || presence().humanActive || currentChat!==chatId || !pddActive(chatId)) {
              clearInterval(timer); resolve(pending('提交后会话或人工操作已变化'));return;
            }
            var receipt=matchingReceipt();
            if (receipt) {clearInterval(timer);resolve({ok:true,submitted:true,confirmed:true,via:'message_receipt',receipt:receipt,elapsed:Date.now()-started});return;}
            if (Date.now()-started>=timeoutMs) {clearInterval(timer);resolve(pending('未收到与本条回复一致的新回执'));}
          } catch(e) {clearInterval(timer);resolve(pending('回执读取失败'));}
        }, 120);
      });
    } catch (err) {
      return posted ? pending('提交结果未知') : refused('无法确认操作，未发送');
    }
  }

  // 他们的高级能力（vendor 已注入）：售后六动作 / 弹窗守卫。
  // 不重写逻辑，直接以统一入口暴露，保证行为与他们一致。
  function aftersale() {
    var api = window.pddAftersale;
    if (!api) return null;
    return {
      available: true,
      type: api.type,
      reasons: api.reasons,
      inspect: function (orderSn, options) { return api.inspect(orderSn, options); },
      apply: function (type, input) { return api.apply(type, input); },
      refund: function (input) { return api.refund(input); },
      returnRefund: function (input) { return api.returnRefund(input); },
      replenishment: function (input) { return api.replenishment(input); },
      exchange: function (input) { return api.exchange(input); },
      repair: function (input) { return api.repair(input); }
    };
  }

  function guard() {
    var g = window.__pddPopupGuard;
    if (!g) return null;
    try {
      if (g.cfg && Array.isArray(g.cfg.autoConfirmOn)) g.cfg.autoConfirmOn = [];
    } catch (e) {}
    return {
      available: true,
      start: function () { return typeof g.start === 'function' ? g.start() : (typeof g.scan === 'function' ? g.scan() : null); },
      stop: function () { return typeof g.stop === 'function' ? g.stop() : null; },
      status: function () { return typeof g.status === 'function' ? g.status() : (g.dump ? g.dump() : null); }
    };
  }

  // ---------- 本地只读 anti-content 捕获 + 页面原生 $axios 通道（零外部请求） ----------
  var capturedAnti = { value: '', at: 0 };
  (function installAntiObserver() {
    if (PLATFORM !== 'pdd' || window.__yikePddAntiObserved) return;
    window.__yikePddAntiObserved = true;
    function saveAnti(v) {
      if (typeof v === 'string' && v.trim().length >= 8) {
        capturedAnti.value = v.trim();
        capturedAnti.at = Date.now();
      }
    }
    try {
      if (typeof XMLHttpRequest !== 'undefined' && XMLHttpRequest.prototype && !XMLHttpRequest.prototype.__yikeAntiWrapped) {
        var origSetHeader = XMLHttpRequest.prototype.setRequestHeader;
        XMLHttpRequest.prototype.setRequestHeader = function (name, value) {
          try {
            if (String(name || '').toLowerCase() === 'anti-content') saveAnti(value);
          } catch (e) {}
          return origSetHeader.apply(this, arguments);
        };
        XMLHttpRequest.prototype.__yikeAntiWrapped = true;
      }
    } catch (e) {}
    try {
      if (typeof window.fetch === 'function' && !window.fetch.__yikeAntiWrapped) {
        var origFetch = window.fetch;
        var wrapped = function (input, init) {
          try {
            var h = (init && init.headers) || (input && input.headers);
            if (h) {
              if (typeof h.get === 'function') saveAnti(h.get('anti-content'));
              else if (typeof h === 'object') {
                Object.keys(h).forEach(function (k) {
                  if (String(k).toLowerCase() === 'anti-content') saveAnti(h[k]);
                });
              }
            }
          } catch (e) {}
          return origFetch.apply(this, arguments);
        };
        wrapped.__yikeAntiWrapped = true;
        window.fetch = wrapped;
      }
    } catch (e) {}
  })();

  function getPageAxios() {
    try {
      var app = document.querySelector('#app'), root = app && app.__vue__;
      if (!root) return null;
      var seen = new Set(), queue = [root];
      while (queue.length) {
        var vm = queue.shift();
        if (!vm || seen.has(vm)) continue;
        seen.add(vm);
        if (vm.$axios && typeof vm.$axios.post === 'function') return vm.$axios;
        var kids = vm.$children || [];
        for (var i = 0; i < kids.length; i++) queue.push(kids[i]);
      }
    } catch (e) {}
    return null;
  }

  function antiHeader() {
    try {
      var g = window.__pddAntiContent || window.antiContent;
      if (typeof g === 'function') {
        var v = String(g() || '').trim();
        if (v) return v;
      }
      if (typeof g === 'string' && g.trim()) return g.trim();
    } catch (e) {}
    if (capturedAnti.value && Date.now() - capturedAnti.at < 3600000) return capturedAnti.value;
    return '';
  }

  function normalizeAxiosResp(res) {
    if (res && typeof res === 'object' && res.data != null && (res.config || res.headers || res.status || res.statusText)) res = res.data;
    if (res && typeof res === 'object' && Object.prototype.hasOwnProperty.call(res, 'success')) return res;
    return { success: true, errorCode: 1000000, result: res };
  }

  function pddSignedRequest(method, path, body, opts) {
    opts = opts || {};
    var ax = getPageAxios();
    var anti = antiHeader();
    if (!ax && !anti && opts.requireAnti !== false) {
      return Promise.resolve({ ok: false, code: 'anti_unavailable', error: 'anti-content 未就绪，未提交' });
    }
    var run = ax
      ? (method === 'GET' ? Promise.resolve(ax.get(path)) : Promise.resolve(ax.post(path, body || {}))).then(normalizeAxiosResp)
      : fetch('https://mms.pinduoduo.com' + path, {
          method: method || 'POST',
          credentials: 'include',
          headers: Object.assign(
            { 'content-type': 'application/json;charset=UTF-8', Accept: 'application/json, text/plain, */*', 'X-Requested-With': 'XMLHttpRequest' },
            anti ? { 'anti-content': anti } : {}
          ),
          body: method === 'GET' ? undefined : JSON.stringify(body || {})
        }).then(function (r) {
          if (r.status === 401 || r.status === 403) return { __httpLogin: true, status: r.status };
          return r.json();
        });

    return run.then(function (j) {
      if (!j || typeof j !== 'object') return { ok: false, error: '接口返回异常' };
      if (j.__httpLogin || Number(j.error_code || j.errorCode) === 43001) {
        return { ok: false, code: 'login', error: '拼多多后台登录已失效' };
      }
      if (j.success === false || (j.error_code && Number(j.error_code) !== 1000000) || (j.errorCode && Number(j.errorCode) !== 1000000)) {
        return { ok: false, error: String(j.error_msg || j.errorMsg || j.message || j.error_code || j.errorCode || '接口请求失败') };
      }
      return { ok: true, data: j.result !== undefined ? j.result : j };
    }, function (e) {
      return { ok: false, error: String(e && e.message || e) };
    });
  }

  // 资金动作协议（智客 117 同款路径）：anti-content 未就绪一律安全失败，不盲写、不重试。
  var FUND_API = {
    refundInfo: '/plateau/message/ask_refund_apply/infoV2', submitRefund: '/plateau/message/ask_refund_apply/send',
    replenishDetail: '/latitude/afterSales/replenishment/getDetail', submitReplenish: '/latitude/afterSales/replenishment/sendReplenishmentCard',
    exchangeDetail: '/longtitude/afterSales/merchantForExchange/getDetail', submitExchange: '/longtitude/afterSales/merchantForExchange/sendExchangeCard',
    repairDetail: '/longtitude/applyAfsForCustomers/getDetail', submitRepair: '/longtitude/applyAfsForCustomers/sendRepairCard'
  };
  function fundCall(path, body) {
    return pddSignedRequest('POST', path, body || {}, { requireAnti: true });
  }
  function fundInfo(kind, id) {
    var m = { refund: 'refundInfo', replenishment: 'replenishDetail', exchange: 'exchangeDetail', repair: 'repairDetail' }[kind];
    if (!m) return Promise.resolve({ ok: false, error: '未知资金动作' });
    return fundCall(FUND_API[m], { after_sales_id: String(id) });
  }
  function fundSubmit(kind, payload) {
    var m = { refund: 'submitRefund', replenishment: 'submitReplenish', exchange: 'submitExchange', repair: 'submitRepair' }[kind];
    if (!m) return Promise.resolve({ ok: false, error: '未知资金动作' });
    if (!payload || typeof payload !== 'object') return Promise.resolve({ ok: false, error: '提交参数无效' });
    return fundCall(FUND_API[m], payload);
  }
  function capabilities() {
    return {
      im: true,
      aftersale: !!window.pddAftersale,
      aftersaleMonitor: true,
      workOrders: true,
      fundActions: false,
      guard: !!window.__pddPopupGuard || PLATFORM === 'pdd',
      popups: true,
      orders: true,
      products: true,
      goodsCard: true,
      images: true,
      video: true,
      transfer: true,
      remark: true,
      setStatus: true,
      logistics: true,
      chatHistory: true,
      vendor: window.__yikeVendor ? window.__yikeVendor.counts : null
    };
  }

  // ---- 业务规则：避让人工 / 欢迎语 ----
  // 只统计真实用户操作（isTrusted），脚本模拟的 click 不算，否则自动化会把自己挡住。
  var lastHumanAt = 0, operatorRevision = 0;
  var HUMAN_IDLE_MS = 4000;
  function markHuman(e) {
    if (e && e.isTrusted) { lastHumanAt = Date.now(); operatorRevision++; }
  }
  ['mousemove', 'mousedown', 'keydown', 'wheel', 'touchstart'].forEach(function (type) {
    try { document.addEventListener(type, markHuman, { capture: true, passive: true }); } catch (err) {}
  });

  function presence() {
    var idle = lastHumanAt ? Date.now() - lastHumanAt : Infinity;
    return { lastHumanAt: lastHumanAt, idleMs: idle, humanActive: idle < HUMAN_IDLE_MS };
  }

  /** 新会话判定：当前会话里还没有客服消息，且买家有消息 */
  function welcomeNeeded() {
    var rows = PLATFORM === 'pdd' ? pddHistory(currentChat) : pickAll(SEL.msgItem);
    if (!rows) return false;
    var list = rows.map(function (el) {
      return { role: roleOf(el), text: PLATFORM === 'pdd' ? msgText(el) : (el.textContent || '').trim() };
    }).filter(function (m) { return m.text; });
    if (!list.length) return false;
    return (PLATFORM !== 'pdd' || list.some(function (m) { return m.role === 'buyer'; })) && !list.some(function (m) { return m.role === 'seller'; });
  }

  // Customer-service availability is a confirmed native UI action, not an automatic state write.
  function statusIcon(){
    var icons=visibleMatches(['.left-panel .header.panel-tab-header i.status']);
    return icons.length===1?icons[0]:null;
  }
  // 平台自己的阻断弹层（store.showLayer/layerData）：被挤下线、网络断开等。只读，不点「刷新」。
  function pddBlock() {
    if (PLATFORM !== 'pdd') return null;
    var st = pddStoreState();
    if (!st) return null;
    var layer = st.showLayer && st.layerData && typeof st.layerData === 'object' ? st.layerData : null;
    var title = layer ? String(layer.title || '').trim().slice(0, 40) : '', content = layer ? String(layer.content || '').trim().slice(0, 60) : '';
    var text = title + ' ' + content;
    if (st.isLogin === false || (layer && /别处登录|其他地方登录|重新登录|登录(已)?(失效|过期)|已下线|被踢/.test(text)))
      return {kind:'kicked', reason: title || '登录已失效'};
    if (layer && /网络|断开|重连|连接/.test(text)) return {kind:'network', reason: title || content || '网络异常'};
    return null;
  }
  function health() {
    if (PLATFORM !== 'pdd') return {ok:false};
    if (!pddStoreState()) return {ok:false};
    var b = pddBlock();
    return {ok:true, loginExpired: !!b && b.kind === 'kicked', kicked: !!b && b.kind === 'kicked', networkError: !!b && b.kind === 'network', reason: b ? b.reason : ''};
  }
  function status(){
    var icon=statusIcon(),states=icon&&['online','busy','offline'].filter(function(state){return icon.classList.contains(state);});
    if(!states||states.length!==1)return {ok:false,error:'未找到唯一可核对的客服状态'};
    return {ok:true,status:states[0]};
  }
  function setStatus(payload){
    if(!payload||payload.confirm!==true||!['online','busy','offline'].includes(payload.status))return {ok:false,error:'切换在线、小休或离线状态需明确确认'};
    var icon=statusIcon(),before=status(),target=payload.status;
    if(!icon||!before.ok)return before;
    if(before.status===target)return {ok:true,onlineStatus:target,effective:true};
    var labels=target==='online'?['在线']:target==='busy'?['小休','忙碌']:['离线'];
    var findChoices=function(){
      return visibleMatches(['.left-panel .header.panel-tab-header i.status .status-box li']).filter(function(el){
        var t=String(el.textContent||'').trim();
        return icon.contains(el)&&labels.indexOf(t)>=0&&!el.hasAttribute('disabled')&&el.getAttribute('aria-disabled')!=='true';
      });
    };
    var choices=findChoices();
    if(choices.length===0&&typeof icon.click==='function'){try{icon.click();}catch(e){}choices=findChoices();}
    if(choices.length!==1)return {ok:false,error:'请先在官方页面打开客服状态菜单，未切换'};
    choices[0].click();
    return new Promise(function(resolve){setTimeout(function(){
      var after=status();
      resolve(after.ok&&statusIcon()===icon&&after.status===target?
        {ok:true,onlineStatus:target,effective:true}:{ok:false,error:'未确认客服状态已切换，请在官方页面核对'});
    },500);});
  }

  function pendingQueue() {
      var q = window.__zkPddPositionQueue;
      if (!q || typeof q.next !== 'function') return { ok: false, reason: 'queue_missing', count: 0, rows: [] };
      try {
        var d = q.dump ? q.dump() : { ok: false, reason: 'no_dump', count: 0, rows: [] };
        if (!d || !d.ok || !Array.isArray(d.rows)) return d;
        // chat_type_id 9 是客服/系统会话（不是买家），与 vendor 107/110 补丁同一口径
        var rows = d.rows.filter(function (r) { return Number(r.chatTypeId) !== 9; });
        return { ok: true, currentUid: d.currentUid, count: rows.length, rows: rows };
      } catch (err) { return { ok: false, reason: String(err && err.message || err), count: 0, rows: [] }; }
    }
  function nextPending() {
    var q = window.__zkPddPositionQueue;
    if (!q || typeof q.next !== 'function') return { ok: false, reason: 'queue_missing', row: null, rows: [] };
    try { return q.next(); } catch (err) { return { ok: false, reason: String(err && err.message || err), row: null, rows: [] }; }
  }
  function markPendingHandled(uid, msgId) {
    var q = window.__zkPddPositionQueue;
    if (!q || typeof q.mark !== 'function') return { ok: false, reason: 'queue_missing' };
    try { return q.mark(uid, msgId); } catch (err) { return { ok: false, reason: String(err && err.message || err) }; }
  }

  // 待回复与已读是两个独立状态。未读角标只作同优先级排序，绝不单独触发接待。
  // 页面重载、前台切换或任何人工动作使旧票据失效，即使模型响应超过空闲时间。
  var receptionPage = window.crypto && window.crypto.randomUUID ? window.crypto.randomUUID() : Date.now() + ':' + Math.random();
  function receptionIdle(ticket) {
    if (PLATFORM !== 'pdd' || openingThread || presence().humanActive || pddBlock() ||
        (ticket && (ticket.page !== receptionPage || ticket.revision !== operatorRevision))) return false;
    return !visibleMatches(SEL.input).some(function(el) {
      return (el.value != null ? el.value : el.textContent) !== '';
    });
  }
  function pendingRows(only) {
    var byId = new Map(), rows = [], order = new Map(), veto = new Set();
    function group(id) {
      if (!byId.has(id)) byId.set(id, {flags:[],items:[],ids:[],unread:false});
      return byId.get(id);
    }
    var q = nextPending(), dump = pendingQueue();
    // next 可能由兼容层从未读列表生成，只有带明确等待时间的原生记录才可独立作为证据。
    var entries = (q && q.ok && q.row ? [q.row] : []).concat(q && q.ok && Array.isArray(q.rows) ? q.rows : [], dump && dump.ok && Array.isArray(dump.rows) ? dump.rows : []);
    entries.forEach(function(r) {
      if (!r || !r.uid) return;
      var id = String(r.uid);
      if (only && id !== only) return;
      if (r.filtered || r.clickOnly || Number(r.chatTypeId) === 9) veto.add(id);
      if (!order.has(id)) order.set(id, order.size);
      if (Number(r.unReplyTs) > 0 && r.msgId) {
        var item = group(id); item.wait = true; item.ids.push(String(r.msgId));
      }
    });
    vueChats().forEach(function(v) {
      var id = chatUid(v);
      if (!id || (only && id !== only)) return;
      if (Number(v.chat_type_id || v.chatTypeId) === 9) veto.add(id);
      var item = group(id), m = v.lastMessage || {};
      if (v.spam || v.isTempShielding || v.isArgue || m.isArgue || m.offline_status) veto.add(id);
      [v, m].forEach(function(source) {
        ['need_reply','needReply'].forEach(function(k) { if (Object.prototype.hasOwnProperty.call(source,k)) item.flags.push(source[k]); });
      });
      var mid = m.server_id || m.serverId || m.msg_id || m.msgId || m.id;
      if (mid != null && mid !== '') {
        item.ids.push(String(mid));
        // 原生待回复时间必须与原生消息 ID 同时存在；列表未读、时间戳或标题都不是替代标识。
        var waitAt = Number(v.unReplyTs || m.last_unreply_time);
        if (Number.isFinite(waitAt) && waitAt > 0) { item.wait = true; item.waitAt = waitAt; }
      }
    });
    visibleMatches(SEL.convItem).forEach(function(el) {
      var id = stableRowId(el);
      if (!id || (only && id !== only) || id.length > 150 || id.trim() !== id) return;
      if (['data-uid','data-user-id','data-chat-id'].some(function(k) {return el.hasAttribute(k) && el.getAttribute(k) !== id;})) veto.add(id);
      var item = group(id);
      if (el.hasAttribute('data-need-reply')) item.flags.push(el.getAttribute('data-need-reply'));
      if (el.hasAttribute('data-reply-status')) item.flags.push(el.getAttribute('data-reply-status') === 'pending');
      item.items.push(el);
      if (Number(textOf(el,SEL.convUnread).replace(/\D/g,'')) > 0) item.unread = true;
    });
    byId.forEach(function(v,id) {
      if (!v.items.length || veto.has(id) || new Set(v.ids).size > 1) return;
      if (v.flags.length ? !v.flags.every(function(x) {return x === true || x === 1 || x === 'true' || x === '1';}) : !v.wait) return;
      rows.push({uid:id,el:v.items[0],mid:v.ids[0] || '',rank:order.has(id) ? order.get(id) : Infinity,waitAt:v.waitAt || Infinity,unread:v.unread});
    });
    return rows.sort(function(a,b) {return (a.rank-b.rank) || (a.waitAt-b.waitAt) || Number(b.unread)-Number(a.unread);});
  }
  // ---- 只读：平台数据（不切换会话、不改页面）----
  // 直接从平台 store 读某个买家的会话，用于并行起草；发送前仍必须切到该会话并核对末条买家消息。
  function storeThread(uid) {
    if (PLATFORM !== 'pdd' || !validPddId(uid)) return {ok:false};
    var chat = pddStoreChat(uid);
    if (!chat || !Array.isArray(chat.messageList)) return {ok:false};
    var out = chat.messageList.slice(-200).map(function(m) {
      if (!m || m.msg_id == null || m.msg_id === '') return null;
      var from = m.from || {}, role = from.role === 'mall_cs' ? 'seller' : (from.role === 'user' && String(from.uid) === uid ? 'buyer' : 'unknown');
      var img = msgImage(null, m);
      var text = storeText(m) || (img ? '[图片]' : '[非文字消息]');
      var row = {role:role, text:text.slice(0,4000), id:String(m.msg_id)};
      if (img) row.image = img;
      return row;
    }).filter(function(m) { return m && m.text; });
    return {ok:true, chatId:uid, messages:out};
  }
  function pddPost(path, body) {
    var ctrl = typeof AbortController === 'function' ? new AbortController() : null, timer = ctrl && setTimeout(function(){ctrl.abort();}, 6000);
    return fetch(path, {method:'POST',credentials:'include',headers:{'content-type':'application/json;charset=UTF-8'},body:JSON.stringify(body),signal:ctrl?ctrl.signal:undefined})
      .then(function(r) { return r.json(); })
      .then(function(j) { if (!j || j.success === false) return {ok:false,error:String(j && (j.errorMsg || j.error_msg) || '平台接口失败').slice(0,80)}; return {ok:true,data:j.result}; },
        function() { return {ok:false,error:'平台接口无响应'}; })
      .finally(function(){ if (timer) clearTimeout(timer); });
  }
  function yuan(cents) { var n = Number(cents); return Number.isFinite(n) ? Math.round(n) / 100 : null; }
  function goodsView(g) {
    if (!g || typeof g !== 'object') return null;
    var lo = yuan(g.minOnSaleGroupPrice), hi = yuan(g.maxOnSaleGroupPrice);
    var discounts = (Array.isArray(g.discounts) ? g.discounts : []).map(function(d) { return typeof d === 'string' ? d : (d && (d.desc || d.text || d.title)) || ''; }).filter(Boolean).slice(0,3);
    return {name:String(g.goodsName || '').slice(0,80), price: lo == null ? (g.defaultPriceStr ? String(g.defaultPriceStr) : null) : (hi != null && hi !== lo ? lo + '-' + hi : lo),
      stock: Number.isFinite(Number(g.quantity)) ? Number(g.quantity) : null, sold: Number.isFinite(Number(g.soldQuantity)) ? Number(g.soldQuantity) : null,
      discounts: discounts, goodsId: g.goodsId != null ? String(g.goodsId) : ''};
  }
  // 买家浏览过的商品 + 本店在售商品；keyword 为空时返回在售前 10 个。价格单位：元（拼团价）。
  function goods(uid, keyword) {
    if (PLATFORM !== 'pdd' || !validPddId(uid)) return Promise.resolve({ok:false,error:'买家标识无效'});
    var body = {uid:uid,pageNum:1,pageSize:10}, kw = String(keyword || '').trim().slice(0,30);
    if (kw) body.goodsName = kw;
    return pddPost('/latitude/goods/recommendGoods', body).then(function(r) {
      if (!r.ok) return r;
      var d = r.data || {}, pick = function(list, seen) {
        return (Array.isArray(list) ? list : []).map(goodsView).filter(function(g) { if (!g || !g.name || seen.has(g.goodsId + g.name)) return false; seen.add(g.goodsId + g.name); return true; });
      }, browsed = new Set();
      // 今日/历史浏览之间去重；在售列表单独去重（买家看过的商品仍在在售列表里）。
      return {ok:true,data:{todayBrowsed:pick(d.todayBrowseGoods,browsed).slice(0,5),historyBrowsed:pick(d.historyBrowseGoods,browsed).slice(0,5),onSale:pick(d.onSaleGoods,new Set()).slice(0,10)}};
    });
  }
  // 买家在本店的近期订单。只保留状态、商品、金额、物流等字段，不返回手机号、地址、收件人。
  var ORDER_KEEP = /^(goods_?id|goods_?price|discount_?amount|order_?sn|order_?status.*|status.*|goods_?name|goods_?number|goods_?count|spec|sku_?spec|order_?amount|goods_?amount|pay_?amount|total_?amount|amount|price|pay_?time|order_?time|create_?time|confirm_?time|shipping_?status.*|shipping_?time|tracking_?number|express.*|logistics.*|refund.*|after_?sales?.*|(?:seller_?)?remark)$/i;
  var ORDER_DROP = /mobile|phone|address|receiver|province|city|district|town|name_?enc|id_?card/i;
  function orderView(o) {
    var out = {};
    (function walk(obj, depth) {
      Object.keys(obj || {}).forEach(function(k) {
        var v = obj[k];
        if (ORDER_DROP.test(k)) return;
        if (v && typeof v === 'object' && !Array.isArray(v) && depth < 1) return walk(v, depth + 1);
        if (Array.isArray(v) && depth < 1 && /goods|item|sku/i.test(k)) { out[k] = v.slice(0,3).map(function(x) { return x && typeof x === 'object' ? orderView(x) : x; }); return; }
        if ((typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean') && ORDER_KEEP.test(k) && Object.keys(out).length < 20) out[k] = typeof v === 'string' ? v.slice(0,80) : v;
      });
    })(o, 0);
    return out;
  }
  function orders(uid) {
    if (PLATFORM !== 'pdd' || !validPddId(uid)) return Promise.resolve({ok:false,error:'买家标识无效'});
    var n = Number(uid);
    // 订单统计（平台口径）：未完成/未发货/已发货未收货/已收货/退款。最近订单列表可能含未付款订单。
    var summary = pddPost('/latitude/order/userOrderQuantity', {uid:uid}).then(function(q) { return q.ok ? q.data : null; }, function() { return null; });
    return summary.then(function(sum) { return pddPost('/latitude/order/recentGrouped', {uid:Number.isSafeInteger(n) ? n : uid,pageNo:1,pageSize:5,version:2}).then(function(r) {
      if (r.ok && r.data) r.data.__summary = sum;
      return r;
    }); }).then(function(r) {
      if (!r.ok) return r;
      var list = r.data && Array.isArray(r.data.resultList) ? r.data.resultList : [];
      var note = '金额单位为分；最近订单可能包含未付款订单，以订单统计为准', sum = r.data && r.data.__summary || null;
      if (list.length) return {ok:true,data:{total:Number(r.data && r.data.total) || list.length,summary:sum,note:note,orders:list.slice(0,5).map(orderView)}};
      // 近期没有订单时查全部订单（含历史）。
      return pddPost('/latitude/order/userAllOrder', {pageNo:1,pageSize:5,showHistory:true,uid:String(uid)}).then(function(all) {
        var rows = all.ok && all.data && Array.isArray(all.data.orders) ? all.data.orders : [];
        return {ok:true,data:{total:all.ok ? (Number(all.data && all.data.total) || rows.length) : 0,summary:sum,note:note,orders:rows.slice(0,5).map(orderView)}};
      });
    });
  }
  // 本店在售商品（客服页「全部商品」同一接口，分页）。商家后台的商品列表接口有频控，不用。
  function catalog(uid, maxPages) {
    if (PLATFORM !== 'pdd' || !validPddId(uid)) return Promise.resolve({ok:false,error:'买家标识无效'});
    var pages = Math.max(1, Math.min(10, Number(maxPages) || 5)), out = [], seen = new Set();
    function next(n) {
      if (n > pages) return Promise.resolve({ok:true,data:out});
      return pddPost('/latitude/goods/recommendGoods', {uid:uid,pageNum:n,pageSize:10}).then(function(r) {
        if (!r.ok) return out.length ? {ok:true,data:out} : r;
        var list = (r.data && Array.isArray(r.data.onSaleGoods) ? r.data.onSaleGoods : []).map(goodsView).filter(function(g) { return g && g.goodsId && !seen.has(g.goodsId); });
        list.forEach(function(g) { seen.add(g.goodsId); out.push(g); });
        return list.length < 10 ? {ok:true,data:out} : new Promise(function(res) { setTimeout(res, 600); }).then(function() { return next(n + 1); });
      });
    }
    return next(1);
  }
  // 商家后台在售商品兜底接口：无买家会话 uid 时，改走管理端商品列表读取在售商品。
  function mallCatalog(maxPages) {
    if (PLATFORM !== 'pdd') return Promise.resolve({ok:false,error:'当前页面不是拼多多商家后台'});
    var pages = Math.max(1, Math.min(5, Number(maxPages) || 2)), out = [], seen = new Set();
    function pickList(d) {
      if (!d || typeof d !== 'object') return [];
      return Array.isArray(d.goods_list) ? d.goods_list : Array.isArray(d.goodsList) ? d.goodsList : Array.isArray(d.list) ? d.list : [];
    }
    function mapMallGoods(g) {
      if (!g || typeof g !== 'object') return null;
      var gid = g.goods_id != null ? g.goods_id : g.goodsId != null ? g.goodsId : g.id;
      if (gid == null || !/^\d{1,20}$/.test(String(gid))) return null;
      var lo = yuan(g.min_group_price != null ? g.min_group_price : g.minOnSaleGroupPrice);
      var hi = yuan(g.max_group_price != null ? g.max_group_price : g.maxOnSaleGroupPrice);
      var price = lo == null ? (g.price_desc || g.defaultPriceStr || null) : (hi != null && hi !== lo ? lo + '-' + hi : lo);
      return {goodsId:String(gid), name:String(g.goods_name || g.goodsName || '').slice(0, 80), price:price};
    }
    function next(n) {
      if (n > pages) return Promise.resolve({ok:true,data:out});
      return pddPost('/vodka/v2/mms/query/display/mall/goodsList', {page:n,size:20,is_onsale:1,sold_out:0}).then(function(r) {
        if (!r.ok) return out.length ? {ok:true,data:out} : r;
        var raw = pickList(r.data);
        var list = raw.map(mapMallGoods).filter(function(g) { return g && g.goodsId && !seen.has(g.goodsId); });
        list.forEach(function(g) { seen.add(g.goodsId); out.push(g); });
        return raw.length < 20 ? {ok:true,data:out} : new Promise(function(res) { setTimeout(res, 600); }).then(function() { return next(n + 1); });
      });
    }
    return next(1);
  }
  // 商品详情（商家后台只读接口）：规格/拼团价/单买价/库存、发货时效、售后承诺、详情图。
  function goodsDetail(goodsId) {
    var id = String(goodsId || '');
    if (PLATFORM !== 'pdd' || !/^\d{1,20}$/.test(id)) return Promise.resolve({ok:false,error:'商品标识无效'});
    return pddPost('/glide/v2/mms/query/commit/on_shop/detail', {goods_id:Number(id)}).then(function(r) {
      if (!r.ok) return r;
      var d = r.data || {};
      var skus = (Array.isArray(d.skus) ? d.skus : []).filter(function(k) { return k && k.is_onsale !== 0; }).slice(0, 40).map(function(k) {
        return {spec:(Array.isArray(k.spec) ? k.spec : []).map(function(x) { return (x.parent_name ? x.parent_name + '：' : '') + (x.spec_name || ''); }).join('，').slice(0, 80),
          groupPrice:yuan(k.multi_price), price:yuan(k.price), stock:Number(k.quantity) || 0, skuId:k.sku_id != null ? String(k.sku_id) : ''};
      });
      var gallery = function(list) { return (Array.isArray(list) ? list : []).filter(function(x) { return x && /^https:\/\/img\.pddpic\.com\//.test(String(x.url || '')); }).slice(0, 30).map(function(x) { return {url:String(x.url), height:Number(x.height) || 0, width:Number(x.width) || 0}; }); };
      return {ok:true,data:{goodsId:id, version:String(d.goods_commit_id || ''), name:String(d.goods_name || '').slice(0, 100), desc:String(d.goods_desc || '').slice(0, 300),
        cats:(Array.isArray(d.cats) ? d.cats : []).filter(Boolean).map(String).slice(0, 4), marketPrice:yuan(d.market_price),
        minGroupPrice:yuan(d.min_group_price), maxGroupPrice:yuan(d.max_group_price), skus:skus,
        shipHours:Number(d.shipment_limit_second) > 0 ? Math.round(Number(d.shipment_limit_second) / 3600) : null,
        refundable:d.is_refundable === 1, fakeCompensation:d.is_folt === 1, preSale:d.is_pre_sale === 1,
        twoPiecesDiscount:Number(d.two_pieces_discount) > 0 && Number(d.two_pieces_discount) < 100 ? Number(d.two_pieces_discount) : null,
        groupSize:d.groups && Number(d.groups.customer_num) || null, buyLimit:d.groups && Number(d.groups.buy_limit) < 999999 ? Number(d.groups.buy_limit) : null,
        detailImages:gallery(d.detail_gallery), carouselImages:gallery(d.carousel_gallery).slice(0, 3)}};
    });
  }
  // 把详情图竖向拼成若干张长图（每张不超过 maxHeight 像素），供识图模型一次读完详情页。只读公开图床。
  function detailImages(urls, opts) {
    var o = opts || {}, maxHeight = Math.max(800, Math.min(4000, Number(o.maxHeight) || 2400)), maxOut = Math.max(1, Math.min(6, Number(o.maxOut) || 6)), width = Math.max(400, Math.min(1000, Number(o.width) || 750));
    var list = (Array.isArray(urls) ? urls : []).map(String).filter(function(u) { return /^https:\/\/img\.pddpic\.com\//.test(u); }).slice(0, 30);
    return Promise.all(list.map(function(u) {
      return fetch(u, {credentials:'omit'}).then(function(r) { if (!r.ok) throw 0; return r.blob(); }).then(function(b) { return b.size > 15 * 1024 * 1024 ? null : createImageBitmap(b); }).catch(function() { return null; });
    })).then(function(bmps) {
      var groups = [], cur = [], h = 0;
      bmps.filter(Boolean).forEach(function(bmp) {
        var sh = Math.round(bmp.height * width / bmp.width);
        if (sh > maxHeight) { if (cur.length) { groups.push(cur); cur = []; h = 0; } groups.push([bmp]); return; }
        if (h + sh > maxHeight && cur.length) { groups.push(cur); cur = []; h = 0; }
        cur.push(bmp); h += sh;
      });
      if (cur.length) groups.push(cur);
      var out = groups.slice(0, maxOut).map(function(g) {
        var total = g.reduce(function(a, b) { return a + Math.round(b.height * width / b.width); }, 0), k = Math.min(1, maxHeight / total);
        var c = document.createElement('canvas'); c.width = Math.round(width * k); c.height = Math.round(total * k);
        var ctx = c.getContext('2d'), y = 0; ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
        g.forEach(function(b) { var hh = Math.round(b.height * width / b.width * k); ctx.drawImage(b, 0, y, c.width, hh); y += hh; });
        var q = 0.82, url = c.toDataURL('image/jpeg', q);
        while (url.length > 1.4 * 1024 * 1024 * 4 / 3 && q > 0.4) { q -= 0.12; url = c.toDataURL('image/jpeg', q); }
        return url;
      });
      return {ok:true,data:out,total:groups.length};
    });
  }
  // 「对方正在输入」提示（平台原生），起草期间让买家知道有人在回复。
  function typing(uid) {
    if (PLATFORM !== 'pdd' || !validPddId(uid)) return Promise.resolve({ok:false});
    return pddPost('/plateau/conv/typing', {uid:uid});
  }
  // 发送拼多多原生商品卡片（与后台右侧「商品推荐 → 发送」同一接口），以平台消息里出现该商品卡片为送达确认。
  function sendGoodsCard(uid, goodsId) {
    var gid = String(goodsId || '');
    if (PLATFORM !== 'pdd' || !validPddId(uid) || !/^\d{1,20}$/.test(gid)) return Promise.resolve({ok:false,confirmed:false,error:'参数无效'});
    var blocked = pddBlock();
    if (blocked) return Promise.resolve({ok:false,confirmed:false,error:'拼多多客服页异常（' + blocked.reason + '），未发送'});
    var chat = pddStoreChat(uid), before = new Set((chat && Array.isArray(chat.messageList) ? chat.messageList : []).map(function(m) { return m && String(m.msg_id); }));
    return pddPost('/plateau/message/send/mallGoodsCard', {uid:uid,goods_id:Number(gid)}).then(function(r) {
      if (!r.ok) return {ok:false,confirmed:false,error:r.error};
      return new Promise(function(resolve) {
        var started = Date.now(), timer = setInterval(function() {
          var c = pddStoreChat(uid), list = c && Array.isArray(c.messageList) ? c.messageList : [];
          var hit = list.find(function(m) { return m && m.msg_id != null && !before.has(String(m.msg_id)) && m.from && m.from.role === 'mall_cs' && m.info && String(m.info.goodsID) === gid; });
          if (hit) { clearInterval(timer); resolve({ok:true,confirmed:true,msgId:String(hit.msg_id)}); }
          else if (Date.now() - started > 6000) { clearInterval(timer); resolve({ok:true,confirmed:false,error:'已提交，未在会话里看到卡片回执'}); }
        }, 150);
      });
    });
  }
  // 售后（基于已加载的拼多多售后模块）：先查可申请类型；发卡片走平台原生申请卡，顾客确认后才生效。
  var AFTERSALE_TYPE = {refund:1, return_refund:2, replenish:3, exchange:4, repair:5};
  function aftersaleOptions(uid, orderSn) {
    var as = window.pddAftersale, sn = String(orderSn || '').trim();
    if (PLATFORM !== 'pdd' || !validPddId(uid) || !sn) return Promise.resolve({ok:false,error:'参数无效'});
    if (!as || typeof as.inspect !== 'function') return Promise.resolve({ok:false,error:'售后模块未加载'});
    return Promise.resolve().then(function() { return as.inspect(sn, {uid:String(uid)}); }).then(function(ctx) {
      var order = ctx && ctx.order || {};
      return {ok:true,data:{orderSn:sn, available:(ctx.available || []).map(function(x) { return {type:Number(x.type), label:String(x.label || '')}; }),
        shipped:Number(ctx.info && ctx.info.shipping_status) !== 0, hasExisting:!!ctx.hasExistingAfterSales,
        orderAmount:yuan(order.orderAmount), goodsName:String(order.goodsName || '').slice(0, 60)}};
    }, function(e) { return {ok:false,error:String(e && e.message || e).slice(0, 160)}; });
  }
  function aftersaleCard(uid, orderSn, kind, opts) {
    var as = window.pddAftersale, sn = String(orderSn || '').trim(), type = AFTERSALE_TYPE[kind], o = opts || {};
    if (PLATFORM !== 'pdd' || !validPddId(uid) || !sn || !type) return Promise.resolve({ok:false,error:'参数无效'});
    if (!as || typeof as.apply !== 'function') return Promise.resolve({ok:false,error:'售后模块未加载'});
    var blocked = pddBlock();
    if (blocked) return Promise.resolve({ok:false,error:'拼多多客服页异常（' + blocked.reason + '），未发送'});
    return Promise.resolve().then(function() { return as.inspect(sn, {uid:String(uid)}); }).then(function(ctx) {
      var input = {orderSn:sn, uid:String(uid), context:ctx, submit:true};
      if (o.reason) input.reason = String(o.reason);
      if (o.message) input.message = String(o.message);
      if (type <= 2) {
        var max = ctx && ctx.order ? Number(ctx.order.orderAmount) / 100 : null, amount = Number(o.amount) > 0 ? Number(o.amount) : max;
        if (!amount || (max != null && amount > max)) throw new Error('退款金额无效');
        input.Amount = amount;
      }
      return as.apply(type, input);
    }).then(function(r) { return {ok:!!(r && r.submitted), confirmed:!!(r && r.submitted)}; },
      function(e) { return {ok:false,confirmed:false,error:String(e && e.message || e).slice(0, 160)}; });
  }
  // 物流轨迹（与订单面板「查看物流」同一接口）。只返回快递公司、单号和最近的轨迹，不含收件信息。
  function logistics(orderSn) {
    var sn = String(orderSn || '').trim();
    if (PLATFORM !== 'pdd' || !/^[\w-]{6,40}$/.test(sn)) return Promise.resolve({ok:false,error:'订单号无效'});
    return fetch('/express_base/mms/track/' + encodeURIComponent(sn) + '?source=MMS_ORDER', {credentials:'include'})
      .then(function(r) { return r.json(); })
      .then(function(j) {
        var err = String(j && (j.error_msg || j.errorMsg) || '');
        // 平台对未发货订单返回「订单未发货」，这是明确的状态，不是查询失败。
        if (j && j.success === false && /未发货/.test(err)) return {ok:true,data:{orderSn:sn, shipped:false, status:'未发货'}};
        if (!j || j.success === false) return {ok:false,error:(err || '物流接口失败').slice(0, 80)};
        var r = j.result || {}, traces = (Array.isArray(r.traces) ? r.traces : []).map(function(t) { return {time:String(t.time || ''), info:String(t.info || '').slice(0, 120)}; });
        var latest = traces[0] || null, at = latest ? Date.parse(latest.time.replace(/-/g, '/')) : NaN;
        var days = Number.isFinite(at) ? Math.floor((Date.now() - at) / 86400000) : null;
        return {ok:true,data:{orderSn:sn, shipped:!!r.tracking_number, status:r.tracking_number ? '已发货' : '未发货', company:r.shipping_name || null, trackingNumber:r.tracking_number || null,
          lastUpdate:latest ? latest.time : null, daysSinceUpdate:days, stale:days != null && days >= 3,
          note:days != null && days >= 3 ? '物流已 ' + days + ' 天没有更新' : '', traces:traces.slice(0, 10)}};
      }, function() { return {ok:false,error:'物流接口无响应'}; });
  }
  // 邀请下单卡片（客服页「邀请下单」同一接口）：顾客在卡片上直接按原价下单。不附带商家优惠（couponAmount 固定 0）。
  function inviteOrder(uid, items) {
    if (PLATFORM !== 'pdd' || !validPddId(uid)) return Promise.resolve({ok:false,error:'买家标识无效'});
    var blocked = pddBlock();
    if (blocked) return Promise.resolve({ok:false,error:'拼多多客服页异常（' + blocked.reason + '），未发送'});
    var list = (Array.isArray(items) ? items : []).map(function(x) { return {goodsId:String(x && x.goodsId || ''), skuId:String(x && x.skuId || ''), goodsNumber:Math.max(1, Math.min(99, Number(x && x.count) || 1))}; })
      .filter(function(x) { return /^\d{1,20}$/.test(x.goodsId) && /^\d{1,24}$/.test(x.skuId); }).slice(0, 10);
    if (!list.length) return Promise.resolve({ok:false,error:'缺少商品或规格'});
    var chat = pddStoreChat(uid), before = new Set((chat && Array.isArray(chat.messageList) ? chat.messageList : []).map(function(m) { return m && String(m.msg_id); }));
    return Promise.all(list.map(function(x) { return pddPost('/latitude/goods/checkGoodsForSubstituteOrder', {goodsId:Number(x.goodsId)}); })).then(function(checks) {
      var bad = checks.findIndex(function(c) { return !c.ok; });
      if (bad >= 0) return {ok:false,confirmed:false,error:'商品不支持邀请下单：' + (checks[bad].error || '')};
      return pddPost('/latitude/goods/sendSubstituteOrderCard', {goodsList:list.map(function(x) { return {skuId:Number(x.skuId), goodsId:Number(x.goodsId), goodsNumber:x.goodsNumber}; }), uid:Number(uid), note:'', couponAmount:0, autoSendCoupon:true})
        .then(function(r) {
          if (!r.ok) return {ok:false,confirmed:false,error:r.error};
          return new Promise(function(resolve) {
            var started = Date.now(), timer = setInterval(function() {
              var c = pddStoreChat(uid), msgs = c && Array.isArray(c.messageList) ? c.messageList : [];
              var hit = msgs.find(function(m) { return m && m.msg_id != null && !before.has(String(m.msg_id)) && m.from && m.from.role === 'mall_cs'; });
              if (hit) { clearInterval(timer); resolve({ok:true,confirmed:true,msgId:String(hit.msg_id)}); }
              else if (Date.now() - started > 6000) { clearInterval(timer); resolve({ok:true,confirmed:false,error:'已提交，未在会话里看到卡片回执'}); }
            }, 150);
          });
        });
    });
  }
  // 店铺可发给该顾客的优惠券（店铺券、商品券、专属券）。
  function coupons(uid) {
    if (PLATFORM !== 'pdd' || !validPddId(uid)) return Promise.resolve({ok:false,error:'买家标识无效'});
    return pddPost('/latitude/coupon/allCouponList', {uid:uid}).then(function(r) {
      if (!r.ok) return r;
      var d = r.data || {}, view = function(kind) { return function(c) { return {batchSn:String(c.batchSn || c.batch_sn || ''), kind:kind, desc:String(c.batchDesc || c.batch_desc || '').slice(0, 60),
        discountYuan:yuan(c.discount), minOrderYuan:yuan(c.minOrderAmount || c.min_order_amount), goodsName:String(c.goodsName || '').slice(0, 40), remain:c.remainQuantity != null ? Number(c.remainQuantity) : null}; }; };
      var all = [].concat((d.mallCoupons || []).map(view('店铺券')), (d.mallPrivateCoupons || []).map(view('店铺专属券')), (d.goodsCoupons || []).map(view('商品券')), (d.goodsPrivateCoupons || []).map(view('商品专属券')));
      return {ok:true,data:all.filter(function(c) { return c.batchSn; }).slice(0, 30)};
    });
  }
  function sendCoupon(uid, batchSn) {
    var sn = String(batchSn || '').trim();
    if (PLATFORM !== 'pdd' || !validPddId(uid) || !/^[\w-]{4,60}$/.test(sn)) return Promise.resolve({ok:false,error:'参数无效'});
    var blocked = pddBlock();
    if (blocked) return Promise.resolve({ok:false,error:'拼多多客服页异常（' + blocked.reason + '），未发送'});
    return pddPost('/plateau/message/coupon_card/send', {uid:uid, batch_sn:sn}).then(function(r) { return {ok:r.ok && r.data !== false, confirmed:r.ok && r.data !== false, error:r.error}; });
  }
  function buyer(uid) {
    if (PLATFORM !== 'pdd' || !validPddId(uid)) return Promise.resolve({ok:false,error:'买家标识无效'});
    return pddPost('/latitude/user/userInfoWithTags', {uid:uid}).then(function(r) {
      if (!r.ok) return r;
      var d = r.data || {};
      return {ok:true,data:{regularCustomer:!!d.regularCustomer,shopMember:!!d.isShopMember,groupNumber:Number(d.groupNumber) || 0}};
    });
  }
  function receptionQueue() {
    if (!receptionIdle()) return {ok:false,rows:[]};
    var rows = pendingRows().map(function(r) {
      return {uid:r.uid,mid:r.mid,page:receptionPage,revision:operatorRevision};
    });
    return {ok:true,rows:rows};
  }
  function pendingEvidence(id,ticket) {
    if (!ticket || ticket.uid !== id || ticket.page !== receptionPage || ticket.revision !== operatorRevision || presence().humanActive) return null;
    var row = pendingRows(id)[0];
    return row && (!ticket.mid || row.mid === ticket.mid) ? row : null;
  }
  function receptionThread(id,ticket) {
    if (!receptionIdle(ticket)) return {ok:false,stop:true};
    var evidence = pendingEvidence(id,ticket);
    if (!evidence) return {ok:false};
    var out = messages(id), rows = out.ok && pddHistory(id);
    if (!rows) return {ok:false,waiting:true};
    var last = rows[rows.length-1], tail = out.messages[out.messages.length-1];
    if (!tail || tail.role !== 'buyer' || !tail.id || tail.id.trim() !== tail.id || tail.id.length > 80 || tail.text.length > 4000 ||
        roleOf(last) !== 'buyer' || messageId(last) !== tail.id || msgText(last) !== tail.text ||
        (evidence.mid && evidence.mid !== tail.id)) return {ok:false,waiting:true};
    return out;
  }
  async function openPending(id,ticket) {
    if (!receptionIdle(ticket)) return {ok:false,stop:true};
    var item = pendingEvidence(id,ticket);
    if (!item) return {ok:false};
    currentChat = currentElId = null;
    if (!pddActive(id)) pddClick(item.el);
    // 高亮和消息区可能分两次刷新。限时等两次连续一致的买家末条，不再点击，也不退回旧会话。
    var deadline = Date.now()+700, first = null;
    for (var n=0; n<15 && Date.now()<=deadline; n++) {
      if (!receptionIdle(ticket)) return {ok:false,stop:true};
      if (pddActive(id)) {
        currentChat = currentElId = id;
        var out = receptionThread(id,ticket);
        if (out.ok) {
          var last = out.messages[out.messages.length-1];
          if (first) return first.id === last.id && first.text === last.text ? out : {ok:false};
          first = last;
        } else if (!out.waiting || first) return out;
      } else if (first) return {ok:false};
      await new Promise(function(resolve) {setTimeout(resolve,45);});
    }
    return {ok:false,skipped:true,error:'未确认待回复会话或最新买家消息，已让位'};
  }

  // 只补一个用户主动触发的关闭入口。使用拼多多原生「今天不再提示」，不替用户授权、隐藏遮罩或自动点击。
  function installNotificationDismissal() {
    if (window.__YIKE_PLATFORM !== 'pdd' || window.top !== window ||
        location.origin !== 'https://mms.pinduoduo.com') return;
    var owner = window.__sp, active = null, scheduled = 0;
    var modal = 'dialog[open],[role="dialog"],[role="alertdialog"],[aria-modal="true"],.el-message-box,[class*="modal" i],[class*="dialog" i],[class*="popup" i]';
    var unsafe = 'form,input,textarea,iframe,[contenteditable="true"],[role="checkbox"],[class*="captcha" i],[class*="verify" i]';
    var ownButton = '[data-yike-notice-close]';
    function identify() {
      if (owner !== window.__sp || document.hidden || !/^\/chat-merchant(?:\/index(?:\.html)?)?\/?$/.test(location.pathname) ||
          /login|passport|verify|captcha|auth|security|confirm/i.test(location.hash)) return null;
      var choices = new Map(), cache = new WeakMap();
      var excluded = SEL.msgList.concat(SEL.msgItem,SEL.convItem,['[role="log"]','[data-chat-id]','form','[contenteditable="true"]']).join(',');
      document.querySelectorAll(modal).forEach(function(box) {
        if (box.closest(excluded) || box.querySelector(unsafe) || !shownInPage(box,cache)) return;
        var text = box.textContent.replace(/\s/g,'');
        if (text.length > 500 || !text.includes('浏览器未开启通知') || !text.includes('去开启') ||
            !text.includes('今天不再提示') || /验证码|登录|支付|确认操作|身份验证/.test(text)) return;
        // 允许平台在按钮和标题内套 span，但同一弹窗内每个标签必须唯一且可见。
        var nodes = Array.from(box.querySelectorAll('h1,h2,h3,h4,h5,h6,[role="heading"],[role="button"],button,a,span,p,strong,div'));
        function exact(name) {
          var found = nodes.filter(function(n) {return n.textContent.replace(/\s/g,'') === name && shownInPage(n,cache);});
          var leaf = found.pop();
          return leaf && found.every(function(n) {return n.contains(leaf);}) ? leaf : null;
        }
        var title = exact('浏览器未开启通知'), later = exact('今天不再提示'), enable = exact('去开启');
        if (!title || !later || !enable || title.closest('a,button,[role="button"]')) return;
        var action = later.closest('button,[role="button"],a') || later;
        if (!box.contains(action) || action.contains(enable) || action.contains(title) || action.closest('[disabled],[aria-disabled="true"]') ||
            (action.hasAttribute('href') && !/^(?:#|javascript:void\(0\);?)$/i.test(action.getAttribute('href')))) return;
        if (Array.from(box.querySelectorAll('button,a[href],[role="button"]')).some(function(n) {
          return !n.matches(ownButton) && !n.contains(later) && !n.contains(enable) && shownInPage(n,cache);
        })) return;
        choices.set(action, {title:title,action:action});
      });
      if (choices.size !== 1) return null;
      var choice = choices.values().next().value;
      // 另一层安全确认或对话框挡住目标时，不穿透操作下面的按钮。
      if (Array.from(document.querySelectorAll('dialog[open],[role="dialog"],[role="alertdialog"],[aria-modal="true"]')).some(function(other) {
        return !other.contains(choice.action) && shownInPage(other,cache);
      })) return null;
      if (document.elementFromPoint) {
        var rect = choice.action.getBoundingClientRect();
        var top = document.elementFromPoint(rect.left+rect.width/2,rect.top+rect.height/2);
        if (!rect.width || !rect.height || !top || !choice.action.contains(top)) return null;
      }
      return choice;
    }
    function current(item) {
      var match = identify();
      return active === item && match && match.action === item.action && match.title === item.title;
    }
    function dismiss(event) {
      var item = active;
      if (!item || item.busy || !current(item)) return;
      event.preventDefault(); event.stopPropagation();
      item.busy = true;
      try { item.action.click(); } catch (_) { /* 由延迟复核处理原生控件不接受操作的情况 */ }
      setTimeout(function() {
        item.busy = false;
        if (current(item) && !item.hint) {
          item.hint = document.createElement('small');
          item.hint.setAttribute('role','status');
          item.hint.style.cssText = 'display:block;font:12px/1.5 sans-serif;color:inherit';
          item.hint.textContent = '平台未关闭提示，请直接点「今天不再提示」或收起浏览器。';
          item.title.after(item.hint);
        }
      },600);
    }
    function refresh() {
      scheduled = 0;
      var match = identify();
      if (active && active.button.isConnected && match && match.title === active.title && match.action === active.action) return;
      if (active) {active.button.remove(); if (active.hint) active.hint.remove(); active = null;}
      if (!match) return;
      var button = document.createElement('button');
      button.type = 'button'; button.setAttribute('data-yike-notice-close','');
      button.title = '关闭通知提示（今天不再提示，Esc）'; button.setAttribute('aria-label',button.title);
      button.style.cssText = 'display:inline-block;vertical-align:middle;margin-left:8px;width:26px;height:26px;padding:0;border:0;border-radius:50%;cursor:pointer;color:inherit;background:linear-gradient(45deg,transparent 44%,currentColor 45% 55%,transparent 56%) center/12px 12px no-repeat,linear-gradient(-45deg,transparent 44%,currentColor 45% 55%,transparent 56%) center/12px 12px no-repeat';
      active = {title:match.title,action:match.action,button:button};
      button.addEventListener('click',dismiss);
      match.title.appendChild(button);
    }
    function schedule() { if (!scheduled) scheduled = setTimeout(refresh,80); }
    var observer = new MutationObserver(function(records) {
      if (scheduled) return;
      if (records.some(function(r) {
        var el = r.target.nodeType === 1 ? r.target : r.target.parentElement;
        return (el && el.closest(modal)) || Array.from(r.addedNodes).concat(Array.from(r.removedNodes)).some(function(n) {
          return n.nodeType === 1 && (n.matches(modal) || n.querySelector(modal));
        });
      }) || (active && !active.button.isConnected)) schedule();
    });
    observer.observe(document.documentElement,{childList:true,subtree:true,characterData:true,attributes:true,
      attributeFilter:['hidden','aria-hidden','aria-modal','open','class','style','disabled','aria-disabled']});
    document.addEventListener('keydown',function(event) {
      if (event.key !== 'Escape' || event.defaultPrevented || event.repeat || event.isComposing || event.altKey ||
          event.ctrlKey || event.metaKey || (event.target.closest && event.target.closest(unsafe))) return;
      dismiss(event);
    },true);
    document.addEventListener('visibilitychange',schedule);
    ['transitionend','animationend'].forEach(function(name) {
      document.addEventListener(name,function(event) {if (event.target.closest && event.target.closest(modal)) schedule();});
    });
    window.addEventListener('hashchange',schedule);
    refresh();
  }

  // ---------- PDD REA 补齐能力：售后监控只读拉单 / 媒体收发 / 转接 / 备注 / 改地址 / 小额打款 / 弹窗清障 / 聊天记录 ----------
  function pddSleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  function pddVis(el) {
    try {
      if (!el || !el.isConnected) return false;
      var r = el.getBoundingClientRect(), s = getComputedStyle(el);
      return r.width > 0 && r.height > 0 && s.display !== 'none' && s.visibility !== 'hidden' && s.opacity !== '0';
    } catch (e) { return false; }
  }
  function pddText(el) { return String((el && (el.innerText || el.textContent)) || '').replace(/\s+/g, ' ').trim(); }
  function pddFire(el) {
    if (!el) return false;
    try { el.scrollIntoView({ block: 'center', inline: 'nearest' }); } catch (e) {}
    try {
      var r = el.getBoundingClientRect ? el.getBoundingClientRect() : { left: 0, top: 0, width: 0, height: 0 };
      var opt = { bubbles: true, cancelable: true, view: window, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2 };
      ['mouseover', 'mousedown', 'mouseup', 'click'].forEach(function (t) { el.dispatchEvent(new MouseEvent(t, opt)); });
      if (typeof el.click === 'function') el.click();
    } catch (e) { try { el.click(); } catch (e2) {} }
    return true;
  }

  // 1) 售后监控只读拉单 + 待处理工单数（不自动执行任何退款）
  var PDD_AS_DONE = /退款成功|已退款|售后关闭|已关闭|已取消|已撤销|已拒绝|已完成|平台已处理|自动关闭|售后成功|退款完成|退货成功|换货成功|补寄成功|已驳回|已失效|等待买家|待买家|等待消费者|买家退货中/;
  function sanitizePddAftersale(raw) {
    if (!raw || typeof raw !== 'object') return null;
    var id = String(raw.id || raw.afterSalesId || '').replace(/[^\d]/g, '');
    if (!/^\d{6,30}$/.test(id)) return null;
    var statusDesc = String(raw.afterSalesStatusDesc || '').trim();
    var tTitle = String(raw.afterSalesTitle || '').slice(0, 40);
    var shipDesc = String(raw.sellerAfterSalesShippingStatusDesc || '').trim();
    if (PDD_AS_DONE.test(statusDesc + ' ' + tTitle + ' ' + shipDesc)) return null;
    var rawOrder = String(raw.orderSn || '').trim();
    var orderId = /^[A-Za-z0-9-]{6,40}$/.test(rawOrder) ? rawOrder : '';
    var tCode = Number(raw.afterSalesType);
    var refundOnly = tCode === 1 || /仅退款/.test(tTitle);
    var type = refundOnly ? 1 : (tCode === 2 || /退货/.test(tTitle)) ? 2 : (tCode === 3 || /补寄/.test(tTitle)) ? 7 : (tCode === 4 || /换货/.test(tTitle)) ? 6 : 0;
    var remain = Number(raw.expireRemainTime);
    var deadline = Number.isFinite(remain) && remain > 0 ? (remain > 1e12 ? remain : (remain > 1e9 ? remain * 1000 : Date.now() + remain * 1000)) : 0;
    var created = Number(raw.createdAt);
    return {
      id: id,
      orderId: orderId,
      type: type,
      typeText: tTitle || (refundOnly ? '仅退款' : '售后'),
      refundOnly: refundOnly,
      status: Number(raw.afterSalesStatus) || 0,
      statusText: String(statusDesc || tTitle || shipDesc || '待商家处理').slice(0, 40),
      reason: String(raw.afterSalesReasonDesc || '').slice(0, 80),
      amount: Math.max(0, Number(raw.refundAmount) || 0),
      payAmount: Math.max(0, Number(raw.receiveAmount) || 0),
      quantity: 1,
      applyAt: Number.isFinite(created) && created > 0 ? (created > 1e12 ? created : created * 1000) : 0,
      deadline: deadline,
      deadlineAction: deadline ? '超时自动处理' : '',
      product: String(raw.goodsName || '').slice(0, 100),
      logisticsText: shipDesc.slice(0, 40),
      returnLogisticsText: '',
      interceptTip: '',
      arbitrate: '',
      buyerId: /^\d{1,30}$/.test(String(raw.uid || '')) ? String(raw.uid) : ''
    };
  }
  function aftersaleList(opts) {
    if (PLATFORM !== 'pdd') return Promise.resolve({ ok: false, error: '仅支持拼多多' });
    opts = opts || {};
    var page = Math.max(1, Math.min(20, Number(opts.page) || 1));
    var size = Math.max(1, Math.min(50, Number(opts.size) || 20));
    return pddSignedRequest('POST', '/mercury/mms/afterSales/queryList?source=MMS_TRACK_STATUS', {
      pageNumber: page,
      pageSize: size,
      orderByCreatedAtDesc: true,
      mallRemarkStatus: null,
      mallRemarkTag: null
    }).then(function (r) {
      if (!r.ok) return r;
      var d = r.data || {}, raw = Array.isArray(d.list) ? d.list : [];
      var items = raw.map(sanitizePddAftersale).filter(Boolean);
      var rawTotal = Number(d.total) || raw.length;
      return { ok: true, data: { items: items, total: items.length, rawTotal: rawTotal, hasMore: page * size < rawTotal && raw.length >= size } };
    });
  }
  function workOrders() {
    if (PLATFORM !== 'pdd') return Promise.resolve({ ok: false, error: '仅支持拼多多' });
    var nowMs = Date.now(), startMs = nowMs - 30 * 86400 * 1000;
    return pddSignedRequest('POST', '/strickland/sop/mms/todoList', {
      serviceStatus: [0],
      problemType: [null],
      createStartTime: startMs,
      createEndTime: nowMs,
      pageNum: 1,
      pageSize: 10
    }).then(function (r) {
      if (!r.ok) return r;
      var d = r.data || {};
      return { ok: true, data: { pending: Number(d.total) || (Array.isArray(d.list) ? d.list.length : 0) } };
    });
  }

  // 2) 买家来图识图 + 发送图片 + 发送视频
  var PDD_IMG_HOST = /(^|\.)(pddpic\.com|pinduoduo\.com|yangkeduo\.com)$/i;
  function imageData(url) {
    try {
      var u = new URL(String(url));
      if (u.protocol !== 'https:' || !PDD_IMG_HOST.test(u.hostname)) return Promise.resolve({ ok: false, error: '不支持的拼多多图片地址' });
    } catch (e) { return Promise.resolve({ ok: false, error: '图片地址无效' }); }
    return fetch(String(url), { credentials: 'omit' }).then(function (r) {
      if (!r.ok) throw new Error('图片下载失败');
      return r.blob();
    }).then(function (blob) {
      if (blob.size > 15 * 1024 * 1024) throw new Error('图片过大');
      return new Promise(function (resolve, reject) {
        var fr = new FileReader();
        fr.onload = function () {
          var raw = String(fr.result || '');
          if (raw.length <= 1400 * 1024) return resolve({ ok: true, data: raw });
          try {
            var img = new Image();
            img.onload = function () {
              var k = Math.min(1, 1024 / Math.max(img.width || 1, img.height || 1));
              var c = document.createElement('canvas');
              c.width = Math.max(1, Math.round((img.width || 512) * k));
              c.height = Math.max(1, Math.round((img.height || 512) * k));
              c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
              resolve({ ok: true, data: c.toDataURL('image/jpeg', 0.85) });
            };
            img.onerror = function () { resolve({ ok: true, data: raw }); };
            img.src = raw;
          } catch (e) { resolve({ ok: true, data: raw }); }
        };
        fr.onerror = function () { reject(new Error('读取图片失败')); };
        fr.readAsDataURL(blob);
      });
    }).catch(function (e) { return { ok: false, error: String(e && e.message || e) }; });
  }
  function parsePddMedia(dataUrl, maxBytes) {
    var m = /^data:([^;]+);base64,([A-Za-z0-9+/=]+)$/.exec(String(dataUrl || '').trim());
    if (!m) return { error: '媒体数据格式无效' };
    if (Math.floor(m[2].length * 3 / 4) > maxBytes) return { error: '文件超出大小限制' };
    var bin = atob(m[2]), u8 = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
    if (u8.length > maxBytes) return { error: '文件超出大小限制' };
    var mime = m[1].toLowerCase(), ext = 'bin';
    if (u8[0] === 255 && u8[1] === 216) { mime = 'image/jpeg'; ext = 'jpg'; }
    else if (u8[0] === 137 && u8[1] === 80 && u8[2] === 78) { mime = 'image/png'; ext = 'png'; }
    else if (u8[0] === 71 && u8[1] === 73 && u8[2] === 70) { mime = 'image/gif'; ext = 'gif'; }
    else if (u8.length > 7 && u8[4] === 102 && u8[5] === 116 && u8[6] === 121 && u8[7] === 112) { mime = 'video/mp4'; ext = 'mp4'; }
    else if (mime === 'video/quicktime') { ext = 'mov'; }
    else if (mime === 'video/mp4') { ext = 'mp4'; }
    else if (mime === 'image/png') { ext = 'png'; }
    else if (mime === 'image/jpeg') { ext = 'jpg'; }
    else if (mime === 'image/gif') { ext = 'gif'; }
    return { u8: u8, mime: mime, ext: ext };
  }
  function injectPddFile(chatId, kind, dataUrl, fileName, maxBytes) {
    var parsed = parsePddMedia(dataUrl, maxBytes);
    if (parsed.error) return Promise.resolve({ ok: false, confirmed: false, error: parsed.error });
    var isVideo = kind === 'video';
    if (isVideo && parsed.mime !== 'video/mp4' && parsed.mime !== 'video/quicktime') return Promise.resolve({ ok: false, confirmed: false, error: '只支持 mp4/mov 视频' });
    if (!isVideo && parsed.mime.indexOf('image/') !== 0) return Promise.resolve({ ok: false, confirmed: false, error: '只支持常见图片格式' });
    var blocked = pddBlock();
    if (blocked) return Promise.resolve({ ok: false, confirmed: false, error: '拼多多客服页异常（' + blocked.reason + '），未发送' });
    var beforeChat = pddStoreChat(chatId);
    var beforeIds = new Set((beforeChat && Array.isArray(beforeChat.messageList) ? beforeChat.messageList : []).map(function (m) { return m && String(m.msg_id); }));
    var beforeRows = pickAll(SEL.msgItem).length;

    var proto = HTMLInputElement.prototype, origClick = proto.click, restored = false;
    function restore() { if (restored) return; restored = true; try { proto.click = origClick; } catch (e) {} }
    var guardTimer = setTimeout(restore, 8000);

    function findInput() {
      var all = Array.prototype.slice.call(document.querySelectorAll('input[type="file"]'));
      var kw = isVideo ? /video|mp4|mov/i : /image|png|jpe?g|gif/i;
      var hit = all.find(function (el) { return kw.test(String(el.accept || '')); });
      return hit || all[0] || null;
    }
    var input = findInput();
    if (!input && !isVideo) {
      var btn = document.querySelector('.reply-box .reply-header .reply-h-left span:nth-child(2) i,.reply-h-left span:nth-child(2) i');
      if (btn) {
        proto.click = function () {
          try { if (this && this.type === 'file') return; } catch (e) {}
          return origClick.apply(this, arguments);
        };
        pddFire(btn);
      }
    }
    return pddSleep(80).then(function () {
      var ins = findInput();
      if (!ins) { clearTimeout(guardTimer); restore(); return { ok: false, confirmed: false, error: isVideo ? '未找到视频上传入口' : '未找到图片上传入口' }; }
      var base = String(fileName || (isVideo ? 'pdd_video' : 'pdd_img')).replace(/\.[^.]+$/, '');
      var f = new File([parsed.u8], base + '.' + parsed.ext, { type: parsed.mime });
      var dt = null;
      try { dt = new DataTransfer(); } catch (e) { dt = null; }
      if (dt) { dt.items.add(f); ins.files = dt.files; }
      else { try { Object.defineProperty(ins, 'files', { value: { 0: f, length: 1 }, configurable: true }); } catch (e) {} }
      clearTimeout(guardTimer);
      restore();
      ins.dispatchEvent(new Event('change', { bubbles: true }));
      var started = Date.now(), clickedOk = false;
      return (function poll() {
        if (!clickedOk) {
          var okBtn = Array.prototype.slice.call(document.querySelectorAll('span.btn-ok,.el-dialog__footer button,.dialog-footer button')).find(pddVis);
          if (okBtn) { clickedOk = true; pddFire(okBtn); }
        }
        var c = pddStoreChat(chatId), list = c && Array.isArray(c.messageList) ? c.messageList : [];
        var hit = list.find(function (m) { return m && m.msg_id != null && !beforeIds.has(String(m.msg_id)) && m.from && m.from.role === 'mall_cs'; });
        var nowRows = pickAll(SEL.msgItem);
        var domEcho = nowRows.length > beforeRows && roleOf(nowRows[nowRows.length - 1]) === 'seller';
        if (hit || domEcho) return { ok: true, confirmed: true, delivered: true, elapsed: Date.now() - started };
        if (Date.now() - started > 8000) return { ok: false, confirmed: false, error: '媒体上传后 8 秒内未检测到回显' };
        return pddSleep(200).then(poll);
      })();
    }).catch(function (e) {
      clearTimeout(guardTimer);
      restore();
      return { ok: false, confirmed: false, error: String(e && e.message || e) };
    });
  }
  function preparePddChat(chatId) {
    if (!validPddId(chatId)) return Promise.resolve({ ok: false, error: '买家标识无效' });
    if (pddActive(chatId)) { currentChat = currentElId = chatId; return Promise.resolve({ ok: true }); }
    return Promise.resolve(open(chatId));
  }
  function sendImage(payload) {
    payload = payload || {};
    var chatId = String(payload.chatId || '').trim();
    if (payload.respectHuman !== false && presence().humanActive) return Promise.resolve({ ok: false, skipped: true, error: '检测到人工正在操作，本轮已避让' });
    if (!payload.dataUrl) return Promise.resolve({ ok: false, confirmed: false, error: '缺少图片内容' });
    return preparePddChat(chatId).then(function (op) {
      if (!op || !op.ok) return { ok: false, confirmed: false, error: (op && op.error) || '会话未确认' };
      return injectPddFile(chatId, 'image', payload.dataUrl, payload.fileName || 'pdd_img', 5 * 1024 * 1024);
    });
  }
  function sendVideo(payload) {
    payload = payload || {};
    var chatId = String(payload.chatId || '').trim();
    if (payload.respectHuman !== false && presence().humanActive) return Promise.resolve({ ok: false, skipped: true, error: '检测到人工正在操作，本轮已避让' });
    return preparePddChat(chatId).then(function (op) {
      if (!op || !op.ok) return { ok: false, confirmed: false, error: (op && op.error) || '会话未确认' };
      var url = String(payload.url || '').trim();
      if (url && /^https:\/\//.test(url)) {
        return pddSignedRequest('POST', '/plateau/message/library_file/send', { uid: chatId, url: url }).then(function (r) {
          return r.ok ? { ok: true, confirmed: true, delivered: true, via: 'library' } : { ok: false, confirmed: false, error: r.error || '发送视频失败' };
        });
      }
      if (!payload.dataUrl) return { ok: false, confirmed: false, error: '缺少视频内容' };
      return injectPddFile(chatId, 'video', payload.dataUrl, payload.fileName || 'pdd_video', 20 * 1024 * 1024);
    });
  }

  // 3) 转接子账号（对齐 L35612-35640）
  function openPddTransferPanel() {
    var existing = Array.prototype.slice.call(document.querySelectorAll('.el-table__body .el-table__row')).filter(pddVis);
    if (existing.length) return Promise.resolve({ openedByUs: false });
    var entry = Array.prototype.slice.call(document.querySelectorAll('div.transfer-chat-wrap > span,div.transfer-chat-wrap')).find(pddVis);
    if (!entry) return Promise.resolve({ error: '未找到拼多多转接入口' });
    pddFire(entry);
    var started = Date.now();
    return (function poll() {
      var rows = Array.prototype.slice.call(document.querySelectorAll('.el-table__body .el-table__row')).filter(pddVis);
      if (rows.length) return Promise.resolve({ openedByUs: true });
      if (Date.now() - started > 2000) return Promise.resolve({ error: '转接客服列表未展开' });
      return pddSleep(100).then(poll);
    })();
  }
  function staff() {
    if (PLATFORM !== 'pdd') return Promise.resolve({ ok: false, error: '仅支持拼多多' });
    return openPddTransferPanel().then(function (r) {
      if (r.error) return { ok: false, error: r.error };
      var rows = Array.prototype.slice.call(document.querySelectorAll('.el-table__body .el-table__row')).filter(pddVis);
      var out = [], seen = Object.create(null);
      for (var i = 0; i < rows.length; i++) {
        var cell = rows[i].querySelector('td.el-table_1_column_1 > .cell') || rows[i].querySelector('td .cell');
        var name = pddText(cell).slice(0, 40);
        if (!name || seen[name]) continue;
        seen[name] = 1;
        var hasBtn = !!rows[i].querySelector('.item-btn-transfer');
        out.push({ id: name, name: name, status: hasBtn ? 1 : 0, current: 0, max: 0, self: false });
      }
      return { ok: true, data: out };
    });
  }
  function transfer(payload) {
    payload = payload || {};
    if (payload.confirm !== true) return Promise.resolve({ ok: false, error: '转接需要确认' });
    var chatId = String(payload.chatId || '').trim();
    var targetName = String(payload.staffName || payload.staffId || '').trim();
    var reasonText = String(payload.reason || '无原因直接转移').trim();
    if (!targetName) return Promise.resolve({ ok: false, error: '目标客服不能为空' });
    var blocked = pddBlock();
    if (blocked) return Promise.resolve({ ok: false, error: '拼多多客服页异常（' + blocked.reason + '），未转接' });
    return preparePddChat(chatId).then(function (op) {
      if (!op || !op.ok) return { ok: false, error: (op && op.error) || '会话未确认' };
      return openPddTransferPanel();
    }).then(function (r) {
      if (r.error) return { ok: false, error: r.error };
      var searchInput = document.querySelector('.el-input__inner[maxlength="60"]');
      if (searchInput && pddVis(searchInput)) setInputValue(searchInput, targetName);
      return pddSleep(100).then(function () {
        var rows = Array.prototype.slice.call(document.querySelectorAll('.el-table__body .el-table__row')).filter(pddVis);
        var matchRow = rows.find(function (row) {
          var cell = row.querySelector('td.el-table_1_column_1 > .cell') || row.querySelector('td .cell');
          return pddText(cell) === targetName;
        });
        if (!matchRow) return { ok: false, error: '未找到目标子账号：' + targetName };
        var btns = Array.prototype.slice.call(matchRow.querySelectorAll('.item-btn-transfer'));
        var btn = btns[0];
        if (!btn) return { ok: false, error: '该子账号当前不支持转接' };
        pddFire(btn);
        var started = Date.now();
        return (function waitReason() {
          var popovers = Array.prototype.slice.call(document.querySelectorAll('.transform-list-popover')).filter(pddVis);
          for (var i = 0; i < popovers.length; i++) {
            var items = Array.prototype.slice.call(popovers[i].querySelectorAll('.trasnfer-remark-item'));
            var hit = items.find(function (it) { return pddText(it.querySelector('.reason-content')) === reasonText; }) || items[0];
            if (hit) { pddFire(hit); return { ok: true, data: { transferred: true } }; }
          }
          if (Date.now() - started > 2000) return { ok: true, data: { transferred: true } };
          return pddSleep(80).then(waitReason);
        })();
      });
    });
  }

  // 4) 订单备注（对齐 L35599-35618）
  function remark(payload) {
    payload = payload || {};
    if (payload.confirm !== true) return Promise.resolve({ ok: false, error: '备注需要确认' });
    var chatId = String(payload.chatId || '').trim();
    var orderId = String(payload.orderId || '').trim();
    var text = String(payload.text || '').trim();
    if (!orderId || orderId.length > 40) return Promise.resolve({ ok: false, error: '订单号无效' });
    if (!text || text.length > 200) return Promise.resolve({ ok: false, error: '备注需为 1–200 字' });
    return preparePddChat(chatId).then(function (op) {
      if (!op || !op.ok) return { ok: false, error: (op && op.error) || '会话未确认' };
      function findBox() {
        var sels = '.remark-box .order-remark-input textarea, .remark-box .order-remark-input .el-textarea__inner, .remark-box textarea.el-textarea__inner';
        return Array.prototype.slice.call(document.querySelectorAll(sels)).find(pddVis) || null;
      }
      var box = findBox();
      if (!box) {
        var cards = Array.prototype.slice.call(document.querySelectorAll('li.order-panel-second-bar,.order-item')).filter(pddVis);
        var card = cards.find(function (el) { return pddText(el).indexOf(orderId) >= 0; }) || cards[0];
        var btn = card ? (card.querySelector('span.order-btn-item') || Array.prototype.slice.call(card.querySelectorAll('span,button')).find(function (x) { return /备注/.test(pddText(x)); })) : null;
        if (btn) pddFire(btn);
      }
      return pddSleep(120).then(function () {
        var input = findBox();
        if (!input) return { ok: false, error: '订单备注输入框不存在' };
        setInputValue(input, text);
        if (String(input.value || '').trim() !== text) return { ok: false, error: '备注内容未写入' };
        var saveBtn = Array.prototype.slice.call(document.querySelectorAll('.remark-box .save-btn,.remark-box button')).find(pddVis);
        if (!saveBtn) return { ok: false, error: '未找到备注保存按钮' };
        pddFire(saveBtn);
        return pddSleep(120).then(function () {
          return { ok: true, data: { verified: String(input.value || '').trim() === text || !pddVis(input) } };
        });
      });
    });
  }

  // 5) 修改地址 & 小额打款（严格显式确认，对齐 L35471 / L35520 / vendor 120）
  function updateAddress(payload) {
    payload = payload || {};
    if (payload.confirm !== true) return Promise.resolve({ ok: false, error: '修改地址需要显式确认' });
    var chatId = String(payload.chatId || '').trim(), orderSn = String(payload.orderSn || '').trim();
    var addr = payload.address && typeof payload.address === 'object' ? payload.address : null;
    if (!validPddId(chatId) || !orderSn || !addr) return Promise.resolve({ ok: false, error: '修改地址参数无效' });
    if (!addr.province_id || !addr.city_id || !addr.district_id || !addr.shipping_address || !addr.receive_name) {
      return Promise.resolve({ ok: false, error: '缺少完整省市区或收件人地址字段' });
    }
    var reqBody = Object.assign({}, addr, { order_sn: orderSn });
    return pddSignedRequest('POST', '/pasta/order/updateAddress', reqBody).then(function (u) {
      if (!u.ok) return { ok: false, stage: 'update', error: u.error || '修改地址失败' };
      return pddSignedRequest('POST', '/latitude/order/addressConfirm/send', { uid: Number(chatId), update: true, orderSn: orderSn }).then(function (c) {
        if (!c.ok) return { ok: false, stage: 'confirm', error: '地址已修改，但发送买家确认卡失败：' + (c.error || '') };
        var detailBody = { order_sn: orderSn, receiver_info: ['mobile', 'name', 'address'], biz_code: 'chat', scene_code: 'mall_customer_wait_shipping_sign' };
        var attempt = 0;
        return (function check() {
          attempt++;
          return pddSignedRequest('POST', '/fopen/order/detail', detailBody).then(function (d) {
            var res = d.ok && d.data || {};
            if (Number(res.province_id) === Number(addr.province_id) && Number(res.city_id) === Number(addr.city_id) && Number(res.district_id) === Number(addr.district_id)) {
              return { ok: true, stage: 'done', verified: true };
            }
            if (attempt >= 4) return { ok: false, stage: 'verify', verified: false, error: '地址已修改、确认卡已发送，但回读校验不一致' };
            return pddSleep(500).then(check);
          });
        })();
      });
    });
  }
  function agreeBuyerAddress(payload) {
    payload = payload || {};
    if (payload.confirm !== true) return Promise.resolve({ ok: false, error: '同意修改地址需要显式确认' });
    var titleEls = Array.prototype.slice.call(document.querySelectorAll('*')).filter(function (el) {
      return pddVis(el) && pddText(el) === '买家申请修改为新地址' && !Array.from(el.children || []).some(function (ch) { return pddText(ch) === '买家申请修改为新地址'; });
    });
    if (!titleEls.length) return Promise.resolve({ ok: false, error: '未找到买家申请修改新地址卡片' });
    var cur = titleEls[titleEls.length - 1], btn = null;
    for (var i = 0; i < 20 && cur; i++) {
      btn = Array.prototype.slice.call(cur.querySelectorAll('button,[role="button"],a,div,span')).find(function (el) {
        return pddVis(el) && pddText(el) === '同意修改' && !Array.from(el.children || []).some(function (ch) { return pddText(ch) === '同意修改'; });
      });
      if (btn) break;
      cur = cur.parentElement;
    }
    if (!btn) return Promise.resolve({ ok: false, error: '未找到「同意修改」按钮' });
    pddFire(btn);
    return Promise.resolve({ ok: true, clicked: true });
  }
  function littlePay(payload) {
    payload = payload || {};
    if (payload.confirm !== true) return Promise.resolve({ ok: false, error: '小额打款需要显式确认' });
    var orderSn = String(payload.orderSn || '').trim();
    var amount = Number(payload.amount);
    var kind = String(payload.type || '其他').trim();
    var remarkText = String(payload.remark || '').slice(0, 200);
    if (!orderSn || !Number.isFinite(amount) || amount <= 0) return Promise.resolve({ ok: false, error: '订单号或打款金额无效' });
    var typeMap = { Freight: '补运费', freight: '补运费', '补运费': '补运费', difference: '补差价', '补差价': '补差价', other: '其他', '其他': '其他' };
    var typeLabel = typeMap[kind] || '其他';
    var allVis = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)).filter(pddVis); };
    var exactClick = function (root, labels) {
      if (!root) return false;
      var nodes = allVis('button,.el-button,[role="button"],span', root);
      for (var i = 0; i < labels.length; i++) {
        var hit = nodes.find(function (n) { return pddText(n) === labels[i]; });
        if (hit) { pddFire(hit); return true; }
      }
      return false;
    };
    var findOrderDialog = function () { return allVis('.el-dialog').find(function (el) { return pddText(el).indexOf('选择打款订单') >= 0 && el.querySelector('.order-item'); }) || null; };
    var findPayDialog = function () { return allVis('.el-dialog').find(function (el) { return pddText(el).indexOf('打款金额') >= 0 && el.querySelector('input,textarea'); }) || null; };

    return Promise.resolve().then(function () {
      var orderDlg = findOrderDialog();
      if (!orderDlg) {
        var payBtn = allVis('.centerTools .text-btn,span,button,div').find(function (el) { return pddText(el) === '小额打款'; });
        if (!payBtn) return { ok: false, errorCode: 'NO_ENTRY', error: '没有找到小额打款入口' };
        pddFire(payBtn);
      }
      var started = Date.now();
      return (function waitOrderDlg() {
        var dlg = findOrderDialog();
        if (dlg) return Promise.resolve(dlg);
        if (Date.now() - started > 3000) return Promise.resolve(null);
        return pddSleep(120).then(waitOrderDlg);
      })().then(function (dlg) {
        if (!dlg) return { ok: false, errorCode: 'NO_ORDER_DIALOG', error: '没有出现选择打款订单弹窗' };
        var target = allVis('.order-item', dlg).find(function (el) { return pddText(el).indexOf(orderSn) >= 0; });
        if (!target) return { ok: false, errorCode: 'ORDER_NOT_FOUND', error: '订单列表没有目标订单号' };
        pddFire(target.querySelector('.btn-select,.button-input-secondary') || target);
        var pStarted = Date.now();
        return (function waitPayDlg() {
          var pay = findPayDialog();
          if (pay) return Promise.resolve(pay);
          if (Date.now() - pStarted > 3000) return Promise.resolve(null);
          return pddSleep(120).then(waitPayDlg);
        })();
      }).then(function (pay) {
        if (pay && pay.ok === false) return pay;
        if (!pay) return { ok: false, errorCode: 'NO_PAY_DIALOG', error: '没有打开小额打款表单' };
        var radio = allVis('.el-radio', pay).find(function (el) { return pddText(el).indexOf(typeLabel) >= 0; });
        if (!radio) return { ok: false, errorCode: 'NO_TYPE', error: '没有找到打款类型' };
        pddFire(radio);
        var items = Array.prototype.slice.call(pay.querySelectorAll('.el-form-item'));
        var amountItem = items.find(function (el) { return pddText(el).indexOf('打款金额') >= 0; });
        var amountInput = amountItem && amountItem.querySelector('input');
        if (!amountInput) return { ok: false, errorCode: 'NO_AMOUNT_INPUT', error: '没有找到打款金额输入框' };
        setInputValue(amountInput, String(amount));
        var remarkItem = items.find(function (el) { return pddText(el).indexOf('给消费者留言') >= 0; });
        var remarkInput = remarkItem && remarkItem.querySelector('textarea');
        if (remarkInput && remarkText) setInputValue(remarkInput, remarkText);
        if (String(amountInput.value) !== String(amount)) return { ok: false, errorCode: 'WRITE_FAILED', error: '打款金额没有写入' };
        var footer = pay.querySelector('.dialog-footer') || pay;
        if (!exactClick(footer, ['确认'])) return { ok: false, errorCode: 'NO_CONFIRM_BTN', error: '没有找到确认按钮' };

        var loops = 0, handled = {};
        return (function waitOutcome() {
          loops++;
          var perm = allVis('.el-message-box').find(function (el) {
            var t = pddText(el);
            return t.indexOf('没有店铺管理员权限') >= 0 || t.indexOf('客服配额中进行货款打款额度授权') >= 0;
          });
          if (perm) {
            exactClick(perm, ['取消', '关闭']);
            exactClick(pay, ['取消', '取 消']);
            return { ok: false, errorCode: 'NO_STORE_ADMIN_PERMISSION', error: '当前账号没有店铺管理员权限' };
          }
          var visBtns = allVis('button,.el-button,[role="button"],span').map(pddText);
          if (visBtns.some(function (t) { return t.indexOf('手机验证') >= 0; })) return { ok: false, errorCode: 'SMS_REQUIRED', error: '需要人工输入手机验证码' };
          if (visBtns.some(function (t) { return t.indexOf('账户余额不足') >= 0 || t.indexOf('微信充值') >= 0 || t.indexOf('去充值') >= 0; })) {
            exactClick(pay, ['取消', '取 消']);
            return { ok: false, errorCode: 'RECHARGE_REQUIRED', error: '账户余额不足，需要充值' };
          }
          if (!handled.cont && visBtns.indexOf('继续提交') >= 0) { handled.cont = true; exactClick(document, ['继续提交']); return pddSleep(200).then(waitOutcome); }
          if (!handled.conf && visBtns.indexOf('确认打款') >= 0) { handled.conf = true; exactClick(document, ['确认打款']); return pddSleep(200).then(waitOutcome); }
          var okMsg = allVis('.el-message--success').find(function (el) { return pddText(el).indexOf('已发起小额打款申请') >= 0; });
          if (okMsg || !findPayDialog()) return { ok: true, message: '已发起小额打款申请' };
          if (loops >= 20) return { ok: false, errorCode: 'SUBMIT_TIMEOUT', error: '等待小额打款结果超时' };
          return pddSleep(200).then(waitOutcome);
        })();
      });
    });
  }

  // 6) 第二部分 ①：弹窗清障（兼容 127-script.js 并强制禁止自动同意改地址）
  function dismissPopups() {
    if (PLATFORM !== 'pdd') return { ok: true, closed: 0 };
    var g = window.__pddPopupGuard;
    if (g && typeof g.scan === 'function') {
      try { if (g.cfg && Array.isArray(g.cfg.autoConfirmOn)) g.cfg.autoConfirmOn = []; } catch (e) {}
      try {
        var before = typeof g.count === 'function' ? g.count() : 0;
        g.scan();
        var after = typeof g.count === 'function' ? g.count() : 0;
        return { ok: true, via: 'vendor_guard', closed: Math.max(0, after - before) };
      } catch (e) {}
    }
    var KEEP = /修改地址|新地址|收货地址|添加会话|新建会话|登录过期|申请售后|选择打款订单|小额打款|邀请开票|退款|验证码/;
    var BLOCK_CLS = ['mallReplyRateWarning', 'robotPromoteDialog', 'noShuntWarning', 'serviceScoreWarning', 'unifyModal', 'tangramBlockModal', 'robotConvGuide', 'goodsDescGuide', 'installerContact', 'pickupServiceGuide', 'mobile-reply-dialog', 'negative_forbidden_to_send_msg'];
    var BLOCK_TITLE = /回复率|体验分|机器人推广|无分流|未分配|手机端回复|移动端回复|异地|平台客服介入/;
    var CANCEL = ['我再想想', '取消', '关闭', '我知道了', '知道了', '不再提示', '返回', '稍后再说'];
    var boxes = Array.prototype.slice.call(document.querySelectorAll('.el-message-box__wrapper,.el-dialog__wrapper,.drag-dialog__wrapper,[data-testid="beast-core-modal"]')).filter(pddVis);
    var closed = 0;
    for (var i = 0; i < boxes.length; i++) {
      var box = boxes[i];
      var hasIn = Array.prototype.some.call(box.querySelectorAll('input,textarea,select,[contenteditable="true"]'), function (n) { return String(n.type || '').toLowerCase() !== 'hidden' && pddVis(n); });
      if (hasIn) continue;
      var head = box.querySelector('.el-message-box__header,.el-dialog__header,[data-testid="beast-core-modal-header"],[class*="__title___"]');
      var hTxt = pddText(head), allTxt = hTxt || pddText(box);
      if (!allTxt || KEEP.test(allTxt)) continue;
      var cls = String(box.className || '') + ' ' + String((box.querySelector('.el-dialog,.el-message-box') || {}).className || '');
      var hit = BLOCK_CLS.some(function (k) { return cls.indexOf(k) >= 0; }) || (hTxt && BLOCK_TITLE.test(hTxt));
      if (!hit) continue;
      var btns = Array.prototype.slice.call(box.querySelectorAll('button,[role="button"],.el-button,a,.el-dialog__headerbtn,.el-message-box__headerbtn')).filter(pddVis);
      var btn = null;
      for (var w = 0; w < CANCEL.length && !btn; w++) {
        btn = btns.find(function (b) { return pddText(b) === CANCEL[w]; });
      }
      if (!btn) btn = box.querySelector('.el-dialog__headerbtn,.el-message-box__headerbtn,.el-icon-close,[data-testid="beast-core-icon-close"]');
      if (btn && pddVis(btn)) { pddFire(btn); closed++; }
    }
    return { ok: true, via: 'builtin', closed: closed };
  }

  // 7) 第二部分 ②：聊天记录完整读取（优先 store.chatList，降级 DOM）
  function chatHistory(uid, opts) {
    opts = opts || {};
    var limit = Math.max(1, Math.min(500, Number(opts.limit) || 200));
    var id = String(uid || currentChat || '').trim();
    if (!id) return { ok: false, error: '缺少买家标识' };
    if (PLATFORM === 'pdd') {
      var chat = pddStoreChat(id);
      if (chat && Array.isArray(chat.messageList) && chat.messageList.length) {
        var rows = chat.messageList.slice(-limit).map(function (m) {
          if (!m || m.msg_id == null || m.msg_id === '') return null;
          var from = m.from || {}, role = from.role === 'mall_cs' ? 'seller' : (from.role === 'user' && String(from.uid) === id ? 'buyer' : 'unknown');
          var img = msgImage(null, m);
          var text = storeText(m) || (img ? '[图片]' : '[非文字消息]');
          var ts = Number(m.send_time || m.sendTime || m.ts || m.time || 0);
          var out = { id: String(m.msg_id), role: role, text: text.slice(0, 4000) };
          if (img) out.image = img;
          if (Number.isFinite(ts) && ts > 0) out.at = ts > 1e12 ? ts : ts * 1000;
          return out;
        }).filter(Boolean);
        return { ok: true, chatId: id, total: chat.messageList.length, messages: rows };
      }
    }
    var domRes = messages(id);
    if (!domRes || !domRes.ok) return domRes || { ok: false, error: '无法读取聊天记录' };
    return { ok: true, chatId: id, total: domRes.messages.length, messages: domRes.messages.slice(-limit) };
  }

  function configure(overrides) {
    Object.keys(overrides || {}).forEach(function (key) {
      if (SEL[key]) SEL[key] = overrides[key].concat(SEL[key]);
      else SEL[key] = overrides[key];
    });
    return diagnose();
  }

  function diagnose() {
    var report = {};
    Object.keys(SEL).forEach(function (key) {
      var el = pick(SEL[key]);
      report[key] = el ? { hit: SEL[key][SEL[key].indexOf(SEL[key].find(function (s) { return document.querySelector(s); }))] || 'unknown', count: pickAll(SEL[key]).length } : { hit: null, count: 0 };
    });
    return { ok: true, url: location.href, selectors: report, chat: currentChat };
  }

  function shopInfo() {
    if (PLATFORM !== 'pdd') return Promise.resolve({ ok: false, error: '仅支持拼多多' });
    var shopId = '', shopName = '';
    try {
      var st = pddStoreState() || {};
      var srcs = [st.mallInfo, st.mall, st.currentMall, st.shopInfo, st.userInfo, st.csInfo, st];
      for (var i = 0; i < srcs.length; i++) {
        var o = srcs[i];
        if (!o || typeof o !== 'object') continue;
        if (!shopId) shopId = String(o.mall_id || o.mallId || (o.mall && (o.mall.mall_id || o.mall.id)) || '').trim();
        if (!shopName) shopName = String(o.mall_name || o.mallName || o.shopName || (o.mall && (o.mall.mall_name || o.mall.name)) || '').trim();
      }
    } catch (e) {}
    if (!shopName) {
      try {
        var domEl = visibleMatches(['.header .mall-name', '.mall-info .name', '[class*="mallName"]', '[class*="shopName"]'])[0];
        if (domEl) shopName = String(domEl.innerText || domEl.textContent || '').replace(/\s+/g, ' ').trim();
      } catch (e) {}
    }
    if (shopId && shopName) {
      return Promise.resolve({ ok: true, data: { shopId: shopId.slice(0, 80), shopName: shopName.slice(0, 80) } });
    }
    return pddSignedRequest('POST', '/janus/api/userinfo', {}, { requireAnti: false }).then(function (r) {
      var d = (r && r.ok && r.data) || {};
      var mall = (d.mall && typeof d.mall === 'object') ? d.mall : d;
      var pid = String(shopId || d.mall_id || d.mallId || mall.mall_id || mall.id || '').trim().slice(0, 80);
      var pname = String(shopName || mall.mall_name || mall.mallName || d.mall_name || d.mallName || d.shopName || '').trim().slice(0, 80);
      return { ok: !!(pid || pname), data: { shopId: pid, shopName: pname } };
    }).catch(function () {
      return { ok: !!(shopId || shopName), data: { shopId: shopId.slice(0, 80), shopName: shopName.slice(0, 80) } };
    });
  }

  window.__sp = {
    version: VERSION,
    platform: PLATFORM,
    shopInfo: shopInfo,
    collect: collect,
    open: open,
    readThread: readThread,
    previewCurrentThread: previewCurrentThread,
    messages: messages,
    send: send,
    presence: presence,
    welcomeNeeded: welcomeNeeded,
    aftersale: aftersale,
    aftersaleList: aftersaleList,
    workOrders: workOrders,
    guard: guard,
    dismissPopups: dismissPopups,
    imageData: imageData,
    sendImage: sendImage,
    sendVideo: sendVideo,
    staff: staff,
    transfer: transfer,
    remark: remark,
    updateAddress: updateAddress,
    agreeBuyerAddress: agreeBuyerAddress,
    littlePay: littlePay,
    chatHistory: chatHistory,
    fundInfo: fundInfo,
    fundSubmit: fundSubmit,
    capabilities: capabilities,
    status: status,
    health: health,
    setStatus: setStatus,
    receptionQueue: receptionQueue,
    storeThread: storeThread,
    goods: goods,
    orders: orders,
    buyer: buyer,
    logistics: logistics,
    inviteOrder: inviteOrder,
    coupons: coupons,
    sendCoupon: sendCoupon,
    aftersaleOptions: aftersaleOptions,
    aftersaleCard: aftersaleCard,
    typing: typing,
    sendGoodsCard: sendGoodsCard,
    catalog: catalog,
    mallCatalog: mallCatalog,
    goodsDetail: goodsDetail,
    detailImages: detailImages,
    receptionThread: receptionThread,
    markPendingHandled: markPendingHandled,
    configure: configure,
    diagnose: diagnose
  };

  installNotificationDismissal();
  // 内嵌窗口比拼多多页面最小宽度（约 1220px）窄时，body 是 overflow:hidden，一旦被聚焦或定位消息横向滚动，
  // 左侧会话列表就会被推出可视区且无法手动滚回。保持横向位置为 0（与普通浏览器打开时一致）。
  (function keepLeftAligned() {
    if (PLATFORM !== 'pdd' || !document.body) return;
    var fix = function() { if (document.body.scrollLeft) document.body.scrollLeft = 0; if (document.documentElement.scrollLeft) document.documentElement.scrollLeft = 0; };
    try { document.body.addEventListener('scroll', fix, {passive:true}); window.addEventListener('scroll', fix, {passive:true}); } catch (e) {}
    fix();
  })();
  return 'ok:' + VERSION;
})();

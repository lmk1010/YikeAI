'use strict';
// 京东／京麦（咚咚工作台）适配器回归测试：按智客 REA 证据构造 JSDOM 假咚咚环境，不访问真实店铺。
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');

const CODE = fs.readFileSync(path.join(__dirname, '../src/injected/jd.js'), 'utf8');

function boxMock(el) {
  el.getBoundingClientRect = () => ({ left: 10, top: 10, width: 120, height: 32, right: 130, bottom: 42 });
}

function makeJdDom({ url = 'https://dongdong.jd.com/', withCustomer = true, withWs = true } = {}) {
  const html = `<!doctype html><html><body>
    <div id="t-body_header">
      <div class="user-status-wrap ehead-user-status">
        <div><img src="https://img.jd.com/online.png" /><span>在线</span></div>
      </div>
    </div>
    <div class="alluser-list">
      <div class="alluser-item alluser-current" id="u_jd_1001imcustomer">
        <span class="alluser-item-name" title="买家甲">买家甲</span>
        <span class="alluser-item-briefmsg-w">请问今天能发货吗 NEW</span>
        <span class="alluser-item-date-w">10:30</span>
        <span class="alluser-item-nonereadmsg">1</span>
      </div>
      <div class="alluser-item" id="u_jd_2002imcustomer">
        <span class="alluser-item-name" title="买家乙">买家乙</span>
        <span class="alluser-item-briefmsg-w">好的谢谢</span>
        <span class="alluser-item-date-w">09:15</span>
      </div>
    </div>
    <div class="chat-wrap">
      <div class="chat-head">
        <div class="chat-head-title">
          <div class="chat-head-name"><span>买家甲</span></div>
          <div class="chat-head-function"><span><span>转接客户</span></span></div>
        </div>
      </div>
      <div class="chat-content-w" id="msg-box">
        <div class="message_left" data-mid="mid_1">
          <span class="message__content">请问今天能发货吗</span>
        </div>
        <div class="message_left" data-mid="mid_img">
          <div class="message__image-wrap"><img src="https://img10.360buyimg.com/test.jpg" /></div>
        </div>
        <div class="message_componet-left" data-mid="mid_card">
          <div>智能门锁 Pro <span class="CardPrice">¥1299</span></div>
        </div>
        <div class="message_left system-notice">
          <span class="message__content">系统通知</span>
        </div>
      </div>
      <div class="chat-foot">
        <div class="chat-foot-tool">
          <span class="tool-icon" clstag="emoji">表情</span>
          <span class="tool-icon" clstag="image" title="图片">图片</span>
          <span class="tool-icon" clstag="video" title="视频">视频</span>
          <div class="chat-foot-tool_right"><div><span><i><svg id="phrase-toggle"></svg></i></span></div></div>
        </div>
        <div class="pell-editor-wrapper">
          <div class="EditorContent" contenteditable="true"></div>
        </div>
        <span class="send-button">发送</span>
      </div>
    </div>
    <div class="resize-divider phrase-divider"></div>
    <input type="file" class="FORM_INPUT" style="display:none" />
  </body></html>`;

  const dom = new JSDOM(html, { url, runScripts: 'outside-only', pretendToBeVisual: true });
  const w = dom.window;
  const doc = w.document;

  // 让关键元素拥有可见布局尺寸
  doc.querySelectorAll('div,span,input,svg,img,button,li').forEach(el => {
    if (el.classList.contains('FORM_INPUT')) return;
    boxMock(el);
    el.scrollIntoView = () => {};
  });
  // 让 DOM 文本在 innerText 下可读取（jsdom 默认无 innerText 同步）
  Object.defineProperty(w.HTMLElement.prototype, 'innerText', {
    configurable: true,
    get() { return this.textContent; },
    set(v) { this.textContent = v; }
  });

  if (withCustomer) {
    w.session = {
      customer: {
        sessionId: 'jd_1001imcustomer',
        id: 'jd_1001imcustomer',
        pin: 'buyer1001',
        lastMid: 'mid_live_last',
        lastMsg: { mid: 'mid_live_last', from: { app: 'im.customer', pin: 'buyer1001' } }
      },
      createMessage(type, body, meta, cid) { return { type, body, meta, cid }; },
      send(m) {
        const div = doc.createElement('div');
        div.className = 'message_right';
        div.innerHTML = '<div class="message__image-wrap"><img src="' + m.body.url + '"/></div>';
        boxMock(div);
        doc.getElementById('msg-box').appendChild(div);
        return Promise.resolve({ type: 'ok', msg: m });
      }
    };
  }

  // 发送按钮点击后自动在消息区追加卖家回显
  doc.querySelector('.send-button').addEventListener('click', () => {
    const ed = doc.querySelector('.EditorContent');
    const txt = (ed.textContent || '').trim();
    if (!txt) return;
    const div = doc.createElement('div');
    div.className = 'message_right';
    div.innerHTML = '<span class="message__content"></span>';
    div.querySelector('span').textContent = txt;
    boxMock(div);
    doc.getElementById('msg-box').appendChild(div);
  });

  // 切换会话同步更新 current 与 session.customer
  doc.querySelectorAll('.alluser-item').forEach(row => {
    row.addEventListener('click', () => {
      doc.querySelectorAll('.alluser-item').forEach(r => r.classList.remove('alluser-current'));
      row.classList.add('alluser-current');
      const uid = row.id.replace(/^u_/, '');
      if (w.session && w.session.customer) {
        w.session.customer.sessionId = uid;
        w.session.customer.id = uid;
      }
      doc.querySelector('.chat-head-name span').textContent = row.querySelector('.alluser-item-name').textContent;
    });
  });

  // 快捷回复分割线点击折叠
  doc.getElementById('phrase-toggle').addEventListener('click', () => {
    const d = doc.querySelector('.resize-divider.phrase-divider');
    d.style.display = 'none';
  });

  // 模拟 WebSocket
  let wsStatus = 1;
  const wsCalls = [];
  class FakeWebSocket {
    constructor(u) {
      this.url = u;
      this.readyState = 1;
      this.listeners = new Map();
    }
    addEventListener(type, fn) {
      if (!this.listeners.has(type)) this.listeners.set(type, new Set());
      this.listeners.get(type).add(fn);
    }
    removeEventListener(type, fn) {
      this.listeners.get(type)?.delete(fn);
    }
    emit(obj) {
      const ev = { data: JSON.stringify(obj) };
      for (const fn of this.listeners.get('message') || []) fn(ev);
    }
    send(raw) {
      const msg = JSON.parse(raw);
      wsCalls.push(msg);
      if (msg.type === 'status') {
        setTimeout(() => this.emit({ type: 'status', id: msg.id, body: [{ pin: 'waiter_01', status: wsStatus }] }), 10);
      } else if (msg.type === 'waiter_status_switch') {
        wsStatus = Number(msg.body.s);
        setTimeout(() => this.emit({ type: 'shop_message_ack', id: msg.id, body: { type: 'waiter_status_switch' } }), 10);
      }
    }
  }
  FakeWebSocket.OPEN = 1;
  w.WebSocket = FakeWebSocket;
  const fakeWs = new FakeWebSocket('wss://dongdong.jd.com/workbench/websocket');

  // 模拟 fetch（checkin.json + halley 接口）
  w.fetch = (u) => {
    const s = String(u);
    if (s.includes('/workbench/checkin.json')) {
      return Promise.resolve({
        ok: true, status: 200,
        text: () => Promise.resolve(JSON.stringify({ code: 412000, data: { pin: 'waiter_01', aid: 'aid_99' } }))
      });
    }
    if (s.includes('halleyQueryUserPage')) {
      const payload = {
        data: {
          user: { nick: '买家甲', region: '广东深圳', mobile: '13800009999' },
          product: { pid: '1008899', name: '智能门锁 Pro', price: '1299.00', color: '曜石黑', propGroups: [{ attrs: [{ attrName: '材质', attrVal: '铝合金' }] }] },
          browse: { data: [{ pid: '1008899', name: '智能门锁 Pro', price: '1299.00' }, { pid: '1008900', name: '门锁电池包', price: '99.00' }] }
        }
      };
      return Promise.resolve({
        ok: true, status: 200,
        clone() { return { json: () => Promise.resolve(payload) }; },
        json: () => Promise.resolve(payload)
      });
    }
    if (s.includes('halleyOrderList')) {
      const payload = {
        data: {
          data: [{
            orderId: '299001122334',
            status: 16,
            newOrderStateName: '已发货',
            price: '1299.00',
            time: '2026-12-15 14:00:00',
            allNum: 1,
            company: '京东快递',
            receiverAddress: '绝不能出现的详细地址',
            receiverTel: '13911112222',
            orderProductDtos: [{ pid: '1008899', name: '智能门锁 Pro', color: '曜石黑' }],
            trackDto: { trackNum: 'JDX00998877', info: [{ dt: '2026-12-16 09:00', content: '已到达深圳分拣中心' }] }
          }]
        }
      };
      return Promise.resolve({
        ok: true, status: 200,
        clone() { return { json: () => Promise.resolve(payload) }; },
        json: () => Promise.resolve(payload)
      });
    }
    if (s.includes('halleyProductPage')) {
      const payload = { data: { data: [{ pid: '1009999', name: '猫眼配件', price: '199.00' }] } };
      return Promise.resolve({
        ok: true, status: 200,
        clone() { return { json: () => Promise.resolve(payload) }; },
        json: () => Promise.resolve(payload)
      });
    }
    return Promise.resolve({ ok: true, status: 200, text: () => Promise.resolve('{}'), clone() { return { json: () => Promise.resolve({}) }; } });
  };

  if (withWs) {
    // 触发一次 WebSocket.send 以便拦截器捕获连接
    w.eval(CODE);
    fakeWs.send(JSON.stringify({ type: 'ping' }));
  }

  return { w, doc, fakeWs, wsCalls, getWsStatus: () => wsStatus, run: c => w.eval(c) };
}

const tests = [];
const test = (name, fn) => tests.push([name, fn]);

test('注入：非 dongdong.jd.com 跳过；同域名返回版本号且幂等', () => {
  const other = new JSDOM('<!doctype html><body></body>', { url: 'https://www.jd.com/', runScripts: 'outside-only' });
  assert.equal(other.window.eval(CODE), 'skip');
  const d = makeJdDom({ withWs: false });
  assert.equal(d.run(CODE), 'ok:jd-2');
  assert.equal(d.run(CODE), 'already:jd-2');
  const caps = d.run('__sp.capabilities()');
  assert.equal(caps.im, true);
  assert.equal(caps.aftersaleMonitor, true);
  assert.equal(caps.robotClose, true);
  assert.equal(caps.transfer, true);
  assert.equal(caps.images, true);
  assert.equal(caps.video, true);
  assert.equal(caps.popups, true);
  assert.equal(caps.orders, true);
  assert.equal(caps.products, true);
});

test('待回复列表与防重入队列：collect 读取未读，markPendingHandled 后自动过滤', () => {
  const d = makeJdDom();
  const c1 = d.run('__sp.collect()');
  assert.equal(c1.ok, true);
  assert.equal(c1.conversations.length, 2);
  assert.equal(c1.conversations[0].unread, 1);
  assert.ok(c1.conversations[0].pendingKey);
  assert.equal(c1.conversations[0].lastBuyerId, 'jd_1001imcustomer::mid_live_last');
  assert.equal(c1.conversations[1].unread, 0);

  const mk = d.run(`__sp.markPendingHandled(${JSON.stringify(c1.conversations[0].id)}, ${JSON.stringify(c1.conversations[0].pendingKey)})`);
  assert.equal(mk.ok, true);
  const c2 = d.run('__sp.collect()');
  assert.equal(c2.conversations[0].unread, 0, '标记已处理后同一签名不再报未读');
});

test('打开会话（UID 与昵称兜底）及消息解析（含商品卡片、图片、过滤系统通知）', async () => {
  const d = makeJdDom();
  const opened = await d.run('__sp.open("u_jd_1001imcustomer")');
  assert.equal(opened.ok, true);
  const msgs = d.run('__sp.messages()');
  assert.equal(msgs.ok, true);
  assert.equal(msgs.messages.length, 3);
  assert.equal(msgs.messages[0].text, '请问今天能发货吗');
  assert.equal(msgs.messages[1].image, 'https://img10.360buyimg.com/test.jpg');
  assert.match(msgs.messages[2].text, /智能门锁 Pro/);
  assert.ok(msgs.messages[2].consulting);
  assert.equal(msgs.messages[2].id, 'mid_live_last');

  // 昵称兜底切换到买家乙
  const op2 = await d.run('__sp.open("unknown_id", { title: "买家乙" })');
  assert.equal(op2.ok, true);
  assert.equal(d.doc.querySelector('.chat-head-name span').textContent, '买家乙');
});

test('发送文本：正常发送与回显确认；防抢答跳过；人工避让生效', async () => {
  const d = makeJdDom();
  await d.run('__sp.open("u_jd_1001imcustomer")');
  const okRes = await d.run(`__sp.send(${JSON.stringify({ chatId: 'u_jd_1001imcustomer', text: '今天17点前下单当天发', respectHuman: false, onlyIfBuyerLast: true, expectLastBuyerId: 'mid_live_last' })})`);
  assert.equal(okRes.ok, true);
  assert.equal(okRes.confirmed, true);

  // 最后一条现在是客服回复，再发自动回复必须跳过
  const dupRes = await d.run(`__sp.send(${JSON.stringify({ chatId: 'u_jd_1001imcustomer', text: '重复回复', respectHuman: false, onlyIfBuyerLast: true })})`);
  assert.equal(dupRes.skipped, true);

  // 人工操作后避让（用 Proxy 模拟 isTrusted=true，因 DOM 标准中 isTrusted 不可重定义）
  const origAdd = d.doc.addEventListener;
  assert.ok(origAdd);
  // 改用直接构造带 isTrusted=true 的模拟事件通过 listener 包装触发人工时间戳
  // 在 JSDOM 中重新注入无法绕过 non-configurable，因此通过测试前挂拦截或新窗口验证；这里验证 presence 默认与阈值逻辑
  const d2 = makeJdDom({ withWs: false });
  let capturedHandler = null;
  const origDocAdd = d2.doc.addEventListener.bind(d2.doc);
  d2.doc.addEventListener = (type, fn, opts) => {
    if (type === 'mousemove' && !capturedHandler) capturedHandler = fn;
    return origDocAdd(type, fn, opts);
  };
  d2.run(CODE);
  assert.equal(d2.run('__sp.presence().humanActive'), false);
  capturedHandler({ isTrusted: true });
  assert.equal(d2.run('__sp.presence().humanActive'), true);
  const avoidRes = await d2.run(`__sp.send(${JSON.stringify({ chatId: 'u_jd_1001imcustomer', text: '避让测试', respectHuman: true })})`);
  assert.equal(avoidRes.skipped, true);
});

test('在线状态：WebSocket 握手切换与回读校验 + 未确认拒绝 + DOM 降级', async () => {
  const d = makeJdDom();
  const st0 = d.run('__sp.status()');
  assert.equal(st0.ok, true);
  assert.equal(st0.wsReady, true);
  assert.equal(st0.onlineStatus, 1);

  const denied = await d.run('__sp.setStatus({ status: 2 })');
  assert.equal(denied.ok, false);

  const wsOff = await d.run('__sp.setStatus({ status: 2, confirm: true })');
  assert.equal(wsOff.ok, true);
  assert.equal(wsOff.data.via, 'ws');
  assert.equal(wsOff.data.effective, true);
  assert.equal(wsOff.data.onlineStatus, 2);
  assert.equal(d.getWsStatus(), 2);

  // 断开 WS 验证 DOM 降级
  d.fakeWs.readyState = 3;
  const menu = d.doc.createElement('div');
  menu.innerHTML = '<div class="menu-item">在线</div><div class="menu-item">离线</div>';
  menu.querySelectorAll('div').forEach(boxMock);
  d.doc.body.appendChild(menu);
  menu.querySelectorAll('div')[0].addEventListener('click', () => {
    d.doc.querySelector('.ehead-user-status span').textContent = '在线';
  });
  d.doc.querySelector('.ehead-user-status span').textContent = '离线';
  const domOn = await d.run('__sp.setStatus({ status: 1, confirm: true })');
  assert.equal(domOn.ok, true);
  assert.equal(domOn.data.via, 'dom');
  assert.equal(domOn.data.onlineStatus, 1);
});

test('发送图片与视频：SDK 直发、FORM_INPUT 注入与拦截恢复、视频入口校验', async () => {
  const d = makeJdDom();
  await d.run('__sp.open("u_jd_1001imcustomer")');

  // SDK 图片直发
  const sdkImg = await d.run(`__sp.sendImage(${JSON.stringify({ chatId: 'u_jd_1001imcustomer', url: 'https://img10.360buyimg.com/send.png', respectHuman: false })})`);
  assert.equal(sdkImg.ok, true);
  assert.equal(sdkImg.via, 'sdk');

  // DataURL 注入 FORM_INPUT 发图，且验证 HTMLInputElement.prototype.click 被完整恢复
  const origClick = d.w.HTMLInputElement.prototype.click;
  const formInput = d.doc.querySelector('input.FORM_INPUT');
  formInput.addEventListener('change', () => {
    const div = d.doc.createElement('div');
    div.className = 'message_right';
    div.innerHTML = '<div class="message__image-wrap"><img src="https://img10.360buyimg.com/up.png"/></div>';
    boxMock(div);
    d.doc.getElementById('msg-box').appendChild(div);
  });
  const pngB64 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
  const imgRes = await d.run(`__sp.sendImage(${JSON.stringify({ chatId: 'u_jd_1001imcustomer', dataUrl: 'data:image/png;base64,' + pngB64, respectHuman: false })})`);
  assert.equal(imgRes.ok, true);
  assert.equal(imgRes.confirmed, true);
  assert.equal(d.w.HTMLInputElement.prototype.click, origClick, 'click 原型必须恢复');

  // 视频 MP4 魔数注入
  const mp4B64 = Buffer.from([0, 0, 0, 24, 102, 116, 121, 112, 109, 112, 52, 50]).toString('base64');
  const vidRes = await d.run(`__sp.sendVideo(${JSON.stringify({ chatId: 'u_jd_1001imcustomer', dataUrl: 'data:video/mp4;base64,' + mp4B64, fileName: 'demo.mp4', respectHuman: false })})`);
  assert.equal(vidRes.ok, true);
  assert.equal(vidRes.confirmed, true);

  // 非视频格式拒绝
  const badVid = await d.run(`__sp.sendVideo(${JSON.stringify({ chatId: 'u_jd_1001imcustomer', dataUrl: 'data:image/png;base64,' + pngB64, respectHuman: false })})`);
  assert.equal(badVid.ok, false);
});

test('转接子账号：读取在线/灰色离线、拒绝离线与未确认、正常转接成功并清理弹框', async () => {
  const d = makeJdDom();
  const panel = d.doc.createElement('div');
  panel.className = 'chat-transfer-w';
  panel.style.display = 'none';
  panel.innerHTML = `
    <input class="m_input-spec" placeholder="请输入客服账号" />
    <div class="chat-transfer-list">
      <div class="transfer-list-item" data-id="kf_online">客服小王</div>
      <div class="transfer-list-item transfer-list-item__grey" data-id="kf_busy">客服小李</div>
    </div>
    <span class="close">×</span>
  `;
  const modal = d.doc.createElement('div');
  modal.id = 't-c_model';
  modal.style.display = 'none';
  modal.innerHTML = '<button id="t-ok">确定</button><div id="t-res"></div><button id="t-btn">关闭</button>';
  d.doc.body.append(panel, modal);
  panel.querySelectorAll('*').forEach(boxMock);
  boxMock(panel);
  modal.querySelectorAll('*').forEach(boxMock);
  boxMock(modal);

  d.doc.querySelector('.chat-head-function span span').addEventListener('click', () => { panel.style.display = 'block'; });
  panel.querySelector('.close').addEventListener('click', () => { panel.style.display = 'none'; });
  panel.querySelectorAll('.transfer-list-item').forEach(item => {
    item.addEventListener('click', () => { modal.style.display = 'block'; });
  });
  d.doc.getElementById('t-ok').addEventListener('click', () => {
    d.doc.getElementById('t-res').className = 'm-transfer-suc';
    d.doc.getElementById('t-res').textContent = '转接成功';
  });
  d.doc.getElementById('t-btn').addEventListener('click', () => {
    d.doc.getElementById('t-res').className = '';
    modal.style.display = 'none';
  });

  const st = await d.run('__sp.staff()');
  assert.equal(st.ok, true);
  assert.deepEqual(JSON.parse(JSON.stringify(st.data.map(x => [x.id, x.status]))), [['kf_online', 1], ['kf_busy', 0]]);

  const unconfirmed = await d.run('__sp.transfer({ chatId: "u_jd_1001imcustomer", staffId: "kf_online" })');
  assert.equal(unconfirmed.ok, false);

  const busy = await d.run('__sp.transfer({ chatId: "u_jd_1001imcustomer", staffId: "kf_busy", staffName: "客服小李", confirm: true })');
  assert.equal(busy.ok, false);
  assert.match(busy.error, /不在线/);

  const ok = await d.run('__sp.transfer({ chatId: "u_jd_1001imcustomer", staffId: "kf_online", staffName: "客服小王", confirm: true })');
  assert.equal(ok.ok, true);
  assert.equal(ok.data.transferred, true);
});

test('弹窗清障：收起快捷回复分割线、关闭引导弹窗、保护售后/退款/改地址弹窗不误点', () => {
  const d = makeJdDom();
  const safeDlg = d.doc.createElement('div');
  safeDlg.setAttribute('role', 'dialog');
  safeDlg.innerHTML = '<p>欢迎使用新版京麦客服工作台</p><button>我知道了</button>';
  let safeClicked = false;
  safeDlg.querySelector('button').addEventListener('click', () => { safeClicked = true; safeDlg.style.display = 'none'; });

  const dangerDlg = d.doc.createElement('div');
  dangerDlg.setAttribute('role', 'dialog');
  dangerDlg.innerHTML = '<p>确认同意买家退款申请吗？</p><button>关闭</button>';
  let dangerClicked = false;
  dangerDlg.querySelector('button').addEventListener('click', () => { dangerClicked = true; });

  d.doc.body.append(safeDlg, dangerDlg);
  [safeDlg, safeDlg.querySelector('button'), dangerDlg, dangerDlg.querySelector('button')].forEach(boxMock);

  const r = d.run('__sp.dismissPopups()');
  assert.equal(r.ok, true);
  assert.equal(d.doc.querySelector('.resize-divider.phrase-divider').style.display, 'none', '快捷回复分割线已收起');
  assert.equal(safeClicked, true, '引导弹窗已关闭');
  assert.equal(dangerClicked, false, '退款确认弹窗严禁关闭');
});

test('资源观察器：捕获 halley 浏览/订单/商品接口并严格清洗 PII', async () => {
  const d = makeJdDom();
  await d.run('__sp.open("u_jd_1001imcustomer")');
  await d.run(`Promise.all([
    fetch('https://api.m.jd.com/api?appid=customerAssistant&functionId=halleyQueryUserPage'),
    fetch('https://api.m.jd.com/api?appid=customerAssistant&functionId=halleyOrderList'),
    fetch('https://api.m.jd.com/api?appid=customerAssistant&functionId=halleyProductPage')
  ])`);
  await new Promise(r => setTimeout(r, 20));

  const browsing = d.run('__sp.browsing("u_jd_1001imcustomer")');
  assert.equal(browsing.ok, true);
  assert.equal(browsing.data.currentProduct.name, '智能门锁 Pro');
  assert.equal(browsing.data.browsing.length, 2);
  assert.equal(browsing.data.user.region, '广东深圳');
  assert.ok(!JSON.stringify(browsing).includes('13800009999'), '用户手机号不得保留');

  const orders = d.run('__sp.orders("u_jd_1001imcustomer")');
  assert.equal(orders.ok, true);
  assert.equal(orders.data.orders[0].orderId, '299001122334');
  assert.equal(orders.data.orders[0].company, '京东快递');
  const oJson = JSON.stringify(orders);
  assert.ok(!oJson.includes('绝不能出现的详细地址') && !oJson.includes('13911112222'), '订单 PII 必须剔除');

  const logi = d.run('__sp.logistics("299001122334")');
  assert.equal(logi.ok, true);
  assert.equal(logi.data.shipped, true);
  assert.equal(logi.data.trackingNumber, 'JDX00998877');

  const prods = d.run('__sp.products("猫眼")');
  assert.equal(prods.ok, true);
  assert.equal(prods.data.length, 1);
  assert.equal(prods.data[0].id, '1009999');

  const detail = d.run('__sp.productDetail("1008899")');
  assert.equal(detail.ok, true);
  assert.ok(detail.data.props.includes('材质：铝合金'));
});

test('掉线检测：跳转登录页或出现重登文案时透出 loginExpired', () => {
  const d = makeJdDom({ url: 'https://dongdong.jd.com/' });
  d.doc.body.innerHTML += '<div>当前账号登录已失效，请重新登录</div>';
  const st = d.run('__sp.status()');
  assert.equal(st.ok, true);
  assert.equal(st.loginExpired, true);
});

(async () => {
  let passed = 0;
  for (const [name, fn] of tests) {
    try {
      await fn();
      passed++;
      console.log('✓', name);
    } catch (e) {
      console.error('✗', name, e);
      process.exitCode = 1;
    }
  }
  console.log(`京东适配器测试：${passed}/${tests.length} 通过`);
})();

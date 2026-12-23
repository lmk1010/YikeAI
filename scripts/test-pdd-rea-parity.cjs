'use strict';
// 拼多多（PDD）对齐智客 REA 全部能力单元测试：
// 覆盖 10 大能力域：anti-content/$axios 安全失败、售后+工单、aftersale-monitor PDD 同步、
// 来图/发图/发视频、转接子账号/轮询、订单备注、改地址/小额打款门禁、三态在线切换、弹窗清障、聊天记录提取。
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { JSDOM } = require('jsdom');
const { createAftersaleMonitor, parseOfficialLink } = require('../src/main/aftersale-monitor');

const PDD_SRC = fs.readFileSync(path.join(__dirname, '../src/injected/pdd.js'), 'utf8');

function setupPddDom(html = '', opts = {}) {
  const fetchCalls = [];
  const dom = new JSDOM(`<!doctype html><html><body><div id="app"></div>${html}</body></html>`, {
    url: 'https://mms.pinduoduo.com/chat-merchant/index.html',
    runScripts: 'dangerously',
    beforeParse(win) {
      win.fetch = async (url, init) => {
        fetchCalls.push({ url: String(url), init: init || {} });
        if (opts.fetchImpl) return opts.fetchImpl(String(url), init || {});
        return {
          ok: true,
          status: 200,
          json: async () => ({ success: true, errorCode: 1000000, result: {} }),
          blob: async () => new win.Blob([new win.Uint8Array([137, 80, 78, 71])], { type: 'image/png' }),
        };
      };
      if (opts.beforeEval) opts.beforeEval(win);
    },
  });
  const win = dom.window;
  win.HTMLElement.prototype.scrollIntoView = () => {};
  win.Element.prototype.getBoundingClientRect = function () {
    if (this.hasAttribute('hidden') || this.style?.display === 'none') {
      return { left: 0, top: 0, width: 0, height: 0, right: 0, bottom: 0 };
    }
    return { left: 10, top: 10, width: 120, height: 32, right: 130, bottom: 42 };
  };
  if (opts.setupDom) opts.setupDom(win);
  win.eval(PDD_SRC);
  return { dom, win, doc: win.document, sp: win.__sp, fetchCalls };
}

test('1. anti-content 安全边界：无外部反爬服务，未就绪返回 anti_unavailable，$axios 优先且支持 XHR 捕获', async () => {
  assert.equal(/180\.76\.60\.118|\/anti-content\b/.test(PDD_SRC), false, '不得包含外部 anti-content 服务地址');

  // 1a. 无 $axios 且无本地 anti-content -> 安全返回 anti_unavailable，不发出真实 fetch
  const env1 = setupPddDom();
  const rFail = await env1.sp.aftersaleList();
  assert.equal(rFail.ok, false);
  assert.equal(rFail.code, 'anti_unavailable');
  assert.equal(env1.fetchCalls.length, 0);

  // 1b. 本地 XHR setRequestHeader 捕获 anti-content 后可完成同源签名请求
  const xhr = new env1.win.XMLHttpRequest();
  xhr.open('POST', 'https://mms.pinduoduo.com/mercury/ping');
  xhr.setRequestHeader('anti-content', 'local-captured-token-xyz');
  await env1.sp.workOrders();
  assert.equal(env1.fetchCalls.length, 1);
  assert.equal(env1.fetchCalls[0].init.headers['anti-content'], 'local-captured-token-xyz');

  // 1c. 页面存在 Vue $axios 时优先走 $axios（不触发 fetch，也不要求外部 anti-content）
  const axiosCalls = [];
  const env2 = setupPddDom('', {
    setupDom(win) {
      win.document.querySelector('#app').__vue__ = {
        $axios: {
          post: async (u, body) => {
            axiosCalls.push({ u, body });
            return { status: 200, data: { success: true, errorCode: 1000000, result: { total: 4, list: [] } } };
          },
        },
      };
    },
  });
  const rAx = await env2.sp.workOrders();
  assert.equal(rAx.ok, true);
  assert.equal(rAx.data.pending, 4);
  assert.equal(axiosCalls.length, 1);
  assert.equal(env2.fetchCalls.length, 0);
});

test('2. PDD 售后只读列表与工单待处理数：字段清洗（仅白名单，无收件人 PII）', async () => {
  const axiosPosts = [];
  const { sp } = setupPddDom('', {
    setupDom(win) {
      win.document.querySelector('#app').__vue__ = {
        $axios: {
          post: async (u, body) => {
            axiosPosts.push({ u, body });
            if (u.indexOf('/afterSales/queryList') >= 0) {
              return {
                status: 200,
                data: {
                  success: true,
                  errorCode: 1000000,
                  result: {
                    total: 2,
                    list: [{
                      id: 99887766,
                      orderSn: '251216-998877665544',
                      afterSalesType: 1,
                      afterSalesTitle: '仅退款',
                      afterSalesStatus: 2,
                      afterSalesStatusDesc: '待商家处理',
                      afterSalesReasonDesc: '尺码不合适',
                      refundAmount: 3500,
                      receiveAmount: 3500,
                      expireRemainTime: 3600,
                      goodsName: '测试车衣膜',
                      uid: '88001122',
                      receiverName: '张三PII不应出现',
                      mobile: '13800138000',
                    }, {
                      id: 99887765,
                      orderSn: '251215-000000000001',
                      afterSalesType: 2,
                      afterSalesTitle: '退货退款，退款成功',
                      afterSalesStatus: 5,
                      afterSalesStatusDesc: '',
                      afterSalesReasonDesc: '已完结不应进入待审核',
                      refundAmount: 9900,
                      receiveAmount: 9900,
                    }],
                  },
                },
              };
            }
            if (u.indexOf('/sop/mms/todoList') >= 0) {
              return { status: 200, data: { success: true, errorCode: 1000000, result: { total: 7, list: [] } } };
            }
            return { status: 200, data: { success: false, error_msg: 'unexpected' } };
          },
        },
      };
    },
  });

  const list = await sp.aftersaleList({ page: 1, size: 20 });
  assert.equal(list.ok, true);
  assert.equal(list.data.total, 1);
  assert.equal(list.data.items.length, 1);
  const item = list.data.items[0];
  assert.equal(item.id, '99887766');
  assert.equal(item.orderId, '251216-998877665544');
  assert.equal(item.refundOnly, true);
  assert.equal(item.amount, 3500);
  assert.equal('receiverName' in item, false);
  assert.equal('mobile' in item, false);

  const wo = await sp.workOrders();
  assert.deepEqual(JSON.parse(JSON.stringify(wo)), { ok: true, data: { pending: 7 } });
  assert.ok(axiosPosts.some((x) => x.u.includes('/mercury/mms/afterSales/queryList')));
  assert.ok(axiosPosts.some((x) => x.u.includes('/strickland/sop/mms/todoList')));
});

test('3. aftersale-monitor PDD 渠道同步：带 orderSn 详情链接、过滤已完结、工单去重 pddas-* 与安全失败', async () => {
  const okLink = parseOfficialLink('https://mms.pinduoduo.com/aftersales-ssr/detail?id=99887766#yike-shop=pdd-1');
  assert.deepEqual(okLink, {
    shopId: 'pdd-1',
    id: '99887766',
    platform: 'pdd',
    url: 'https://mms.pinduoduo.com/aftersales-ssr/detail?id=99887766',
  });
  const okWithOrder = parseOfficialLink('https://mms.pinduoduo.com/aftersales-ssr/detail?id=99887766&orderSn=251216-998877665544#yike-shop=pdd-1');
  assert.deepEqual(okWithOrder, {
    shopId: 'pdd-1',
    id: '99887766',
    platform: 'pdd',
    url: 'https://mms.pinduoduo.com/aftersales-ssr/detail?id=99887766&orderSn=251216-998877665544',
  });
  assert.equal(parseOfficialLink('https://evil.example.com/aftersales-ssr/detail?id=99887766#yike-shop=pdd-1'), null);
  assert.equal(parseOfficialLink('https://mms.pinduoduo.com/aftersales-ssr/detail?id=99887766&extra=1#yike-shop=pdd-1'), null);
  assert.equal(parseOfficialLink('https://mms.pinduoduo.com/aftersales-ssr/detail?id=99887766&orderSn=bad#yike-shop=pdd-1'), null);
  // 21 位去连字符的历史 PDD 订单号自动修复为 YYMMDD-XXXXXXXXXXXXXXX
  const repairedLink = parseOfficialLink('https://mms.pinduoduo.com/aftersales-ssr/detail?id=99887766&orderSn=260930351234567890123#yike-shop=pdd-1');
  assert.equal(repairedLink.url, 'https://mms.pinduoduo.com/aftersales-ssr/detail?id=99887766&orderSn=260930-351234567890123');

  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'yike-pdd-as-'));
  const added = [];
  const storeMap = new Map();
  const uiEvents = [];
  let mode = 'ok';
  const mon = createAftersaleMonitor({
    dir,
    shops: () => [{ id: 'pdd-1', name: '拼多多测试店', platform: 'pdd' }],
    workspace: {
      findByRequestId: (sid, rid) => storeMap.get(`${sid}:${rid}`) || null,
      view: () => ({ ticket: [] }),
      add: (sid, kind, rec) => {
        const ticket = { id: 'tk-' + added.length, ...rec };
        added.push({ sid, kind, rec });
        if (rec.requestId) storeMap.set(`${sid}:${rec.requestId}`, ticket);
        return ticket;
      },
      update: () => true,
      list: () => [],
    },
    feige: async (_sid, expr) => {
      if (mode === 'anti_unavailable') return { ok: false, code: 'anti_unavailable', error: 'anti-content 未就绪' };
      if (expr.includes('aftersaleList')) {
        return {
          ok: true,
          data: {
            items: [{
              id: '55667788',
              orderId: '251216-0001',
              type: 1,
              typeText: '仅退款',
              refundOnly: true,
              status: 2,
              statusText: '待商家处理',
              reason: '不想要了',
              amount: 2900,
              payAmount: 2900,
              quantity: 1,
              deadline: Date.now() + 3600 * 1000,
              product: '脚垫',
              buyerId: '3001',
            }, {
              id: '55667789',
              orderId: '251216-0002',
              type: 2,
              typeText: '退货退款，退款成功',
              refundOnly: false,
              status: 5,
              statusText: '退款成功',
              amount: 5800,
            }],
          },
        };
      }
      if (expr.includes('workOrders')) return { ok: true, data: { pending: 3 } };
      return null;
    },
    fxg: async () => null,
    systemNotify: () => {},
    notifyUi: (ev) => uiEvents.push(ev),
  });

  await mon.tick();
  await mon.tick(); // 间隔内节流不重复
  assert.equal(added.length, 1);
  assert.equal(added[0].rec.requestId, 'pddas-55667788');
  const sync1 = mon.read().shops['pdd-1'].sync;
  assert.equal(sync1.workOrders.pending, 3);
  assert.equal(sync1.ok, true);
  assert.equal(sync1.pending, 1);
  assert.equal(uiEvents[0].platform, 'pdd');
  assert.equal(uiEvents[0].items[0].platform, 'pdd');
  assert.equal(
    uiEvents[0].items[0].openUrl,
    'https://mms.pinduoduo.com/aftersales-ssr/detail?id=55667788&orderSn=251216-0001#yike-shop=pdd-1'
  );
  const decorated = mon.decorate('pdd-1', { ticket: [{ id: 'tk-0', status: 'pending' }] });
  assert.equal(decorated.aftersaleMonitor.platform, 'pdd');
  assert.equal(
    decorated.ticket[0].aftersale.openUrl,
    'https://mms.pinduoduo.com/aftersales-ssr/detail?id=55667788&orderSn=251216-0001#yike-shop=pdd-1'
  );
  // 旧链接即便缺 orderSn，official() 也会从本地已保存的售后记录补全 &orderSn=...
  const legacyChecked = mon.official('https://mms.pinduoduo.com/aftersales-ssr/detail?id=55667788#yike-shop=pdd-1');
  assert.equal(
    legacyChecked.url,
    'https://mms.pinduoduo.com/aftersales-ssr/detail?id=55667788&orderSn=251216-0001'
  );

  // 本地已落盘的旧 closed 售后单（无连字符 21 位 orderId）在 decorate 与 official 时自动修复连字符
  const legacyDir = fs.mkdtempSync(path.join(os.tmpdir(), 'yike-pdd-legacy-'));
  fs.writeFileSync(path.join(legacyDir, 'aftersale.json'), JSON.stringify({
    shops: {
      'pdd-legacy': {
        sync: { platform: 'pdd', ok: true, pending: 0 },
        items: {
          '17294841700133': {
            id: '17294841700133',
            ticketId: 'tk-legacy',
            orderId: '260930351234567890123',
            state: 'closed',
            typeText: '退货退款',
            refundOnly: false,
            statusText: '退款成功',
            amount: 17019,
          },
        },
      },
    },
  }));
  const legacyMon = createAftersaleMonitor({ dir: legacyDir, shops: () => [], workspace: { view: () => ({ ticket: [] }) }, feige: async () => null, fxg: async () => null });
  const legacyDec = legacyMon.decorate('pdd-legacy', { ticket: [{ id: 'tk-legacy', status: 'done' }] });
  assert.equal(
    legacyDec.ticket[0].aftersale.openUrl,
    'https://mms.pinduoduo.com/aftersales-ssr/detail?id=17294841700133&orderSn=260930-351234567890123#yike-shop=pdd-legacy'
  );
  assert.equal(
    legacyMon.official('https://mms.pinduoduo.com/aftersales-ssr/detail?id=17294841700133#yike-shop=pdd-legacy').url,
    'https://mms.pinduoduo.com/aftersales-ssr/detail?id=17294841700133&orderSn=260930-351234567890123'
  );

  // anti_unavailable 时安全记录状态，不崩不建残缺工单
  mode = 'anti_unavailable';
  const mon2 = createAftersaleMonitor({
    dir: fs.mkdtempSync(path.join(os.tmpdir(), 'yike-pdd-as2-')),
    shops: () => [{ id: 'pdd-2', name: '无反爬店', platform: 'pdd' }],
    workspace: { findByRequestId: () => null, view: () => ({ ticket: [] }), add: () => { throw new Error('should not add'); }, update: () => {}, list: () => [] },
    feige: async () => ({ ok: false, code: 'anti_unavailable', error: 'anti-content 未就绪' }),
    fxg: async () => null,
    systemNotify: () => {},
    notifyUi: () => {},
  });
  await mon2.tick();
  const sync2 = mon2.read().shops['pdd-2'].sync;
  assert.equal(sync2.ok, false);
  assert.equal(sync2.code, 'anti_unavailable');
  assert.match(sync2.error, /反爬签名未就绪/);
});

test('4. 买家识图 imageData + 发送图片 sendImage + 发送视频 sendVideo', async () => {
  const { win, doc, sp } = setupPddDom(`
    <div class="chat-panel">
      <div class="conversation-item active" data-uid="1001">买家A</div>
      <div class="chat-messages"></div>
    </div>
    <input type="file" id="img-up" accept="image/*" />
    <input type="file" id="vid-up" accept="video/mp4,video/quicktime" />
  `, {
    setupDom(w) {
      w.__chatList = [{ uid: '1001', messageList: [] }];
      w.document.querySelector('#app').__vue__ = {
        $store: { state: { chat: { chatList: w.__chatList, activeChat: { uid: '1001' } } } },
        $axios: {
          post: async (u, b) => ({ status: 200, data: { success: true, errorCode: 1000000, result: { u, b } } }),
        },
      };
    },
  });

  // imageData 白名单校验
  const badUrl = await sp.imageData('https://evil.example.com/a.png');
  assert.equal(badUrl.ok, false);
  const okImg = await sp.imageData('https://img.pddpic.com/goods/123.png');
  assert.equal(okImg.ok, true, okImg.error || 'imageData failed');
  assert.ok(okImg.data.startsWith('data:image/'));

  // sendImage 注入 PNG 并检测 store 回显确认
  const imgInput = doc.querySelector('#img-up');
  imgInput.addEventListener('change', () => {
    setTimeout(() => {
      win.__chatList[0].messageList.push({ msg_id: 'm-img-1', from: { role: 'mall_cs' }, content: '[图片]' });
    }, 30);
  });
  const png1x1 = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
  const rImg = await sp.sendImage({ chatId: '1001', dataUrl: png1x1, fileName: 'pic.png', respectHuman: false });
  assert.equal(rImg.ok, true);
  assert.equal(rImg.confirmed, true);
  assert.equal(imgInput.files.length, 1);

  // sendVideo 拒绝非法格式 & 支持库文件 HTTPS 直发 & 本地 mp4 上传
  const rBadVid = await sp.sendVideo({ chatId: '1001', dataUrl: png1x1, respectHuman: false });
  assert.equal(rBadVid.ok, false);
  const rLibVid = await sp.sendVideo({ chatId: '1001', url: 'https://video.pddpic.com/demo.mp4', respectHuman: false });
  assert.equal(rLibVid.ok, true);
  assert.equal(rLibVid.via, 'library');

  const vidInput = doc.querySelector('#vid-up');
  vidInput.addEventListener('change', () => {
    setTimeout(() => {
      win.__chatList[0].messageList.push({ msg_id: 'm-vid-1', from: { role: 'mall_cs' }, content: '[视频]' });
    }, 30);
  });
  const mp4Tiny = 'data:video/mp4;base64,' + Buffer.from([0, 0, 0, 20, 102, 116, 121, 112, 105, 115, 111, 109]).toString('base64');
  const rVid = await sp.sendVideo({ chatId: '1001', dataUrl: mp4Tiny, fileName: 'clip.mp4', respectHuman: false });
  assert.equal(rVid.ok, true);
  assert.equal(rVid.confirmed, true);
});

test('5. 子账号列表 staff + 转接 transfer（必须显式 confirm）', async () => {
  const { win, doc, sp } = setupPddDom(`
    <div class="chat-panel">
      <div class="conversation-item active" data-uid="1001">买家A</div>
    </div>
    <table class="el-table__body">
      <tr class="el-table__row"><td><div class="cell">客服小美</div></td><td><span class="item-btn-transfer">转移</span></td></tr>
      <tr class="el-table__row"><td><div class="cell">客服阿强</div></td><td><span class="item-btn-transfer">转移</span></td></tr>
      <tr class="el-table__row"><td><div class="cell">离线客服</div></td><td><span>离线</span></td></tr>
    </table>
  `, {
    setupDom(w) {
      w.document.querySelector('#app').__vue__ = {
        $store: { state: { chat: { chatList: [{ uid: '1001', messageList: [] }], activeChat: { uid: '1001' } } } },
      };
    },
  });

  const list = await sp.staff();
  assert.equal(list.ok, true);
  assert.deepEqual(
    JSON.parse(JSON.stringify(list.data.map((x) => [x.name, x.status]))),
    [['客服小美', 1], ['客服阿强', 1], ['离线客服', 0]]
  );

  // 未确认拒绝
  const unconfirmed = await sp.transfer({ chatId: '1001', staffName: '客服小美' });
  assert.equal(unconfirmed.ok, false);

  // 点击转移后弹出原因列表
  doc.querySelector('.item-btn-transfer').addEventListener('click', () => {
    const pop = doc.createElement('div');
    pop.className = 'transform-list-popover';
    pop.innerHTML = '<div class="trasnfer-remark-item"><span class="reason-content">无原因直接转移</span></div>';
    doc.body.appendChild(pop);
    pop.querySelector('.trasnfer-remark-item').addEventListener('click', () => { win.__reasonPicked = true; });
  });
  const okTr = await sp.transfer({ chatId: '1001', staffName: '客服小美', confirm: true });
  assert.equal(okTr.ok, true);
  assert.equal(okTr.data.transferred, true);
  assert.equal(win.__reasonPicked, true);
});

test('6. 订单备注 remark（仅显式 confirm + 填框保存校验）', async () => {
  const { win, doc, sp } = setupPddDom(`
    <div class="chat-panel"><div class="conversation-item active" data-uid="1001">买家A</div></div>
    <ul><li class="order-panel-second-bar">订单号 251216-888888 <span class="order-btn-item">添加备注</span></li></ul>
  `, {
    setupDom(w) {
      w.document.querySelector('#app').__vue__ = {
        $store: { state: { chat: { chatList: [{ uid: '1001', messageList: [] }], activeChat: { uid: '1001' } } } },
      };
    },
  });

  const unconfirmed = await sp.remark({ chatId: '1001', orderId: '251216-888888', text: '加急发货' });
  assert.equal(unconfirmed.ok, false);

  doc.querySelector('.order-btn-item').addEventListener('click', () => {
    const box = doc.createElement('div');
    box.className = 'remark-box';
    box.innerHTML = '<div class="order-remark-input"><textarea class="el-textarea__inner"></textarea></div><button class="save-btn">保存</button>';
    doc.body.appendChild(box);
    box.querySelector('.save-btn').addEventListener('click', () => {
      win.__savedRemark = box.querySelector('textarea').value;
    });
  });

  const ok = await sp.remark({ chatId: '1001', orderId: '251216-888888', text: '加急发货', confirm: true });
  assert.equal(ok.ok, true);
  assert.equal(ok.data.verified, true);
  assert.equal(win.__savedRemark, '加急发货');
});

test('7. 修改地址 / 同意买家改地址 / 小额打款状态机（全部强门禁 confirm===true）', async () => {
  const calls = [];
  const { doc, sp } = setupPddDom(`
    <div class="buyer-msg">
      <div class="addr-card">
        <div>买家申请修改为新地址</div>
        <button id="agree-btn">同意修改</button>
      </div>
    </div>
    <div class="centerTools"><span class="text-btn">订单</span><span class="text-btn">小额打款</span></div>
  `, {
    setupDom(w) {
      w.document.querySelector('#app').__vue__ = {
        $axios: {
          post: async (u, b) => {
            calls.push({ u, b });
            if (u === '/fopen/order/detail') {
              return { status: 200, data: { success: true, errorCode: 1000000, result: { province_id: 11, city_id: 1101, district_id: 110105 } } };
            }
            return { status: 200, data: { success: true, errorCode: 1000000, result: { ok: true } } };
          },
        },
      };
    },
  });

  // 未确认全部拒绝
  assert.equal((await sp.updateAddress({ chatId: '1001', orderSn: '251216-1', address: {} })).ok, false);
  assert.equal((await sp.agreeBuyerAddress({})).ok, false);
  assert.equal((await sp.littlePay({ orderSn: '251216-1', amount: 5 })).ok, false);

  // updateAddress 改地址 -> 发确认卡 -> /fopen/order/detail 回读校验
  const addrRes = await sp.updateAddress({
    chatId: '1001',
    orderSn: '251216-1',
    address: { province_id: 11, city_id: 1101, district_id: 110105, shipping_address: '朝阳路1号', receive_name: '测试' },
    confirm: true,
  });
  assert.equal(addrRes.ok, true);
  assert.equal(addrRes.verified, true);
  assert.deepEqual(calls.map((c) => c.u), ['/pasta/order/updateAddress', '/latitude/order/addressConfirm/send', '/fopen/order/detail']);

  // agreeBuyerAddress 点击可见“同意修改”
  let agreed = false;
  doc.querySelector('#agree-btn').addEventListener('click', () => { agreed = true; });
  const ag = await sp.agreeBuyerAddress({ confirm: true });
  assert.equal(ag.ok, true);
  assert.equal(agreed, true);

  // littlePay 状态机：入口 -> 选择打款订单 -> 填写金额/类型/备注 -> 确认提交
  doc.querySelectorAll('.centerTools .text-btn')[1].addEventListener('click', () => {
    const d1 = doc.createElement('div');
    d1.className = 'el-dialog';
    d1.innerHTML = '<div>选择打款订单</div><div class="order-item">251216-1 <button class="btn-select">选择</button></div>';
    doc.body.appendChild(d1);
    d1.querySelector('.btn-select').addEventListener('click', () => {
      d1.style.display = 'none';
      const d2 = doc.createElement('div');
      d2.className = 'el-dialog';
      d2.innerHTML = [
        '<div class="el-form-item"><label>打款类型</label><span class="el-radio">补运费</span><span class="el-radio">补差价</span></div>',
        '<div class="el-form-item"><label>打款金额</label><input type="text" /></div>',
        '<div class="el-form-item"><label>给消费者留言</label><textarea></textarea></div>',
        '<div class="dialog-footer"><button>确认</button></div>',
      ].join('');
      doc.body.appendChild(d2);
      d2.querySelector('.dialog-footer button').addEventListener('click', () => { d2.style.display = 'none'; }, { once: true });
    }, { once: true });
  }, { once: true });
  const payRes = await sp.littlePay({ orderSn: '251216-1', amount: 6.5, type: 'freight', remark: '补运费差价', confirm: true });
  assert.equal(payRes.ok, true, payRes.error || 'littlePay failed');
});

test('8. 三态在线状态 setStatus（online / busy / offline 含未确认同步拒绝）', async () => {
  const { doc, sp } = setupPddDom(`
    <div class="left-panel">
      <div class="header panel-tab-header">
        <i class="status online">
          <ul class="status-box">
            <li data-s="online">在线</li>
            <li data-s="busy">小休</li>
            <li data-s="offline">离线</li>
          </ul>
        </i>
      </div>
    </div>
  `);

  const icon = doc.querySelector('i.status');
  for (const li of doc.querySelectorAll('.status-box li')) {
    li.addEventListener('click', () => {
      const target = li.getAttribute('data-s');
      icon.className = 'status ' + target;
    });
  }

  // 同步校验拒绝（保持 release-boundaries 契约）
  const bad = sp.setStatus({ status: 'busy' });
  assert.equal(bad.ok, false);

  const rBusy = await sp.setStatus({ status: 'busy', confirm: true });
  assert.equal(rBusy.ok, true);
  assert.equal(rBusy.onlineStatus, 'busy');
  assert.equal(sp.status().status, 'busy');

  const rOff = await sp.setStatus({ status: 'offline', confirm: true });
  assert.equal(rOff.ok, true);
  assert.equal(sp.status().status, 'offline');

  const rOn = await sp.setStatus({ status: 'online', confirm: true });
  assert.equal(rOn.ok, true);
  assert.equal(sp.status().status, 'online');
});

test('9. 弹窗清障 dismissPopups：清空 vendor autoConfirmOn，关干扰弹窗且保留改地址/打款/登录弹窗', () => {
  const { win, doc, sp } = setupPddDom(`
    <div class="el-dialog__wrapper mallReplyRateWarning" id="warn-modal">
      <div class="el-dialog__header">回复率提醒</div>
      <button>我知道了</button>
    </div>
    <div class="el-dialog__wrapper" id="addr-modal">
      <div class="el-dialog__header">买家修改地址确认</div>
      <button>我知道了</button>
    </div>
    <div class="el-dialog__wrapper mallReplyRateWarning" id="pay-modal">
      <div class="el-dialog__header">小额打款确认</div>
      <button>取消</button>
    </div>
  `);

  let warnClosed = false, addrClosed = false, payClosed = false;
  doc.querySelector('#warn-modal button').addEventListener('click', () => { warnClosed = true; });
  doc.querySelector('#addr-modal button').addEventListener('click', () => { addrClosed = true; });
  doc.querySelector('#pay-modal button').addEventListener('click', () => { payClosed = true; });

  const out1 = sp.dismissPopups();
  assert.equal(out1.ok, true);
  assert.equal(out1.closed, 1);
  assert.equal(warnClosed, true);
  assert.equal(addrClosed, false, '不得误关修改地址弹窗');
  assert.equal(payClosed, false, '不得误关小额打款弹窗');

  // 存在 vendor __pddPopupGuard 时强制清空 autoConfirmOn
  let scanned = false;
  win.__pddPopupGuard = {
    cfg: { autoConfirmOn: ['同意修改'] },
    count: () => 1,
    scan: () => { scanned = true; },
  };
  const out2 = sp.dismissPopups();
  assert.equal(out2.via, 'vendor_guard');
  assert.equal(scanned, true);
  assert.deepEqual(JSON.parse(JSON.stringify(win.__pddPopupGuard.cfg.autoConfirmOn)), []);
});

test('10. 聊天记录 chatHistory（含 msgImage 买家图片提取与角色区分）', () => {
  const { sp } = setupPddDom('', {
    setupDom(w) {
      w.document.querySelector('#app').__vue__ = {
        $store: {
          state: {
            chat: {
              chatList: [{
                uid: '1001',
                messageList: [
                  { msg_id: '10', type: 1, from: { role: 'user', uid: '1001' }, info: { imageUrl: 'https://img.pddpic.com/test1.jpg' }, content: '看看这张图', send_time: 1700000010 },
                  { msg_id: '11', type: 0, from: { role: 'mall_cs', uid: '99' }, content: '好的亲', send_time: 1700000020 },
                ],
              }],
            },
          },
        },
      };
    },
  });

  const hist = sp.chatHistory('1001');
  assert.equal(hist.ok, true);
  assert.equal(hist.total, 2);
  assert.equal(hist.messages[0].role, 'buyer');
  assert.equal(hist.messages[0].image, 'https://img.pddpic.com/test1.jpg');
  assert.equal(hist.messages[1].role, 'seller');
  assert.equal(hist.messages[1].text, '好的亲');
});

test('11. business-pages 按渠道渲染后台文案（拼多多不显示“去抖店后台处理”）', () => {
  const bizSrc = fs.readFileSync(path.join(__dirname, '../src/renderer/business-pages.js'), 'utf8');
  let onNotifyCb = null;
  const dom = new JSDOM('<!doctype html><html><body></body></html>', { runScripts: 'dangerously' });
  try {
    const win = dom.window;
    win.yike = { onNotify: (cb) => { onNotifyCb = cb; } };
    win.eval(bizSrc);

    assert.equal(typeof onNotifyCb, 'function');
    onNotifyCb({
      type: 'aftersale',
      platform: 'pdd',
      kind: 'new',
      name: '示例用品店',
      total: 1,
      items: [{
        platform: 'pdd',
        typeText: '仅退款',
        refundOnly: true,
        amount: 2900,
        reason: '不想要了',
        openUrl: 'https://mms.pinduoduo.com/aftersales-ssr/detail?id=55667788&orderSn=251216-0001#yike-shop=pdd-1',
      }],
    });
    const card = win.document.querySelector('.business-as-card');
    const link = card.querySelector('a.business-link');
    assert.equal(link.textContent, '去拼多多后台处理');
    assert.equal(card.textContent.includes('抖店'), false);

    onNotifyCb({ type: 'aftersale-drop', platform: 'pdd', name: '示例用品店' });
    const dropCard = win.document.querySelector('.business-as-card[data-kind="drop"]');
    assert.match(dropCard.textContent, /拼多多后台登录已失效/);
    assert.equal(dropCard.textContent.includes('抖店'), false);
  } finally {
    dom.window.close();
  }
});

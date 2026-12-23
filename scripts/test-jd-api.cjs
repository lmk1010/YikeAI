'use strict';
// 京东主进程接口（jd-api.js）、售后监控（aftersale-monitor.js）、商品同步（product-sync.js）及通用工具（channel-tools.js）回归测试。
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const { EventEmitter } = require('node:events');
const vm = require('node:vm');
const { createJdApi, assertJdUrl } = require('../src/main/jd-api');
const { createWorkspace } = require('../src/main/workspace');
const AS = require('../src/main/aftersale-monitor');
const { createProductSync } = require('../src/main/product-sync');
const { createChannelKit } = require('../src/main/channel-tools');

const TMP = [];
process.on('exit', () => {
  for (const d of TMP) fs.rmSync(d, { recursive: true, force: true });
});

const tests = [];
const test = (name, fn) => tests.push([name, fn]);

test('jd-api：严格域名白名单校验（非 https 或非 *.jd.com 拒绝）', () => {
  assert.equal(assertJdUrl('https://sff.jd.com/api?v=1'), 'https://sff.jd.com/api?v=1');
  assert.throws(() => assertJdUrl('http://sff.jd.com/api'));
  assert.throws(() => assertJdUrl('https://evil.com/steal'));
  assert.throws(() => assertJdUrl('https://jd.com.evil.com/'));
});

test('jd-api：官方机器人读取与关闭（未确认拒绝、已关闭不重复发、关闭后回读确认）', async () => {
  let funcSwitch = 1;
  const calls = [];
  const api = createJdApi({
    fetchForShop: async (_shopId, url, init) => {
      calls.push({ url, method: init.method, body: init.body });
      if (url.includes('getBindRobot4Mall')) {
        return { ok: true, status: 200, text: '', json: { code: 1, data: { funcSwitch, serviceCode: 'SVC_1', assistWaiterList: ['w1'] } } };
      }
      if (url.includes('configRobot4Mall')) {
        assert.match(String(init.body), /funcSwitch=0/);
        assert.match(String(init.body), /serviceCode=SVC_1/);
        funcSwitch = 0;
        return { ok: true, status: 200, text: '', json: { code: 1 } };
      }
      return { ok: false, status: 404, text: '', json: null };
    }
  });

  await assert.rejects(() => api.closeRobot('shop1', {}), /需要确认/);

  const st0 = await api.getRobotStatus('shop1');
  assert.equal(st0.ok, true);
  assert.equal(st0.enabled, true);

  const closed = await api.closeRobot('shop1', { confirm: true });
  assert.deepEqual(closed, { ok: true, changed: true, robot: false, effective: true });

  const again = await api.closeRobot('shop1', { confirm: true });
  assert.deepEqual(again, { ok: true, changed: false, robot: false, effective: true });
  assert.equal(calls.filter(c => c.url.includes('configRobot4Mall')).length, 1);
});

test('jd-api：售后查询精确协议、登录失效识别与 PII 剔除', async () => {
  let expired = false;
  let captured = null;
  const api = createJdApi({
    now: () => Date.UTC(2026, 11, 16, 4, 0, 0),
    fetchForShop: async (_shopId, url, init) => {
      captured = { url, init };
      if (expired) return { ok: true, status: 200, text: 'passport.jd.com/uc/login', json: null };
      return {
        ok: true,
        status: 200,
        text: '',
        json: {
          code: 0,
          data: {
            totalNum: 1,
            list: [{
              afsServiceId: '8877665544',
              orderId: '299001122334',
              afsTypeName: '仅退款',
              afsServiceStateName: '待商家处理',
              questionTypeCid1Name: '拍错了',
              applyRefundPrice: '199.50',
              orderPayPrice: '199.50',
              wareName: '智能门锁 Pro',
              timeoutTime: '2026-12-16 14:00:00',
              customerName: '隐私姓名',
              customerTel: '13800008888',
              pickwareAddress: '隐私详细地址'
            }]
          }
        }
      };
    }
  });

  const r = await api.queryAftersale('shop1', { page: 1, size: 10 });
  assert.equal(r.ok, true);
  assert.equal(captured.url, 'https://sff.jd.com/api?v=1.0&appId=BHPQ4MHJBUOQZKTFTRNS&api=dsm.seller.afs.bff.serviceOrderQueryDsmService.page');
  const body = JSON.parse(captured.init.body);
  assert.equal(body.request.data.tabCode, 'waitProcess');
  assert.equal(r.data.items.length, 1);
  assert.equal(r.data.items[0].id, '8877665544');
  assert.equal(r.data.items[0].refundOnly, true);
  assert.equal(r.data.items[0].amount, 19950);
  const dump = JSON.stringify(r);
  assert.ok(!dump.includes('隐私姓名') && !dump.includes('13800008888') && !dump.includes('隐私详细地址'));

  expired = true;
  const r2 = await api.queryAftersale('shop1');
  assert.equal(r2.ok, false);
  assert.equal(r2.code, 'login');
});

test('aftersale-monitor：京东只读售后监控建单、防重、到期提醒与京麦链接校验', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'yike-jdas-'));
  TMP.push(dir);
  const workspace = createWorkspace(dir);
  const T0 = Date.UTC(2026, 11, 16, 4, 0, 0);
  const notes = [], ui = [];
  let items = [{
    id: '8877665544', orderId: '299001122334', type: 1, typeText: '仅退款', refundOnly: true,
    status: 6, statusText: '待商家处理', reason: '拍错了', amount: 19950, payAmount: 19950,
    quantity: 1, applyAt: T0 - 3600e3, deadline: T0 + 3600e3, deadlineAction: '超时自动处理',
    product: '智能门锁 Pro', logisticsText: '已发货', returnLogisticsText: '', interceptTip: '', arbitrate: '', buyerId: ''
  }];

  const m = AS.createAftersaleMonitor({
    dir,
    workspace,
    shops: () => [{ id: 'shop-jd-1', name: '京东自营测试店', platform: 'jd' }],
    feige: async () => null,
    fxg: async () => null,
    jdApi: {
      queryAftersale: async () => ({ ok: true, data: { items, total: items.length, hasMore: false } })
    },
    now: () => T0,
    notifyUi: p => ui.push(p),
    systemNotify: n => notes.push(n)
  });

  await m.tick();
  const view = m.decorate('shop-jd-1', workspace.view('shop-jd-1'));
  assert.equal(view.ticket.length, 1);
  assert.match(view.ticket[0].body, /京东／京麦平台售后/);
  assert.equal(view.aftersaleMonitor.ok, true);
  assert.equal(view.aftersaleMonitor.pending, 1);
  assert.equal(notes.length, 1);
  assert.ok(AS.parseOfficialLink(view.ticket[0].aftersale.openUrl), '京麦售后链接必须可校验通过');
  assert.equal(AS.parseOfficialLink('https://evil.com/bad#yike-shop=shop-jd-1'), null);

  // 下一轮已消失（已处理）→ 工单自动标为 done
  items = [];
  const res2 = await m.syncShop({ id: 'shop-jd-1', name: '京东自营测试店', platform: 'jd' });
  assert.equal(res2.closed, 1);
  assert.equal(workspace.view('shop-jd-1').ticket[0].status, 'done');
});

test('product-sync & channel-tools：京东商品幂等同步入库 + 4 个只读接待工具可用', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'yike-jdps-'));
  TMP.push(dir);
  const workspace = createWorkspace(dir);
  const shop = { id: 'shop-jd-1', name: '京东旗舰店', platform: 'jd' };

  const sync = createProductSync({
    workspace,
    feige: async () => ({
      ok: true,
      diag: { reason: 'done', returned: 1, openedGoodsTab: true },
      data: [{ id: '1008899', name: '智能门锁 Pro', price: '1299', stock: 50, onSale: true, url: 'https://item.jd.com/1008899.html' }]
    })
  });
  const s1 = await sync.sync(shop);
  assert.equal(s1.added, 1);
  assert.deepEqual(s1.diag, { reason: 'done', returned: 1, openedGoodsTab: true });
  const s2 = await sync.sync(shop);
  assert.equal(s2.added, 0);
  assert.equal(s2.skipped, 1);

  const kit = createChannelKit({
    platform: 'jd',
    shopId: shop.id,
    rid: 'u_jd_1001',
    call: async (expr, { raw = false } = {}) => {
      if (expr.includes('products(')) return { ok: true, data: [{ id: '1008899', name: '智能门锁 Pro', price: '1299', stock: 50, url: 'https://item.jd.com/1008899.html' }] };
      if (expr.includes('browsing(')) return { browsing: [{ id: '1008899', name: '智能门锁 Pro', price: '1299' }] };
      if (expr.includes('productDetail(')) return raw ? { ok: true, data: { id: '1008899', name: '智能门锁 Pro', props: ['材质：铝合金'] } } : null;
      if (expr.includes('orders(')) return { total: 1, orders: [{ orderId: '299001122334', statusText: '已发货', price: '1299' }] };
      if (expr.includes('logistics(')) return { orderId: '299001122334', shipped: true, company: '京东快递', trackingNumber: 'JDX1', traces: [] };
      return null;
    }
  });
  assert.deepEqual(Object.keys(kit.tools), ['search_products', 'get_product_detail', 'get_orders', 'track_logistics']);
  const ord = await kit.tools.get_orders.run({});
  assert.equal(ord.orders[0].orderId, '299001122334');
  const det = await kit.tools.get_product_detail.run({ goodsId: '1008899' });
  assert.equal(det.found, true);
  assert.equal(det.name, '智能门锁 Pro');
});

test('workbench-browser：京东 http:// 升级首次放行、同路径多次循环熔断、/workbench/error.html 立即拦截与导航脱敏', async () => {
  const noop = () => {};
  const states = [];
  let lastView = null;
  class FakeWC extends EventEmitter {
    constructor() {
      super();
      this.url = 'https://dongdong.jd.com/';
      this.navigationHistory = { canGoBack: () => false, canGoForward: () => false };
      this.session = {
        cookies: { on: noop, removeListener: noop },
        webRequest: { onBeforeRequest: noop },
        setPermissionRequestHandler: noop,
        setPermissionCheckHandler: noop,
        on: noop
      };
    }
    isDestroyed() { return false; }
    isFocused() { return false; }
    getURL() { return this.url; }
    setWindowOpenHandler() {}
    async loadURL(u) { this.url = u; }
    async executeJavaScript() { return 'ok:jd-2'; }
  }
  class FakeView {
    constructor() { this.webContents = new FakeWC(); lastView = this; }
    setVisible() {}
    setBounds() {}
  }
  const cmod = { exports: {} };
  const wbCode = fs.readFileSync(path.join(__dirname, '../src/main/workbench-browser.js'), 'utf8');
  const deps = {
    electron: { WebContentsView: FakeView },
    './platform/registry': { jd: { id: 'jd', name: '京东／京麦', url: 'https://dongdong.jd.com/', domain: 'jd.com' } },
    './stealth': { applyStealth: async () => {} },
    './devtools': { attachDevTools: noop },
    fs: { readFileSync: () => '(function(){})()' },
    '../injected/presets.json': {},
    './workbench-context-menu': { install: noop }
  };
  vm.runInNewContext(wbCode, {
    __dirname: path.join(__dirname, '../src/main'),
    URL,
    module: cmod,
    process: { platform: process.platform },
    setTimeout,
    clearTimeout,
    clearInterval,
    setInterval: () => 0,
    require: k => (Object.hasOwn(deps, k) ? deps[k] : require(k))
  });

  const { safeNavTarget, jdNoPermissionPage, createBrowser } = cmod.exports;
  assert.equal(safeNavTarget('https://passport.jd.com/uc/login?ReturnUrl=secret&token=abc#hash'), 'https://passport.jd.com/uc/login');
  assert.equal(jdNoPermissionPage('jd', 'http://dongdong.jd.com/workbench/error.html?foo=1'), true);

  const win = {
    isDestroyed: () => false,
    isFocused: () => false,
    getContentSize: () => [1200, 800],
    contentView: { addChildView: noop, removeChildView: noop },
    webContents: { send: (ch, val) => { if (ch === 'channel:state') states.push(val); }, isDestroyed: () => false }
  };
  const br = createBrowser({ ui: () => win, getShop: () => ({ id: 's-jd', platform: 'jd' }), namespace: 'test', mock: false });
  br.project({ shopId: 's-jd', preview: false, x: 0, y: 0, width: 800, height: 600 });
  await new Promise(r => setTimeout(r, 20));
  const wc = lastView.webContents;

  const fireRedirect = u => {
    let prevented = false;
    wc.emit('will-redirect', { preventDefault: () => { prevented = true; } }, u, false, true);
    return prevented;
  };

  // 1) 京东正常的 http:// 升级跳转（前 2 次）必须放行给 webRequest 升级 https
  assert.equal(fireRedirect('http://dongdong.jd.com/workbench/index.html?ticket=t1'), false);
  assert.equal(fireRedirect('http://dongdong.jd.com/workbench/index.html?ticket=t2'), false);
  // 2) 短时间同路径第 3 次（https↔http 循环）熔断拦截并给出明确提示
  assert.equal(fireRedirect('http://dongdong.jd.com/workbench/index.html?ticket=t3'), true);
  assert.match(states.at(-1).message, /反复跳转/);

  // 3) 无权限页立即拦截并提示
  assert.equal(fireRedirect('http://dongdong.jd.com/workbench/error.html'), true);
  assert.match(states.at(-1).message, /暂无京麦客服权限/);

  // 4) 非京东域名立即拦截并提示域名
  assert.equal(fireRedirect('https://other.example.com/auth?token=123'), true);
  assert.match(states.at(-1).message, /other\.example\.com/);
});

test('jd-api：queryProducts 支持 Color halleyProductPage 成功、空结果回退 ware.shop.jd.com、PII 剔除及登录失效', async () => {
  let mode = 'color';
  const reqUrls = [];
  const logs = [];
  const api = createJdApi({
    log: (event, data) => logs.push({ event, data }),
    fetchForShop: async (_shopId, url, _init) => {
      reqUrls.push(url);
      if (mode === 'login') return { ok: true, status: 200, text: 'passport.jd.com/uc/login', json: null };
      if (url.includes('api.m.jd.com/client.action')) {
        if (mode === 'color') {
          return {
            ok: true,
            status: 200,
            text: '',
            json: {
              code: '0',
              subCode: '0',
              body: {
                total: 1,
                data: [{
                  pid: '55443322',
                  name: 'TPU 隐形车衣 8.5mil',
                  price3: '1880',
                  brandName: '示例贴膜',
                  color: '高透亮',
                  size: '全车',
                  customerName: '不应出现',
                  propGroups: [{ attrs: [{ attrName: '质保', attrVal: '10年' }] }]
                }]
              }
            }
          };
        }
        return { ok: true, status: 200, text: '', json: { code: '0', subCode: '0', body: { data: [] } } };
      }
      if (url.includes('ware.shop.jd.com/rest/ware/list')) {
        return {
          ok: true,
          status: 200,
          text: '',
          json: {
            code: 0,
            data: {
              total: 1,
              list: [{ wareId: '66778899', title: '前挡高隔热太阳膜', jdPrice: '699', stockNum: 18, wareStatus: 8 }]
            }
          }
        };
      }
      return { ok: false, status: 404, text: '', json: null };
    }
  });

  const r1 = await api.queryProducts('shop1', { page: 1, size: 20, keyword: '车衣', venderId: '9988' });
  assert.equal(r1.ok, true);
  assert.equal(r1.data.source, 'color_api');
  assert.equal(r1.data.items.length, 1);
  assert.equal(r1.data.items[0].id, '55443322');
  assert.equal(r1.data.items[0].brandName, '示例贴膜');
  assert.deepEqual(r1.data.items[0].props, ['质保：10年']);
  assert.ok(!JSON.stringify(r1).includes('不应出现'));
  const colorLog = logs.find(x => x.event === 'jd_api.color.response');
  assert.equal(colorLog.data.http, 200);
  assert.equal(colorLog.data.code, '0');
  assert.equal(colorLog.data.httpOk, true);
  assert.equal(colorLog.data.loginExpired, false);
  const parsedLog = logs.find(x => x.event === 'jd_api.color.parsed');
  assert.equal(parsedLog.data.rawCount, 1);
  assert.equal(parsedLog.data.total, 1);
  assert.equal(logs.find(x => x.event === 'jd_api.color.normalized').data.kept, 1);
  const endLog = logs.filter(x => x.event === 'jd_api.products.end').at(-1);
  assert.equal(endLog.data.ok, true);
  assert.equal(endLog.data.source, 'color_api');
  assert.equal(endLog.data.count, 1);
  assert.ok(!JSON.stringify(logs).includes('不应出现'));

  mode = 'fallback';
  const r2 = await api.queryProducts('shop1', { page: 1, size: 10 });
  assert.equal(r2.ok, true);
  assert.equal(r2.data.source, 'ware_list');
  assert.equal(r2.data.items[0].id, '66778899');
  assert.equal(r2.data.items[0].name, '前挡高隔热太阳膜');

  mode = 'login';
  const r3 = await api.queryProducts('shop1');
  assert.equal(r3.ok, false);
  assert.equal(r3.code, 'login');
  assert.equal(logs.filter(x => x.event === 'jd_api.color.response').at(-1).data.loginExpired, true);
  assert.equal(logs.filter(x => x.event === 'jd_api.products.end').at(-1).data.code, 'login');
});

test('jd-api：queryProducts 两路失败时日志带 trace、HTTP 状态和接口返回码', async () => {
  const logs = [];
  const api = createJdApi({
    log: (event, data) => logs.push({ event, data }),
    fetchForShop: async (_shopId, url) => {
      if (url.includes('api.m.jd.com/client.action')) {
        return { ok: true, status: 200, text: '{"code":"-1","subCode":"0","data":null}', json: { code: '-1', subCode: '0', data: null } };
      }
      return { ok: false, status: 404, text: '', json: null };
    }
  });
  const r = await api.queryProducts('shop-jd-x', { page: 2, size: 20, venderId: '57937759', pin: 'judge-secret-pin', trace: 'trace-1' });
  assert.equal(r.ok, false);
  assert.equal(r.code, 'error');
  assert.equal(r.error, '读取京麦商品列表失败');

  const start = logs.find(x => x.event === 'jd_api.products.start').data;
  assert.equal(start.trace, 'trace-1');
  assert.equal(start.page, 2);
  assert.equal(start.keywordLen, 0);
  assert.equal(start.hasPin, true);
  assert.equal(start.venderId, '57937759');

  const color = logs.find(x => x.event === 'jd_api.color.response').data;
  assert.equal(color.http, 200);
  assert.equal(color.httpOk, true);
  assert.equal(color.code, '-1');
  assert.equal(color.subCode, '0');
  assert.equal(color.message, '');
  assert.equal(color.trace, 'trace-1');

  const ware = logs.find(x => x.event === 'jd_api.ware.response').data;
  assert.equal(ware.http, 404);
  assert.equal(ware.httpOk, false);
  assert.equal(ware.code, null);
  assert.equal(ware.trace, 'trace-1');

  const end = logs.filter(x => x.event === 'jd_api.products.end').at(-1).data;
  assert.equal(end.ok, false);
  assert.equal(end.code, 'error');
  assert.equal(end.error, '读取京麦商品列表失败');
  assert.equal(end.count, 0);
  assert.equal(end.trace, 'trace-1');
  assert.ok(!JSON.stringify(logs).includes('judge-secret-pin'));
});

test('product-pull-log：定额 JSON 存储、脱敏、按店铺过滤与超出上限淘汰最旧记录', () => {
  const { createProductPullLog, PRODUCT_PULL_LOG_FILE } = require('../src/main/product-pull-log');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'yike-pull-log-'));
  TMP.push(dir);
  let at = Date.parse('2026-12-21T06:00:00.000Z');
  const lg = createProductPullLog({ dir, maxEntries: 3, maxBytes: 64 * 1024, now: () => at });
  assert.equal(lg.path, path.join(dir, PRODUCT_PULL_LOG_FILE));
  assert.equal(lg.write('event.one', {
    shopId: 'shop1', count: 2, cookie: 'sid=secret', nested: { token: 'tok', pin: 'secretpin', ok: true },
    rows: Array.from({ length: 40 }, (_, i) => i)
  }), true);
  let doc = JSON.parse(fs.readFileSync(lg.path, 'utf8'));
  assert.equal(doc.version, 1);
  assert.equal(doc.entries[0].ts, '2026-12-21T06:00:00.000Z');
  assert.equal(doc.entries[0].cookie, '[redacted]');
  assert.equal(doc.entries[0].nested.token, '[redacted]');
  assert.equal(doc.entries[0].nested.pin, '[redacted]');
  assert.equal(doc.entries[0].nested.ok, true);
  assert.equal(doc.entries[0].count, 2);
  assert.equal(doc.entries[0].rows.length, 31);
  at += 1000; lg.write('event.two', { shopId: 'shop1', error: '网络\n异常' });
  at += 1000; lg.write('event.three', { shopId: 'shop2', count: 3 });
  at += 1000; lg.write('event.four', { shopId: 'shop1', count: 4 });
  doc = JSON.parse(fs.readFileSync(lg.path, 'utf8'));
  assert.deepEqual(doc.entries.map(x => x.event), ['event.two', 'event.three', 'event.four']);
  assert.equal(doc.entries[0].error, '网络 异常');
  assert.deepEqual(lg.list('shop1').map(x => x.event), ['event.two', 'event.four']);
  assert.deepEqual(lg.list('shop2').map(x => x.event), ['event.three']);
  assert.equal(lg.clear('shop1'), 2);
  assert.deepEqual(lg.list().map(x => x.event), ['event.three']);
  const again = createProductPullLog({ dir, maxEntries: 3, now: () => at });
  assert.deepEqual(again.list().map(x => x.event), ['event.three']);
  const st = again.stats();
  assert.equal(st.entries, 1);
  assert.equal(st.maxEntries, 3);
  assert.ok(st.bytes <= st.maxBytes);
  const blocked = path.join(dir, 'not-a-dir'); fs.writeFileSync(blocked, 'x');
  const bad = createProductPullLog({ dir: blocked });
  assert.equal(bad.write('x', { a: 1 }), false);
});

test('product-pull-log：字节上限也会淘汰最旧记录，不保留不断变大的日志文件', () => {
  const { createProductPullLog } = require('../src/main/product-pull-log');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'yike-pull-log-bytes-'));
  TMP.push(dir);
  let at = Date.parse('2026-12-21T06:00:00.000Z');
  const lg = createProductPullLog({ dir, maxEntries: 100, maxBytes: 1200, now: () => at });
  for (let i = 0; i < 20; i++) { at += 1000; lg.write('bulk', { shopId: 's1', i, text: 'x'.repeat(100) }); }
  const st = fs.statSync(lg.path).size;
  assert.ok(st <= 1200, '日志文件应受字节上限约束，实际 ' + st);
  const rows = lg.list('s1');
  assert.ok(rows.length > 0 && rows.length < 20);
  assert.equal(rows.at(-1).i, 19);
  assert.equal(lg.stats().entries, rows.length);
});

test('product-pull-log：旧版 JSONL 自动迁移为有上限 JSON 并删除旧文件', () => {
  const { createProductPullLog } = require('../src/main/product-pull-log');
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'yike-pull-log-legacy-'));
  TMP.push(root);
  const logs = path.join(root, 'logs'); fs.mkdirSync(logs, { recursive: true });
  const old = path.join(logs, 'jd-product-pull.log'), oldRotated = old + '.1';
  fs.writeFileSync(oldRotated, JSON.stringify({ ts: '2026-12-22T01:00:00.000Z', event: 'product_sync.start', shopId: 's1', shopName: '测试店' }) + '\n');
  fs.writeFileSync(old, JSON.stringify({ ts: '2026-12-22T02:00:00.000Z', event: 'product_sync.done', shopId: 's1', total: 1, cookie: 'x' }) + '\n');
  const lg = createProductPullLog({ dir: logs });
  const rows = lg.list('s1');
  assert.equal(rows.length, 2);
  assert.equal(rows[0].event, 'product_sync.start');
  assert.equal(rows[1].cookie, '[redacted]');
  assert.equal(fs.existsSync(lg.path), true);
  assert.equal(fs.existsSync(old), false);
  assert.equal(fs.existsSync(oldRotated), false);
  // 新快照已存在时，残留的旧文件只清理，不重复导回旧记录。
  fs.writeFileSync(old, JSON.stringify({ ts: '2026-12-22T03:00:00.000Z', event: 'product_sync.done', shopId: 's1', total: 99 }) + '\n');
  const lg2 = createProductPullLog({ dir: logs });
  assert.equal(fs.existsSync(old), false);
  assert.equal(lg2.list('s1').length, 2);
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
  console.log(`京东接口与集成测试：${passed}/${tests.length} 通过`);
})();

'use strict';
// 多店环境隔离单元测试：单店加密代理、WebRTC 防泄漏、渲染进程崩溃自愈、单店清缓存、同出口关联提醒。
const test = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const Module = require('node:module');
const { normalizeProxy, proxyRulesFor, sharedExitWarnings, createShopProxyStore } = require('../src/main/shop-proxy');

function fakeSafeStorage(available = true) {
  return {
    isEncryptionAvailable: () => available,
    getSelectedStorageBackend: () => 'gnome_libsecret',
    encryptString: (txt) => Buffer.from('ENC:' + Buffer.from(txt, 'utf8').toString('base64'), 'utf8'),
    decryptString: (buf) => {
      const s = buf.toString('utf8');
      if (!s.startsWith('ENC:')) throw Error('bad cipher');
      return Buffer.from(s.slice(4), 'base64').toString('utf8');
    },
  };
}

test('1. normalizeProxy 校验协议/主机/端口与 proxyRulesFor 规则生成', () => {
  assert.deepEqual(proxyRulesFor(null), { mode: 'system' });
  assert.deepEqual(proxyRulesFor({ enabled: false }), { mode: 'system' });

  const ok = normalizeProxy({ enabled: true, scheme: 'SOCKS5', host: '10.0.0.8', port: 1080, username: ' u1 ', password: 'p1', webrtcGuard: true });
  assert.equal(ok.scheme, 'socks5');
  assert.equal(ok.username, 'u1');
  assert.equal(ok.webrtcGuard, true);
  assert.deepEqual(proxyRulesFor(ok), { mode: 'fixed_servers', proxyRules: 'socks5://10.0.0.8:1080', proxyBypassRules: '<local>' });

  assert.throws(() => normalizeProxy({ enabled: true, scheme: 'ftp', host: '1.2.3.4', port: 80 }), /协议/);
  assert.throws(() => normalizeProxy({ enabled: true, scheme: 'http', host: 'bad host@x', port: 80 }), /地址无效/);
  assert.throws(() => normalizeProxy({ enabled: true, scheme: 'http', host: '1.2.3.4', port: 70000 }), /端口/);
});

test('2. createShopProxyStore 加密保存代理密码、keepPassword 保持及不可用拒绝', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'yike-proxy-store-'));
  const store = createShopProxyStore({ dir, safeStorage: fakeSafeStorage(true), platform: 'win32' });

  const pub = store.set('shop-a', { enabled: true, scheme: 'http', host: 'proxy.a.local', port: 8888, username: 'alice', password: 'secret-pw-123', webrtcGuard: true });
  assert.equal(pub.enabled, true);
  assert.equal(pub.hasPassword, true);
  assert.equal('password' in pub, false);

  const jsonRaw = fs.readFileSync(path.join(dir, 'shop-proxies.json'), 'utf8');
  assert.equal(jsonRaw.includes('secret-pw-123'), false, 'shop-proxies.json 不得包含明文密码');

  const internal = store.getInternal('shop-a');
  assert.equal(internal.password, 'secret-pw-123');

  // 修改端口且 keepPassword=true 时保留原密码
  store.set('shop-a', { enabled: true, scheme: 'https', host: 'proxy.a.local', port: 9999, username: 'alice', password: '', keepPassword: true, webrtcGuard: false });
  assert.equal(store.getInternal('shop-a').password, 'secret-pw-123');
  assert.equal(store.getPublic('shop-a').webrtcGuard, false);

  // 删除代理配置后密码密文与公有配置均清除
  store.clear('shop-a');
  assert.equal(store.getInternal('shop-a'), null);
  assert.equal(store.getPublic('shop-a').enabled, false);

  // 无系统安全存储时拒绝保存带密码的代理
  const noVault = createShopProxyStore({ dir: fs.mkdtempSync(path.join(os.tmpdir(), 'yike-proxy-no-')), safeStorage: fakeSafeStorage(false), platform: 'win32' });
  assert.throws(() => noVault.set('shop-b', { enabled: true, scheme: 'http', host: '1.2.3.4', port: 8080, username: 'u', password: 'pw' }), /加密存储/);
});

test('3. sharedExitWarnings 同平台共享出口检测（不同代理或跨平台不误报）', () => {
  const shops = [
    { id: 'p1', platform: 'pdd' },
    { id: 'p2', platform: 'pdd' },
    { id: 'p3', platform: 'pdd' },
    { id: 'j1', platform: 'jd' },
  ];
  // p1 与 p2 都直连 -> 共享 direct 告警；p3 走独立代理不告警；j1 跨平台不告警
  const w1 = sharedExitWarnings(shops, { p3: { enabled: true, scheme: 'http', host: '10.0.0.1', port: 8080 } });
  assert.equal(w1.length, 1);
  assert.equal(w1[0].platform, 'pdd');
  assert.equal(w1[0].exit, 'direct');
  assert.deepEqual(w1[0].shopIds, ['p1', 'p2']);

  // 三家分别走不同出口时零告警
  const w2 = sharedExitWarnings(shops, {
    p1: { enabled: true, scheme: 'http', host: '10.0.0.1', port: 8081 },
    p2: { enabled: true, scheme: 'http', host: '10.0.0.2', port: 8082 },
    p3: { enabled: true, scheme: 'http', host: '10.0.0.3', port: 8083 },
  });
  assert.equal(w2.length, 0);
});

test('4. workbench-browser：setProxy + WebRTC 禁用 + login 鉴权 + 崩溃恢复 + 单店清缓存', async (t) => {
  const createdViews = [];
  const origLoad = Module._load;
  const partitions = new Map();

  function makeSession(part) {
    if (partitions.has(part)) return partitions.get(part);
    const s = {
      partition: part,
      proxyCalls: [],
      storageCleared: 0,
      cacheCleared: 0,
      flushed: 0,
      cookies: { on() {}, removeListener() {}, async get() { return []; }, async flushStore() { s.flushed++; } },
      webRequest: { onBeforeRequest() {} },
      setPermissionRequestHandler() {},
      setPermissionCheckHandler() {},
      on() {},
      async setProxy(cfg) { s.proxyCalls.push(cfg); },
      async clearStorageData() { s.storageCleared++; },
      async clearCache() { s.cacheCleared++; },
    };
    partitions.set(part, s);
    return s;
  }

  class FakeWC extends EventEmitter {
    constructor(part) {
      super();
      this.events = [];
      this.loads = [];
      this.webrtcPolicies = [];
      this.destroyed = false;
      this.url = 'about:blank';
      this.session = makeSession(part);
      this.navigationHistory = { canGoBack: () => false, canGoForward: () => false };
      this.debugger = { isAttached: () => false, attach() {}, detach() {}, sendCommand: async () => {}, on() {} };
    }
    isDestroyed() { return this.destroyed; }
    isFocused() { return false; }
    getURL() { return this.url; }
    setWindowOpenHandler() {}
    setWebRTCIPHandlingPolicy(p) { this.webrtcPolicies.push(p); this.events.push(['webrtc', p]); }
    async loadURL(u) { this.url = u; this.loads.push(u); this.events.push(['load', u]); }
    async executeJavaScript() { return 'ok:mock'; }
    close() { this.destroyed = true; }
  }

  class FakeView {
    constructor(opts) {
      this.webContents = new FakeWC(opts?.webPreferences?.partition || 'default');
      createdViews.push(this);
    }
    setVisible() {}
    setBounds() {}
  }

  Module._load = function (request, parent, isMain) {
    if (request === 'electron') {
      return {
        WebContentsView: FakeView,
        app: { userAgentFallback: '' },
        session: { fromPartition: (p) => makeSession(p) },
        net: { request: () => { throw Error('unexpected net.request'); } },
      };
    }
    return origLoad.apply(this, arguments);
  };
  const wbPath = require.resolve('../src/main/workbench-browser');
  delete require.cache[wbPath];
  t.after(() => {
    Module._load = origLoad;
    delete require.cache[wbPath];
  });

  const { createBrowser } = require('../src/main/workbench-browser');
  const proxies = {
    a: { enabled: true, scheme: 'socks5', host: '127.0.0.1', port: 10808, username: 'puser', password: 'ppw', webrtcGuard: true },
  };
  const statuses = [];
  const browser = createBrowser({
    ui: () => null,
    getShop: (id) => ({ id, name: '店-' + id, platform: 'pdd' }),
    namespace: 'iso-test',
    mock: false,
    onLive() {},
    onStatus: (id, st) => statuses.push([id, st]),
    getProxy: (id) => proxies[id] || null,
  });

  // 4a. warm('a') 在首次 loadURL 前设置代理与 disable_non_proxied_udp
  browser.warm('a');
  browser.warm('b');
  await new Promise((r) => setTimeout(r, 40));
  const wcA = createdViews[0].webContents;
  const wcB = createdViews[1].webContents;
  assert.notEqual(wcA.session.partition, wcB.session.partition);
  assert.equal(wcA.session.proxyCalls[0].proxyRules, 'socks5://127.0.0.1:10808');
  assert.equal(wcA.webrtcPolicies[0], 'disable_non_proxied_udp');
  assert.equal(wcB.session.proxyCalls[0].mode, 'system');
  assert.equal(wcB.webrtcPolicies[0], 'default');
  assert.equal(wcA.events[0][0], 'webrtc', '必须在 loadURL 之前设置 WebRTC 策略与代理');

  // 4b. login 代理鉴权：前 2 次自动应答凭据，第 3 次停止避免死循环
  const authReplies = [];
  for (let i = 0; i < 3; i++) {
    let prevented = false;
    wcA.emit('login', { preventDefault: () => { prevented = true; } }, {}, { isProxy: true }, (u, p) => authReplies.push([prevented, u, p]));
  }
  assert.deepEqual(authReplies, [[true, 'puser', 'ppw'], [true, 'puser', 'ppw']]);

  // 4c. 渲染进程崩溃自动退避恢复：3 次内切 dropped 并自动重载，第 4 次转 error 不无限重启
  const loadCountBeforeCrash = wcA.loads.length;
  wcA.emit('render-process-gone', {}, { reason: 'crashed' });
  assert.equal(statuses.at(-1)[1], 'dropped');
  // 前 3 次均进入自动恢复
  wcA.emit('render-process-gone', {}, { reason: 'oom' });
  wcA.emit('render-process-gone', {}, { reason: 'crashed' });
  wcA.emit('render-process-gone', {}, { reason: 'crashed' });
  assert.equal(statuses.at(-1)[1], 'error');
  assert.equal(wcB.loads.length, 2, 'a 店铺崩溃不得影响 b 店铺');
  assert.equal(wcA.loads.length, loadCountBeforeCrash);

  // 4d. clearShopCache('a') 仅清理 a 的分区，不波及 b
  await browser.clearShopCache('a');
  await new Promise((r) => setTimeout(r, 40));
  assert.equal(wcA.session.storageCleared, 1);
  assert.equal(wcA.session.cacheCleared, 1);
  assert.equal(wcB.session.storageCleared, 0);
  assert.equal(wcB.session.cacheCleared, 0);

  browser.dispose();
});

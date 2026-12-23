'use strict';
// 建店与首登对齐测试：免填店名自动回填、同平台真实店铺 ID 去重、shops.json 备份与损坏自愈、三平台 shopInfo 探针。
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const vm = require('node:vm');
const { JSDOM } = require('jsdom');
const { createWorkbenchShops } = require('../src/main/workbench-shops');

test('1. 可选店名创建 + bindIdentity 自动回填真名与碰撞后缀 + 保留手工命名', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'yike-onboard-1-'));
  const store = createWorkbenchShops(dir);

  assert.throws(() => store.add({ platform: 'pdd', name: '   ' }), /店铺名称/);

  const a1 = store.add({ platform: 'pdd', name: '', defaultLabel: '拼多多 · 待登录' });
  const a2 = store.add({ platform: 'pdd', name: null, defaultLabel: '拼多多 · 待登录' });
  const manual = store.add({ platform: 'pdd', name: '我的备用名' });

  assert.equal(a1.autoName, true);
  assert.equal(a1.name, '拼多多 · 待登录');
  assert.equal(a2.name, '拼多多 · 待登录 2');
  assert.equal(manual.autoName, undefined);

  // 自动命名店铺首次拿到真名，直接重命名为真名并移除 autoName
  const r1 = store.bindIdentity(a1.id, { platformShopId: 'mall-1001', shopName: '示例用品店' });
  assert.equal(r1.ok, true);
  assert.equal(r1.duplicate, false);
  assert.equal(r1.renamed, true);
  assert.equal(r1.shop.name, '示例用品店');
  assert.equal(r1.shop.autoName, undefined);
  assert.equal(r1.shop.platformShopId, 'mall-1001');

  // 不同 ID 但同名店铺冲突时自动拼末尾 ID 后缀避重
  const r2 = store.bindIdentity(a2.id, { platformShopId: 'mall-2002', shopName: '示例用品店' });
  assert.equal(r2.renamed, true);
  assert.equal(r2.shop.name, '示例用品店 (2002)');

  // 手工指定名称或显式 rename 过，不覆盖显示名但记录真实 platformShopId / platformShopName
  const r3 = store.bindIdentity(manual.id, { platformShopId: 'mall-3003', shopName: '官方名称丙' });
  assert.equal(r3.renamed, false);
  assert.equal(r3.changed, true);
  assert.equal(r3.shop.name, '我的备用名');
  assert.equal(r3.shop.platformShopName, '官方名称丙');
});

test('2. bindIdentity 同平台同 platformShopId 去重（忽略已归档与跨平台）', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'yike-onboard-2-'));
  const store = createWorkbenchShops(dir);

  const pdd1 = store.add({ platform: 'pdd', name: '原店' });
  store.bindIdentity(pdd1.id, { platformShopId: '9988', shopName: '原店' });

  const pddDup = store.add({ platform: 'pdd', name: '', defaultLabel: '拼多多 · 待登录' });
  const dupRes = store.bindIdentity(pddDup.id, { platformShopId: '9988', shopName: '原店' });
  assert.equal(dupRes.ok, true);
  assert.equal(dupRes.duplicate, true);
  assert.equal(dupRes.existing.id, pdd1.id);

  // 不同平台即使同 ID 也不判重
  const dy = store.add({ platform: 'douyin', name: '抖店同号' });
  const cross = store.bindIdentity(dy.id, { platformShopId: '9988', shopName: '抖店同号' });
  assert.equal(cross.duplicate, false);

  // 原店归档后再绑定同一 platformShopId 也不算重复
  store.change(pdd1.id, 'archive');
  const afterArchive = store.bindIdentity(pddDup.id, { platformShopId: '9988', shopName: '重开原店' });
  assert.equal(afterArchive.duplicate, false);
  assert.equal(afterArchive.shop.name, '重开原店');
});

test('3. shops.json 正常退出备份、防清空覆盖及损坏/丢失自愈与 .bad 保留', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'yike-onboard-3-'));
  const store = createWorkbenchShops(dir);
  const s = store.add({ platform: 'jd', name: '示例贴膜汽车贴膜店' });

  const b1 = store.backup();
  assert.equal(b1.ok, true);
  assert.equal(b1.count, 1);
  const bakFile = path.join(dir, 'shops.json.bak');
  const mainFile = path.join(dir, 'shops.json');
  const badFile = path.join(dir, 'shops.json.bad');
  assert.equal(fs.existsSync(bakFile), true);

  // 损坏主文件时自动从 bak 恢复，并保留 .bad 现场
  fs.writeFileSync(mainFile, '{corrupt json!!!', 'utf8');
  const listRecovered = store.list();
  assert.equal(listRecovered.length, 1);
  assert.equal(listRecovered[0].id, s.id);
  assert.equal(fs.existsSync(badFile), true);
  assert.equal(fs.readFileSync(badFile, 'utf8'), '{corrupt json!!!');

  // 删除主文件同样能从 bak 恢复
  fs.rmSync(mainFile);
  assert.equal(store.list().length, 1);
  assert.equal(fs.existsSync(mainFile), true);

  // 若主文件被写成空 shops 数组，backup() 拒绝用空集合覆盖已有非空备份
  fs.writeFileSync(mainFile, JSON.stringify({ shops: [] }), 'utf8');
  const refuse = store.backup();
  assert.equal(refuse.ok, false);
  assert.equal(refuse.reason, 'refuse_empty_overwrite');
  assert.equal(JSON.parse(fs.readFileSync(bakFile, 'utf8')).shops.length, 1);
});

test('4. 拼多多 / 抖店 / 京东 adapter shopInfo() 提取店铺 ID 与名称', async () => {
  // 4a. PDD：先读 Vue store，缺少时自动查 /janus/api/userinfo
  const pddSrc = fs.readFileSync(path.join(__dirname, '../src/injected/pdd.js'), 'utf8');
  const domStore = new JSDOM('<!doctype html><html><body><div id="app"></div></body></html>', {
    url: 'https://mms.pinduoduo.com/chat-merchant/index.html',
    runScripts: 'dangerously',
    beforeParse(w) { w.fetch = async () => ({ ok: true, status: 200, json: async () => ({ success: false }) }); },
  });
  try {
    domStore.window.document.querySelector('#app').__vue__ = {
      $store: { state: { mallInfo: { mall_id: '551122', mall_name: '拼多多旗舰店' }, chatList: [] } },
    };
    domStore.window.eval(pddSrc);
    const pddStoreInfo = await domStore.window.__sp.shopInfo();
    assert.equal(pddStoreInfo.ok, true);
    assert.equal(pddStoreInfo.data.shopId, '551122');
    assert.equal(pddStoreInfo.data.shopName, '拼多多旗舰店');
  } finally {
    domStore.window.close();
  }

  const domApi = new JSDOM('<!doctype html><html><body><div id="app"></div></body></html>', {
    url: 'https://mms.pinduoduo.com/chat-merchant/index.html',
    runScripts: 'dangerously',
    beforeParse(w) { w.fetch = async () => ({ ok: true, status: 200, json: async () => ({ success: false }) }); },
  });
  try {
    domApi.window.document.querySelector('#app').__vue__ = {
      $axios: {
        post: async (u) => u === '/janus/api/userinfo'
          ? { status: 200, data: { success: true, errorCode: 1000000, result: { mall: { mall_id: 778899, mall_name: '示例用品店' } } } }
          : { status: 200, data: { success: false } },
      },
    };
    domApi.window.eval(pddSrc);
    const pddApiInfo = await domApi.window.__sp.shopInfo();
    assert.equal(pddApiInfo.ok, true);
    assert.equal(pddApiInfo.data.shopId, '778899');
    assert.equal(pddApiInfo.data.shopName, '示例用品店');
  } finally {
    domApi.window.close();
  }

  // 4b. 抖店：读取飞鸽 store.shopInfo
  const dySrc = fs.readFileSync(path.join(__dirname, '../src/injected/douyin.js'), 'utf8');
  const dyDom = new JSDOM('<!doctype html><body></body>', {
    url: 'https://im.jinritemai.com/pc_seller_v2/main/workspace',
    runScripts: 'outside-only',
  });
  try {
    const w = dyDom.window;
    const req = {
      c: {
        435149: { exports: { im: { chatWithUid() {}, sendText: async () => ({}) } } },
        653005: { exports: { yh: { instance: { shopInfo: { id: 'dy-8801', name: '抖店测试专营' }, conversationsInfo: {}, buyerMap: {} } } } },
        272545: { exports: {} },
      },
    };
    w['@ecom-vmok/pigeon-im-pc:1.0.1.7447'] = Object.assign([], { push(chunk) { chunk[2] && chunk[2](req); } });
    w.eval(dySrc);
    const dyInfo = w.__sp.shopInfo();
    assert.equal(dyInfo.ok, true);
    assert.equal(dyInfo.data.shopId, 'dy-8801');
    assert.equal(dyInfo.data.shopName, '抖店测试专营');
  } finally {
    dyDom.window.close();
  }

  // 4c. 京东：读取 /workbench/checkin.json
  const jdSrc = fs.readFileSync(path.join(__dirname, '../src/injected/jd.js'), 'utf8');
  const jdCtx = {
    location: { href: 'https://dongdong.jd.com/', hostname: 'dongdong.jd.com', pathname: '/', origin: 'https://dongdong.jd.com' },
    document: { querySelectorAll: () => [], querySelector: () => null },
    fetch: async () => ({
      ok: true,
      text: async () => JSON.stringify({ code: 412000, data: { shopId: '1009988', shopName: '示例贴膜汽车贴膜店', pin: 'testpin' } }),
    }),
    setTimeout,
    clearTimeout,
    Promise,
    Object,
    Array,
    String,
    Number,
    Math,
    Date,
    JSON,
    URL,
    Error,
  };
  jdCtx.window = jdCtx;
  vm.runInNewContext(jdSrc, jdCtx);
  const jdInfo = await jdCtx.__sp.shopInfo();
  assert.equal(jdInfo.ok, true);
  assert.equal(jdInfo.data.shopId, '1009988');
  assert.equal(jdInfo.data.shopName, '示例贴膜汽车贴膜店');
});

test('5. channelIdentity.enhance 仅选择平台时正常渲染平台宫格（无店铺名称输入区）', () => {
  const idSrc = fs.readFileSync(path.join(__dirname, '../src/renderer/channel-identity.js'), 'utf8');
  const dom = new JSDOM('<!doctype html><html><body><dialog id="editor"><form id="editor-form"><div id="editor-fields"><label class="field"><span>平台</span><select name="platform"><option value="pdd">拼多多</option><option value="jd">京东</option></select></label></div></form></dialog></body></html>', { runScripts: 'dangerously' });
  try {
    const w = dom.window;
    w.matchMedia = () => ({ matches: false, addEventListener() {} });
    w.getComputedStyle = () => ({ gridTemplateColumns: '100px 100px' });
    w.eval(idSrc);
    const select = w.document.querySelector('select[name=platform]');
    w.channelIdentity.enhance(select, [{ id: 'pdd', name: '拼多多', canOpen: true }, { id: 'jd', name: '京东', canOpen: true }], { demo: false });
    assert.ok(w.document.querySelector('.identity-picker [role="listbox"]'));
    assert.equal(w.document.querySelectorAll('.identity-option').length, 2);
    assert.equal(w.document.querySelector('.identity-config'), null);
    assert.equal(w.document.querySelector('input[name=name]'), null);
  } finally {
    dom.window.close();
  }
});

test('6. 新店 needsOnboarding 标记与 onboarding-done 清除持久化', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'yike-onboard-6-'));
  const store = createWorkbenchShops(dir);
  const s = store.add({ platform: 'pdd', name: '', defaultLabel: '拼多多 · 待登录', needsOnboarding: true });
  assert.equal(s.needsOnboarding, true);
  assert.equal(store.get(s.id).needsOnboarding, true);

  const legacy = store.add({ platform: 'jd', name: '老店' });
  assert.equal(legacy.needsOnboarding, undefined);

  const done = store.change(s.id, 'onboarding-done');
  assert.equal(done.needsOnboarding, undefined);
  assert.ok(done.onboardedAt > 0);
  const reloaded = createWorkbenchShops(dir).get(s.id);
  assert.equal(reloaded.needsOnboarding, undefined);
  assert.ok(reloaded.onboardedAt > 0);
});

test('7. 京东 openGoodsTab Vue 路由兜底 + syncProducts 主动拉取 + product-sync JD 路径', async () => {
  const jdSrc = fs.readFileSync(path.join(__dirname, '../src/injected/jd.js'), 'utf8');
  let pushed = '';
  const dom = new JSDOM('<!doctype html><body><div id="app"></div><div class="goods" style="display:none"></div></body>', {
    url: 'https://dongdong.jd.com/',
    runScripts: 'dangerously',
  });
  try {
    const w = dom.window;
    w.document.querySelector('#app').__vue__ = {
      $router: {
        push(route) {
          pushed = route;
          const card = w.document.createElement('div');
          card.setAttribute('data-pid', '10086001');
          const nm = w.document.createElement('a');
          nm.className = 'name';
          nm.textContent = '全车隐形车衣 8.5mil';
          const pr = w.document.createElement('span');
          pr.className = 'price';
          pr.textContent = '1980';
          card.append(nm, pr);
          w.document.querySelector('div.goods').append(card);
        },
      },
    };
    w.eval(jdSrc);
    // test-jd-adapter 有 div.goods 先移除它来触发路由兜底
    w.document.querySelector('div.goods').remove();
    const doc = w.document;
    const box = doc.createElement('div');
    box.className = 'goods';
    let routedBox = null;
    doc.querySelector('#app').__vue__ = {
      $router: {
        push(route) {
          pushed = route;
          routedBox = box;
          const row = doc.createElement('div');
          row.setAttribute('data-pid', '10086001');
          row.innerHTML = '<a class="name">全车隐形车衣 8.5mil</a><span class="price">¥1980</span>';
          routedBox.appendChild(row);
          doc.body.appendChild(routedBox);
        },
      },
    };
    const r = await w.__sp.syncProducts({ limit: 10, waitMs: 900 });
    assert.equal(pushed, '/newGoods');
    assert.equal(r.ok, true);
    assert.equal(r.data.length, 1);
    assert.equal(r.data[0].id, '10086001');
    assert.equal(r.data[0].name, '全车隐形车衣 8.5mil');
    assert.equal(r.diag.reason, 'no-next-page');
    assert.equal(r.diag.openedGoodsTab, true);
    assert.equal(r.diag.goodsRouted, true);
    assert.equal(r.diag.pages, 1);
    assert.equal(r.diag.returned, 1);
    assert.equal(r.diag.cacheHit, false);
  } finally {
    dom.window.close();
  }

  // product-sync.js 针对 JD 应调用 syncProducts，抖店保持 products("")
  const { createWorkspace } = require('../src/main/workspace');
  const { createProductSync } = require('../src/main/product-sync');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'yike-ps-jd-'));
  const exprs = [];
  const ps = createProductSync({
    workspace: createWorkspace(dir),
    feige: async (_id, expr) => { exprs.push(expr); return { ok: true, data: [{ id: '10086001', name: '隐形车衣', price: '1980', stock: 5, onSale: true }] }; },
  });
  const res = await ps.sync({ id: 'jd-shop-1', platform: 'jd' }, { limit: 15 });
  assert.equal(res.added, 1);
  assert.match(exprs[0], /window\.__sp\.syncProducts\?/);
});

test('8. 拼多多 mallCatalog 兜底与 pdd-catalog 进度回调（无买家会话也能拉取）', async () => {
  const pddSrc = fs.readFileSync(path.join(__dirname, '../src/injected/pdd.js'), 'utf8');
  const dom = new JSDOM('<!doctype html><html><body><div id="app"></div></body></html>', {
    url: 'https://mms.pinduoduo.com/chat-merchant/index.html',
    runScripts: 'dangerously',
    beforeParse(w) {
      w.fetch = async (url, init) => {
        if (String(url).includes('/vodka/v2/mms/query/display/mall/goodsList')) {
          const body = JSON.parse(init.body);
          assert.equal(body.page, 1);
          return {
            ok: true,
            status: 200,
            json: async () => ({
              success: true,
              result: {
                goods_list: [
                  { goods_id: 900112233, goods_name: '汽车真皮清洁剂', min_group_price: 2990, max_group_price: 3990 },
                ],
              },
            }),
          };
        }
        return { ok: true, status: 200, json: async () => ({ success: false }) };
      };
    },
  });
  try {
    dom.window.eval(pddSrc);
    const mc = await dom.window.__sp.mallCatalog(1);
    assert.equal(mc.ok, true);
    assert.equal(mc.data.length, 1);
    assert.equal(mc.data[0].goodsId, '900112233');
    assert.equal(mc.data[0].price, '29.9-39.9');
  } finally {
    dom.window.close();
  }

  const { createPddCatalog } = require('../src/main/pdd-catalog');
  const added = [], progress = [];
  const ws = {
    view: () => ({ knowledge: added }),
    add: (_id, _kind, row) => { added.push({ id: 'k' + added.length, ...row, tags: [] }); },
    edit: () => {},
  };
  const cat = createPddCatalog({
    workspace: ws,
    wait: async () => {},
    page: async (_id, expr) => {
      if (expr === 'window.__sp.collect()') return { ok: true, conversations: [] };
      if (expr.includes('mallCatalog')) return { ok: true, data: [{ goodsId: '900112233', name: '汽车真皮清洁剂' }] };
      if (expr.startsWith('window.__sp.goodsDetail(')) {
        return { ok: true, data: { goodsId: '900112233', version: 'v1', name: '汽车真皮清洁剂', cats: [], skus: [], detailImages: [] } };
      }
      throw new Error('unexpected ' + expr);
    },
  });
  const out = await cat.sync({ id: 'shop-pdd-new', platform: 'pdd' }, { onProgress: p => progress.push(p) });
  assert.deepEqual(out, { ok: true, total: 1, added: 1, updated: 0, unchanged: 0, failed: 0, summarized: 0 });
  assert.deepEqual(progress, [{ done: 1, total: 1, added: 1, updated: 0, unchanged: 0, failed: 0 }]);
});

test('9. shopOnboarding 过渡页 -> 失败重试 -> 跳过进入配置页 -> 保存配置并取消遮挡', async () => {
  const obSrc = fs.readFileSync(path.join(__dirname, '../src/renderer/shop-onboarding.js'), 'utf8');
  const dom = new JSDOM('<!doctype html><html><body><div id="channel-host"></div><section id="shop-onboarding" hidden></section></body></html>', { runScripts: 'dangerously' });
  try {
    const w = dom.window;
    w.channelIdentity = { badge: p => { const s = w.document.createElement('span'); s.textContent = p; return s; } };
    w.eval(obSrc);

    const calls = { sync: 0, rename: [], settings: [], done: [], vis: [], notices: [] };
    w.shopOnboarding.init({
      platformName: p => ({ pdd: '拼多多', jd: '京东' }[p] || p),
      notice: m => calls.notices.push(m),
      onVisibilityChange: v => calls.vis.push(v),
      onDone: async id => { calls.done.push('refreshed:' + id); },
      api: {
        syncProductStatus: async () => ({ state: 'running', total: 0, done: 0 }),
        syncProducts: async () => {
          calls.sync++;
          w.shopOnboarding.onSyncEvent({ shopId: 's1', state: 'done', total: 5, done: 5, added: 5, updated: 0 });
          return { ok: true };
        },
        channelRules: async () => ({ autoReply: false, avoidHuman: true, handoffRules: true, handoffWords: '人工,投诉', welcomeEnabled: false, welcome: '', automaticDraft: true, ticketCategory: 'other' }),
        manageShop: async arg => calls.rename.push(arg),
        settings: async arg => calls.settings.push(arg),
        finishShopOnboarding: async ({ shopId }) => { calls.done.push('finished:' + shopId); return { id: shopId }; },
      },
    });

    w.shopOnboarding.open({ shopId: 's1', name: '拼多多 · 待登录', platform: 'pdd' });
    await Promise.resolve();
    const box = w.document.getElementById('shop-onboarding');
    assert.equal(box.hidden, false);
    assert.equal(calls.vis.at(-1), true);
    assert.match(box.textContent, /正在同步「拼多多 · 待登录」的商品信息/);

    // 自动识别店名推送更新标题
    w.shopOnboarding.updateShop({ shopId: 's1', name: '示例用品店' });
    assert.match(box.textContent, /示例用品店/);

    // 失败态出现「重试同步」，点击后恢复完成态
    w.shopOnboarding.onSyncEvent({ shopId: 's1', state: 'error', error: '网络超时' });
    assert.match(box.textContent, /网络超时/);
    const retryBtn = Array.from(box.querySelectorAll('button')).find(b => b.textContent === '重试同步');
    assert.ok(retryBtn);
    retryBtn.click();
    await Promise.resolve();
    assert.equal(calls.sync, 1);
    assert.match(box.textContent, /共读取 5 件在售商品：新增 5 条/);

    // 下一步进入配置页（同时测试后台事件在配置页更新横幅）
    Array.from(box.querySelectorAll('button')).find(b => b.textContent === '下一步：店铺配置').click();
    await new Promise(r => setTimeout(r, 10));
    assert.match(box.textContent, /AI 自动接待/);
    const nameInput = box.querySelector('#so-shop-name');
    nameInput.value = '示例官方旗舰店';
    nameInput.dispatchEvent(new w.Event('input'));
    const autoSwitch = box.querySelector('#so-auto-reply');
    autoSwitch.checked = true;
    autoSwitch.dispatchEvent(new w.Event('change'));

    // 切到另一家店自动隐藏，切回恢复配置页状态
    w.shopOnboarding.syncActiveShop('s2');
    assert.equal(box.hidden, true);
    assert.equal(calls.vis.at(-1), false);
    w.shopOnboarding.syncActiveShop('s1');
    assert.equal(box.hidden, false);
    assert.equal(box.querySelector('#so-shop-name').value, '示例官方旗舰店');

    // 提交保存配置并结束引导
    box.querySelector('form.so-form').dispatchEvent(new w.Event('submit', { bubbles: true, cancelable: true }));
    await new Promise(r => setTimeout(r, 20));
    assert.equal(calls.rename.length, 1);
    assert.equal(calls.rename[0].id, 's1');
    assert.equal(calls.rename[0].op, 'rename');
    assert.equal(calls.rename[0].value, '示例官方旗舰店');
    assert.equal(calls.settings[0].autoReply, true);
    assert.ok(calls.done.includes('finished:s1'));
    assert.ok(calls.done.includes('refreshed:s1'));
    assert.equal(box.hidden, true);
    assert.equal(calls.vis.at(-1), false);
  } finally {
    dom.window.close();
  }
});

test('10. app.js 包含知识页手动同步商品按钮、shop-onboarding 与 product-sync 通知接线', () => {
  const appSrc = fs.readFileSync(path.join(__dirname, '../src/renderer/app.js'), 'utf8');
  const preloadSrc = fs.readFileSync(path.join(__dirname, '../src/preload/preload.js'), 'utf8');
  const mainSrc = fs.readFileSync(path.join(__dirname, '../src/main/workbench-main.js'), 'utf8');
  assert.match(appSrc, /id='knowledge-sync-products'/);
  assert.match(appSrc, /y\.syncProducts\(\{shopId:id\}\)/);
  assert.match(appSrc, /x\?\.type==='shop-onboarding'/);
  assert.match(appSrc, /x\?\.type==='product-sync'/);
  assert.match(appSrc, /window\.shopOnboarding\?\.isOpen\(shop\?\.id\)/);
  assert.match(appSrc, /window\.productPullLogUI\?\.open\(id\)/);
  assert.match(appSrc, /const pullLogBtn=syncSupported&&S\.info\?\.localDebug===true\?/);
  assert.match(preloadSrc, /productPullLog:invoke\('shop:product-pull-log'\)/);
  assert.match(preloadSrc, /clearProductPullLog:invoke\('shop:clear-product-pull-log'\)/);
  assert.match(mainSrc, /createProductPullLog/);
  assert.match(mainSrc, /function createPullLog/);
  assert.match(mainSrc, /'product_sync\.start'/);
  assert.match(mainSrc, /'product_sync\.done'/);
  assert.match(mainSrc, /'product_sync\.error'/);
  assert.match(mainSrc, /'shop:product-pull-log'/);
  assert.match(mainSrc, /'shop:clear-product-pull-log'/);
  assert.match(mainSrc, /localDebug:LOCAL_DEBUG/);
  assert.match(mainSrc, /if\(!LOCAL_DEBUG\)throw Error\('同步日志仅限本地调试查看。'\)/);
  assert.match(mainSrc, /if\(auth\.current===c\)done\.add\(shopId\)/);
  assert.match(mainSrc, /\|\|done\.has\(shopId\)\)return;/);
  const logUiSrc = fs.readFileSync(path.join(__dirname, '../src/renderer/product-pull-log.js'), 'utf8');
  assert.match(logUiSrc, /window\.productPullLogUI/);
  assert.match(logUiSrc, /function groupEntries/);
});

test('11. 已移除店铺彻底删除(purge/purgeArchived)、清理备份(cleanBackup)与工作区/代理孤儿数据清理', () => {
  const { createWorkspace } = require('../src/main/workspace');
  const { createShopProxyStore } = require('../src/main/shop-proxy');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'yike-purge-'));
  const store = createWorkbenchShops(dir);
  const ws = createWorkspace(dir);
  const px = createShopProxyStore({
    dir,
    safeStorage: { isEncryptionAvailable: () => true, encryptString: s => Buffer.from('enc:' + s), decryptString: b => b.toString().slice(4) },
  });

  const keep = store.add({ platform: 'jd', name: '保留旗舰店' });
  const a1 = store.add({ platform: 'pdd', name: '已移除甲' });
  const a2 = store.add({ platform: 'pdd', name: '已移除乙' });
  ws.add(keep.id, 'knowledge', { title: '保留知识', body: 'ok' });
  ws.add(a1.id, 'knowledge', { title: '甲知识', body: 'gone' });
  ws.event(a1.id, 'sent');
  ws.add(a2.id, 'knowledge', { title: '乙知识', body: 'gone' });
  px.set(a1.id, { enabled: true, scheme: 'http', host: '127.0.0.1', port: 7890, username: 'u', password: 'secret' });
  px.set(keep.id, { enabled: true, scheme: 'http', host: '127.0.0.1', port: 7891 });

  // 启用中的店铺禁止直接彻底移除
  assert.throws(() => store.purge(keep.id), /先移除店铺/);

  // 备份后先归档 a1，再彻底移除 a1
  store.backup();
  store.change(a1.id, 'archive');
  store.backup();
  const purged = store.purge(a1.id);
  assert.equal(purged.ok, true);
  assert.equal(purged.id, a1.id);
  assert.equal(store.archived().some(x => x.id === a1.id), false);

  // .bak 同步更新，不含已被彻底移除的 a1；同名约束也已释放
  const bakShops = JSON.parse(fs.readFileSync(path.join(dir, 'shops.json.bak'), 'utf8')).shops;
  assert.equal(bakShops.some(x => x.id === a1.id), false);
  const reused = store.add({ platform: 'pdd', name: '已移除甲' });
  assert.equal(reused.name, '已移除甲');
  store.change(reused.id, 'archive');
  store.change(a2.id, 'archive');

  // 批量彻底移除已归档店铺，保留启用中的 keep
  const batch = store.purgeArchived();
  assert.equal(batch.ok, true);
  assert.equal(batch.count, 2);
  assert.equal(store.archived().length, 0);
  assert.deepEqual(store.list().map(s => s.id), [keep.id]);

  // 清理单个工作区店铺 & 清理孤儿数据与 .bak / .bad 文件
  fs.writeFileSync(path.join(dir, 'shops.json.bad'), '{bad}', 'utf8');
  const infoBefore = store.backupInfo();
  assert.equal(infoBefore.hasBak, true);
  assert.equal(infoBefore.hasBad, true);
  assert.equal(infoBefore.bakCount, 1);

  assert.equal(ws.purgeShop(a1.id).removed, true);
  assert.equal(ws.view(a1.id).knowledge.length, 0);
  const orphanWs = ws.pruneOrphans([keep.id]);
  assert.equal(orphanWs.removedShops, 1);
  assert.equal(ws.view(keep.id).knowledge.length, 1);

  const orphanPx = px.pruneOrphans([keep.id]);
  assert.equal(orphanPx.removed, 1);
  assert.equal(px.getPublic(a1.id).enabled, false);
  assert.equal(px.getPublic(keep.id).enabled, true);

  const cleaned = store.cleanBackup();
  assert.deepEqual(cleaned, { ok: true, removedBak: true, removedBad: true });
  assert.equal(fs.existsSync(path.join(dir, 'shops.json.bak')), false);
  assert.equal(fs.existsSync(path.join(dir, 'shops.json.bad')), false);
  assert.deepEqual(store.backupInfo(), { hasBak: false, hasBad: false, bakCount: 0, bakUpdatedAt: null });
});

test('12. settings-center 店铺管理包含彻底移除、全部彻底移除与清理备份入口', () => {
  const scSrc = fs.readFileSync(path.join(__dirname, '../src/renderer/settings-center.js'), 'utf8');
  assert.match(scSrc, /y\(\)\.purgeShop\(\{id:s\.id,confirm:true\}\)/);
  assert.match(scSrc, /y\(\)\.purgeArchivedShops\(\{confirm:true\}\)/);
  assert.match(scSrc, /y\(\)\.cleanShopBackups\?\.\(\{confirm:true\}\)/);
  assert.match(scSrc, /'彻底移除'/);
  assert.match(scSrc, /'全部彻底移除'/);
  assert.match(scSrc, /'清理备份'/);
});

test('13. 京东 openAssistant + 同源 iframe halleyProductPage 钩子 + ingestHalley 注入解析', async () => {
  const jdSrc = fs.readFileSync(path.join(__dirname, '../src/injected/jd.js'), 'utf8');
  const dom = new JSDOM('<!doctype html><body><span class="plugin-name-add">添加</span><div class="allplug-list-name line-clamp-2">客服助手</div><div class="c_model-head-close"><svg></svg></div><iframe id="plug-frame"></iframe></body>', {
    url: 'https://dongdong.jd.com/',
    runScripts: 'dangerously',
  });
  try {
    const w = dom.window;
    let addedPlug = false, closedDlg = false;
    w.document.querySelector('.allplug-list-name').addEventListener('click', () => {
      addedPlug = true;
      const box = w.document.createElement('div');
      box.setAttribute('title', '客服助手');
      w.document.body.appendChild(box);
    });
    w.document.querySelector('.c_model-head-close svg').addEventListener('click', () => { closedDlg = true; });
    const frameWin = w.document.getElementById('plug-frame').contentWindow;
    frameWin.fetch = async () => ({
      ok: true,
      clone() {
        return {
          json: async () => ({
            data: {
              list: [
                { pid: '88001122', name: '隐形车衣 TPU 8.5mil', price: '1880', brandName: '示例', color: '高透亮', size: '全车', propGroups: [{ attrs: [{ attrName: '厚度', attrVal: '8.5mil' }] }] },
              ],
            },
          }),
        };
      },
    });

    w.eval(jdSrc);
    const openRes = await w.__sp.openAssistant();
    assert.equal(openRes.ok, true);
    assert.equal(addedPlug, true);
    assert.equal(closedDlg, true);

    // 同源 iframe 内发出的 halleyProductPage 被主页面挂钩自动捕获
    await frameWin.fetch('https://sff.jd.com/api?appid=customerAssistant&functionId=halleyProductPage');
    await new Promise(r => setTimeout(r, 10));
    const list1 = w.__sp.products('');
    assert.equal(list1.ok, true);
    assert.equal(list1.data.length, 1);
    assert.equal(list1.data[0].brandName, '示例');
    assert.equal(list1.data[0].color, '高透亮');
    assert.deepEqual(Array.from(list1.data[0].props), ['厚度：8.5mil']);

    // 主进程 CDP 通过 ingestHalley 注入的第二条商品也能立刻进入 productMap
    w.__sp.ingestHalley('https://sff.jd.com/api?functionId=halleyProductPage', {
      data: { data: [{ pid: '88001133', name: '天窗隔热冰甲', price: '399', brandName: '途径' }] },
    });
    const list2 = w.__sp.products('');
    assert.equal(list2.data.length, 2);
    assert.equal(list2.data[1].id, '88001133');
  } finally {
    dom.window.close();
  }
});

test('14. product-sync 写入品牌/规格/参数、支持内容变化增量更新与 extraProducts 合并', async () => {
  const { createWorkspace } = require('../src/main/workspace');
  const { createProductSync } = require('../src/main/product-sync');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'yike-ps-rich-'));
  const ws = createWorkspace(dir);
  let remoteList = [
    { id: '1009901', name: '隐形车衣 8.5mil', price: '1880', brandName: '示例', color: '高透亮', size: '全车标准版', stock: 12, onSale: true, props: ['材质：进口脂肪族TPU', '质保：10年'], url: 'https://item.jd.com/1009901.html' },
  ];
  const ps = createProductSync({
    workspace: ws,
    feige: async () => ({ ok: true, data: remoteList }),
  });
  const r1 = await ps.sync({ id: 'jd-rich-1', platform: 'jd' }, {
    extraProducts: [{ id: '1009902', name: '天窗隔热膜', price: '399', brandName: '途径', stock: 8, onSale: true, props: ['隔热率：99%'], url: 'https://item.jd.com/1009902.html' }],
  });
  assert.equal(r1.added, 2);
  assert.equal(r1.updated, 0);
  const k1 = ws.view('jd-rich-1').knowledge;
  const item1 = k1.find(x => x.requestId.endsWith('1009901'));
  const item2 = k1.find(x => x.requestId.endsWith('1009902'));
  assert.ok(item1 && item2);
  assert.match(item1.body, /品牌：示例/);
  assert.match(item1.body, /规格：颜色 高透亮 \/ 尺码 全车标准版/);
  assert.match(item1.body, /材质：进口脂肪族TPU/);
  assert.deepEqual(item1.tags, ['商品', '自动同步', '示例']);
  assert.match(item2.body, /隔热率：99%/);

  // 未变化再次同步应全部 skipped
  const rSame = await ps.sync({ id: 'jd-rich-1', platform: 'jd' });
  assert.equal(rSame.added, 0);
  assert.equal(rSame.updated, 0);
  assert.equal(rSame.skipped, 1);

  // 价格变化后应触发增量更新 updated: 1
  remoteList = [{ ...remoteList[0], price: '1680' }];
  const rUpd = await ps.sync({ id: 'jd-rich-1', platform: 'jd' });
  assert.equal(rUpd.added, 0);
  assert.equal(rUpd.updated, 1);
  assert.match(ws.view('jd-rich-1').knowledge.find(x => x.requestId.endsWith('1009901')).body, /价格：1680/);
});

test('15. workbench-browser startJdHalleyCapture 通过 debugger 跨 iframe 捕获并注入页面 + 正确 detach', async () => {
  const EventEmitter = require('node:events');
  const Module = require('node:module');
  const origLoad = Module._load;
  let fakeWc = null;
  let detachCount = 0;

  class FakeDebugger extends EventEmitter {
    constructor() { super(); this.attached = false; this.cmds = []; }
    isAttached() { return this.attached; }
    attach() { this.attached = true; }
    detach() { this.attached = false; detachCount++; }
    async sendCommand(method, params, sessionId) {
      this.cmds.push({ method, params, sessionId });
      if (method === 'Network.getResponseBody' && params.requestId === 'req-jd-1') {
        return {
          base64Encoded: false,
          body: JSON.stringify({
            data: {
              list: [{ pid: '776655', name: '前挡太阳膜 80%透光', price3: '680', brandName: '示例', color: '浅蓝', size: '前挡' }],
            },
          }),
        };
      }
      return {};
    }
  }
  class FakeWC extends EventEmitter {
    constructor() {
      super();
      this.debugger = new FakeDebugger();
      this.execCalls = [];
      this.session = {
        cookies: { on() {}, removeListener() {}, async get() { return []; }, async flushStore() {} },
        webRequest: { onBeforeRequest() {} },
        setPermissionRequestHandler() {},
        setPermissionCheckHandler() {},
        on() {},
        async setProxy() {},
      };
      this.navigationHistory = { canGoBack: () => false, canGoForward: () => false };
    }
    isDestroyed() { return false; }
    isFocused() { return false; }
    getURL() { return 'https://dongdong.jd.com/'; }
    setWindowOpenHandler() {}
    setWebRTCIPHandlingPolicy() {}
    async loadURL() {}
    async executeJavaScript(expr) { this.execCalls.push(expr); return 'ok:jd-2'; }
    close() {}
  }
  class FakeView {
    constructor() { this.webContents = new FakeWC(); fakeWc = this.webContents; }
    setVisible() {}
    setBounds() {}
  }

  Module._load = function (request) {
    if (request === 'electron') {
      return {
        WebContentsView: FakeView,
        app: { userAgentFallback: '' },
        session: {},
        net: {},
      };
    }
    return origLoad.apply(this, arguments);
  };
  const wbPath = require.resolve('../src/main/workbench-browser');
  delete require.cache[wbPath];
  try {
    const { createBrowser } = require('../src/main/workbench-browser');
    const b = createBrowser({
      ui: () => null,
      getShop: () => ({ id: 'jd-cdp-1', platform: 'jd', name: '京东测试店' }),
      namespace: 'ns1',
      mock: false,
    });
    b.warm('jd-cdp-1');
    const cap = await b.startJdHalleyCapture('jd-cdp-1');
    assert.equal(fakeWc.debugger.isAttached(), true);

    // 模拟 OOPIF 子 iframe 附着及 halleyProductPage 响应完成
    fakeWc.debugger.emit('message', {}, 'Target.attachedToTarget', { sessionId: 'sub-1', targetInfo: { type: 'iframe', url: 'https://sff.jd.com/plug' } });
    fakeWc.debugger.emit('message', {}, 'Network.responseReceived', { requestId: 'req-jd-1', response: { status: 200, url: 'https://sff.jd.com/api?appid=customerAssistant&functionId=halleyProductPage' } }, 'sub-1');
    fakeWc.debugger.emit('message', {}, 'Network.loadingFinished', { requestId: 'req-jd-1' }, 'sub-1');

    const captured = await cap.stop();
    assert.equal(captured.length, 1);
    assert.equal(captured[0].id, '776655');
    assert.equal(captured[0].brandName, '示例');
    assert.equal(fakeWc.debugger.isAttached(), false);
    assert.equal(detachCount, 1);
    assert.ok(fakeWc.execCalls.some(expr => expr.includes('ingestHalley')));

    // 若调试器原本已附加（如 DevTools 已打开），stop() 不得误 detach
    fakeWc.debugger.attach();
    const cap2 = await b.startJdHalleyCapture('jd-cdp-1');
    await cap2.stop();
    assert.equal(fakeWc.debugger.isAttached(), true);
    assert.equal(detachCount, 1);
    b.dispose();
  } finally {
    Module._load = origLoad;
    delete require.cache[wbPath];
  }
});

test('16. workbench-browser 停服检测 (jingmai.jd.com) + command(jd-admin) 切到京麦后台', async () => {
  const EventEmitter = require('node:events');
  const Module = require('node:module');
  const origLoad = Module._load;
  const states = [], loads = [];
  let lastWc = null;

  class FakeWC extends EventEmitter {
    constructor() {
      super();
      this.url = 'about:blank';
      this.navigationHistory = { canGoBack: () => false, canGoForward: () => false };
      this.debugger = { isAttached: () => false, attach() {}, detach() {}, sendCommand: async () => {}, on() {} };
      this.session = {
        cookies: { on() {}, removeListener() {}, async get() { return []; }, async flushStore() {} },
        webRequest: { onBeforeRequest() {} },
        setPermissionRequestHandler() {},
        setPermissionCheckHandler() {},
        on() {},
        async setProxy() {},
      };
      lastWc = this;
    }
    isDestroyed() { return false; }
    isFocused() { return false; }
    getURL() { return this.url; }
    setWindowOpenHandler() {}
    setWebRTCIPHandlingPolicy() {}
    async loadURL(u) { this.url = u; loads.push(u); }
    async executeJavaScript() { return 'ok:jd-2'; }
    close() {}
  }
  class FakeView {
    constructor() { this.webContents = new FakeWC(); }
    setVisible() {}
    setBounds() {}
  }

  Module._load = function (request) {
    if (request === 'electron') {
      return {
        WebContentsView: FakeView,
        app: { userAgentFallback: '' },
        session: {},
        net: {},
      };
    }
    return origLoad.apply(this, arguments);
  };
  const wbPath = require.resolve('../src/main/workbench-browser');
  delete require.cache[wbPath];
  try {
    const { createBrowser, jdWebDongdongOffline, jdAdminPage } = require('../src/main/workbench-browser');
    assert.equal(jdWebDongdongOffline('jd', 'https://jingmai.jd.com/download'), true);
    assert.equal(jdWebDongdongOffline('jd', 'https://dongdong.jd.com/offline.html'), true);
    assert.equal(jdWebDongdongOffline('pdd', 'https://jingmai.jd.com/'), false);
    assert.equal(jdAdminPage('jd', 'https://shop.jd.com/jdm/home'), true);
    assert.equal(jdAdminPage('jd', 'https://passport.jd.com/login'), false);

    const win = {
      isDestroyed: () => false,
      isFocused: () => false,
      getContentSize: () => [1200, 800],
      contentView: { addChildView() {}, removeChildView() {} },
      webContents: { send: (ch, v) => { if (ch === 'channel:state') states.push(v); }, isDestroyed: () => false },
    };
    const br = createBrowser({ ui: () => win, getShop: () => ({ id: 'jd-off-1', platform: 'jd', name: '示例贴膜汽车贴膜店' }), namespace: 'ns1', mock: false });
    br.project({ shopId: 'jd-off-1', preview: false, x: 0, y: 0, width: 900, height: 600 });
    await new Promise(r => setTimeout(r, 20));

    // 1) 网页咚咚跳向 jingmai.jd.com 时拦下并标 errorCode = 'jd_web_offline'
    let prevented = false;
    lastWc.emit('will-redirect', { preventDefault: () => { prevented = true; } }, 'https://jingmai.jd.com/', false, true);
    assert.equal(prevented, true);
    assert.equal(states.at(-1).errorCode, 'jd_web_offline');
    assert.match(states.at(-1).message, /网页版咚咚已停服/);

    // 2) 停服页面切到「京麦后台」页签（tab:'admin'），即使 main 刚被 hide，也能创建 admin 视图加载 shop.jd.com/jdm/home 并保活
    br.hide();
    const loadsBeforeAdmin = loads.length;
    const adminProj = br.project({ shopId: 'jd-off-1', preview: false, tab: 'admin', x: 0, y: 0, width: 900, height: 600, projection: 2 });
    assert.equal(adminProj.tab, 'admin');
    assert.equal(adminProj.jdAdminMode, true);
    assert.equal(adminProj.state, 'loading');
    await new Promise(r => setTimeout(r, 20));
    assert.equal(loads.length, loadsBeforeAdmin + 2);
    assert.equal(loads.at(-1), 'https://shop.jd.com/jdm/home');

    // shop.jd.com did-finish-load，应进入 sessionLive = true 且 main 的 live 仍为 false（未注入客服脚本）
    lastWc.url = 'https://shop.jd.com/jdm/home';
    lastWc.emit('did-finish-load');
    await new Promise(r => setTimeout(r, 20));
    assert.equal(br.live('jd-off-1'), false);
    assert.equal(br.sessionLive('jd-off-1'), true);
    assert.ok(br.sessionLiveShops().includes('jd-off-1'));
    assert.equal(states.at(-1).tab, 'admin');
    assert.equal(states.at(-1).jdAdminMode, true);
    assert.equal(states.at(-1).errorCode, '');
    br.dispose();
  } finally {
    Module._load = origLoad;
    delete require.cache[wbPath];
  }
});

test('17. ai.js 防 0 商品跨品类幻觉提示与 buildShopContext + 渲染端双页签接线', async () => {
  const { agentReply, buildShopContext } = require('../src/main/ai');
  const emptyCtx = buildShopContext({ name: '示例贴膜汽车贴膜店' }, '京东／京麦', []);
  assert.match(emptyCtx, /示例贴膜汽车贴膜店/);
  assert.match(emptyCtx, /禁止|切勿跨品类/);

  const filledCtx = buildShopContext({ name: '示例贴膜汽车贴膜店' }, '京东／京麦', ['· 1001 全车车衣']);
  assert.match(filledCtx, /在售商品目录/);
  assert.match(filledCtx, /1001 全车车衣/);

  let seen = null;
  await agentReply({
    messages: [{ role: 'buyer', text: '哪个膜比较好？' }],
    shopContext: emptyCtx,
    cloud: { chat: async req => { seen = req; return { message: { role: 'assistant', content: '请问您要为哪款车型贴全车车衣还是玻璃隔热膜呢？' } }; } },
  });
  assert.match(seen.messages[0].content, /汽车贴膜店不可反问手机钢化膜/);
  assert.match(seen.messages[1].content, /切勿跨品类猜测/);

  const cbSrc = fs.readFileSync(path.join(__dirname, '../src/renderer/channel-browser.js'), 'utf8');
  assert.match(cbSrc, /jd_web_offline/);
  assert.match(cbSrc, /channel-jd-admin/);
  assert.match(cbSrc, /DUAL_TABS/);
  assert.match(cbSrc, /cb-tabs/);
});

test('18. workbench-browser 忽略 ERR_ABORTED(-3)、防并发旧 load 覆盖、并验证双页签无感切换与保活白名单', async () => {
  const EventEmitter = require('node:events');
  const Module = require('node:module');
  const origLoad = Module._load;
  const states = [], loads = [], views = [];
  let loadHook = null;

  class FakeWC extends EventEmitter {
    constructor() {
      super();
      this.url = 'about:blank';
      this.navigationHistory = { canGoBack: () => false, canGoForward: () => false };
      this.debugger = { isAttached: () => false, attach() {}, detach() {}, sendCommand: async () => {}, on() {} };
      this.session = {
        cookies: { on() {}, removeListener() {}, async get() { return []; }, async flushStore() {} },
        webRequest: { onBeforeRequest() {} },
        setPermissionRequestHandler() {},
        setPermissionCheckHandler() {},
        on() {},
        async setProxy() {},
      };
    }
    isDestroyed() { return false; }
    isFocused() { return false; }
    getURL() { return this.url; }
    setWindowOpenHandler() {}
    setWebRTCIPHandlingPolicy() {}
    async loadURL(u) {
      this.url = u;
      loads.push(u);
      if (loadHook) await loadHook(u);
    }
    async executeJavaScript() { return 'ok:jd-2'; }
    close() {}
  }
  class FakeView {
    constructor(opts) { this.opts = opts; this.webContents = new FakeWC(); views.push(this); }
    setVisible() {}
    setBounds() {}
  }

  Module._load = function (request) {
    if (request === 'electron') {
      return {
        WebContentsView: FakeView,
        app: { userAgentFallback: '' },
        session: {},
        net: {},
      };
    }
    return origLoad.apply(this, arguments);
  };
  const wbPath = require.resolve('../src/main/workbench-browser');
  delete require.cache[wbPath];
  let br = null;
  try {
    const { createBrowser, jdAdminPage, isAbortLoadError } = require('../src/main/workbench-browser');
    assert.equal(isAbortLoadError({ errno: -3, code: 'ERR_ABORTED' }), true);
    assert.equal(isAbortLoadError(new Error('ERR_ABORTED (-3) loading')), true);
    assert.equal(isAbortLoadError({ errno: -105, code: 'ERR_NAME_NOT_RESOLVED' }), false);
    assert.equal(jdAdminPage('jd', 'https://passport.shop.jd.com/uc/qr'), false);
    assert.equal(jdAdminPage('jd', 'https://jm.jd.com/home', true), true);

    const children = [];
    const win = {
      isDestroyed: () => false,
      isFocused: () => false,
      getContentSize: () => [1200, 800],
      contentView: {
        addChildView(v) { if (!children.includes(v)) children.push(v); },
        removeChildView(v) { const i = children.indexOf(v); if (i >= 0) children.splice(i, 1); },
      },
      webContents: { send: (ch, v) => { if (ch === 'channel:state') states.push(v); }, isDestroyed: () => false },
    };
    br = createBrowser({ ui: () => win, getShop: () => ({ id: 'jd-toggle-1', platform: 'jd', name: '示例贴膜汽车贴膜店' }), namespace: 'ns1', mock: false });
    br.project({ shopId: 'jd-toggle-1', preview: false, tab: 'main', x: 0, y: 0, width: 900, height: 600, projection: 7 });
    await new Promise(r => setTimeout(r, 20));
    const mainView = views[0], mainWc = mainView.webContents;
    mainWc.url = 'https://dongdong.jd.com/';
    mainWc.emit('did-finish-load');
    await new Promise(r => setTimeout(r, 20));
    assert.equal(br.live('jd-toggle-1'), true);

    // 1) 切到 admin 页签，即使 admin wc.loadURL 因跳转抛 ERR_ABORTED (-3)，也不得置 e.error=true，且 main 视图保持 live 不重载
    loadHook = async u => {
      if (u === 'https://shop.jd.com/jdm/home') {
        const err = new Error('ERR_ABORTED (-3) loading');
        err.errno = -3;
        err.code = 'ERR_ABORTED';
        throw err;
      }
    };
    const rAdmin = br.project({ shopId: 'jd-toggle-1', preview: false, tab: 'admin', x: 0, y: 0, width: 900, height: 600, projection: 8 });
    assert.equal(rAdmin.tab, 'admin');
    assert.equal(rAdmin.projection, 8);
    assert.equal(rAdmin.jdAdminMode, true);
    assert.equal(views.length, 2);
    const adminView = views[1], adminWc = adminView.webContents;
    assert.equal(mainView.opts.webPreferences.partition, adminView.opts.webPreferences.partition, 'both tabs must share the same shop partition');
    await new Promise(r => setTimeout(r, 20));
    assert.notEqual(states.at(-1).state, 'error');

    // admin 页签下即使命中 jm.jd.com 也不应触发 jd_web_offline 拦截
    let prevented = false;
    adminWc.emit('will-redirect', { preventDefault: () => { prevented = true; } }, 'https://jm.jd.com/home', false, true);
    assert.equal(prevented, false);
    assert.notEqual(states.at(-1).errorCode, 'jd_web_offline');

    // 到达 shop.jd.com/jdm/home 后状态变为 ready 且 sessionLive = true
    adminWc.url = 'https://shop.jd.com/jdm/home';
    adminWc.emit('did-finish-load');
    await new Promise(r => setTimeout(r, 20));
    assert.equal(states.at(-1).state, 'ready');
    assert.equal(states.at(-1).tab, 'admin');
    assert.equal(br.sessionLive('jd-toggle-1'), true);
    assert.equal(br.live('jd-toggle-1'), true);

    // 2) 旧 loadURL 在 retry 发起新 load 之后才以非 abort 错误 reject，不得污染新负载
    let rejectOld = null;
    loadHook = u => {
      if (u === 'https://shop.jd.com/jdm/home') {
        return new Promise((_res, rej) => { rejectOld = rej; });
      }
      return Promise.resolve();
    };
    br.project({ shopId: 'jd-toggle-1', preview: false, tab: 'admin', x: 0, y: 0, width: 900, height: 600, projection: 9, retry: 'r-old' });
    await new Promise(r => setTimeout(r, 20));
    assert.ok(rejectOld);

    loadHook = async () => {};
    br.project({ shopId: 'jd-toggle-1', preview: false, tab: 'admin', x: 0, y: 0, width: 900, height: 600, projection: 10, retry: 'r-new' });
    await new Promise(r => setTimeout(r, 20));
    rejectOld(Object.assign(new Error('ERR_FAILED (-2)'), { errno: -2, code: 'ERR_FAILED' }));
    await new Promise(r => setTimeout(r, 20));
    assert.notEqual(states.at(-1).state, 'error', 'stale load rejection must be ignored');

    // 切回 main 页签：直接切回原视图，不触发任何新 loadURL
    const loadsBeforeSwap = loads.length;
    const rDongdong = br.project({ shopId: 'jd-toggle-1', preview: false, tab: 'main', x: 0, y: 0, width: 900, height: 600, projection: 11 });
    assert.equal(rDongdong.tab, 'main');
    assert.equal(rDongdong.jdAdminMode, false);
    assert.equal(rDongdong.state, 'ready');
    assert.equal(children[0], mainView);
    assert.equal(loads.length, loadsBeforeSwap, 'switching back to main tab must not reload');
    assert.equal(br.live('jd-toggle-1'), true);
  } finally {
    try { br?.dispose(); } catch {}
    Module._load = origLoad;
    delete require.cache[wbPath];
  }
});

test('19. jd.js 检测咚咚“由于网络原因，页面加载失败”并自动恢复 + backgroundThrottling:false 与 setProxy 去重', async () => {
  const jdSrc = fs.readFileSync(path.join(__dirname, '../src/injected/jd.js'), 'utf8');

  // 19a. 健康页面不得误报 loadFailed，clickRefresh 返回 not_load_failed
  const okDom = new JSDOM('<!doctype html><body><div class="ehead-user-status">在线</div><button id="r-btn">刷新</button></body>', {
    url: 'https://dongdong.jd.com/',
    runScripts: 'dangerously',
  });
  try {
    const w = okDom.window;
    w.eval(jdSrc);
    const stOk = w.__sp.status();
    assert.equal(stOk.loadFailed, false);
    assert.equal(stOk.networkError, false);
    assert.equal(w.__sp.clickRefresh().ok, false);
  } finally {
    okDom.window.close();
  }

  // 19b. 咚咚失败页识别为 loadFailed=true / networkError=true，且 clickRefresh 点击可见「刷新」按钮
  const errDom = new JSDOM('<!doctype html><body><div class="err-box"><p>由于网络原因，页面加载失败，请刷新页面重试</p><button id="dd-refresh">刷新</button></div></body>', {
    url: 'https://dongdong.jd.com/',
    runScripts: 'dangerously',
  });
  try {
    const w = errDom.window;
    const btn = w.document.getElementById('dd-refresh');
    btn.getBoundingClientRect = () => ({ left: 10, top: 10, width: 72, height: 30 });
    let clicked = false;
    btn.addEventListener('click', () => { clicked = true; });
    w.eval(jdSrc);
    const stErr = w.__sp.status();
    assert.equal(stErr.loadFailed, true);
    assert.equal(stErr.networkError, true);
    const clk = w.__sp.clickRefresh();
    assert.equal(clk.ok, true);
    assert.equal(clk.clicked, true);
    assert.equal(clicked, true);
  } finally {
    errDom.window.close();
  }

  // 19c. workbench-browser: backgroundThrottling=false、setProxy 去重、2 次自动恢复上限（不无限死循环）
  const EventEmitter = require('node:events');
  const Module = require('node:module');
  const origLoad = Module._load;
  const viewPrefs = [], proxyCalls = [], statuses = [];
  let clickRefreshCount = 0, reloadIgnoringCacheCount = 0, lastWc = null, simulatedLoadFailed = true;

  class FakeWC extends EventEmitter {
    constructor() {
      super();
      this.url = 'about:blank';
      this.navigationHistory = { canGoBack: () => false, canGoForward: () => false };
      this.debugger = { isAttached: () => false, attach() {}, detach() {}, sendCommand: async () => {}, on() {} };
      this.session = {
        cookies: { on() {}, removeListener() {}, async get() { return []; }, async flushStore() {} },
        webRequest: { onBeforeRequest() {} },
        setPermissionRequestHandler() {},
        setPermissionCheckHandler() {},
        on() {},
        async setProxy(cfg) { proxyCalls.push(cfg); },
      };
      lastWc = this;
    }
    isDestroyed() { return false; }
    isFocused() { return false; }
    getURL() { return this.url; }
    setWindowOpenHandler() {}
    setWebRTCIPHandlingPolicy() {}
    async loadURL(u) { this.url = u; }
    reloadIgnoringCache() {
      reloadIgnoringCacheCount++;
      this.url = 'https://dongdong.jd.com/';
      setImmediate(() => this.emit('did-finish-load'));
    }
    async executeJavaScript(expr) {
      const s = String(expr || '');
      if (s.length < 200 && s.includes('window.__sp.status')) {
        return simulatedLoadFailed
          ? { ok: true, online: true, loadFailed: true, networkError: true }
          : { ok: true, online: true, loadFailed: false, networkError: false };
      }
      if (s.length < 200 && s.includes('clickRefresh')) {
        clickRefreshCount++;
        return { ok: true, clicked: true };
      }
      return 'ok:jd-2';
    }
    close() {}
  }
  class FakeView {
    constructor(opts) {
      viewPrefs.push(opts?.webPreferences);
      this.webContents = new FakeWC();
    }
    setVisible() {}
    setBounds() {}
  }

  Module._load = function (request) {
    if (request === 'electron') {
      return {
        WebContentsView: FakeView,
        app: { userAgentFallback: '' },
        session: {},
        net: {},
      };
    }
    return origLoad.apply(this, arguments);
  };
  const wbPath = require.resolve('../src/main/workbench-browser');
  delete require.cache[wbPath];
  let br = null;
  try {
    const { createBrowser } = require('../src/main/workbench-browser');
    br = createBrowser({
      ui: () => null,
      getShop: () => ({ id: 'jd-net-1', platform: 'jd', name: '示例贴膜汽车贴膜店' }),
      namespace: 'ns1',
      mock: false,
      jdBootCheckMs: 30,
      onStatus: (_id, next) => statuses.push(next),
    });

    br.warm('jd-net-1');
    assert.equal(viewPrefs[0]?.backgroundThrottling, false);
    await new Promise(r => setTimeout(r, 20));
    assert.equal(proxyCalls.length, 1);

    // 多次 project 同一页签且代理配置未变化时，不再重复 setProxy 冲刷连接
    br.project({ shopId: 'jd-net-1', preview: false, tab: 'main', x: 0, y: 0, width: 900, height: 600, retry: 'retry-1' });
    await new Promise(r => setTimeout(r, 20));
    br.project({ shopId: 'jd-net-1', preview: false, tab: 'main', x: 0, y: 0, width: 900, height: 600, retry: 'retry-2' });
    await new Promise(r => setTimeout(r, 20));
    assert.equal(proxyCalls.length, 1, 'unchanged proxy must not reset ses.setProxy repeatedly');

    // 触发 did-finish-load，启动期 30ms 检测识别 loadFailed：第 1 次点页内刷新、第 2 次强刷、第 3 次熔断为 error
    lastWc.url = 'https://dongdong.jd.com/';
    lastWc.emit('did-finish-load');
    await new Promise(r => setTimeout(r, 260));
    assert.equal(clickRefreshCount, 1);
    assert.equal(reloadIgnoringCacheCount, 1);
    assert.equal(statuses.at(-1), 'error');
    assert.equal(br.status('jd-net-1').status, 'error');
  } finally {
    try { br?.dispose(); } catch {}
    Module._load = origLoad;
    delete require.cache[wbPath];
  }
});

test('20. 拼多多「客服工作台 / 商家后台」固定双页签共享分区隔离、不重装 hook 且渲染端按平台展示并记忆页签', async () => {
  const EventEmitter = require('node:events');
  const Module = require('node:module');
  const origLoad = Module._load;
  const partitions = new Map(), views = [];

  function sharedSession(part) {
    if (partitions.has(part)) return partitions.get(part);
    const s = {
      partition: part,
      onBeforeRequestCount: 0,
      cookies: { on() {}, removeListener() {}, async get() { return []; }, async flushStore() {} },
      webRequest: { onBeforeRequest() { s.onBeforeRequestCount++; } },
      setPermissionRequestHandler() {},
      setPermissionCheckHandler() {},
      on() {},
      async setProxy() {},
    };
    partitions.set(part, s);
    return s;
  }

  class FakeWC extends EventEmitter {
    constructor(part) {
      super();
      this.url = 'about:blank';
      this.windowOpenHandler = null;
      this.loads = [];
      this.navigationHistory = { canGoBack: () => false, canGoForward: () => false };
      this.debugger = { isAttached: () => false, attach() {}, detach() {}, sendCommand: async () => {}, on() {} };
      this.session = sharedSession(part);
    }
    isDestroyed() { return false; }
    isFocused() { return false; }
    getURL() { return this.url; }
    setWindowOpenHandler(fn) { this.windowOpenHandler = fn; }
    setWebRTCIPHandlingPolicy() {}
    async loadURL(u) { this.url = u; this.loads.push(u); }
    async executeJavaScript() { return 'ok:pdd'; }
    close() {}
  }
  class FakeView {
    constructor(opts) {
      this.opts = opts;
      this.webContents = new FakeWC(opts?.webPreferences?.partition || 'default');
      views.push(this);
    }
    setVisible() {}
    setBounds() {}
  }

  Module._load = function (request) {
    if (request === 'electron') {
      return {
        WebContentsView: FakeView,
        app: { userAgentFallback: '' },
        session: { fromPartition: sharedSession },
        net: {},
      };
    }
    return origLoad.apply(this, arguments);
  };
  const wbPath = require.resolve('../src/main/workbench-browser');
  delete require.cache[wbPath];
  let br = null;
  try {
    const { createBrowser, ADMIN_URLS, normalizeTab } = require('../src/main/workbench-browser');
    assert.equal(ADMIN_URLS.pdd, 'https://mms.pinduoduo.com/home/');
    assert.equal(normalizeTab('pdd', 'admin', false), 'admin');
    assert.equal(normalizeTab('douyin', 'admin', false), 'main');
    assert.equal(normalizeTab('pdd', 'admin', true), 'main');

    const children = [], states = [];
    const win = {
      isDestroyed: () => false,
      isFocused: () => false,
      getContentSize: () => [1200, 800],
      contentView: {
        addChildView(v) { if (!children.includes(v)) children.push(v); },
        removeChildView(v) { const i = children.indexOf(v); if (i >= 0) children.splice(i, 1); },
      },
      webContents: { send: (ch, v) => { if (ch === 'channel:state') states.push(v); }, isDestroyed: () => false },
    };
    br = createBrowser({ ui: () => win, getShop: () => ({ id: 'pdd-tab-1', platform: 'pdd', name: '拼多多测试店' }), namespace: 'ns-pdd', mock: false });

    br.project({ shopId: 'pdd-tab-1', preview: false, tab: 'main', x: 0, y: 0, width: 900, height: 600, projection: 1 });
    await new Promise(r => setTimeout(r, 20));
    const mainView = views[0], mainWc = mainView.webContents;
    assert.equal(mainWc.loads.at(-1), 'https://mms.pinduoduo.com/chat-merchant/');
    mainWc.url = 'https://mms.pinduoduo.com/chat-merchant/';
    mainWc.emit('did-finish-load');
    await new Promise(r => setTimeout(r, 20));
    assert.equal(br.live('pdd-tab-1'), true);
    assert.equal(br.isVisible('pdd-tab-1'), true);

    // 切到拼多多「商家后台」页签：懒创建第 2 个视图、共享同一个 partition、不重复绑定 onBeforeRequest、main 保持 live
    const mainLoadsBeforeAdmin = mainWc.loads.length;
    const pAdmin = br.project({ shopId: 'pdd-tab-1', preview: false, tab: 'admin', x: 0, y: 0, width: 900, height: 600, projection: 2 });
    assert.equal(pAdmin.tab, 'admin');
    await new Promise(r => setTimeout(r, 20));
    assert.equal(views.length, 2);
    const adminView = views[1], adminWc = adminView.webContents;
    assert.equal(mainWc.session, adminWc.session);
    assert.equal(mainWc.session.onBeforeRequestCount, 1, 'shared session must wire webRequest only once');
    assert.equal(adminWc.loads.at(-1), 'https://mms.pinduoduo.com/home/');
    adminWc.url = 'https://mms.pinduoduo.com/home/';
    adminWc.emit('did-finish-load');
    await new Promise(r => setTimeout(r, 20));
    assert.equal(br.live('pdd-tab-1'), true);
    assert.equal(br.isVisible('pdd-tab-1'), false, 'isVisible only holds when main IM tab is visible');
    assert.equal(mainWc.loads.length, mainLoadsBeforeAdmin);

    // PDD 商家后台页签允许白名单内的 _blank 同窗跳开
    const resWinOpen = adminWc.windowOpenHandler({ url: 'https://mms.pinduoduo.com/orders/list' });
    assert.equal(resWinOpen.action, 'deny');
    await new Promise(r => setTimeout(r, 20));
    assert.equal(adminWc.loads.at(-1), 'https://mms.pinduoduo.com/orders/list');

    // 切回客服工作台，视图无缝切回且不重载
    const loadsBackBefore = mainWc.loads.length;
    const pMain = br.project({ shopId: 'pdd-tab-1', preview: false, tab: 'main', x: 0, y: 0, width: 900, height: 600, projection: 3 });
    assert.equal(pMain.tab, 'main');
    assert.equal(children[0], mainView);
    assert.equal(mainWc.loads.length, loadsBackBefore);
  } finally {
    try { br?.dispose(); } catch {}
    Module._load = origLoad;
    delete require.cache[wbPath];
  }

  // 20b. 渲染端 #cb-tabs 按京东 / 拼多多切换文案并按店铺记忆页签
  const html = fs.readFileSync(path.join(__dirname, '../src/renderer/index.html'), 'utf8');
  const cbSrc = fs.readFileSync(path.join(__dirname, '../src/renderer/channel-browser.js'), 'utf8');
  const dom = new JSDOM(html, { url: 'http://localhost/', runScripts: 'outside-only' });
  try {
    const w = dom.window, doc = w.document;
    const host = doc.getElementById('channel-host');
    const tabBar = doc.getElementById('cb-tabs');
    const tabMain = doc.getElementById('cb-tab-main');
    const tabAdmin = doc.getElementById('cb-tab-admin');
    w.yike = { channelCommand: async () => ({}) };
    Object.assign(host.dataset, { shopId: 'shop-jd', platform: 'jd', active: 'true', browserStarted: 'true', supported: 'true', preview: 'false', liveApproved: 'true' });
    w.eval(cbSrc);
    await new Promise(r => setTimeout(r, 10));

    assert.equal(tabBar.hidden, false);
    assert.equal(tabMain.textContent, '咚咚客服');
    assert.equal(tabAdmin.textContent, '京麦后台');
    assert.equal(host.dataset.tab, 'main');

    tabAdmin.click();
    await new Promise(r => setTimeout(r, 10));
    assert.equal(host.dataset.tab, 'admin');
    assert.equal(tabAdmin.getAttribute('aria-selected'), 'true');

    // 切到拼多多店铺：页签文案变为 客服工作台 / 商家后台，默认 main
    Object.assign(host.dataset, { shopId: 'shop-pdd', platform: 'pdd' });
    await new Promise(r => setTimeout(r, 10));
    assert.equal(tabBar.hidden, false);
    assert.equal(tabMain.textContent, '客服工作台');
    assert.equal(tabAdmin.textContent, '商家后台');
    assert.equal(host.dataset.tab, 'main');

    tabAdmin.click();
    await new Promise(r => setTimeout(r, 10));
    assert.equal(host.dataset.tab, 'admin');

    // 切回京东店铺应恢复记忆中的 admin 页签
    Object.assign(host.dataset, { shopId: 'shop-jd', platform: 'jd' });
    await new Promise(r => setTimeout(r, 10));
    assert.equal(tabMain.textContent, '咚咚客服');
    assert.equal(host.dataset.tab, 'admin');

    // 抖店单页签不显示 #cb-tabs
    Object.assign(host.dataset, { shopId: 'shop-dy', platform: 'douyin' });
    await new Promise(r => setTimeout(r, 10));
    assert.equal(tabBar.hidden, true);
    assert.equal(host.dataset.tab, 'main');
  } finally {
    dom.window.close();
  }
});

test('21. 京东咚咚与 syncProducts 默认均不自动打开客服助手', async () => {
  const jdSrc = fs.readFileSync(path.join(__dirname, '../src/injected/jd.js'), 'utf8');

  // 21a. jd.js syncProducts 默认不点击 span.plugin-name-add 自动打开客服助手；仅在显式 openAssistant:true 时才触发
  const dom = new JSDOM('<!doctype html><body><span class="plugin-name-add">添加</span><div class="allplug-list-name line-clamp-2">客服助手</div><div class="c_model-head-close"><svg></svg></div></body>', {
    url: 'https://dongdong.jd.com/',
    runScripts: 'dangerously',
  });
  try {
    const w = dom.window;
    let addClicks = 0;
    w.document.querySelector('span.plugin-name-add').addEventListener('click', () => { addClicks++; });
    w.eval(jdSrc);
    const rDefault = await w.__sp.syncProducts({ limit: 5, waitMs: 850, paginate: false });
    assert.equal(rDefault.ok, true);
    assert.equal(addClicks, 0, 'syncProducts must not auto-open assistant by default');

    const rExplicit = await w.__sp.syncProducts({ limit: 5, waitMs: 850, paginate: false, openAssistant: true });
    assert.equal(rExplicit.ok, true);
    assert.equal(addClicks, 1, 'explicit openAssistant:true still works on demand');
  } finally {
    dom.window.close();
  }

  // 21b. workbench-browser: 健康确认后绝不自动调用 window.__sp.openAssistant()
  const EventEmitter = require('node:events');
  const Module = require('node:module');
  const origLoad = Module._load;
  let openCalls = 0, lastWc = null;

  class FakeWC extends EventEmitter {
    constructor() {
      super();
      this.url = 'about:blank';
      this.navigationHistory = { canGoBack: () => false, canGoForward: () => false };
      this.debugger = { isAttached: () => false, attach() {}, detach() {}, sendCommand: async () => {}, on() {} };
      this.session = {
        cookies: { on() {}, removeListener() {}, async get() { return []; }, async flushStore() {} },
        webRequest: { onBeforeRequest() {} },
        setPermissionRequestHandler() {},
        setPermissionCheckHandler() {},
        on() {},
        async setProxy() {},
      };
      lastWc = this;
    }
    isDestroyed() { return false; }
    isFocused() { return false; }
    getURL() { return this.url; }
    setWindowOpenHandler() {}
    setWebRTCIPHandlingPolicy() {}
    async loadURL(u) { this.url = u; }
    async executeJavaScript(expr) {
      const s = String(expr || '');
      if (s.length < 200 && s.includes('window.__sp.status')) {
        return { ok: true, online: true, loadFailed: false, networkError: false, loginExpired: false };
      }
      if (s.length < 200 && s.includes('openAssistant')) {
        openCalls++;
        return { ok: true };
      }
      return 'ok:jd-2';
    }
    close() {}
  }
  class FakeView {
    constructor() { this.webContents = new FakeWC(); }
    setVisible() {}
    setBounds() {}
  }

  Module._load = function (request) {
    if (request === 'electron') {
      return {
        WebContentsView: FakeView,
        app: { userAgentFallback: '' },
        session: {},
        net: {},
      };
    }
    return origLoad.apply(this, arguments);
  };
  const wbPath = require.resolve('../src/main/workbench-browser');
  delete require.cache[wbPath];
  let br = null;
  try {
    const { createBrowser } = require('../src/main/workbench-browser');
    const win = {
      isDestroyed: () => false,
      isFocused: () => false,
      getContentSize: () => [1200, 800],
      contentView: { addChildView() {}, removeChildView() {} },
      webContents: { send() {}, isDestroyed: () => false },
    };
    br = createBrowser({
      ui: () => win,
      getShop: () => ({ id: 'jd-no-ast-1', platform: 'jd', name: '示例贴膜汽车贴膜店' }),
      namespace: 'ns-no-ast',
      mock: false,
      jdBootCheckMs: 25,
    });

    br.project({ shopId: 'jd-no-ast-1', preview: false, tab: 'main', x: 0, y: 0, width: 900, height: 600 });
    await new Promise(r => setTimeout(r, 20));
    lastWc.url = 'https://dongdong.jd.com/';
    lastWc.emit('did-finish-load');
    await new Promise(r => setTimeout(r, 100));
    assert.equal(openCalls, 0, 'workbench-browser must not auto-open assistant');
  } finally {
    try { br?.dispose(); } catch {}
    Module._load = origLoad;
    delete require.cache[wbPath];
  }
});

test('22. 商品同步日志弹框：按 trace 分组、中文格式化、最新组展开并支持空态', async () => {
  const html = fs.readFileSync(path.join(__dirname, '../src/renderer/index.html'), 'utf8');
  const uiSrc = fs.readFileSync(path.join(__dirname, '../src/renderer/product-pull-log.js'), 'utf8');
  const dom = new JSDOM(html, { url: 'file:///E:/workspace/yike-ai/src/renderer/index.html', runScripts: 'outside-only', pretendToBeVisual: true });
  try {
    const w = dom.window;
    w.HTMLDialogElement.prototype.showModal = function () { this.setAttribute('open', ''); };
    w.HTMLDialogElement.prototype.close = function () { this.removeAttribute('open'); this.dispatchEvent(new w.Event('close')); };
    const T = Date.parse('2026-12-22T03:14:00.000Z');
    const at = ms => new Date(T + ms).toISOString();
    let entries = [
      { ts: at(0), event: 'product_sync.start', shopId: 'shop1', platform: 'jd', trigger: 'manual', trace: 't1', maxItems: 50, live: true },
      { ts: at(100), event: 'jd_api.color.response', shopId: 'shop1', platform: 'jd', trace: 't1', http: 200, httpOk: true, loginExpired: false, code: '-1', subCode: '0', success: null, message: '', textLength: 50, durationMs: 125 },
      { ts: at(200), event: 'product_sync.api_result', shopId: 'shop1', platform: 'jd', trace: 't1', ok: false, code: 'error', error: '读取京麦商品列表失败', source: '', total: 0, count: 0, live: true },
      { ts: at(300), event: 'product_sync.error', shopId: 'shop1', platform: 'jd', trace: 't1', error: '读取京麦商品列表失败', startedAt: T, finishedAt: T + 300 },
      { ts: at(60000), event: 'product_sync.start', shopId: 'shop1', platform: 'douyin', trigger: 'auto', trace: 't2', maxItems: 20, live: true },
      { ts: at(60100), event: 'product_sync.page_response', shopId: 'shop1', platform: 'douyin', trace: 't2', ok: true, count: 1 },
      { ts: at(60200), event: 'product_sync.done', shopId: 'shop1', platform: 'douyin', trace: 't2', total: 1, added: 1, updated: 0, skipped: 0, startedAt: T + 60000, finishedAt: T + 60200 },
      { ts: at(120000), event: 'product_sync.start', shopId: 'shop1', platform: 'pdd', trigger: 'manual', trace: 't3', maxItems: 30, live: true },
      { ts: at(120100), event: 'product_sync.pdd_catalog', shopId: 'shop1', platform: 'pdd', trace: 't3', source: 'session', count: 12, limit: 30 },
      { ts: at(120200), event: 'product_sync.done', shopId: 'shop1', platform: 'pdd', trace: 't3', total: 12, added: 5, updated: 1, skipped: 0, unchanged: 6, failed: 0, summarized: 2, startedAt: T + 120000, finishedAt: T + 120200 },
    ];
    w.yike = { productPullLog: async ({ shopId }) => ({ ok: true, shop: { id: shopId, name: '测试京东店', platform: 'jd', platformName: '京东／京麦' }, entries, total: entries.length, stored: entries.length, bytes: 2048, limits: { maxEntries: 240, maxBytes: 262144 } }), clearProductPullLog: async () => ({ ok: true }) };
    w.eval(uiSrc);
    await w.productPullLogUI.open('shop1');
    const dialog = w.document.getElementById('product-pull-log-dialog');
    assert.equal(dialog.hasAttribute('open'), true);
    assert.equal(w.document.getElementById('pull-log-title').textContent, '商品同步日志');
    assert.match(w.document.getElementById('pull-log-subtitle').textContent, /测试京东店/);
    assert.match(w.document.getElementById('pull-log-retention').textContent, /本店 10 条 · 账号共保存 10 条 \/ 240 条/);
    const runs = dialog.querySelectorAll('.pull-log-run');
    assert.equal(runs.length, 3);
    assert.equal(runs[0].open, true);
    assert.equal(runs[1].open, false);
    assert.match(runs[0].textContent, /拼多多商品列表/);
    assert.match(runs[0].textContent, /共 12 件/);
    assert.match(runs[0].textContent, /未变化 6/);
    assert.match(runs[1].textContent, /自动同步/);
    assert.match(runs[1].textContent, /完成/);
    assert.match(runs[2].textContent, /失败/);
    assert.match(runs[2].textContent, /读取京麦商品列表失败/);
    assert.match(runs[2].textContent, /code -1/);
    assert.equal(w.productPullLogUI.describeEntry({ event: 'jd_api.ware.start' }).title, '请求备用商品列表接口');
    assert.ok(dialog.querySelector('.pull-log-raw pre'), '应保留可展开的原始字段');

    entries = [{ ts: at(0), event: 'product_sync.error', shopId: 'shop1', trace: 'x', error: '<img src=x onerror=1>' }];
    await w.productPullLogUI.open('shop1');
    assert.equal(w.document.getElementById('pull-log-body').querySelector('img'), null);
    assert.match(w.document.getElementById('pull-log-body').textContent, /<img src=x onerror=1>/);

    entries = [];
    await w.productPullLogUI.open('shop1');
    assert.match(w.document.getElementById('pull-log-body').textContent, /还没有本店的商品同步记录/);
    w.document.getElementById('pull-log-done').click();
    assert.equal(dialog.hasAttribute('open'), false);

    w.yike.productPullLog = async () => { throw new Error('读取失败测试'); };
    await w.productPullLogUI.open('shop1');
    assert.equal(w.document.getElementById('pull-log-clear').hidden, true);
    assert.match(w.document.getElementById('pull-log-body').textContent, /同步日志读取失败：读取失败测试/);
  } finally {
    dom.window.close();
  }
});

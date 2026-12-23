'use strict';
// 商品同步回归测试：真实 workspace + 假页面，不访问任何店铺。
const assert = require('node:assert/strict'), fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { createWorkspace } = require('../src/main/workspace');
const { createProductSync } = require('../src/main/product-sync');
const SHOP = { id: 'shop-dy-1', platform: 'douyin' };
const TMP = []; process.on('exit', () => { for (const d of TMP) fs.rmSync(d, { recursive: true, force: true }); });
const tests = []; const test = (n, f) => tests.push([n, f]);

const P = (o = {}) => ({ id: '3700000000000000001', name: '隐形车衣 9mil', price: '1280-1680 元', stock: 12, sold: '356', onSale: true, url: 'https://haohuo.jinritemai.com/views/product/item2?id=1', ...o });
function rig({ list = [P()], fail = null } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'yike-ps-')); TMP.push(dir);
  const workspace = createWorkspace(dir), calls = [];
  const feige = async (shopId, expr) => { calls.push(expr); if (fail) return fail; return { ok: true, data: list }; };
  return { dir, workspace, calls, m: createProductSync({ workspace, feige }) };
}

test('首次同步：写入知识条目，标题/正文带价格库存状态', async () => {
  const r = rig(); const out = await r.m.sync(SHOP);
  assert.equal(out.ok, true); assert.equal(out.added, 1); assert.equal(out.skipped, 0);
  const k = r.workspace.view(SHOP.id).knowledge;
  assert.equal(k.length, 1); assert.equal(k[0].title, '商品：隐形车衣 9mil');
  assert.match(k[0].body, /价格：1280-1680 元/); assert.match(k[0].body, /库存：12/); assert.match(k[0].body, /在售/);
  assert.deepEqual(k[0].tags, ['商品', '自动同步']);
  assert.equal(r.calls[0], 'window.__sp.products?window.__sp.products(""):null');
});
test('重复同步幂等：同样商品不产生重复条目', async () => {
  const r = rig(); await r.m.sync(SHOP); const out = await r.m.sync(SHOP);
  assert.equal(out.added, 0); assert.equal(out.skipped, 1); assert.equal(r.workspace.view(SHOP.id).knowledge.length, 1);
});
test('新增商品只补新的，旧的不动', async () => {
  const r = rig(); await r.m.sync(SHOP);
  r.m = null;
  const m2 = createProductSync({ workspace: r.workspace, feige: async () => ({ ok: true, data: [P(), P({ id: '3700000000000000002', name: '改色膜' })] }) });
  const out = await m2.sync(SHOP);
  assert.equal(out.added, 1); assert.equal(out.skipped, 1); assert.equal(r.workspace.view(SHOP.id).knowledge.length, 2);
});
test('非法商品跳过；平台失败抛错且不写入', async () => {
  const r = rig({ list: [P({ id: 'abc' }), P({ id: '3700000000009' , name: '' })] }); const out = await r.m.sync(SHOP);
  assert.equal(out.added, 1); assert.equal(out.skipped, 1); assert.equal(r.workspace.view(SHOP.id).knowledge[0].title, '商品：未命名商品');
  const bad = rig({ fail: { ok: false, error: '官方页面未就绪' } });
  await assert.rejects(() => bad.m.sync(SHOP), /官方页面未就绪/);
  assert.equal(bad.workspace.view(SHOP.id).knowledge.length, 0);
});
test('数量上限生效，不会无限写入', async () => {
  const list = Array.from({ length: 120 }, (_, i) => P({ id: String(3700000000000000000n + BigInt(i)), name: '商品' + i }));
  const r = rig({ list }); const out = await r.m.sync(SHOP, { limit: 120 });
  assert.equal(out.total, 120); assert.equal(out.added, 50);
});
test('日志回调：页面读取前后记录平台、数量与失败原因', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'yike-ps-log-')); TMP.push(dir);
  const logs = [];
  const m = createProductSync({ workspace: createWorkspace(dir), feige: async () => ({ ok: true, data: [P()] }), log: (event, data) => logs.push({ event, data }) });
  await m.sync(SHOP, { limit: 10 });
  assert.deepEqual(logs.map(x => x.event), ['page_request', 'page_response']);
  assert.equal(logs[0].data.platform, 'douyin'); assert.equal(logs[0].data.limit, 10);
  assert.equal(logs[1].data.ok, true); assert.equal(logs[1].data.count, 1);
  const bad = [], m2 = createProductSync({ workspace: createWorkspace(dir), feige: async () => ({ ok: false, error: '列表失败' }), log: (event, data) => bad.push({ event, data }) });
  await assert.rejects(() => m2.sync(SHOP), /列表失败/);
  assert.equal(bad.at(-1).event, 'page_response'); assert.equal(bad.at(-1).data.ok, false); assert.equal(bad.at(-1).data.error, '列表失败');
});

(async () => { let fail = 0; for (const [n, f] of tests) { try { await f(); console.log('✓', n); } catch (e) { fail++; console.log('✗', n, '\n ', e.message); } } console.log(fail ? `商品同步测试：${fail} 项失败` : `商品同步测试：全部 ${tests.length} 项通过`); process.exit(fail ? 1 : 0); })();

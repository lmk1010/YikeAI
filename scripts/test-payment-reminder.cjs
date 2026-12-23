'use strict';
// 催付任务回归测试：真实落盘 + 临时目录，不访问任何店铺。
const assert = require('node:assert/strict'), fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { createPaymentReminder, isUnpaid } = require('../src/main/payment-reminder');
const SHOP = 'shop-dy-1', T0 = Date.UTC(2026, 11, 10, 4, 0, 0), H = 3600e3;
const TMP = []; process.on('exit', () => { for (const d of TMP) fs.rmSync(d, { recursive: true, force: true }); });
const tests = []; const test = (n, f) => tests.push([n, f]);
const rig = () => { const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'yike-pr-')); TMP.push(dir); return { dir, m: createPaymentReminder({ dir }) }; };
const O = (o = {}) => ({ order_id: '6950000000000000001', status_desc: '待付款', pay_amount: 128000, detail: { product_name: '隐形车衣 9mil' }, ...o });

test('识别待付款：多种字段命名都能认，已付款不认', () => {
  assert.equal(isUnpaid(O()), true);
  assert.equal(isUnpaid({ orderId: '6950000000000000002', statusText: '等待买家付款' }), true);
  assert.equal(isUnpaid({ id: '6950000000000000003', order_status_text: '待支付' }), true);
  assert.equal(isUnpaid(O({ status_desc: '已发货' })), false);
  assert.equal(isUnpaid({ status_desc: '待付款' }), false, '没有订单号不算');
});
test('生成草稿：带商品名与金额，不自动发送', () => {
  const r = rig(), out = r.m.plan(SHOP, [O()], { now: T0, shopName: '示例车衣旗舰店' });
  assert.equal(out.items.length, 1);
  const it = out.items[0];
  assert.equal(it.orderId, '6950000000000000001');
  assert.match(it.draft, /隐形车衣 9mil/); assert.match(it.draft, /¥1280/); assert.match(it.draft, /示例车衣旗舰店/);
  assert.equal(it.sent, undefined, '不应有发送动作');
});
test('同一订单 24 小时内不重复催；标记后才计入冷却', () => {
  const r = rig();
  assert.equal(r.m.plan(SHOP, [O()], { now: T0 }).items.length, 1);
  assert.equal(r.m.plan(SHOP, [O()], { now: T0 + H }).items.length, 1, '只生成草稿不占冷却');
  r.m.mark(SHOP, '6950000000000000001', { now: T0 + H });
  const again = r.m.plan(SHOP, [O()], { now: T0 + 2 * H });
  assert.equal(again.items.length, 0); assert.equal(again.skipped[0].reason, 'cooling');
  assert.equal(r.m.plan(SHOP, [O()], { now: T0 + 25 * H }).items.length, 1, '满 24 小时可再催');
});
test('已付款订单不进待办，金额缺失需要核对、不生成催付草稿', () => {
  const r = rig(), out = r.m.plan(SHOP, [O({ status_desc: '已发货' }), O({ order_id: '6950000000000000009', pay_amount: '' })], { now: T0 });
  assert.equal(out.unpaid, 1); assert.equal(out.items.length, 0);
  assert.deepEqual(out.skipped,[{orderId:'6950000000000000009',reason:'amount_unknown'}]);
});
test('单轮上限 20 单，避免一次刷爆', () => {
  const r = rig(), list = Array.from({ length: 30 }, (_, i) => O({ order_id: String(6950000000000000000n + BigInt(i)) }));
  assert.equal(r.m.plan(SHOP, list, { now: T0 }).items.length, 20);
});
test('记录可查、损坏文件自愈', () => {
  const r = rig(); r.m.mark(SHOP, '6950000000000000001', { now: T0 });
  assert.equal(r.m.list(SHOP, { now: T0 + H }).items[0].count, 1);
  fs.writeFileSync(path.join(r.dir, 'reminders.json'), '{oops');
  assert.deepEqual(r.m.list(SHOP).items, []);
});


test('订单响应失败、非安全数值及相互矛盾的记录不会生成催付草稿',()=>{
 const r=rig(), good=O({pay_amount:150});
 for(const bad of [{ok:false},{ok:true,data:null},{ok:true,data:{orders:[],total:1}},{ok:true,data:{orders:[O({order_id:Number.MAX_SAFE_INTEGER+1})]}}])
  assert.throws(()=>r.m.fromReply(SHOP,bad,{now:T0}),/订单/);
 const conflicting=r.m.fromReply(SHOP,{ok:true,data:{orders:[good,{...good,pay_amount:151}],total:2}},{now:T0});
 assert.equal(conflicting.items.length,0);assert.equal(conflicting.skipped[0].reason,'order_conflict');
 const parsed=r.m.fromReply(SHOP,{ok:true,data:{orders:[good],total:3}},{now:T0});
 assert.equal(parsed.items[0].amountCents,150);assert.match(parsed.items[0].draft,/¥1\.50/);
 assert.deepEqual(parsed.scan,{ordersRead:1,hasMoreOrders:true});
});
test('全店只读扫描有一单读取失败时不生成部分草稿',async()=>{
 const r=rig();const snapshot={conversations:[{id:'live:1'},{id:'live:2'}]};
 await assert.rejects(r.m.fromConversations(SHOP,snapshot,async c=>c.id==='live:1'?{ok:true,data:[O()]}:{ok:false},{now:T0}),/本次未生成/);
});

(async () => { let fail = 0; for (const [n, f] of tests) { try { await f(); console.log('✓', n); } catch (e) { fail++; console.log('✗', n, '\n ', e.message); } } console.log(fail ? `催付测试：${fail} 项失败` : `催付测试：全部 ${tests.length} 项通过`); process.exit(fail ? 1 : 0); })();

'use strict';
// 资金动作回归：开关默认关、显式确认、平台协议边界、回读校验、失败不重试。全部 stub，不真发请求。
const assert = require('node:assert/strict');
const { createFundActions } = require('../src/main/fund-actions');
const tests = []; const test = (n, f) => tests.push([n, f]);
const SHOP = { id: 's1', platform: 'pdd' };
const TICKET = { id: 't1', status: 'pending', aftersaleId: '9001', amount: 1200, fundKind: 'refund' };
const rig = (over = {}) => {
  const calls = [];
  const adapter = {
    fundInfo: async (kind, id) => { calls.push(['info', kind, id]); return over.infoFn ? over.infoFn() : (over.info || { ok: true, data: { status: 'audit' } }); },
    fundSubmit: async (kind, payload) => { calls.push(['submit', kind, payload]); return over.submit || { ok: true }; },
  };
  const fa = createFundActions({ rules: () => ({ fundAuto: over.fundAuto === true }), adapter, tickets: () => over.tickets || [TICKET] });
  return { fa, calls };
};

test('开关默认关：candidates 空、submit 抛错', async () => {
  const r = rig();
  assert.deepEqual(r.fa.candidates(SHOP), { ok: true, enabled: false, items: [] });
  await assert.rejects(() => r.fa.submit({ shop: SHOP, ticketId: 't1', kind: 'refund', confirm: true }), /开关未开启/);
  assert.equal(r.calls.length, 0);
});
test('开关开但无显式确认：不提交', async () => {
  const r = rig({ fundAuto: true });
  await assert.rejects(() => r.fa.submit({ shop: SHOP, ticketId: 't1', kind: 'refund' }), /显式确认/);
  assert.equal(r.calls.length, 0);
});
test('抖店/小时达：开关开也只提醒，无提交协议', async () => {
  const r = rig({ fundAuto: true });
  const dy = r.fa.candidates({ id: 's2', platform: 'douyin' });
  assert.equal(dy.enabled, true); assert.equal(dy.items.length, 0); assert.match(dy.note, /无资金提交协议/);
  await assert.rejects(() => r.fa.submit({ shop: { id: 's2', platform: 'xsd' }, ticketId: 't1', kind: 'refund', confirm: true }), /无资金提交协议/);
});
test('PDD 正常路径：info→submit→回读状态变化=verified', async () => {
  let n = 0;
  const r = rig({ fundAuto: true, infoFn: async () => ({ ok: true, data: { status: n++ ? 'done' : 'audit' } }) });
  const out = await r.fa.submit({ shop: SHOP, ticketId: 't1', kind: 'refund', confirm: true });
  assert.equal(out.ok, true); assert.equal(out.verified, true);
  assert.deepEqual(r.calls.map(c => c[0]), ['info', 'submit', 'info']);
});
test('回读状态未变：ok 但 verified=false 并提示人工核对', async () => {
  const r = rig({ fundAuto: true });
  const out = await r.fa.submit({ shop: SHOP, ticketId: 't1', kind: 'refund', confirm: true });
  assert.equal(out.ok, true); assert.equal(out.verified, false); assert.match(out.error, /人工核对/);
});
test('anti-content 未就绪：适配器安全失败，不重试', async () => {
  const r = rig({ fundAuto: true, submit: { ok: false, error: 'anti-content 未就绪，未提交' } });
  const out = await r.fa.submit({ shop: SHOP, ticketId: 't1', kind: 'refund', confirm: true });
  assert.equal(out.ok, false); assert.match(out.error, /anti-content/);
  assert.equal(r.calls.filter(c => c[0] === 'submit').length, 1);
});
test('未知动作/未跟踪单：拒绝', async () => {
  const r = rig({ fundAuto: true });
  await assert.rejects(() => r.fa.submit({ shop: SHOP, ticketId: 't1', kind: 'transfer', confirm: true }), /未知资金动作/);
  await assert.rejects(() => r.fa.submit({ shop: SHOP, ticketId: 'nope', kind: 'refund', confirm: true }), /未跟踪/);
});
test('candidates 只列待处理且带售后单号的工单', () => {
  const r = rig({ fundAuto: true, tickets: [TICKET, { id: 't2', status: 'done', aftersaleId: '9002' }, { id: 't3', status: 'pending' }] });
  const out = r.fa.candidates(SHOP);
  assert.equal(out.items.length, 1); assert.equal(out.items[0].ticketId, 't1'); assert.equal(out.items[0].kind, 'refund');
});
test('fundAuto 开关：默认关，渠道设置可开可关并落盘', () => {
  const cp = require('../src/main/channel-preferences');
  const state = {};
  assert.equal(cp.read(state).fundAuto, false);
  cp.update(state, { fundAuto: true });
  assert.equal(cp.read(state).fundAuto, true);
  assert.equal(state.replyPreferences.fundAuto, true);
  cp.update(state, { fundAuto: false });
  assert.equal(cp.read(state).fundAuto, false);
});
let fail = 0;
(async () => {
  for (const [n, f] of tests) { try { await f(); console.log('✓ ' + n); } catch (e) { fail++; console.error('✗ ' + n + '\n  ' + e.message); } }
  console.log(fail ? fail + ' 项失败' : '全部通过（' + tests.length + '）');
  process.exitCode = fail ? 1 : 0;
})();
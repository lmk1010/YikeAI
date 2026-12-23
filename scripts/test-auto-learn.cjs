'use strict';
// 自学习自动沉淀回归：offer 记草稿 → settle 人工终稿比对。真实落盘 + 临时目录，不访问任何店铺。
const assert = require('node:assert/strict'), fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { createAutoLearn } = require('../src/main/self-learning');
const SHOP = 'shop-dy-1', CHAT = 'live:c1';
const TMP = []; process.on('exit', () => { for (const d of TMP) fs.rmSync(d, { recursive: true, force: true }); });
const tests = []; const test = (n, f) => tests.push([n, f]);
const rig = (opts = {}) => { const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'yike-al-')); TMP.push(dir); return { dir, m: createAutoLearn({ dir, ...opts }) }; };

test('人工改稿发送：沉淀一条，落盘可见', () => {
  const r = rig(); r.m.offer(SHOP, CHAT, '亲，在的');
  const out = r.m.settle(SHOP, CHAT, '您好，我在的，请问需要哪款车衣？');
  assert.equal(out.learned, true);
  const items = JSON.parse(fs.readFileSync(path.join(r.dir, 'learning.json'), 'utf8')).shops[SHOP].items;
  assert.equal(items.length, 1); assert.equal(items[0].original, '亲，在的');
});
test('原样发送不学习', () => {
  const r = rig(); r.m.offer(SHOP, CHAT, '一样的话');
  const out = r.m.settle(SHOP, CHAT, '一样的话');
  assert.equal(out.learned, false); assert.equal(out.reason, 'same');
});
test('没有草稿不学习（人工自由回复）', () => {
  const r = rig(); const out = r.m.settle(SHOP, CHAT, '人工自己写的话');
  assert.equal(out.learned, false); assert.equal(out.reason, 'no-draft');
});
test('草稿过期不学习', () => {
  let t = 1000000; const r = rig({ now: () => t, ttlMs: 60000 });
  r.m.offer(SHOP, CHAT, '旧草稿'); t += 61000;
  const out = r.m.settle(SHOP, CHAT, '改过的话');
  assert.equal(out.learned, false); assert.equal(out.reason, 'stale');
});
test('settle 后清空记忆：第二次发送不再比对旧草稿', () => {
  const r = rig(); r.m.offer(SHOP, CHAT, '草稿');
  r.m.settle(SHOP, CHAT, '改稿一');
  const out = r.m.settle(SHOP, CHAT, '改稿二');
  assert.equal(out.reason, 'no-draft');
});
test('同一终稿重复沉淀：累加使用次数', () => {
  const r = rig(); r.m.offer(SHOP, CHAT, '草稿A'); r.m.settle(SHOP, CHAT, '统一话术');
  r.m.offer(SHOP, CHAT, '草稿B'); const out = r.m.settle(SHOP, CHAT, '统一话术');
  assert.equal(out.reused, true);
  const items = JSON.parse(fs.readFileSync(path.join(r.dir, 'learning.json'), 'utf8')).shops[SHOP].items;
  assert.equal(items.length, 1); assert.equal(items[0].uses, 2);
});
test('空终稿不学习且不抛错', () => {
  const r = rig(); r.m.offer(SHOP, CHAT, '草稿');
  const out = r.m.settle(SHOP, CHAT, '   ');
  assert.equal(out.learned, false); assert.equal(out.reason, 'empty');
});
test('不同会话互不串稿', () => {
  const r = rig(); r.m.offer(SHOP, 'live:a', '草稿A'); r.m.offer(SHOP, 'live:b', '草稿B');
  const out = r.m.settle(SHOP, 'live:b', '草稿A');
  assert.equal(out.learned, true);
  const items = JSON.parse(fs.readFileSync(path.join(r.dir, 'learning.json'), 'utf8')).shops[SHOP].items;
  assert.equal(items[0].original, '草稿B');
});
test('按买家问题召回：相似问题命中、无关问题不命中', () => {
  const r = rig(); r.m.offer(SHOP, CHAT, '草稿：M 码适合 50-60kg', '有没有 M 码');
  r.m.settle(SHOP, CHAT, 'M 码适合 50-60kg，L 码适合 60-70kg');
  const sl = require('../src/main/self-learning').createSelfLearning({ dir: r.dir });
  assert.equal(sl.match(SHOP, 'M 码有货吗').items.length, 1);
  assert.equal(sl.match(SHOP, '什么时候发货').items.length, 0);
});
test('无 question 的旧数据：降级回复包含口径仍可用', () => {
  const r = rig(); const sl = require('../src/main/self-learning').createSelfLearning({ dir: r.dir });
  sl.record(SHOP, { original: 'a', edited: '支持七天无理由退换' });
  assert.equal(sl.match(SHOP, '这款支持七天无理由退换吗').items.length, 1);
});
let fail = 0;
for (const [n, f] of tests) { try { f(); console.log('✓ ' + n); } catch (e) { fail++; console.error('✗ ' + n + '\n  ' + e.message); } }
console.log(fail ? fail + ' 项失败' : '全部通过（' + tests.length + '）');
process.exitCode = fail ? 1 : 0;
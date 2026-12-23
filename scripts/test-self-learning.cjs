'use strict';
// 自学习回归测试：真实落盘 + 临时目录，不访问任何店铺。
const assert = require('node:assert/strict'), fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { createSelfLearning } = require('../src/main/self-learning');
const SHOP = 'shop-dy-1';
const TMP = []; process.on('exit', () => { for (const d of TMP) fs.rmSync(d, { recursive: true, force: true }); });
const tests = []; const test = (n, f) => tests.push([n, f]);
const rig = () => { const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'yike-sl-')); TMP.push(dir); return { dir, m: createSelfLearning({ dir }) }; };

test('记录一次改稿：落盘、可见、可再次读取', () => {
  const r = rig(); const out = r.m.record(SHOP, { original: '亲，在的', edited: '您好，我在的，请问需要哪款车衣？' });
  assert.equal(out.learned, true); assert.equal(out.reused, false);
  const items = r.m.list(SHOP).items; assert.equal(items.length, 1);
  assert.equal(items[0].edited, '您好，我在的，请问需要哪款车衣？'); assert.equal(items[0].enabled, true); assert.equal(items[0].uses, 1);
  const mode = fs.statSync(path.join(r.dir, 'learning.json')).mode & 0o777;
  if (process.platform !== 'win32') assert.equal(mode, 0o600); // Windows 不保留 POSIX 权限位，文件由用户目录的访问控制保护
});
test('同一终稿去重：只累加使用次数', () => {
  const r = rig(); r.m.record(SHOP, { original: 'a', edited: '统一话术' });
  const out = r.m.record(SHOP, { original: 'b', edited: '  统一话术  ' });
  assert.equal(out.reused, true); assert.equal(out.item.uses, 2); assert.equal(r.m.list(SHOP).items.length, 1);
});
test('原文与终稿相同不学习', () => {
  const r = rig(); const out = r.m.record(SHOP, { original: '一样的话', edited: '一样的话' });
  assert.equal(out.learned, false); assert.equal(r.m.list(SHOP).items.length, 0);
});
test('空终稿拒绝；超长截断到 500 字', () => {
  const r = rig(); assert.throws(() => r.m.record(SHOP, { original: 'a', edited: '   ' }), /终稿为空/);
  const long = '车'.repeat(900); r.m.record(SHOP, { original: 'a', edited: long });
  assert.equal(Array.from(r.m.list(SHOP).items[0].edited).length, 500);
});
test('停用后不参与匹配；删除后彻底消失', () => {
  const r = rig(); const { item } = r.m.record(SHOP, { original: 'a', edited: '支持七天无理由退换' });
  assert.equal(r.m.match(SHOP, '这款支持七天无理由退换吗').items.length, 1);
  r.m.toggle(SHOP, item.id, false);
  assert.equal(r.m.match(SHOP, '这款支持七天无理由退换吗').items.length, 0);
  assert.equal(r.m.list(SHOP, { enabledOnly: true }).items.length, 0);
  r.m.remove(SHOP, item.id);
  assert.equal(r.m.list(SHOP).items.length, 0);
});
test('每店上限 300 条，超出淘汰最旧', () => {
  const r = rig(); for (let i = 0; i < 305; i++) r.m.record(SHOP, { original: 'a', edited: '话术' + i });
  const items = r.m.list(SHOP).items; assert.equal(items.length, 300);
  assert.equal(items[0].edited, '话术304'); assert.ok(!items.some(x => x.edited === '话术0'));
});
test('损坏文件不阻塞：备份后从空开始', () => {
  const r = rig(); fs.writeFileSync(path.join(r.dir, 'learning.json'), '{oops');
  assert.deepEqual(r.m.list(SHOP).items, []);
  assert.ok(fs.readdirSync(r.dir).some(f => f.startsWith('learning.json.bad-')));
});

(async () => { let fail = 0; for (const [n, f] of tests) { try { await f(); console.log('✓', n); } catch (e) { fail++; console.log('✗', n, '\n ', e.message); } } console.log(fail ? `自学习测试：${fail} 项失败` : `自学习测试：全部 ${tests.length} 项通过`); process.exit(fail ? 1 : 0); })();
'use strict';
// Webhook 通知回归：地址清洗、设置落盘、消息体形状、去重、超时与失败静默。全部用注入的 post，不真发网络请求。
const assert = require('node:assert/strict'), fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { cleanWebhookUrl, createNotifySettings, createWebhookNotifier, payloadFor } = require('../src/main/notify');
const TMP = []; process.on('exit', () => { for (const d of TMP) fs.rmSync(d, { recursive: true, force: true }); });
const tests = []; const test = (n, f) => tests.push([n, f]);
const rig = () => { const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'yike-nt-')); TMP.push(dir); return { dir, s: createNotifySettings({ dir }) }; };
const WECOM = 'https://qyapi.weixin.qq.com/cgi-bin/webhook/send?key=x';
const FEISHU = 'https://open.feishu.cn/open-apis/bot/v2/hook/x';

test('地址清洗：https 放行、http/坏地址/带密码拒绝、空串清空', () => {
  assert.equal(cleanWebhookUrl(WECOM), WECOM);
  assert.equal(cleanWebhookUrl(''), ''); assert.equal(cleanWebhookUrl(null), '');
  assert.throws(() => cleanWebhookUrl('http://qyapi.weixin.qq.com/x'), /https/);
  assert.throws(() => cleanWebhookUrl('not a url'), /无效/);
  assert.throws(() => cleanWebhookUrl('https://u:p@qyapi.weixin.qq.com/x'), /账号密码/);
});
test('设置落盘：0600、回读一致、非法地址不写坏文件', () => {
  const r = rig(); r.s.set(FEISHU);
  assert.equal(r.s.get().webhookUrl, FEISHU);
  if (process.platform !== 'win32') assert.equal(fs.statSync(path.join(r.dir, 'notify.json')).mode & 0o777, 0o600); // Windows 不保留 POSIX 权限位
  assert.throws(() => r.s.set('http://x.cn/hook'));
  assert.equal(r.s.get().webhookUrl, FEISHU);
  r.s.set(''); assert.equal(r.s.get().webhookUrl, '');
});
test('消息体：飞书与企微/钉钉形状不同', () => {
  assert.deepEqual(payloadFor(FEISHU, 'hi'), { msg_type: 'text', content: { text: 'hi' } });
  assert.deepEqual(payloadFor(WECOM, 'hi'), { msgtype: 'text', text: { content: 'hi' } });
});
test('发送成功：POST JSON 到清洗后的地址', async () => {
  const calls = [];
  const n = createWebhookNotifier({ post: async (url, opt) => { calls.push([url, opt]); return { ok: true, status: 200 }; } });
  const r = await n.send({ url: WECOM, key: 'drop:店A', text: '掉线了' });
  assert.equal(r.ok, true); assert.equal(calls.length, 1); assert.equal(calls[0][0], WECOM);
  assert.equal(JSON.parse(calls[0][1].body).text.content, '掉线了');
});
test('同键 5 分钟去重，异键不受影响', async () => {
  let t = 1000000; const calls = [];
  const n = createWebhookNotifier({ now: () => t, post: async () => { calls.push(1); return { ok: true }; } });
  await n.send({ url: WECOM, key: 'drop:店A', text: '1' });
  const dup = await n.send({ url: WECOM, key: 'drop:店A', text: '2' });
  assert.equal(dup.skipped, 'dedup'); assert.equal(calls.length, 1);
  await n.send({ url: WECOM, key: 'drop:店B', text: '3' }); assert.equal(calls.length, 2);
  t += 300001; await n.send({ url: WECOM, key: 'drop:店A', text: '4' }); assert.equal(calls.length, 3);
});
test('失败静默：网络异常/非 2xx 都返回 ok:false 不抛错', async () => {
  const n1 = createWebhookNotifier({ post: async () => { throw Error('ECONNREFUSED'); } });
  assert.equal((await n1.send({ url: WECOM, key: 'k1', text: 'x' })).ok, false);
  const n2 = createWebhookNotifier({ post: async () => ({ ok: false, status: 500 }) });
  const r2 = await n2.send({ url: WECOM, key: 'k2', text: 'x' });
  assert.equal(r2.ok, false); assert.match(r2.error, /500/);
});
test('超时中断：post 挂死时按 timeoutMs 放弃', async () => {
  const n = createWebhookNotifier({ timeoutMs: 30, post: (_url, opt) => new Promise((_ok, no) => { opt.signal.addEventListener('abort', () => no(Error('aborted'))); }) });
  const r = await n.send({ url: WECOM, key: 'k3', text: 'x' });
  assert.equal(r.ok, false); assert.match(r.error, /abort/);
});
test('未配置地址：返回 ok:false 不发请求', async () => {
  const n = createWebhookNotifier({ post: async () => { throw Error('不该被调用'); } });
  assert.equal((await n.send({ url: '', key: 'k4', text: 'x' })).ok, false);
});
let fail = 0;
(async () => {
  for (const [n, f] of tests) { try { await f(); console.log('✓ ' + n); } catch (e) { fail++; console.error('✗ ' + n + '\n  ' + e.message); } }
  console.log(fail ? fail + ' 项失败' : '全部通过（' + tests.length + '）');
  process.exitCode = fail ? 1 : 0;
})();
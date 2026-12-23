'use strict';
// 更新通道回归：https 强制、sha256/签名双校验、原子落盘、损坏回退、版本比较、大小上限。stub fetch，不真发请求。
const assert = require('node:assert/strict'), fs = require('node:fs'), os = require('node:os'), path = require('node:path'), crypto = require('node:crypto');
const { createUpdater, cmpVer, sha256 } = require('../src/main/updater');
const TMP = []; process.on('exit', () => { for (const d of TMP) fs.rmSync(d, { recursive: true, force: true }); });
const tests = []; const test = (n, f) => tests.push([n, f]);
const { publicKey, privateKey } = crypto.generateKeyPairSync('ed25519');
const PUB = publicKey.export({ type: 'spki', format: 'pem' });
const ORIGIN = 'https://update.example.com';
const envelope = { version: '0.1.1', platforms: { douyin: '/* hot douyin */', pdd: '/* hot pdd */' } };
const envBuf = Buffer.from(JSON.stringify(envelope));
const SHA = sha256(envBuf);
const SIG = crypto.sign(null, Buffer.from(SHA, 'utf8'), privateKey).toString('base64');
const manifest = { app: { version: '9.9.9', notes: '新版' }, scripts: { version: '0.1.1', url: ORIGIN + '/update/scripts-0.1.1.json', sha256: SHA, signature: SIG } };
const rig = (over = {}) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'yike-up-')); TMP.push(dir);
  const routes = over.routes || {
    [ORIGIN + '/update/manifest.json']: { json: over.manifest || manifest },
    [ORIGIN + '/update/scripts-0.1.1.json']: { buf: over.buf || envBuf },
  };
  const fetchImpl = async (url) => {
    const r = routes[url];
    if (!r) return { ok: false, status: 404 };
    if (r.json) return { ok: true, json: async () => r.json };
    return { ok: true, arrayBuffer: async () => r.buf };
  };
  return { dir, u: createUpdater({ dir, origin: over.origin || ORIGIN, publicKey: PUB, fetchImpl, appVersion: '0.1.0', ...over.opts }) };
};

test('版本比较：数值段逐位比', () => {
  assert.ok(cmpVer('0.1.1', '0.1.0') > 0); assert.ok(cmpVer('0.2.0', '0.10.0') < 0); assert.equal(cmpVer('1.0.0', '1.0.0'), 0);
});
test('http 更新源直接拒绝', async () => {
  const r = rig({ origin: 'http://update.example.com' });
  const out = await r.u.check();
  assert.equal(out.ok, false); assert.match(out.error, /https/);
});
test('正常路径：发现应用+脚本更新，签名包应用后适配器可取', async () => {
  const r = rig();
  const c = await r.u.check();
  assert.equal(c.appUpdate.version, '9.9.9'); assert.equal(c.scriptsUpdate.version, '0.1.1');
  const a = await r.u.applyScripts(c.scriptsUpdate);
  assert.equal(a.ok, true);
  assert.equal(r.u.adapterSource('douyin'), '/* hot douyin */');
  assert.equal(r.u.status().scripts, '0.1.1');
});
test('sha256 不符：丢弃且不落盘', async () => {
  const r = rig({ buf: Buffer.from(JSON.stringify({ ...envelope, platforms: { douyin: 'evil' } })) });
  const c = await r.u.check();
  const a = await r.u.applyScripts(c.scriptsUpdate);
  assert.equal(a.ok, false); assert.match(a.error, /sha256/);
  assert.equal(r.u.adapterSource('douyin'), null);
});
test('签名不符（换钥攻击）：丢弃', async () => {
  const other = crypto.generateKeyPairSync('ed25519');
  const badSig = crypto.sign(null, Buffer.from(SHA, 'utf8'), other.privateKey).toString('base64');
  const r = rig({ manifest: { ...manifest, scripts: { ...manifest.scripts, signature: badSig } } });
  const c = await r.u.check();
  const a = await r.u.applyScripts(c.scriptsUpdate);
  assert.equal(a.ok, false); assert.match(a.error, /签名/);
});
test('更新包地址跨域：拒绝', async () => {
  const r = rig({ manifest: { ...manifest, scripts: { ...manifest.scripts, url: 'https://evil.example.com/x.json' } } });
  const c = await r.u.check();
  assert.equal(c.scriptsUpdate.url, '');
  const a = await r.u.applyScripts(c.scriptsUpdate);
  assert.equal(a.ok, false);
});
test('落盘后篡改文件：回退内置（adapterSource=null）', async () => {
  const r = rig();
  const c = await r.u.check(); await r.u.applyScripts(c.scriptsUpdate);
  const st = JSON.parse(fs.readFileSync(path.join(r.dir, 'state.json'), 'utf8'));
  fs.writeFileSync(path.join(r.dir, st.scripts.file), '{"version":"0.1.1","platforms":{"douyin":"tampered"}}');
  assert.equal(r.u.adapterSource('douyin'), null);
});
test('超过 2MB 上限：拒绝', async () => {
  const big = Buffer.alloc(2 * 1024 * 1024 + 1, 65);
  const r = rig({ buf: big, manifest: { ...manifest, scripts: { ...manifest.scripts, sha256: sha256(big) } } });
  const c = await r.u.check();
  const a = await r.u.applyScripts(c.scriptsUpdate);
  assert.equal(a.ok, false); assert.match(a.error, /2MB/);
});
test('同版本不重复更新；应用提醒只通知一次', async () => {
  const r = rig();
  const c1 = await r.u.check(); await r.u.applyScripts(c1.scriptsUpdate);
  r.u.markAppNotified('9.9.9');
  const c2 = await r.u.check();
  assert.equal(c2.scriptsUpdate, null); assert.equal(c2.appUpdate, null);
});
let fail = 0;
(async () => {
  for (const [n, f] of tests) { try { await f(); console.log('✓ ' + n); } catch (e) { fail++; console.error('✗ ' + n + '\n  ' + e.message); } }
  console.log(fail ? fail + ' 项失败' : '全部通过（' + tests.length + '）');
  process.exitCode = fail ? 1 : 0;
})();
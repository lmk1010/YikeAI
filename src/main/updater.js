'use strict';
// 自动更新通道：https manifest + sha256 + ed25519 签名（公钥钉死在代码里）。
// 脚本热更只认签名包：原子落盘、损坏自动回退内置适配器；应用更新只提醒、不静默安装。
// 对照智客明文 HTTP 更新通道（203.0.113.20:8111 + bcebos 裸包）：不抄，供应链攻击面不接受。
const fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto'), { randomUUID } = require('node:crypto');
const PINNED_PUBLIC_KEY = '-----BEGIN PUBLIC KEY-----\nMCowBQYDK2VwAyEAl3b90QQVPCRVjot+wUs+KMWHt3agp5UXIXMnZcrwZ/E=\n-----END PUBLIC KEY-----\n';
const MAX_SCRIPTS = 2 * 1024 * 1024, TIMEOUT = 8000;
function cmpVer(a, b) {
  const pa = String(a || '0').split('.').map(n => parseInt(n, 10) || 0), pb = String(b || '0').split('.').map(n => parseInt(n, 10) || 0);
  for (let i = 0; i < 3; i++) { const d = (pa[i] || 0) - (pb[i] || 0); if (d) return d; }
  return 0;
}
function sha256(buf) { return crypto.createHash('sha256').update(buf).digest('hex'); }
function verifySig(shaHex, sig, pub) {
  try { return crypto.verify(null, Buffer.from(String(shaHex || ''), 'utf8'), pub, Buffer.from(String(sig || ''), 'base64')); }
  catch { return false; }
}
function createUpdater({ dir, origin, publicKey = PINNED_PUBLIC_KEY, fetchImpl = (...a) => fetch(...a), now = Date.now, appVersion = '0.0.0', log = () => {} } = {}) {
  const base = String(origin || '').replace(/\/+$/, '');
  const stateFile = path.join(dir, 'state.json');
  function readState() { try { return JSON.parse(fs.readFileSync(stateFile, 'utf8')); } catch { return {}; } }
  function writeState(s) {
    fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
    const t = stateFile + '.' + randomUUID();
    try { fs.writeFileSync(t, JSON.stringify(s), { mode: 0o600 }); fs.renameSync(t, stateFile); }
    finally { fs.rmSync(t, { force: true }); }
  }
  // 仅 https、且与配置源同 origin；更新包地址不允许指向第三方域。
  function httpsUrl(u) {
    let x; try { x = new URL(u); } catch { return ''; }
    if (x.protocol !== 'https:') return '';
    try { if (base && x.origin !== new URL(base).origin) return ''; } catch { return ''; }
    return x.toString();
  }
  async function getJson(url) {
    const ctrl = new AbortController(); const t = setTimeout(() => ctrl.abort(), TIMEOUT);
    try { const r = await fetchImpl(url, { signal: ctrl.signal, redirect: 'error' }); if (!r.ok) return { ok: false, error: 'HTTP ' + r.status }; return { ok: true, data: await r.json() }; }
    catch (e) { return { ok: false, error: String(e && e.message || e) }; }
    finally { clearTimeout(t); }
  }
  async function getBuf(url) {
    const ctrl = new AbortController(); const t = setTimeout(() => ctrl.abort(), TIMEOUT);
    try {
      const r = await fetchImpl(url, { signal: ctrl.signal, redirect: 'error' });
      if (!r.ok) return { ok: false, error: 'HTTP ' + r.status };
      const buf = Buffer.from(await r.arrayBuffer());
      if (buf.length > MAX_SCRIPTS) return { ok: false, error: '更新包超过 2MB 上限' };
      return { ok: true, buf };
    } catch (e) { return { ok: false, error: String(e && e.message || e) }; }
    finally { clearTimeout(t); }
  }
  async function check() {
    if (!httpsUrl(base + '/update/manifest.json')) return { ok: false, error: '更新源必须是 https' };
    const m = await getJson(base + '/update/manifest.json');
    if (!m.ok) return { ok: false, error: m.error };
    const man = m.data || {}, st = readState(), out = { ok: true, appUpdate: null, scriptsUpdate: null };
    const app = man.app || {};
    if (app.version && cmpVer(app.version, appVersion) > 0 && st.appNotified !== String(app.version)) {
      out.appUpdate = { version: String(app.version).slice(0, 40), notes: String(app.notes || '').slice(0, 200), url: httpsUrl(app.url || '') };
    }
    const sc = man.scripts || {};
    if (sc.version && sc.sha256 && sc.signature && cmpVer(sc.version, (st.scripts || {}).version || '0') > 0) {
      out.scriptsUpdate = { version: String(sc.version).slice(0, 40), url: httpsUrl(sc.url || ''), sha256: String(sc.sha256), signature: String(sc.signature) };
    }
    writeState({ ...st, lastCheck: now() });
    return out;
  }
  async function applyScripts(su) {
    if (!su || !su.url) return { ok: false, error: '无更新包地址' };
    const b = await getBuf(su.url); if (!b.ok) return b;
    if (sha256(b.buf) !== su.sha256) return { ok: false, error: '更新包 sha256 不符，已丢弃' };
    if (!verifySig(su.sha256, su.signature, publicKey)) return { ok: false, error: '更新包签名校验失败，已丢弃' };
    let env; try { env = JSON.parse(b.buf.toString('utf8')); } catch { return { ok: false, error: '更新包格式无效' }; }
    if (!env || env.version !== su.version || !env.platforms || typeof env.platforms !== 'object') return { ok: false, error: '更新包版本或内容无效' };
    for (const v of Object.values(env.platforms)) if (typeof v !== 'string' || !v || v.length > MAX_SCRIPTS) return { ok: false, error: '更新包内容无效' };
    const file = 'scripts-' + su.version.replace(/[^0-9A-Za-z.\-]/g, '') + '.json';
    fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
    const t = path.join(dir, file + '.' + randomUUID());
    try { fs.writeFileSync(t, b.buf, { mode: 0o600 }); fs.renameSync(t, path.join(dir, file)); }
    finally { fs.rmSync(t, { force: true }); }
    writeState({ ...readState(), scripts: { version: su.version, sha256: su.sha256, file, at: now() } });
    log('脚本热更已应用 ' + su.version);
    return { ok: true, version: su.version };
  }
  // 注入层取适配器：签名包里的优先；哈希不符/损坏/缺失一律回退内置，绝不执行未校验内容。
  function adapterSource(platform) {
    const s = readState().scripts; if (!s || !s.file) return null;
    try {
      const buf = fs.readFileSync(path.join(dir, s.file));
      if (sha256(buf) !== s.sha256) return null;
      const env = JSON.parse(buf.toString('utf8'));
      const src = env.platforms && env.platforms[platform];
      return typeof src === 'string' && src ? src : null;
    } catch { return null; }
  }
  function markAppNotified(v) { writeState({ ...readState(), appNotified: String(v || '') }); }
  function status() { const st = readState(); return { scripts: (st.scripts || {}).version || null, lastCheck: st.lastCheck || 0, appVersion }; }
  return { check, applyScripts, adapterSource, markAppNotified, status };
}
module.exports = { createUpdater, cmpVer, sha256, verifySig, PINNED_PUBLIC_KEY, MAX_SCRIPTS };
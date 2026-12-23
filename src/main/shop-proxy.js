'use strict';
// 单店环境隔离：独立代理配置与系统级加密密码存储，严禁明文落盘代理密码。
const fs = require('node:fs');
const path = require('node:path');
const { createHash, randomUUID } = require('node:crypto');
const { nativeEncryptionAvailable } = require('./secure-session-store');

const SCHEMES = new Set(['http', 'https', 'socks5']);
const HOST_RE = /^[A-Za-z0-9._:\[\]-]{1,120}$/;
const SHOP_RE = /^[A-Za-z0-9-]{1,80}$/;
const EMPTY = Object.freeze({ enabled: false, scheme: 'http', host: '', port: 0, username: '', hasPassword: false, webrtcGuard: true });

function normalizeProxy(input) {
  if (!input || typeof input !== 'object' || input.enabled !== true) {
    return { enabled: false, scheme: 'http', host: '', port: 0, username: '', password: '', webrtcGuard: true };
  }
  const scheme = String(input.scheme || 'http').trim().toLowerCase();
  if (!SCHEMES.has(scheme)) throw Error('代理协议只支持 HTTP、HTTPS 或 SOCKS5。');
  const host = String(input.host || '').trim();
  if (!host || !HOST_RE.test(host) || host.includes('..')) throw Error('代理服务器地址无效。');
  const port = Number(input.port);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw Error('代理端口需为 1–65535 的整数。');
  const username = typeof input.username === 'string' ? input.username.trim().slice(0, 120) : '';
  if (/[\x00-\x1f\x7f]/u.test(username)) throw Error('代理用户名不能包含控制字符。');
  const password = typeof input.password === 'string' ? input.password.slice(0, 200) : '';
  return {
    enabled: true,
    scheme,
    host,
    port,
    username,
    password,
    webrtcGuard: input.webrtcGuard !== false,
  };
}

function proxyRulesFor(cfg) {
  if (!cfg || cfg.enabled !== true || !cfg.host || !cfg.port) return { mode: 'system' };
  const scheme = SCHEMES.has(cfg.scheme) ? cfg.scheme : 'http';
  return {
    mode: 'fixed_servers',
    proxyRules: `${scheme}://${cfg.host}:${cfg.port}`,
    proxyBypassRules: '<local>',
  };
}

function exitKey(cfg) {
  return cfg && cfg.enabled === true && cfg.host && cfg.port
    ? `${cfg.scheme}://${cfg.host}:${cfg.port}`
    : 'direct';
}

function sharedExitWarnings(shops, proxyMap) {
  const groups = new Map();
  for (const s of shops || []) {
    if (!s || s.archivedAt || !s.platform || !s.id) continue;
    const cfg = proxyMap instanceof Map ? proxyMap.get(s.id) : proxyMap?.[s.id];
    const exit = exitKey(cfg);
    const key = `${s.platform}|${exit}`;
    let g = groups.get(key);
    if (!g) {
      g = { platform: s.platform, exit, shopIds: [] };
      groups.set(key, g);
    }
    g.shopIds.push(s.id);
  }
  const out = [];
  for (const g of groups.values()) {
    if (g.shopIds.length >= 2) out.push({ ...g, count: g.shopIds.length });
  }
  return out;
}

function createShopProxyStore({ dir, safeStorage, platform = process.platform }) {
  const base = path.resolve(dir);
  const file = path.join(base, 'shop-proxies.json');
  const secretDir = path.join(base, 'shop-proxies-secrets');
  const available = () => nativeEncryptionAvailable(safeStorage, platform);

  function readDoc() {
    try {
      const out = JSON.parse(fs.readFileSync(file, 'utf8'));
      if (!out || typeof out !== 'object' || !out.proxies || typeof out.proxies !== 'object') throw Error();
      return out;
    } catch (e) {
      if (e.code === 'ENOENT') return { proxies: {} };
      throw Error('店铺代理配置无法读取，原文件未改动。');
    }
  }

  function writeDoc(doc) {
    fs.mkdirSync(base, { recursive: true, mode: 0o700 });
    const tmp = `${file}.${randomUUID()}`;
    try {
      fs.writeFileSync(tmp, JSON.stringify(doc, null, 2), { mode: 0o600 });
      fs.renameSync(tmp, file);
    } finally {
      fs.rmSync(tmp, { force: true });
    }
  }

  function secretPath(shopId) {
    const hash = createHash('sha256').update(JSON.stringify(['yike-proxy-v1', base, String(shopId)])).digest('hex');
    return path.join(secretDir, `${hash}.sealed`);
  }

  function readPassword(shopId) {
    const f = secretPath(shopId);
    if (!fs.existsSync(f)) return '';
    if (!available()) return '';
    try {
      const buf = fs.readFileSync(f);
      const env = JSON.parse(safeStorage.decryptString(buf));
      return env && env.v === 1 && env.shopId === shopId && typeof env.password === 'string' ? env.password : '';
    } catch {
      return '';
    }
  }

  function writePassword(shopId, password) {
    const f = secretPath(shopId);
    if (!password) {
      try { fs.rmSync(f, { force: true }); } catch {}
      return false;
    }
    if (!available()) throw Error('当前系统不支持安全加密存储，无法保存带密码的代理。');
    fs.mkdirSync(secretDir, { recursive: true, mode: 0o700 });
    const cipher = safeStorage.encryptString(JSON.stringify({ v: 1, shopId, password }));
    const tmp = `${f}.${randomUUID()}`;
    try {
      fs.writeFileSync(tmp, cipher, { mode: 0o600 });
      fs.renameSync(tmp, f);
    } finally {
      fs.rmSync(tmp, { force: true });
    }
    return true;
  }

  function assertShopId(shopId) {
    const id = String(shopId || '').trim();
    if (!SHOP_RE.test(id)) throw Error('店铺标识无效。');
    return id;
  }

  function getPublic(shopId) {
    const id = assertShopId(shopId);
    const rec = readDoc().proxies[id];
    if (!rec || rec.enabled !== true) return { ...EMPTY };
    return {
      enabled: true,
      scheme: SCHEMES.has(rec.scheme) ? rec.scheme : 'http',
      host: String(rec.host || ''),
      port: Number(rec.port) || 0,
      username: String(rec.username || ''),
      hasPassword: !!rec.hasPassword,
      webrtcGuard: rec.webrtcGuard !== false,
    };
  }

  function getInternal(shopId) {
    const pub = getPublic(shopId);
    if (!pub.enabled) return null;
    const password = pub.hasPassword ? readPassword(shopId) : '';
    return { ...pub, password };
  }

  function listPublic() {
    const doc = readDoc(), out = {};
    for (const [id, rec] of Object.entries(doc.proxies)) {
      if (rec && rec.enabled === true) {
        out[id] = {
          enabled: true,
          scheme: SCHEMES.has(rec.scheme) ? rec.scheme : 'http',
          host: String(rec.host || ''),
          port: Number(rec.port) || 0,
          username: String(rec.username || ''),
          hasPassword: !!rec.hasPassword,
          webrtcGuard: rec.webrtcGuard !== false,
        };
      }
    }
    return out;
  }

  function set(shopId, input) {
    const id = assertShopId(shopId);
    const norm = normalizeProxy(input);
    if (!norm.enabled) return clear(id);
    const prev = readDoc().proxies[id];
    let pw = norm.password;
    if (!pw && input && input.keepPassword === true && prev && prev.hasPassword) {
      pw = readPassword(id);
    }
    const hasPassword = writePassword(id, pw);
    const doc = readDoc();
    doc.proxies[id] = {
      enabled: true,
      scheme: norm.scheme,
      host: norm.host,
      port: norm.port,
      username: norm.username,
      hasPassword,
      webrtcGuard: norm.webrtcGuard,
      updatedAt: Date.now(),
    };
    writeDoc(doc);
    return getPublic(id);
  }

  function clear(shopId) {
    const id = assertShopId(shopId);
    const doc = readDoc();
    if (Object.hasOwn(doc.proxies, id)) {
      delete doc.proxies[id];
      writeDoc(doc);
    }
    try { fs.rmSync(secretPath(id), { force: true }); } catch {}
    return { ...EMPTY };
  }

  function pruneOrphans(keepIds) {
    const keep = keepIds instanceof Set ? keepIds : new Set(Array.isArray(keepIds) ? keepIds : []);
    const doc = readDoc();
    let removed = 0;
    for (const id of Object.keys(doc.proxies)) {
      if (!keep.has(id)) {
        delete doc.proxies[id];
        try { fs.rmSync(secretPath(id), { force: true }); } catch {}
        removed++;
      }
    }
    if (removed > 0) writeDoc(doc);
    return { ok: true, removed };
  }

  return {
    getPublic,
    getInternal,
    listPublic,
    set,
    clear,
    pruneOrphans,
    sharedExitWarnings: shops => sharedExitWarnings(shops, readDoc().proxies),
  };
}

module.exports = { normalizeProxy, proxyRulesFor, sharedExitWarnings, createShopProxyStore };

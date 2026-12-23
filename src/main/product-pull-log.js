'use strict';
// 全平台商品拉取排查日志：每账号一个固定上限的 JSON 快照（最多 240 条、256KB），
// 超出时自动淘汰最旧记录；不再追加不断变大的 JSONL 文件。日志失败绝不影响同步。
// 只记录阶段、数量与错误码；Cookie、pin、token 等敏感字段一律脱敏，不写整份响应或商品列表。
const fs = require('node:fs');
const path = require('node:path');

const PRODUCT_PULL_LOG_FILE = 'product-pull-logs.json';
const DEFAULT_MAX_ENTRIES = 240;
const DEFAULT_MAX_BYTES = 256 * 1024;
const MAX_LINE_BYTES = 8000;
const LEGACY_FILES = ['jd-product-pull.log.1', 'jd-product-pull.log'];
const SECRET_KEY = /cookie|authorization|password|secret|(^|[_-])token($|[_-])|(^|[_-])pin($|[_-])/i;

function clipText(value, max = 400) {
  let text;
  try { text = value == null ? '' : String(value); } catch { return ''; }
  text = text.replace(/\s+/g, ' ').trim();
  return text.length > max ? text.slice(0, max) + '…' : text;
}

function sanitize(value, depth = 0) {
  if (value == null) return value;
  if (typeof value === 'string') return clipText(value);
  if (typeof value === 'number') return Number.isFinite(value) ? value : String(value);
  if (typeof value === 'boolean') return value;
  if (depth >= 4) return '[truncated]';
  if (Array.isArray(value)) {
    const out = value.slice(0, 30).map(x => sanitize(x, depth + 1));
    if (value.length > 30) out.push('…+' + (value.length - 30));
    return out;
  }
  if (typeof value === 'object') {
    const out = {};
    let count = 0;
    for (const [key, val] of Object.entries(value)) {
      if (++count > 50) break;
      if (key === '__proto__' || key === 'constructor' || key === 'prototype') continue;
      out[key] = SECRET_KEY.test(key) ? '[redacted]' : sanitize(val, depth + 1);
    }
    return out;
  }
  return clipText(value);
}

function createProductPullLog({ dir, filename = PRODUCT_PULL_LOG_FILE, maxEntries = DEFAULT_MAX_ENTRIES, maxBytes = DEFAULT_MAX_BYTES, now = Date.now } = {}) {
  if (!dir) throw new Error('缺少商品同步日志目录');
  const target = path.resolve(dir, filename);
  const folder = path.dirname(target);
  const limitEntries = Math.max(1, Math.floor(Number(maxEntries) || DEFAULT_MAX_ENTRIES));
  const limitBytes = Math.max(512, Math.floor(Number(maxBytes) || DEFAULT_MAX_BYTES));
  let entries = [];
  let folderReady = false;

  const iso = value => {
    const t = Date.parse(value);
    return Number.isFinite(t) ? new Date(t).toISOString() : new Date(now()).toISOString();
  };
  const serialize = () => JSON.stringify({ version: 1, entries });
  const clone = value => JSON.parse(JSON.stringify(value));

  function trim() {
    while (entries.length > limitEntries) entries.shift();
    while (entries.length > 1 && Buffer.byteLength(serialize()) > limitBytes) entries.shift();
    if (entries.length === 1 && Buffer.byteLength(serialize()) > limitBytes) {
      entries = [{ ts: entries[0].ts, event: clipText(entries[0].event, 80), truncated: true }];
    }
  }

  function load() {
    try {
      const doc = JSON.parse(fs.readFileSync(target, 'utf8'));
      if (!doc || !Array.isArray(doc.entries)) return;
      for (const row of doc.entries.slice(-limitEntries)) {
        if (!row || typeof row !== 'object' || Array.isArray(row) || typeof row.event !== 'string' || !row.event.trim()) continue;
        const fields = sanitize(row);
        delete fields.ts;
        delete fields.event;
        entries.push({ ts: iso(row.ts), event: clipText(row.event, 80), ...fields });
      }
      trim();
    } catch {}
  }

  function save() {
    const temp = target + '.' + process.pid + '.' + Math.random().toString(36).slice(2, 8) + '.tmp';
    try {
      if (!folderReady) { fs.mkdirSync(folder, { recursive: true, mode: 0o700 }); folderReady = true; }
      fs.writeFileSync(temp, serialize(), { encoding: 'utf8', mode: 0o600 });
      try { fs.renameSync(temp, target); }
      catch { try { fs.writeFileSync(target, serialize(), { encoding: 'utf8', mode: 0o600 }); } finally { try { fs.rmSync(temp, { force: true }); } catch {} } }
      return true;
    } catch {
      try { fs.rmSync(temp, { force: true }); } catch {}
      return false;
    }
  }

  function removeLegacyLogs() {
    for (const name of LEGACY_FILES) {
      try { fs.rmSync(path.join(folder, name), { force: true }); } catch {}
    }
  }

  // 旧版追加式 JSONL 迁移：导入最近的条目到新的有上限 JSON，成功后删掉旧文件。
  function migrateLegacyLogs() {
    // 新快照已经接管后，旧文件中残留的记录只清理，不再重复导入。
    if (entries.length) { removeLegacyLogs(); return 0; }
    const imported = [];
    for (const name of LEGACY_FILES) {
      let raw = '';
      try { raw = fs.readFileSync(path.join(folder, name), 'utf8'); } catch { continue; }
      for (const line of raw.split(/\r?\n/)) {
        if (!line.trim()) continue;
        try {
          const row = JSON.parse(line);
          if (!row || typeof row !== 'object' || typeof row.event !== 'string' || !row.event.trim()) continue;
          const fields = sanitize(row);
          delete fields.ts;
          delete fields.event;
          imported.push({ ts: iso(row.ts), event: clipText(row.event, 80), ...fields });
        } catch {}
      }
    }
    if (!imported.length) return 0;
    entries = imported;
    trim();
    if (!save()) return 0;
    removeLegacyLogs();
    return imported.length;
  }

  load();
  migrateLegacyLogs();

  function write(event, data = {}) {
    try {
      const fields = data && typeof data === 'object' && !Array.isArray(data) ? sanitize(data, 0) : {};
      delete fields.ts;
      delete fields.event;
      const record = { ts: new Date(now()).toISOString(), event: clipText(event, 80), ...fields };
      if (Buffer.byteLength(JSON.stringify(record)) > MAX_LINE_BYTES) {
        record.tooLarge = true;
      }
      entries.push(record);
      trim();
      return save();
    } catch {
      return false;
    }
  }

  function list(shopId) {
    const rows = shopId ? entries.filter(x => String(x.shopId || '') === String(shopId)) : entries;
    return clone(rows);
  }

  function clear(shopId) {
    const before = entries.length;
    if (shopId) entries = entries.filter(x => String(x.shopId || '') !== String(shopId));
    else entries = [];
    save();
    return before - entries.length;
  }

  function stats() {
    let bytes = 0;
    try { bytes = fs.statSync(target).size; } catch { bytes = Buffer.byteLength(serialize()); }
    return { entries: entries.length, bytes, maxEntries: limitEntries, maxBytes: limitBytes };
  }

  return { path: target, write, list, clear, stats };
}

module.exports = { createProductPullLog, sanitizeLogData: sanitize, PRODUCT_PULL_LOG_FILE };

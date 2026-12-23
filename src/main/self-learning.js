'use strict';
// 自学习（对标智客「抖店_自学习 / 拼多多_自学习 / 快手_自学习」）：
// 把人改过的回复沉淀成话术，供下次 AI 起草时优先参考。
// 只存「AI 原稿 → 人工终稿」的文本，不存买家身份；本机落盘，权限 0600。
// 学习是建议性的：只产出候选，是否采用由人决定，可随时停用/删除。
const fs = require('node:fs'), path = require('node:path'), { randomUUID } = require('node:crypto');
const SHOP = /^[a-zA-Z0-9-]{1,80}$/, MAX = 300, MAXLEN = 500;
// 展示文本保留原样（不把中文全角标点改成半角），只有去重键做规范化。
const norm = s => String(s || '').replace(/\s+/g, ' ').trim();
const keyOf = s => norm(s).normalize('NFKC').toLowerCase();
function clip(s, n) { return norm(s).slice(0, n); }

function createSelfLearning({ dir }) {
  const file = path.join(dir, 'learning.json');
  function read() {
    try {
      const o = JSON.parse(fs.readFileSync(file, 'utf8'));
      if (!o || typeof o.shops !== 'object' || !o.shops) throw Error('bad');
      return o;
    } catch (e) {
      if (e.code === 'ENOENT') return { shops: {} };
      try { fs.renameSync(file, file + '.bad-' + Date.now()); } catch {}
      return { shops: {} };
    }
  }
  function write(db) {
    fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
    const temp = file + '.' + randomUUID();
    try { fs.writeFileSync(temp, JSON.stringify(db), { mode: 0o600 }); fs.renameSync(temp, file); }
    finally { fs.rmSync(temp, { force: true }); }
  }
  function shop(s, id) {
    if (!SHOP.test(String(id || ''))) throw new Error('店铺无效');
    return s.shops[id] || (s.shops[id] = { items: [] });
  }
  // 记录一次人工改稿；与原文相同则不学（没有信息量）。question 为起草时的买家问题，供召回用。
  function record(shopId, { original, edited, question } = {}) {
    const was = clip(original, MAXLEN), now = clip(edited, MAXLEN), q = clip(question, MAXLEN);
    if (!now) throw new Error('终稿为空，未记录');
    if (now === was) return { ok: true, learned: false, reason: 'same' };
    const db = read(), s = shop(db, shopId);
    const prior = s.items.find(x => x.key === keyOf(now));
        if (prior) { prior.uses = (prior.uses || 0) + 1; prior.at = Date.now(); if (q) { prior.question = q; prior.qkey = keyOf(q); } write(db); return { ok: true, learned: true, reused: true, item: prior }; }
        const item = { id: randomUUID(), key: keyOf(now), qkey: q ? keyOf(q) : '', question: q, original: was, edited: now, uses: 1, enabled: true, createdAt: Date.now() };
    s.items.unshift(item);
    if (s.items.length > MAX) s.items = s.items.slice(0, MAX);
    write(db);
    return { ok: true, learned: true, reused: false, item };
  }
  function list(shopId, { enabledOnly = false } = {}) {
    const s = shop(read(), shopId);
    return { ok: true, items: s.items.filter(x => !enabledOnly || x.enabled).map(x => ({ ...x })) };
  }
  function toggle(shopId, id, enabled) {
    const db = read(), s = shop(db, shopId), item = s.items.find(x => x.id === id);
    if (!item) throw new Error('话术不存在');
    item.enabled = enabled === true; write(db);
    return { ok: true, item };
  }
  function remove(shopId, id) {
    const db = read(), s = shop(db, shopId), pos = s.items.findIndex(x => x.id === id);
    if (pos < 0) throw new Error('话术不存在');
    s.items.splice(pos, 1); write(db);
    return { ok: true };
  }
  // 给 AI 起草用的参考：按「买家问题」召回（互相包含或字符集重合≥0.6）；
  // 无 question 的旧数据降级为旧口径（回复文本被买家消息包含）。只产出候选，是否采用由人决定。
  function similar(a, b) {
    if (!a || !b) return false;
    if (a.includes(b) || b.includes(a)) return true;
    const sa = new Set(a), sb = new Set(b); let hit = 0;
    for (const ch of sa) if (sb.has(ch)) hit++;
    return hit / Math.min(sa.size, sb.size) >= 0.6;
  }
  function match(shopId, text) {
    const t = keyOf(text);
    if (!t) return { ok: true, items: [] };
    const s = shop(read(), shopId);
    const items = s.items.filter(x => x.enabled && (x.qkey ? similar(t, x.qkey) : (x.key && t.includes(x.key)))).slice(0, 3);
    return { ok: true, items: items.map(x => ({ ...x })) };
  }
  return { record, list, toggle, remove, match };
}
// 自动沉淀（对标智客「人工改稿后学习知识+1」）：offer 记住 AI 草稿，settle 在人工发送成功后比对。
// 只学「有草稿、被改过、且在时效内」的发送；记忆在进程内，落盘仍走 record（去重/上限/0600 不变）。
function createAutoLearn({ dir, ttlMs = 30 * 60 * 1000, now = Date.now } = {}) {
  const mem = new Map(), sl = createSelfLearning({ dir });
  const key = (s, c) => String(s) + '|' + String(c);
  function offer(shopId, chatId, text, question) {
    const t = clip(text, MAXLEN); if (!t) return;
    mem.set(key(shopId, chatId), { text: t, q: clip(question, MAXLEN), at: now() });
  }
  function settle(shopId, chatId, edited) {
    const k = key(shopId, chatId), d = mem.get(k); mem.delete(k);
    if (!d) return { ok: true, learned: false, reason: 'no-draft' };
    if (now() - d.at > ttlMs) return { ok: true, learned: false, reason: 'stale' };
    const fin = clip(edited, MAXLEN);
    if (!fin) return { ok: true, learned: false, reason: 'empty' };
    if (fin === d.text) return { ok: true, learned: false, reason: 'same' };
    try {
      const r = sl.record(shopId, { original: d.text, edited: fin, question: d.q });
      return { ok: true, learned: r.learned === true, reused: r.reused === true, reason: r.reason || null };
    } catch (e) { return { ok: false, learned: false, error: String(e && e.message || e) }; }
  }
  return { offer, settle };
}
module.exports = { createSelfLearning, createAutoLearn };
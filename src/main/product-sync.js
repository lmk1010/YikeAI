'use strict';
// 商品同步（对标智客「抖店_适配层 / 淘宝_同步商品」）：
// 把平台在售商品写入本店知识条目，供 AI 回答引用。只读平台、只写本地。
// 幂等：requestId = product-<店铺>-<商品ID>，重复同步不会产生重复条目。
const SHOP = /^[a-zA-Z0-9-]{1,80}$/, REQ = /^[a-zA-Z0-9-]{12,80}$/, PID = /^\d{1,30}$/;
const MAX_KNOWLEDGE = 1000;

function productTitle(p) {
  const name = String(p && p.name || '').replace(/\s+/g, ' ').trim();
  return ('商品：' + (name || '未命名商品')).slice(0, 100);
}
function productBody(p) {
  const lines = ['来源：平台商品（易客自动同步，只读）', '商品 ID：' + p.id];
  if (p.brandName) lines.push('品牌：' + String(p.brandName).replace(/\s+/g, ' ').trim().slice(0, 50));
  if (p.price) lines.push('价格：' + String(p.price).slice(0, 40));
  const spec = [
    p.color ? '颜色 ' + String(p.color).replace(/\s+/g, ' ').trim().slice(0, 40) : '',
    p.size ? '尺码 ' + String(p.size).replace(/\s+/g, ' ').trim().slice(0, 40) : ''
  ].filter(Boolean).join(' / ');
  if (spec) lines.push('规格：' + spec);
  lines.push('库存：' + (Math.max(0, Number(p.stock) || 0)) + (p.sold ? '　销量：' + String(p.sold).slice(0, 20) : ''));
  lines.push('状态：' + (p.onSale ? '在售' : '已下架'));
  if (Array.isArray(p.props) && p.props.length) {
    const cleanProps = p.props.map(x => String(x || '').replace(/\s+/g, ' ').trim()).filter(Boolean).slice(0, 16);
    if (cleanProps.length) lines.push('参数：\n· ' + cleanProps.join('\n· '));
  }
  if (p.url) lines.push('链接：' + String(p.url).slice(0, 300));
  return lines.join('\n').slice(0, 3000);
}
function productTags(p) {
  const tags = ['商品', '自动同步'];
  const brand = String(p && p.brandName || '').replace(/[\s,，、]+/g, ' ').trim();
  if (brand && Array.from(brand).length >= 2 && Array.from(brand).length <= 20 && !tags.includes(brand)) tags.push(brand);
  return tags.slice(0, 12);
}
function mergeProduct(a, b) {
  if (!a) return b;
  if (!b) return a;
  const propsA = Array.isArray(a.props) ? a.props : [];
  const propsB = Array.isArray(b.props) ? b.props : [];
  return {
    ...a,
    ...b,
    name: b.name && b.name !== '未命名商品' ? b.name : a.name,
    price: b.price || a.price,
    brandName: b.brandName || a.brandName,
    color: b.color || a.color,
    size: b.size || a.size,
    url: b.url || a.url,
    props: propsB.length >= propsA.length ? propsB : propsA
  };
}
function mergeList(baseList, extraList) {
  const out = [], idxById = new Map();
  for (const item of [...(Array.isArray(baseList) ? baseList : []), ...(Array.isArray(extraList) ? extraList : [])]) {
    const id = item && PID.test(String(item.id || '')) ? String(item.id) : '';
    if (!id) { out.push(item); continue; }
    if (idxById.has(id)) {
      const idx = idxById.get(id);
      out[idx] = mergeProduct(out[idx], item);
    } else {
      idxById.set(id, out.length);
      out.push(item);
    }
  }
  return out;
}
function createProductSync({ workspace, feige, log = () => {} }) {
  const logEvent = (event, data) => { try { log(event, data); } catch {} };
  function upsert(shop, list, opts = {}) {
    if (!shop || !SHOP.test(String(shop.id || ''))) throw new Error('店铺无效');
    const limit = Math.max(1, Math.min(50, Number(opts.limit) || 50));
    const rows = workspace.view(shop.id).knowledge || [];
    const existing = new Map(rows.filter(x => x && x.requestId).map(x => [x.requestId, x]));
    const room = Math.max(0, MAX_KNOWLEDGE - rows.length);
    let added = 0, updated = 0, skipped = 0, full = false;
    for (const p of list.slice(0, limit)) {
      if (!p || !PID.test(String(p.id || ''))) { skipped++; continue; }
      const requestId = ('product-' + shop.id + '-' + p.id).replace(/[^a-zA-Z0-9-]/g, '-').slice(0, 80);
      if (!REQ.test(requestId)) { skipped++; continue; }
      const title = productTitle(p), body = productBody(p), tags = productTags(p);
      const prior = existing.get(requestId);
      if (prior) {
        const priorTags = Array.isArray(prior.tags) ? prior.tags.join(',') : '';
        if (typeof workspace.edit === 'function' && (prior.title !== title || prior.body !== body || priorTags !== tags.join(','))) {
          const edited = workspace.edit(shop.id, 'knowledge', prior.id, { title, body, tags, version: prior.version || 0 });
          existing.set(requestId, edited || { ...prior, title, body, tags });
          updated++;
        } else {
          skipped++;
        }
        continue;
      }
      if (added >= room) { full = true; break; }
      const created = workspace.add(shop.id, 'knowledge', { requestId, title, body, tags });
      existing.set(requestId, created || { requestId, title, body, tags });
      added++;
    }
    return { ok: true, total: list.length, added, updated, skipped, full };
  }
  async function sync(shop, opts = {}) {
    if (!shop || !SHOP.test(String(shop.id || ''))) throw new Error('店铺无效');
    const limit = Math.max(1, Math.min(50, Number(opts.limit) || 50));
    const expr = shop.platform === 'jd'
      ? 'window.__sp.syncProducts?window.__sp.syncProducts({limit:' + limit + ',refresh:' + (opts.refresh === true) + '}):(window.__sp.products?window.__sp.products(""):null)'
      : 'window.__sp.products?window.__sp.products(""):null';
    logEvent('page_request', { platform: shop.platform, limit, refresh: opts.refresh === true, extraCount: Array.isArray(opts.extraProducts) ? opts.extraProducts.length : 0 });
    let r;
    try { r = await feige(shop.id, expr); }
    catch (e) { logEvent('page_response', { ok: false, count: 0, error: String(e && e.message || e).slice(0, 200) }); throw e; }
    logEvent('page_response', { ok: r && r.ok === true, count: Array.isArray(r && r.data) ? r.data.length : 0, error: String(r && r.error || '').slice(0, 200), ...(r && r.diag ? { diag: r.diag } : {}) });
    if (!r || r.ok !== true) throw new Error((r && r.error) || '商品列表读取失败');
    const list = mergeList(Array.isArray(r.data) ? r.data : [], opts.extraProducts);
    const out = upsert(shop, list, { limit });
    if (r.diag && typeof r.diag === 'object') out.diag = r.diag;
    return out;
  }
  return { sync, upsert };
}
module.exports = { createProductSync, productTitle, productBody, productTags };

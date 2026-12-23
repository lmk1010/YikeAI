'use strict';
// 拼多多商品知识同步：在售商品 → 商品详情（规格/价格/库存/发货/售后）→ 识图提取详情页要点 → 本店知识条目。
// 只读平台、只写本地知识。详情页要点按商品版本（goods_commit_id）缓存，商品未改动不重复识图。
const REQ = /^[a-zA-Z0-9-]{12,80}$/;
const MAX_KNOWLEDGE = 1000;
const SUMMARY_MARK = '详情页要点：', VERSION_MARK = '详情版本：', KEYWORD_MARK = '买家常用叫法：';
const VISION_PROMPT = [
  '下面是一件拼多多商品的详情页长图（按顺序拼接）。请只提取图片里明确写出的、对客服回答顾客有用的事实：',
  '尺寸/容量/重量等参数、材质、适用对象、功能卖点、使用方法、包装清单、注意事项、售后或质保承诺。',
  '不要推测图片里没有的信息，不要写营销口号。用简洁的中文分条列出，总共不超过 350 字。',
  '最后单独一行写「买家常用叫法：」，给出 3-8 个顾客可能用来称呼这件商品的短词（每个 2-6 个字，用顿号分隔）。'
].join('\n');

function requestIdFor(shopId, goodsId) {
  return ('pddgoods-' + shopId + '-' + goodsId).replace(/[^a-zA-Z0-9-]/g, '-').slice(0, 80);
}
function money(v) { return v == null ? '未知' : String(v); }
function priceRange(d) {
  if (d.minGroupPrice == null) return '';
  return d.maxGroupPrice != null && d.maxGroupPrice !== d.minGroupPrice ? d.minGroupPrice + '-' + d.maxGroupPrice : String(d.minGroupPrice);
}
// 从旧条目里取回上次的识图结果（同一商品版本复用，避免重复扣算力）。
function priorSummary(body, version) {
  const text = String(body || '');
  const v = text.split('\n').find(l => l.startsWith(VERSION_MARK));
  if (!version || !v || v.slice(VERSION_MARK.length).trim() !== version) return null;
  const at = text.indexOf(SUMMARY_MARK);
  if (at < 0) return null;
  const rest = text.slice(at + SUMMARY_MARK.length).split('\n' + VERSION_MARK)[0].trim();
  return rest || null;
}
function splitKeywords(summary) {
  const text = String(summary || '');
  const line = text.split('\n').find(l => l.trim().startsWith(KEYWORD_MARK));
  const words = line ? line.trim().slice(KEYWORD_MARK.length).split(/[、,，\s]+/u).map(x => x.trim()).filter(x => Array.from(x).length >= 2 && Array.from(x).length <= 12) : [];
  return {keywords: [...new Set(words)].slice(0, 8), facts: text.split('\n').filter(l => !l.trim().startsWith(KEYWORD_MARK)).join('\n').trim()};
}
function buildBody(d, summary) {
  const lines = ['来源：拼多多商品（易客自动同步，只读）。价格、库存会变动，回答时以实时查询为准。', '商品 ID：' + d.goodsId];
  if (d.cats && d.cats.length) lines.push('类目：' + d.cats.join(' > '));
  const range = priceRange(d);
  if (range) lines.push('拼团价：' + range + ' 元' + (d.marketPrice ? '（划线价 ' + d.marketPrice + ' 元）' : ''));
  if (d.skus && d.skus.length) {
    lines.push('规格（拼团价 / 单买价 / 库存）：');
    for (const k of d.skus.slice(0, 20)) lines.push('· ' + (k.spec || '默认') + '：' + money(k.groupPrice) + ' / ' + money(k.price) + ' 元，库存 ' + k.stock);
  }
  const service = [];
  if (d.shipHours) service.push('承诺 ' + d.shipHours + ' 小时内发货');
  if (d.preSale) service.push('预售商品');
  if (d.refundable) service.push('支持退款');
  if (d.fakeCompensation) service.push('假一赔十');
  if (d.twoPiecesDiscount) service.push('两件 ' + (d.twoPiecesDiscount / 10) + ' 折');
  if (d.groupSize) service.push(d.groupSize + ' 人成团');
  if (d.buyLimit) service.push('每人限购 ' + d.buyLimit + ' 件');
  if (service.length) lines.push('服务与优惠：' + service.join('，'));
  if (summary) lines.push(SUMMARY_MARK + '\n' + summary);
  if (d.version) lines.push(VERSION_MARK + d.version);
  return lines.join('\n').slice(0, 3000);
}
function tagsFor(d, keywords) {
  const leaf = (d.cats || []).slice(-1).map(x => String(x).split('/').pop()).filter(x => Array.from(x).length >= 2 && Array.from(x).length <= 12);
  const specs = (d.skus || []).map(k => String(k.spec || '').split('：').pop().split(/[_(（【\s]/)[0]).filter(x => Array.from(x).length >= 2 && Array.from(x).length <= 12);
  return [...new Set([...keywords, ...leaf, ...specs])].slice(0, 12).join(',');
}

function createPddCatalog({workspace, page, cloud = () => null, wait = ms => new Promise(r => setTimeout(r, ms)), log = () => {}}) {
  async function call(shopId, expr) {
    const r = await page(shopId, expr);
    if (!r || r.ok !== true) throw new Error((r && r.error) || '页面未就绪');
    return r;
  }
  async function summarize(shopId, d) {
    const client = cloud();
    if (!client || !d.detailImages || !d.detailImages.length) return null;
    const stitched = await call(shopId, 'window.__sp.detailImages(' + JSON.stringify(d.detailImages.map(x => x.url)) + ',{maxHeight:2400,maxOut:6})');
    const images = (stitched.data || []).filter(u => typeof u === 'string' && /^data:image\/jpeg;base64,/.test(u));
    if (!images.length) return null;
    const parts = [];
    for (let i = 0; i < images.length; i += 3) {
      const res = await client.chat({purpose: 'summary', shopId, messages: [
        {role: 'system', content: '你是电商商品资料整理助手，只根据图片内容提取事实。'},
        {role: 'user', content: [{type: 'text', text: VISION_PROMPT + (i ? '\n（这是详情页的后半部分）' : '')}, ...images.slice(i, i + 3).map(url => ({type: 'image_url', image_url: {url}}))]}
      ]});
      const text = typeof res?.message?.content === 'string' ? res.message.content.trim() : '';
      if (text) parts.push(text);
    }
    if (!parts.length) return null;
    const merged = parts.map(splitKeywords);
    const keywords = [...new Set(merged.flatMap(x => x.keywords))].slice(0, 8);
    return merged.map(x => x.facts).filter(Boolean).join('\n').slice(0, 1500) + (keywords.length ? '\n' + KEYWORD_MARK + keywords.join('、') : '');
  }
  // 同步一家拼多多店。优先用任一买家会话 uid 调客服商品接口；暂无会话时退回商家后台商品列表。
  async function sync(shop, {limit = 30, vision = true, gapMs = 1500, onProgress = null, onEvent = null} = {}) {
    if (!shop || shop.platform !== 'pdd') throw new Error('不是拼多多店铺');
    const event = (name, data) => { if (typeof onEvent === 'function') { try { onEvent(name, data); } catch {} } };
    const list = await call(shop.id, 'window.__sp.collect()');
    const uid = (list.conversations || []).map(c => c && c.id).find(id => typeof id === 'string' && /^\d{1,40}$/.test(id));
    let catalog = [];
    let source = '';
    if (uid) {
      catalog = (await call(shop.id, 'window.__sp.catalog(' + JSON.stringify(uid) + ',5)')).data || [];
      source = 'session';
    } else {
      const fallback = await page(shop.id, 'typeof window.__sp?.mallCatalog==="function"?window.__sp.mallCatalog(2):null').catch(() => null);
      if (fallback && fallback.ok === true && Array.isArray(fallback.data)) catalog = fallback.data;
      else throw new Error('需要至少一个买家会话才能读取商品列表');
      source = 'mall';
    }
    event('product_sync.pdd_catalog', { source, count: catalog.length, limit });
    const slice = catalog.slice(0, Math.max(1, Math.min(100, limit)));
    const total = slice.length;
    let added = 0, updated = 0, unchanged = 0, failed = 0, summarized = 0, done = 0;
    for (const g of slice) {
      try {
        const d = (await call(shop.id, 'window.__sp.goodsDetail(' + JSON.stringify(g.goodsId) + ')')).data;
        const requestId = requestIdFor(shop.id, d.goodsId);
        if (!REQ.test(requestId)) { failed++; continue; }
        const rows = workspace.view(shop.id).knowledge || [];
        const prior = rows.find(x => x && x.requestId === requestId);
        let summary = prior ? priorSummary(prior.body, d.version) : null;
        if (!summary && vision) {
          try { summary = await summarize(shop.id, d); if (summary) summarized++; } catch (e) { log('详情页识图跳过：' + e.message); event('product_sync.pdd_summary_error', { goodsId: String(g.goodsId || '').slice(0, 40), error: String(e && e.message || e).slice(0, 300) }); }
        }
        const {keywords} = splitKeywords(summary);
        const title = ('商品：' + d.name).slice(0, 100), body = buildBody(d, summary), tags = tagsFor(d, keywords);
        if (!prior) {
          if (rows.length >= MAX_KNOWLEDGE) break;
          workspace.add(shop.id, 'knowledge', {requestId, title, body, tags});
          added++;
        } else if (prior.body !== body || prior.title !== title || (prior.tags || []).join(',') !== tags) {
          workspace.edit(shop.id, 'knowledge', prior.id, {title, body, tags, version: prior.version || 0});
          updated++;
        } else unchanged++;
      } catch (e) { failed++; log('商品同步跳过：' + e.message); event('product_sync.pdd_item_error', { goodsId: String(g.goodsId || '').slice(0, 40), error: String(e && e.message || e).slice(0, 300) }); }
      done++;
      if (typeof onProgress === 'function') {
        try { onProgress({done, total, added, updated, unchanged, failed}); } catch {}
      }
      await wait(gapMs);
    }
    return {ok: true, total: catalog.length, added, updated, unchanged, failed, summarized};
  }
  // 按商品 ID 取本地已同步的知识正文（买家正在浏览的商品直接放进上下文，不依赖关键词命中）。
  function knowledgeFor(shopId, goodsId) {
    const id = requestIdFor(shopId, String(goodsId || ''));
    const row = (workspace.view(shopId).knowledge || []).find(x => x && x.requestId === id && x.enabled !== false);
    return row ? {title: row.title, body: row.body} : null;
  }
  return {sync, knowledgeFor};
}
module.exports = {createPddCatalog, requestIdFor, buildBody, priorSummary, splitKeywords};

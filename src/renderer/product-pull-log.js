'use strict';
// 商品同步日志弹框：把账号级 JSON 日志按一次同步（trace）分组，并把常见事件翻译成可读的中文过程。
window.productPullLogUI = (() => {
  const TRIGGER = { manual: '手动同步', auto: '自动同步', onboarding: '首次登录同步', periodic: '定时同步' };
  const REASON = { not_connected: '官方页面未登录或已关闭', account_changed: '账号已切换' };
  const SOURCE = { color_api: 'halleyProductPage', ware_list: '备用商品列表接口' };
  const DIAG = { cache: '命中缓存', timeout: '等待超时', done: '读取完成', limit: '达到数量上限', 'paginate-off': '仅首屏', 'max-pages': '达到页数上限', 'no-next-page': '没有下一页', 'no-new-items': '翻页没有新商品' };
  const $ = id => document.getElementById(id);
  const p2 = n => String(n).padStart(2, '0');
  const node = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
  const num = v => (Number.isFinite(Number(v)) ? Number(v) : 0);
  const msOf = v => { const n = typeof v === 'number' ? v : Date.parse(v); return Number.isFinite(n) ? n : 0; };
  let seq = 0;
  let state = null;

  function clock(ms) { const d = new Date(ms); return p2(d.getHours()) + ':' + p2(d.getMinutes()) + ':' + p2(d.getSeconds()); }
  function stamp(ms) { const d = new Date(ms); return p2(d.getMonth() + 1) + '-' + p2(d.getDate()) + ' ' + clock(ms); }
  function duration(ms) {
    const n = Math.max(0, Number(ms) || 0);
    if (n < 1000) return Math.round(n) + 'ms';
    return (n / 1000).toFixed(n < 10000 ? 1 : 0) + 's';
  }
  function text(v) { return String(v == null ? '' : v).replace(/\s+/g, ' ').trim(); }
  function countText(e) {
    const out = [`共 ${num(e.total)} 件`, `新增 ${num(e.added)}`, `更新 ${num(e.updated)}`];
    if (e.skipped != null) out.push(`跳过 ${num(e.skipped)}`);
    if (e.unchanged != null) out.push(`未变化 ${num(e.unchanged)}`);
    if (num(e.failed)) out.push(`失败 ${num(e.failed)}`);
    if (num(e.summarized)) out.push(`识图 ${num(e.summarized)}`);
    return out.join(' · ');
  }
  function diagText(d) {
    if (!d || typeof d !== 'object') return '';
    const parts = [];
    if (d.reason) parts.push(DIAG[d.reason] || text(d.reason));
    if (d.openedGoodsTab === false) parts.push('未找到商品标签页');
    else if (d.openedGoodsTab) parts.push('已打开商品标签页');
    if (d.goodsRouted) parts.push('已切到商品路由');
    if (d.goodsTabError) parts.push(text(d.goodsTabError));
    if (d.timedOut) parts.push('等待超时');
    if (d.cacheHit) parts.push('命中缓存');
    if (Number.isFinite(Number(d.resultCount))) parts.push(`${num(d.resultCount)} 件缓存`);
    if (Number.isFinite(Number(d.elapsedMs))) parts.push(`用时 ${duration(d.elapsedMs)}`);
    return parts.join(' · ');
  }
  function errorText(e) { return e ? text(e) : '未知错误'; }

  function describeEntry(e, index) {
    const event = e && e.event || 'event';
    const d = e || {};
    switch (event) {
      case 'product_sync.start': {
        const bits = [TRIGGER[d.trigger] || d.trigger || '同步', `${num(d.maxItems)} 件上限`];
        if (d.live) bits.push('官方页面已连接');
        else if (d.sessionLive) bits.push('仅后台会话');
        else bits.push('官方页面未连接');
        if (d.venderId) bits.push('商家 ID ' + d.venderId);
        return { title: '开始同步商品', detail: bits.join(' · '), tone: 'info' };
      }
      case 'product_sync.blocked':
        return { title: '同步未开始', detail: REASON[d.reason] || text(d.reason) || '官方页面未登录或已关闭', tone: 'warn' };
      case 'product_sync.done': {
        const ms = Number(d.startedAt) && Number(d.finishedAt) ? Number(d.finishedAt) - Number(d.startedAt) : null;
        return { title: '同步完成', detail: countText(d) + (ms != null ? ' · 用时 ' + duration(ms) : ''), tone: 'ok' };
      }
      case 'product_sync.error':
        return { title: '同步失败', detail: errorText(d.error), tone: 'error' };
      case 'product_sync.page_request':
        return { title: '读取页面商品列表', detail: [`最多 ${num(d.limit)} 件`, d.refresh ? '刷新' : '', d.extraCount ? `附加 ${num(d.extraCount)} 件` : ''].filter(Boolean).join(' · '), tone: 'info' };
      case 'product_sync.page_response':
        if (d.ok) return { title: '页面商品列表返回', detail: `${num(d.count)} 件${d.diag ? ' · ' + diagText(d.diag) : ''}`, tone: 'info' };
        return { title: '页面商品列表读取失败', detail: errorText(d.error), tone: 'error' };
      case 'product_sync.api_exception':
        return { title: '京东主进程接口异常', detail: errorText(d.error), tone: 'error' };
      case 'product_sync.api_result':
        if (d.ok) return { title: '京东主进程接口返回', detail: [`${num(d.count)} 件`, d.source ? '来源 ' + (SOURCE[d.source] || d.source) : '', d.total != null ? `合计 ${num(d.total)}` : ''].filter(Boolean).join(' · '), tone: 'info' };
        return { title: '京东主进程接口失败', detail: errorText(d.error || d.code), tone: 'error' };
      case 'product_sync.capture_start':
        return { title: '启动咚咚商品响应监听', detail: d.started ? '已启动' : '未启动', tone: d.started ? 'info' : 'warn' };
      case 'product_sync.capture_error':
        return { title: '咚咚商品响应监听启动失败', detail: errorText(d.error), tone: 'warn' };
      case 'product_sync.capture_result':
        return { title: '响应监听捕获结果', detail: `捕获 ${num(d.captured)} 件`, tone: 'info' };
      case 'product_sync.capture_upsert':
        return { title: '监听捕获的商品补充入库', detail: countText(d), tone: 'info' };
      case 'product_sync.page_result': {
        const diag = diagText(d.diag);
        return { title: '页面侧同步结果', detail: `${countText(d)}${diag ? ' · ' + diag : ''}`, tone: 'info' };
      }
      case 'product_sync.page_skipped':
        return { title: '跳过页面侧同步', detail: d.sessionLive ? '仅后台会话，使用主进程接口结果' : (REASON[d.reason] || text(d.reason) || '官方页面不在线'), tone: 'info' };
      case 'product_sync.pdd_catalog':
        return { title: '获取到拼多多商品列表', detail: `${d.source === 'mall' ? '商家后台商品列表' : '会话商品接口'} · ${num(d.count)} 件${d.limit != null ? ' · 上限 ' + num(d.limit) + ' 件' : ''}`, tone: 'info' };
      case 'product_sync.pdd_item_error':
        return { title: `商品 ${d.goodsId || '—'} 处理失败`, detail: errorText(d.error), tone: 'warn' };
      case 'product_sync.pdd_summary_error':
        return { title: `商品 ${d.goodsId || '—'} 详情识图跳过`, detail: errorText(d.error), tone: 'warn' };
      case 'jd_api.products.start':
        return { title: '查询京东商品接口', detail: [`第 ${num(d.page)} 页`, `每页最多 ${num(d.size)} 件`, d.hasPin ? '已带 pin' : '未带 pin', d.keywordLen ? `关键词 ${d.keywordLen} 字` : ''].filter(Boolean).join(' · '), tone: 'info' };
      case 'jd_api.products.end':
        if (d.ok) return { title: '京东商品接口查询成功', detail: [`${num(d.count)} 件`, d.source ? SOURCE[d.source] || d.source : '', d.durationMs != null ? '用时 ' + duration(d.durationMs) : ''].filter(Boolean).join(' · '), tone: 'info' };
        return { title: '京东商品接口查询失败', detail: errorText(d.error || d.code), tone: 'error' };
      case 'jd_api.color.start':
        return { title: '请求 halleyProductPage', detail: '', tone: 'info' };
      case 'jd_api.ware.start':
        return { title: '请求备用商品列表接口', detail: '', tone: 'info' };
      case 'jd_api.color.error':
      case 'jd_api.ware.error':
        return { title: (event.includes('color') ? 'halleyProductPage' : '备用商品列表接口') + '调用异常', detail: errorText(d.error), tone: 'error' };
      case 'jd_api.color.response':
      case 'jd_api.ware.response': {
        const api = event.includes('color') ? 'halleyProductPage' : '备用商品列表接口';
        const httpOk = d.httpOk === true;
        const codeOk = d.code == null || String(d.code) === '0' || (event.includes('ware') && String(d.code) === '200');
        const bad = !httpOk || d.loginExpired || !codeOk || d.success === false;
        const bits = [`HTTP ${d.http == null ? '—' : d.http}`];
        if (d.code != null) bits.push('code ' + d.code);
        if (d.subCode != null && String(d.subCode) !== '0') bits.push('subCode ' + d.subCode);
        if (d.loginExpired) bits.push('登录已失效');
        if (d.message) bits.push(text(d.message));
        if (d.durationMs != null) bits.push(duration(d.durationMs));
        return { title: api + ' 返回', detail: bits.join(' · '), tone: bad ? 'error' : 'info' };
      }
      case 'jd_api.color.parsed':
      case 'jd_api.ware.parsed': {
        const api = event.includes('color') ? 'halleyProductPage' : '备用商品列表接口';
        return { title: `解析 ${api} 数据`, detail: `${text(d.rootShape || '未知结构')} · 原始 ${num(d.rawCount)} 条 · 合计 ${num(d.total)}`, tone: Number(d.rawCount) >= 0 ? 'info' : 'warn' };
      }
      case 'jd_api.color.normalized':
      case 'jd_api.ware.normalized':
        return { title: '清洗商品字段', detail: `原始 ${num(d.rawCount)} 条 → 保留 ${num(d.kept)} 条，丢弃 ${num(d.dropped)} 条`, tone: num(d.kept) ? 'info' : 'warn' };
      default:
        return { title: event, detail: '', tone: 'info', index };
    }
  }

  function groupEntries(entries) {
    const sorted = (Array.isArray(entries) ? entries.slice() : []).sort((a, b) => msOf(a.ts) - msOf(b.ts));
    const byTrace = new Map(), groups = [];
    for (const e of sorted) {
      const key = e && e.trace ? String(e.trace) : '__untraced__';
      let g = byTrace.get(key);
      if (!g) { g = { key, trace: e && e.trace || '', entries: [], start: msOf(e && e.ts), end: msOf(e && e.ts) }; byTrace.set(key, g); groups.push(g); }
      g.entries.push(e); g.start = Math.min(g.start, msOf(e && e.ts)); g.end = Math.max(g.end, msOf(e && e.ts));
    }
    for (const g of groups) finishGroup(g);
    groups.sort((a, b) => b.end - a.end);
    return groups;
  }

  function finishGroup(g) {
    let terminal = null;
    for (let i = g.entries.length - 1; i >= 0; i--) { if (['product_sync.done', 'product_sync.error', 'product_sync.blocked'].includes(g.entries[i].event)) { terminal = g.entries[i]; break; } }
    let trigger = '';
    for (const e of g.entries) if (e.trigger) { trigger = e.trigger; break; }
    g.triggerLabel = TRIGGER[trigger] || '';
    g.title = g.triggerLabel || (g.entries.some(e => String(e.event || '').startsWith('jd_api.')) ? '接口查询' : '同步记录');
    g.tone = 'info'; g.badge = `${g.entries.length} 条`; g.summary = '';
    const done = g.entries.slice().reverse().find(e => e.event === 'product_sync.done');
    const err = g.entries.slice().reverse().find(e => e.event === 'product_sync.error');
    if (terminal && terminal.event === 'product_sync.done') {
      g.tone = 'ok'; g.badge = '完成'; g.summary = countText(terminal);
      if (Number(terminal.startedAt) && Number(terminal.finishedAt)) g.summary += ' · ' + duration(Number(terminal.finishedAt) - Number(terminal.startedAt));
    } else if (terminal && terminal.event === 'product_sync.error') {
      g.tone = 'error'; g.badge = '失败'; g.summary = errorText(terminal.error);
    } else if (terminal && terminal.event === 'product_sync.blocked') {
      g.tone = 'warn'; g.badge = '未开始'; g.summary = REASON[terminal.reason] || text(terminal.reason) || '官方页面未登录或已关闭';
    } else if (done) {
      g.tone = 'ok'; g.badge = '完成'; g.summary = countText(done);
    } else if (err) {
      g.tone = 'error'; g.badge = '失败'; g.summary = errorText(err.error);
    } else {
      g.summary = '没有汇总结果，展开查看过程记录';
    }
    g.time = g.start; g.elapsed = Math.max(0, g.end - g.start);
  }

  function renderGroup(g, latest) {
    const wrap = node('details', 'pull-log-run');
    wrap.dataset.tone = g.tone;
    if (latest) wrap.open = true;
    const summary = node('summary', 'pull-log-run-head');
    summary.append(node('span', 'pull-log-run-dot'));
    summary.append(node('time', 'pull-log-run-time', stamp(g.time)));
    summary.append(node('span', 'pull-log-run-title', g.title));
    summary.append(node('span', 'pull-log-run-badge', g.badge));
    if (g.summary) summary.append(node('span', 'pull-log-run-summary', g.summary));
    summary.append(node('span', 'pull-log-run-chevron', '›'));
    wrap.append(summary);

    const list = node('ol', 'pull-log-events');
    for (const e of g.entries) {
      const desc = describeEntry(e);
      const item = node('li', 'pull-log-item');
      item.dataset.tone = desc.tone;
      const dot = node('span', 'pull-log-dot'); dot.setAttribute('aria-hidden', 'true');
      const main = node('div', 'pull-log-item-main');
      const top = node('div', 'pull-log-item-top');
      top.append(node('strong', 'pull-log-item-title', desc.title), node('time', 'pull-log-item-time', clock(msOf(e.ts))));
      main.append(top);
      if (desc.detail) main.append(node('p', 'pull-log-item-detail', desc.detail));
      const raw = node('details', 'pull-log-raw');
      raw.append(node('summary', '', `原始字段 · ${e.event || 'event'}`));
      let pretty = '';
      try { const copy = { ...e }; delete copy.ts; delete copy.event; pretty = JSON.stringify(copy, null, 2); } catch { pretty = String(e); }
      raw.append(node('pre', '', pretty));
      main.append(raw);
      item.append(dot, main);
      list.append(item);
    }
    wrap.append(list);
    return wrap;
  }

  function paint(data) {
    const body = $('pull-log-body'), title = $('pull-log-title'), subtitle = $('pull-log-subtitle');
    const shop = data && data.shop || {};
    if (title) title.textContent = '商品同步日志';
    if (subtitle) subtitle.textContent = [shop.name, shop.platformName].filter(Boolean).join(' · ') || '本店';
    const entries = Array.isArray(data && data.entries) ? data.entries : [];
    const bounds = data && data.limits || {};
    const count = num(bounds.maxEntries) ? num(bounds.maxEntries) : '—';
    const kb = num(bounds.maxBytes) ? Math.round(num(bounds.maxBytes) / 1024) + 'KB' : '—';
    const footer = $('pull-log-retention');
    if (footer) footer.textContent = `本店 ${entries.length} 条 · 账号共保存 ${num(data && data.stored)} 条 / ${count} 条 · ${num(data && data.bytes)} 字节 / ${kb}`;
    setClearAction(entries.length > 0);
    if (!body) return;
    body.replaceChildren();
    body.setAttribute('aria-busy', 'false');
    if (!entries.length) {
      const empty = node('div', 'pull-log-empty');
      empty.append(node('strong', '', '还没有本店的商品同步记录'));
      empty.append(node('span', '', '关闭后点「同步商品」，再回来查看。'));
      body.append(empty);
      return;
    }
    const helper = node('p', 'pull-log-legend', '按最近一次同步分组；最新一组默认展开。时间均为本机时间。');
    body.append(helper);
    const groups = groupEntries(entries);
    groups.forEach((g, i) => body.append(renderGroup(g, i === 0)));
  }

  function setClearAction(enabled) {
    const clear = $('pull-log-clear');
    if (clear) { clear.disabled = !enabled; clear.hidden = !enabled; }
  }
  function showLoading() {
    const body = $('pull-log-body'); if (!body) return;
    setClearAction(false);
    const footer = $('pull-log-retention'); if (footer) footer.textContent = '正在读取…';
    body.replaceChildren(node('div', 'pull-log-empty', '正在读取同步日志…'));
    body.setAttribute('aria-busy', 'true');
  }
  function showError(e) {
    const body = $('pull-log-body'); if (!body) return;
    setClearAction(false);
    const footer = $('pull-log-retention'); if (footer) footer.textContent = '';
    body.replaceChildren(node('div', 'pull-log-empty pull-log-error', '同步日志读取失败：' + String(e && e.message || e || '未知错误').replace(/^Error invoking remote method '[^']+': (Error: )?/u, '')));
    body.setAttribute('aria-busy', 'false');
  }

  async function open(shopId) {
    const dlg = $('product-pull-log-dialog'); if (!dlg) return false;
    if (!dlg.open) dlg.showModal();
    const my = ++seq; state = { shopId };
    showLoading();
    const title = $('pull-log-title'), subtitle = $('pull-log-subtitle'); if (title) title.textContent = '商品同步日志'; if (subtitle) subtitle.textContent = '';
    try {
      const data = await window.yike.productPullLog({ shopId });
      if (my !== seq) return false;
      state = { shopId, data }; paint(data || {});
      return true;
    } catch (e) { if (my === seq) showError(e); return false; }
  }

  async function clearCurrent() {
    const shopId = state && state.shopId; if (!shopId) return;
    const dlg = $('product-pull-log-dialog');
    let yes = false;
    if (window.ykUI && typeof window.ykUI.confirm === 'function') yes = await window.ykUI.confirm('清空本店商品同步日志？\n· 只删除日志，不影响商品知识\n· 操作不可恢复', { ok: '清空', danger: true });
    else yes = window.confirm('清空本店商品同步日志？');
    if (!yes) return;
    const btn = $('pull-log-clear'); if (btn) btn.disabled = true;
    try {
      await window.yike.clearProductPullLog({ shopId });
      if (dlg && dlg.open) await open(shopId);
    } catch (e) { showError(e); }
    finally { if (btn) btn.disabled = false; }
  }

  function close() { const dlg = $('product-pull-log-dialog'); if (dlg && dlg.open) dlg.close(); }

  function bind() {
    const dlg = $('product-pull-log-dialog'); if (!dlg) return;
    const x = $('pull-log-close'), done = $('pull-log-done'), clear = $('pull-log-clear');
    if (x) x.onclick = close; if (done) done.onclick = close; if (clear) clear.onclick = () => void clearCurrent();
    dlg.addEventListener('close', () => { seq++; });
  }
  bind();

  return { open, close, groupEntries, describeEntry };
})();

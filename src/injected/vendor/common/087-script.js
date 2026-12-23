/*
 * vendor: 来自智客AI v3.0.75 的注入脚本（逆向提取，仅内部研究用）
 * 原始片段: 087-script.js (1930 字符)
 * 分组: common
 * 由 scripts/vendorize.js 自动导入，请勿手工修改。
 */
(async () => {
  const SEND = true;                      // ← 改成 true 才会真的发卡片给当前会话买家
  const GOODS_ID = '3552589825045599428';  // ← 要发别的商品就改这里

  const log = (...a) => console.log('%c[商品卡片验证]', 'color:#0a0', ...a);

  const reqs = [];
  for (const k of Object.keys(window)) {
    let v; try { v = window[k]; } catch (e) { continue; }
    if (!Array.isArray(v) || typeof v.push !== 'function') continue;
    let got = null;
    try { v.push([[('zk_goods_' + Date.now() + '_' + k)], {}, r => { got = r; }]); } catch (e) {}
    if (typeof got === 'function') reqs.push(got);
  }
  log('运行时数 =', reqs.length);

  // 按导出形状找: store(_2 + conversationsInfo) 和 im(有 sendGoodsCard)
  let im = null, store = null;
  for (const req of reqs) {
    let cache; try { cache = req.c; } catch (e) { continue; }
    if (!cache) continue;
    for (const id of Object.keys(cache)) {
      let ex; try { ex = cache[id] && cache[id].exports; } catch (e) { continue; }
      if (!ex) continue;
      [ex, ex.default].forEach(o => {
        if (!o || typeof o !== 'object') return;
        if (!im && o.im && typeof o.im.sendGoodsCard === 'function') im = o.im;
        if (!store && typeof o._2 === 'function') { let s = null; try { s = o._2(x => x); } catch (e) {} if (s && s.conversationsInfo) store = o; }
      });
    }
  }
  if (!im || !store) { log('没找到 im/store', !!im, !!store); return; }
  log('im.sendGoodsCard =', typeof im.sendGoodsCard, ' | store._2 =', typeof store._2);

  const cid = store._2(s => s.conversationsInfo.currentConversation?.id);
  log('当前会话 id =', cid || '(无, 先点开一个会话)');
  if (!cid) return;

  if (!SEND) { log('SEND=false: 只探测不发送。把 SEND 改成 true 就会真发卡片给上面这个会话的买家。'); return; }

  if (im.initialized) await im.initialized;
  await im.sendGoodsCard(cid, GOODS_ID, { messageExtra: { robot_recommend: '1' } });
  log('已发送 ✓  goodsId=' + GOODS_ID + '  conversationId=' + cid);
})();
/*
 * vendor: 来自智客AI v3.0.75 的注入脚本（逆向提取，仅内部研究用）
 * 原始片段: 119-window..js (686 字符)
 * 分组: taobao
 * 由 scripts/vendorize.js 自动导入，请勿手工修改。
 */
(async () => {
  const uid = window.customeruid;
  const goodsId = '123456789'; // 改成目标商品ID
  const goodsType = '1';       // 20 就走 guide 卡

  if (!uid) throw new Error('先选中会话');

  const guide = String(goodsType) === '20';
  const res = await fetch(
    guide ? '/latitude/goods/sendGuidePrescribeCard' : '/plateau/message/send/mallGoodsCard',
    {
      method: 'POST',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json;charset=UTF-8',
        'X-Requested-With': 'XMLHttpRequest'
      },
      body: JSON.stringify(guide ? { uid, goodsId } : { uid, goods_id: goodsId })
    }
  );

  console.log(await res.text());
})();
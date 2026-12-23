/*
 * vendor: 来自智客AI v3.0.75 的注入脚本（逆向提取，仅内部研究用）
 * 原始片段: 073-window..js (3315 字符)
 * 分组: common
 * 由 scripts/vendorize.js 自动导入，请勿手工修改。
 */
(() => {
  const SHOP_NAME = '千欣优选工厂';

  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const norm = s => String(s || '').replace(/\s+/g, '').trim();

  function visible(el) {
    if (!el) return false;
    const r = el.getBoundingClientRect();
    const s = getComputedStyle(el);
    return r.width > 0 && r.height > 0 && s.display !== 'none' && s.visibility !== 'hidden';
  }

  function isScrollable(el) {
    if (!el || el === document.body || el === document.documentElement) return false;
    const s = getComputedStyle(el);
    return el.scrollHeight > el.clientHeight + 20 &&
      ['auto', 'scroll', 'overlay'].includes(s.overflowY);
  }

  function realClick(el) {
    if (!el) return false;

    el.scrollIntoView({ block: 'center', inline: 'center' });

    const r = el.getBoundingClientRect();
    const x = r.left + r.width / 2;
    const y = r.top + r.height / 2;

    const hit = document.elementFromPoint(x, y) || el;
    const target = hit.closest('button,a,[role="button"],[role="option"],li,[class*="item"],[class*="shop"]') || hit;

    ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click'].forEach(type => {
      target.dispatchEvent(new MouseEvent(type, {
        bubbles: true,
        cancelable: true,
        clientX: x,
        clientY: y,
        view: window
      }));
    });

    return true;
  }

  function hasChooseShopPage() {
    return Array.from(document.querySelectorAll('body *'))
      .some(el => visible(el) && norm(el.innerText || el.textContent).includes('请选择店铺'));
  }

  function findShopRow() {
    const list = Array.from(document.querySelectorAll('body *'))
      .filter(el => {
        if (!visible(el)) return false;

        const text = norm(el.innerText || el.textContent);
        if (!text.includes(SHOP_NAME)) return false;

        // 关键：排除外层容器，只要最里面那一行
        const childHasSameText = Array.from(el.children || [])
          .some(child => norm(child.innerText || child.textContent).includes(SHOP_NAME));

        return !childHasSameText;
      });

    return list
      .sort((a, b) => {
        const ra = a.getBoundingClientRect();
        const rb = b.getBoundingClientRect();
        return (ra.width * ra.height) - (rb.width * rb.height);
      })[0];
  }

  function getScrollBoxes() {
    return Array.from(document.querySelectorAll('body *'))
      .filter(el => visible(el) && isScrollable(el))
      .sort((a, b) => b.clientHeight - a.clientHeight);
  }

  async function selectShop() {
    for (let i = 0; i < 120; i++) {
      if (!hasChooseShopPage()) {
        await sleep(500);
        continue;
      }

      const row = findShopRow();
      if (row) {
        row.scrollIntoView({ block: 'center', inline: 'center' });
        await sleep(300);
        realClick(row);
        console.log('已真实点击店铺行:', SHOP_NAME, row);
        return true;
      }

      const boxes = getScrollBoxes();

      if (boxes.length) {
        boxes.forEach(box => {
          box.scrollTop += Math.max(200, box.clientHeight * 0.8);
        });
      } else {
        window.scrollBy(0, 400);
      }

      await sleep(300);
    }

    console.log('没有找到店铺:', SHOP_NAME);
    return false;
  }

  selectShop();
})();
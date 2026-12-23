/*
 * vendor: 来自智客AI v3.0.75 的注入脚本（逆向提取，仅内部研究用）
 * 原始片段: 010-script.js (1749 字符)
 * 分组: common
 * 由 scripts/vendorize.js 自动导入，请勿手工修改。
 */
(function () {
  function norm(s) {
    return (s || '').replace(/\s+/g, '').trim();
  }

  function clickEl(el) {
    if (!el) return false;
    el.scrollIntoView({ block: 'center', inline: 'center' });
    var r = el.getBoundingClientRect();
    var opt = {
      bubbles: true,
      cancelable: true,
      view: window,
      clientX: r.left + r.width / 2,
      clientY: r.top + r.height / 2
    };
    el.dispatchEvent(new MouseEvent('mousedown', opt));
    el.dispatchEvent(new MouseEvent('mouseup', opt));
    el.dispatchEvent(new MouseEvent('click', opt));
    if (typeof el.click === 'function') el.click();
    return true;
  }

  function getDocs() {
    var docs = [document];
    Array.from(document.querySelectorAll('iframe')).forEach(function (f) {
      try {
        if (f.contentDocument) docs.push(f.contentDocument);
      } catch (e) {}
    });
    return docs;
  }

  function findGoodsTab(doc) {
    return Array.from(doc.querySelectorAll('div.tab .tab-item a'))
      .find(function (el) {
        var t = norm(el.innerText || el.textContent);
        var href = el.getAttribute('href') || el.href || '';
        return t === '商品' || /\/newGoods(?:[?#]|$)/.test(href);
      });
  }

  for (var i = 0; i < 3; i++) {
    if (document.querySelector('div.goods')) return '1';
  }

  for (var d = 0; d < getDocs().length; d++) {
    var doc = getDocs()[d];
    var el = findGoodsTab(doc);
    if (el) {
      clickEl(el);
      return '1';
    }
  }

  try {
    var app = document.querySelector('#app');
    var vm = app && app.__vue__;
    if (vm && vm.$router) {
      vm.$router.push('/newGoods');
      return '1';
    }
  } catch (e) {}

  return '0';
})()
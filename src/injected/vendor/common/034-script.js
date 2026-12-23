/*
 * vendor: 来自智客AI v3.0.75 的注入脚本（逆向提取，仅内部研究用）
 * 原始片段: 034-script.js (920 字符)
 * 分组: common
 * 由 scripts/vendorize.js 自动导入，请勿手工修改。
 */
(function () {
  function clickTab(n, next) {
    var sel = "#app > div > div.app-content > div.route-wrap > div > div.farmer-app > div > div.farmer-chat__right > div.im-chat-tool > div.new-right-panel > div > div.d-tabs.d-tabs-top.right-panel-delight-tabs > div.d-tabs-nav-horizontal > div > div > div:nth-child(" + n + ") h6";
    var el = document.querySelector(sel);
    if (!el) return setTimeout(function () { clickTab(n, next); }, 200);

    var r = el.getBoundingClientRect();
    var opt = {
      bubbles: true,
      cancelable: true,
      clientX: r.left + r.width / 2,
      clientY: r.top + r.height / 2
    };

    el.dispatchEvent(new PointerEvent('pointerdown', opt));
    el.dispatchEvent(new PointerEvent('pointerup', opt));
    el.dispatchEvent(new MouseEvent('click', opt));

    if (next) setTimeout(next, 500);
  }

  clickTab(2, function () {
    clickTab(1);
  });
})();
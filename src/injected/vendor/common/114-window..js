/*
 * vendor: 来自智客AI v3.0.75 的注入脚本（逆向提取，仅内部研究用）
 * 原始片段: 114-window..js (1292 字符)
 * 分组: common
 * 由 scripts/vendorize.js 自动导入，请勿手工修改。
 */
(function () {
  var title = "买家申请修改为新地址";
  var agree = "同意修改";

  function finish(value) {
    value = String(value);
    window.__pddAddressResult = value;
    return value;
  }

  var titleEls = Array.from(document.querySelectorAll("*")).filter(function (el) {
    return el.offsetParent !== null &&
      el.textContent.trim() === title &&
      !Array.from(el.children).some(function (child) {
        return child.textContent.trim() === title;
      });
  });

  if (!titleEls.length) {
    return finish("0");
  }

  var titleEl = titleEls[titleEls.length - 1];
  var current = titleEl;
  var button = null;

  for (var i = 0; i < 20 && current; i++) {
    var buttons = Array.from(current.querySelectorAll(
      "button, [role='button'], a, div, span"
    ));

    button = buttons.find(function (el) {
      return el.offsetParent !== null &&
        el.textContent.trim() === agree &&
        !Array.from(el.children).some(function (child) {
          return child.textContent.trim() === agree;
        });
    });

    if (button) break;
    current = current.parentElement;
  }

  if (!button) {
    return finish("1");
  }

  try {
    button.click();
    return finish("2");
  } catch (e) {
    return finish("1");
  }
})()
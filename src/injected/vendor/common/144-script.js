/*
 * vendor: 来自智客AI v3.0.75 的注入脚本（逆向提取，仅内部研究用）
 * 原始片段: 144-script.js (822 字符)
 * 分组: common
 * 由 scripts/vendorize.js 自动导入，请勿手工修改。
 */
setTimeout(() => {
  function fullClick(el) {
    el.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true, view: window }));
    el.dispatchEvent(new MouseEvent('mouseup', { bubbles: true, cancelable: true, view: window }));
    el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, view: window }));
  }
  function isShow(el) {
    if (!el) return false;
    const rect = el.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0;
  }

  // 先找备注按钮
  let addLink = document.querySelector('.btn-wrap a.kf-link');
  if (addLink && isShow(addLink)) {
    fullClick(addLink);
    return;
  }
  // 再找修改按钮
  let editLink = document.querySelector('.notes-row a.kf-link');
  if (editLink && isShow(editLink)) {
    fullClick(editLink);
  }
}, 300)
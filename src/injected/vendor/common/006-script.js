/*
 * vendor: 来自智客AI v3.0.75 的注入脚本（逆向提取，仅内部研究用）
 * 原始片段: 006-script.js (523 字符)
 * 分组: common
 * 由 scripts/vendorize.js 自动导入，请勿手工修改。
 */
// 第一个元素
const el1 = document.querySelector("body > div:nth-child(6) > div > div > div:nth-child(1) > span.menu-item-icon > img");
if (el1) {
  const rect = el1.getBoundingClientRect();
  const opt = {
    bubbles: true,
    cancelable: true,
    composed: true,
    clientX: rect.left + rect.width / 2,
    clientY: rect.top + rect.height / 2
  };
  el1.dispatchEvent(new MouseEvent('mousedown', opt));
  el1.dispatchEvent(new MouseEvent('mouseup', opt));
  el1.dispatchEvent(new MouseEvent('click', opt));
}
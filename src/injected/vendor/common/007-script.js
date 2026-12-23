/*
 * vendor: 来自智客AI v3.0.75 的注入脚本（逆向提取，仅内部研究用）
 * 原始片段: 007-script.js (535 字符)
 * 分组: common
 * 由 scripts/vendorize.js 自动导入，请勿手工修改。
 */
const elImg = document.querySelector("#t-body_header > div > div:nth-child(1) > div.user-status-wrap.ehead-user-status > div > img");
if (elImg) {
  const rect = elImg.getBoundingClientRect();
  const opt = {
    bubbles: true,
    cancelable: true,
    composed: true,
    clientX: rect.left + rect.width / 2,
    clientY: rect.top + rect.height / 2
  };
  elImg.dispatchEvent(new MouseEvent('mousedown', opt));
  elImg.dispatchEvent(new MouseEvent('mouseup', opt));
  elImg.dispatchEvent(new MouseEvent('click', opt));
}
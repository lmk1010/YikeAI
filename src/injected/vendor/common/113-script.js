/*
 * vendor: 来自智客AI v3.0.75 的注入脚本（逆向提取，仅内部研究用）
 * 原始片段: 113-script.js (572 字符)
 * 分组: common
 * 由 scripts/vendorize.js 自动导入，请勿手工修改。
 */
(() => {
  const hasAccountLogin = Array.from(document.querySelectorAll('button, div, span, a'))
    .some(el => {
      const text = (el.innerText || el.textContent || '').replace(/\s+/g, '');
      const rect = el.getBoundingClientRect();
      return text.includes('账号登录') && rect.width > 0 && rect.height > 0;
    });

  const hasLoginInput =
    !!document.querySelector('#usernameId') ||
    !!document.querySelector('#passwordId') ||
    !!document.querySelector('input[type="password"]');

  return hasAccountLogin || hasLoginInput ? '1' : '0';
})();
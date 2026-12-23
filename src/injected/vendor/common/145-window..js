/*
 * vendor: 来自智客AI v3.0.75 的注入脚本（逆向提取，仅内部研究用）
 * 原始片段: 145-window..js (919 字符)
 * 分组: common
 * 由 scripts/vendorize.js 自动导入，请勿手工修改。
 */
(function(){
  setTimeout(() => {
    let success = 0;
    // 1. 输入文字
    const ta = document.querySelector('.order-notes-popup-content .weui-desktop-form__textarea');
    if (ta) {
      ta.focus();
      ta.select();
      ta.value = '112233';
      ta.dispatchEvent(new InputEvent('input', { bubbles: true }));
      ta.dispatchEvent(new Event('change', { bubbles: true }));
      // 2. 点击确定
      const confirmBtn = document.querySelector('.order-notes-popup-content .weui-desktop-btn_primary');
      if (confirmBtn) {
        confirmBtn.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true, view: window }));
        confirmBtn.dispatchEvent(new MouseEvent('mouseup', { bubbles: true, cancelable: true, view: window }));
        confirmBtn.click();
        success = 1;
      }
    }
    window.resultFlag = success;
  }, 300);
  return window.resultFlag ?? '0';
})()
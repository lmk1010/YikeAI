/*
 * vendor: 来自智客AI v3.0.75 的注入脚本（逆向提取，仅内部研究用）
 * 原始片段: 115-script.js (3228 字符)
 * 分组: common
 * 由 scripts/vendorize.js 自动导入，请勿手工修改。
 */
(async () => {
  const USER = '1856775';
  const PASSWORD = '******';
  const sleep = ms => new Promise(r => setTimeout(r, ms));

  function visible(el) {
    if (!el) return false;
    const r = el.getBoundingClientRect();
    const s = getComputedStyle(el);
    return r.width > 0 && r.height > 0 && s.display !== 'none' && s.visibility !== 'hidden';
  }

  function setValue(el, value) {
    el.focus();

    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
    setter ? setter.call(el, value) : (el.value = value);

    el.dispatchEvent(new InputEvent('input', {
      bubbles: true,
      cancelable: true,
      inputType: 'insertText',
      data: value
    }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
    el.dispatchEvent(new Event('blur', { bubbles: true }));
  }

  function realClick(el) {
    if (!el) return false;

    el.scrollIntoView({ block: 'center', inline: 'center' });

    const r = el.getBoundingClientRect();
    const x = r.left + r.width / 2;
    const y = r.top + r.height / 2;

    ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click'].forEach(type => {
      el.dispatchEvent(new MouseEvent(type, {
        bubbles: true,
        cancelable: true,
        clientX: x,
        clientY: y,
        view: window
      }));
    });

    return true;
  }

  function clickAccountLogin() {
    const tabs = Array.from(document.querySelectorAll('button, div, span, a'))
      .filter(visible);

    const accountTab = tabs.find(el => {
      const text = (el.innerText || el.textContent || '').replace(/\s+/g, '');
      return text.includes('账号登录');
    });

    return realClick(accountTab);
  }

  function getUserInput() {
    return document.querySelector('#usernameId') ||
      Array.from(document.querySelectorAll('input'))
        .filter(visible)
        .find(el => el.type !== 'password' && el.type !== 'hidden');
  }

  function getPassInput() {
    return document.querySelector('#passwordId') ||
      Array.from(document.querySelectorAll('input'))
        .filter(visible)
        .find(el => el.type === 'password');
  }

  function getLoginButton() {
    const all = Array.from(document.querySelectorAll('button, div[class*="BTN"], span'))
      .filter(visible);

    return all.find(el => {
      const text = (el.innerText || el.textContent || '').replace(/\s+/g, '');
      return text === '登录';
    }) || document.querySelector('.BTN_outerWrapper_5-155-0.BTN_danger_5-155-0.BTN_large_5-155-0.BTN_outerWrapperBtn_5-155-0')
       || document.querySelector('.BTN_outerWrapper_5-95-0.BTN_danger_5-95-0.BTN_large_5-95-0.BTN_outerWrapperBtn_5-95-0');
  }

  clickAccountLogin();
  await sleep(800);

  const userEl = getUserInput();
  const passEl = getPassInput();

  if (!userEl || !passEl) return '0';

  setValue(userEl, USER);
  await sleep(300);

  setValue(passEl, PASSWORD);
  await sleep(500);

  if (userEl.value !== USER || passEl.value !== PASSWORD) return '0';

  const loginBtn = getLoginButton();
  if (!loginBtn) return '0';

  await sleep(800);
  realClick(loginBtn);

  return '1';
})();
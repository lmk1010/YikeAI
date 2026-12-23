/*
 * vendor: 来自智客AI v3.0.75 的注入脚本（逆向提取，仅内部研究用）
 * 原始片段: 076-script.js (3601 字符)
 * 分组: common
 * 由 scripts/vendorize.js 自动导入，请勿手工修改。
 */
(() => {
  const EMAIL = '856210';
  const PASSWORD = '201314';

  function norm(s) {
    return (s || '').replace(/\s+/g, '');
  }

  function sleep(ms) {
    return new Promise(r => setTimeout(r, ms));
  }

  function realClick(el) {
    if (!el) return false;
    const t = el.closest('button,a,label,[role="button"],div,span') || el;
    t.scrollIntoView({ block: 'center', inline: 'center' });
    ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click'].forEach(type => {
      t.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, view: window }));
    });
    if (typeof t.click === 'function') t.click();
    return true;
  }

  function setValue(el, value) {
    if (!el) return;
    const desc = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value');
    if (desc && desc.set) desc.set.call(el, value);
    else el.value = value;
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  }

  function findTextNode(text) {
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    let node;
    while ((node = walker.nextNode())) {
      if (norm(node.nodeValue).includes(norm(text))) return node;
    }
    return null;
  }

  function switchToEmail() {
    if (document.querySelector('input[name="email"]')) return true;

    const node = findTextNode('邮箱登录');
    if (!node) return false;

    let el = node.parentElement;
    for (let i = 0; el && i < 6; i++, el = el.parentElement) {
      realClick(el);
      if (document.querySelector('input[name="email"]')) return true;
    }

    return !!document.querySelector('input[name="email"]');
  }

  function fillForm() {
    const emailEl = document.querySelector('input[name="email"]');
    const passEl = document.querySelector('input[name="password"]');
    if (!emailEl || !passEl) return false;

    setValue(emailEl, EMAIL);
    setValue(passEl, PASSWORD);
    return true;
  }

  function checkAgree() {
    const textNode = findTextNode('登录即代表同意');
    if (!textNode) return false;

    let el = textNode.parentElement;
    for (let i = 0; el && i < 5; i++, el = el.parentElement) {
      const box = el.querySelector?.('input[type="checkbox"]');
      if (box && !box.checked) {
        realClick(box);
        box.click?.();
        if (box.checked) return true;
      }
    }

    const label = textNode.parentElement?.closest('label') || textNode.parentElement;
    if (label) realClick(label);

    const box = document.querySelector('input[type="checkbox"]');
    if (box && !box.checked) {
      realClick(box);
      box.click?.();
      box.dispatchEvent(new Event('input', { bubbles: true }));
      box.dispatchEvent(new Event('change', { bubbles: true }));
    }

    return !!box ? box.checked : true;
  }

  function clickLogin() {
    const btn =
      document.querySelector('#ecomLoginForm button[type="submit"]') ||
      Array.from(document.querySelectorAll('button')).find(el =>
        norm(el.innerText || el.textContent).includes('登录')
      );
    realClick(btn);
  }

  async function run() {
    for (let i = 0; i < 20; i++) {
      if (switchToEmail()) break;
      await sleep(300);
    }

    for (let i = 0; i < 20; i++) {
      if (fillForm()) break;
      await sleep(300);
    }

    for (let i = 0; i < 10; i++) {
      if (checkAgree()) break;
      await sleep(200);
    }

    await sleep(300);
    clickLogin();
  }

  run();
})();
'use strict';

/**
 * 全平台适配验证：不写 7 个 HTML，而是按 presets.json 里的真实选择器
 * 动态构造最小 DOM，逐个平台跑 采集 / 消息 / 发送 / 队列。
 *
 * 选择器来自 vendor 脚本（他们的 querySelector 调用），所以验证的是
 * "在他们的页面结构下，我们的适配器能不能取到数据"。
 */

const fs = require('fs');
const path = require('path');
const assert = require('assert');
const { JSDOM, VirtualConsole } = require('jsdom');

const ADAPTER = path.join(__dirname, '../src/injected/pdd.js');
const VENDOR = path.join(__dirname, '../src/injected/vendor.bundle.js');
// vendor 片段里的异步异常在浏览器里只是 console 报错，这里同样不当作测试失败
process.on('unhandledRejection', () => {});
process.on('uncaughtException', (e) => { console.log('  (页面异步异常已忽略:', e.message, ')'); });

const PRESETS = JSON.parse(fs.readFileSync(path.join(__dirname, '../src/injected/presets.json'), 'utf8'));

const PLATFORMS = ['pdd', 'douyin', 'xhs', 'kuaishou', 'jd', 'taobao', 'wechat'];

/** 把一条 CSS 选择器降成"能匹配它的最小元素"的 HTML 片段。 */
function elementFor(selector, index, text, extra = '') {
  // 组合选择器（如 ul.msg-list > li.onemsg）：最内层承载文本与属性，外层逐级包裹。
  const parts = selector.trim().split(/\s*>\s*|\s+/).filter(Boolean);
  if (parts.length > 1) {
    return parts.slice(0, -1).reverse().reduce((html, part) => elementFor(part, index, html), elementFor(parts[parts.length - 1], index, text, extra));
  }
  // #id 选择器：造一个带该 id 的输入框，否则 querySelector 永远取不到
  const idm = /^#([\w-]+)$/.exec(selector.trim());
  if (idm) return `<textarea id="${idm[1]}" data-sp-input></textarea>`;
  const tag = (selector.match(/^([a-z][a-z0-9]*)/i) || [, 'div'])[1];
  const classes = [...selector.matchAll(/\.([\w-]+)/g)].map((m) => m[1]);
  // [class*="conversation"] 这类选择器要求元素带对应 class
  for (const m of selector.matchAll(/\[class\*=["']?([\w-]+)["']?\]/g)) classes.push(m[1]);

  const attrs = [];
  // 处理 [attr="v"] 与 [attr*="v"]/[attr^="v"] 两种写法
  for (const m of selector.matchAll(/\[([\w-]+)(?:\s*[\^*$~|]?=\s*["']?([^\]"']*)["']?)?\]/g)) {
    const name = m[1];
    if (name === 'class') continue;
    attrs.push([name, m[2] === undefined ? `v${index}` : m[2]]);
  }

  const attrText = attrs.map(([k, v]) => ` ${k}="${v}"`).join('') + extra;
  const classText = classes.length ? ` class="${classes.join(' ')}"` : '';

  if (tag === 'textarea' || tag === 'input') {
    return `<textarea data-sp-input${attrText}${classText}></textarea>`;
  }
  if (tag === 'button') {
    return `<button data-sp-send${attrText}${classText}>发送</button>`;
  }
  return `<${tag}${classText}${attrText}>${text}</${tag}>`;
}

function first(list, fallback) {
  return Array.isArray(list) && list.length ? list[0] : fallback;
}

async function runPlatform(platform) {
  const p = PRESETS[platform];
  assert.ok(p, platform + ' 没有预设');

  const convSel = first(p.convItem, '[data-sp="conv"]');
  const msgSel = first(p.msgItem, '.msg-item');
  const inputSel = first(p.input, 'textarea');
  const sendSel = first(p.sendBtn, 'button.send');

  const convs = [
    elementFor(convSel, 1, '买家甲', ' data-uid="c1"'),
    elementFor(convSel, 2, '买家乙', ' data-uid="c2"')
  ].join('');
  const msgs = [
    elementFor(msgSel, 1, '这个还有货吗'),
    elementFor(msgSel, 2, '在的，今天下单明天发')
  ].join('');

  const html = `<!DOCTYPE html><html><body>
    <div id="convs">${convs}</div>
    <div id="msgs" data-chat-id="c1">${msgs}</div>
    <div id="composer">${elementFor(inputSel, 9, '')}${elementFor(sendSel, 9, '')}</div>
  </body></html>`;

  const dom = new JSDOM(html, {
    runScripts: 'dangerously',
    pretendToBeVisual: true,
    url: 'https://example.com/',
    // vendor 片段在页面里报错只应进 console，不应打断测试
    virtualConsole: new VirtualConsole()
  });
  const win = dom.window;
  // vendor 片段会挂 setTimeout 抛错（缺选中会话等），页面里只是 console 报错；
  // jsdom 默认会把它抛到进程，这里按浏览器行为吞掉。
  win.addEventListener('error', (ev) => ev.preventDefault());
  win.addEventListener('unhandledrejection', (ev) => ev.preventDefault());

  // 平台标记，让 convTitle 走 title 文本兜底
  win.__YIKE_PLATFORM = platform;
  win.__YIKE_SELECTORS = p;

  try {
    win.eval(fs.readFileSync(VENDOR, 'utf8'));
  } catch (e) {
    console.log('  (vendor bundle 跳过:', e.message, ')');
  }

  // 与 channel-view 一致：先加载公共组与当前平台组
  try {
    if (win.__yikeVendor) { win.__yikeVendor.load('common'); win.__yikeVendor.load(platform); }
  } catch (e) { console.log('  (vendor load 跳过:', e.message, ')'); }

  const injected = win.eval(fs.readFileSync(ADAPTER, 'utf8'));
  assert.ok(/^ok:|already/.test(String(injected)), '适配器注入失败: ' + injected);

  const sp = win.__sp;
  assert.ok(typeof sp.capabilities === 'function', '适配器缺少 capabilities()');
  const caps = sp.capabilities();
  assert.ok(caps && typeof caps === 'object', 'capabilities 返回异常');
  if (platform === 'pdd') {
    assert.ok(caps.aftersale, '拼多多售后模块未初始化');
    assert.ok(caps.guard, '拼多多弹窗守卫未初始化');
    const as = sp.aftersale();
    for (const m of ['inspect', 'apply', 'refund', 'returnRefund', 'replenishment', 'exchange', 'repair']) {
      assert.strictEqual(typeof as[m], 'function', '售后缺少动作: ' + m);
    }
    assert.ok(sp.guard() && typeof sp.guard().start === 'function', '弹窗守卫入口异常');
    assert.strictEqual(typeof sp.presence, 'function', '缺少避让人工判定');
    assert.strictEqual(sp.presence().humanActive, false, '无真实操作时不应判定为人工活跃');
    assert.strictEqual(typeof sp.welcomeNeeded(), 'boolean', '欢迎语判定异常');
  }
  const snap = sp.collect();
  assert.ok(snap.ok, 'collect 失败: ' + snap.error);
  assert.ok(snap.conversations.length >= 2, '没取到会话');

  const chatId = snap.conversations[0].id;
  assert.ok(chatId, '会话没有 id');

  if(platform==='pdd') win.document.querySelectorAll(convSel).forEach(el=>el.addEventListener('click',()=>{win.document.querySelectorAll(convSel).forEach(n=>n.removeAttribute('aria-selected'));el.setAttribute('aria-selected','true');}));
  sp.open(chatId);
  const msgsOut = sp.messages();
  assert.ok(msgsOut.ok, 'messages 失败: ' + msgsOut.error);
  assert.ok(msgsOut.messages.length >= 2, '没取到消息');

  // 发送：点击发送按钮后把文本追加成一条 seller 消息
  const sendBtn = win.document.querySelector(sendSel);
  const inputEl = win.document.querySelector(inputSel);
  assert.ok(sendBtn, '发送按钮没造出来: ' + sendSel);
  assert.ok(inputEl, '输入框没造出来: ' + inputSel);
  const msgProto = win.document.querySelector(msgSel);
  sendBtn.addEventListener('click', () => {
    const text = inputEl.value || inputEl.textContent || '';
    if (!text || !msgProto) return;
    // 克隆真实消息节点，保证新节点同样匹配平台的 msgItem 选择器
    const node = msgProto.cloneNode(false);
    node.textContent = text;
    node.setAttribute('data-role', 'seller');node.dataset.serverId='fixture-sent-1';
    const all = win.document.querySelectorAll(msgSel); all[all.length - 1].parentElement.appendChild(node);
    if ('value' in inputEl) inputEl.value = '';
    else inputEl.textContent = '';
  });

  const sent = await sp.send({ chatId, text: '全平台验证 ' + platform });
  assert.ok(sent.ok, '发送失败: ' + sent.error);
  assert.ok(sent.confirmed, '发送没有回显');

  console.log(`PASS[${platform}] 会话 ${snap.conversations.length} / 消息 ${msgsOut.messages.length} / 发送 ${sent.elapsed}ms`);
  win.close();
}

(async () => {
  const failed = [];
  for (const platform of PLATFORMS) {
    try {
      await runPlatform(platform);
    } catch (err) {
      console.log(`FAIL[${platform}] ${err.message}`);
      failed.push(platform + ': ' + err.message);
    }
  }
  if (failed.length) {
    console.error('\n失败：\n' + failed.join('\n'));
    process.exitCode = 1;
  } else {
    console.log('\n全部通过：' + PLATFORMS.join(' / '));
  }
})();

'use strict';

/**
 * 通过 CDP 在真实窗口里点一遍：选会话 → 等草稿 → 发送 → 看结果。
 * 用法：CDP_PORT=9335 node scripts/e2e-ui.js
 */

const WebSocket = require('ws');

const PORT = Number(process.env.CDP_PORT || 9334);

async function connect() {
  const res = await fetch(`http://127.0.0.1:${PORT}/json/list`);
  const targets = await res.json();
  const page = targets.find((t) => t.type === 'page' && /index\.html/.test(t.url));
  if (!page) throw new Error('找不到工作台页面');

  const ws = new WebSocket(page.webSocketDebuggerUrl);
  let seq = 0;
  const pending = new Map();
  ws.on('message', (raw) => {
    const msg = JSON.parse(raw.toString());
    if (msg.id && pending.has(msg.id)) {
      pending.get(msg.id)(msg);
      pending.delete(msg.id);
    }
  });
  await new Promise((resolve, reject) => {
    ws.on('open', resolve);
    ws.on('error', reject);
  });
  const send = (method, params = {}) => new Promise((resolve) => {
    const id = ++seq;
    pending.set(id, resolve);
    ws.send(JSON.stringify({ id, method, params }));
  });
  const evaluate = async (expression) => {
    const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (r.result && r.result.exceptionDetails) {
      throw new Error(r.result.exceptionDetails.text || 'evaluate failed');
    }
    return r.result && r.result.result ? r.result.result.value : undefined;
  };
  return { ws, evaluate };
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function main() {
  const { ws, evaluate } = await connect();

  await evaluate(`document.querySelector('.conv').click()`);
  await sleep(1800);

  const messages = await evaluate(`[...document.querySelectorAll('#messages .bubble-text')].map(n => n.textContent)`);
  console.log('messages:', JSON.stringify(messages));

  const draft = await evaluate(`document.querySelector('#draft').value`);
  console.log('draft   :', JSON.stringify(draft));

  await evaluate(`(() => { const t = document.querySelector('#draft'); t.value = '收尾验证：这是自动发送的一条'; t.dispatchEvent(new Event('input',{bubbles:true})); document.querySelector('#send').click(); })()`);
  await sleep(1500);

  const toast = await evaluate(`document.querySelector('#toast').textContent`);
  const after = await evaluate(`[...document.querySelectorAll('#messages .bubble-text')].map(n => n.textContent)`);
  console.log('toast   :', JSON.stringify(toast));
  console.log('after   :', JSON.stringify(after));

  ws.close();
}

main().catch((err) => {
  console.error('FAIL:', err.message);
  process.exitCode = 1;
});

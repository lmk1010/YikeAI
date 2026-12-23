'use strict';

/**
 * 通过 Electron 的 CDP 端口抓界面截图（不依赖 macOS 录屏权限）。
 * 用法：先带 --remote-debugging-port=9334 启动应用，再 node scripts/capture-ui.js
 */

const fs = require('fs');
const WebSocket = require('ws');

const PORT = Number(process.env.CDP_PORT || 9334);
const OUT = process.env.SHOT_OUT || '/tmp/yike-ui.png';
const MATCH = new RegExp(process.env.CDP_MATCH || 'index\\.html');

async function main() {
  const res = await fetch(`http://127.0.0.1:${PORT}/json/list`);
  const targets = await res.json();
  const page = targets.find((t) => t.type === 'page' && MATCH.test(t.url)) || targets[0];
  if (!page) throw new Error('没有可用的页面 target');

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
  const send = (method, params = {}) => new Promise((resolve) => {
    const id = ++seq;
    pending.set(id, resolve);
    ws.send(JSON.stringify({ id, method, params }));
  });

  await new Promise((resolve, reject) => {
    ws.on('open', resolve);
    ws.on('error', reject);
  });

  const dom = await send('Runtime.evaluate', {
    expression: 'document.title + " || " + (document.body.innerText || "").replace(/\\s+/g, " ").slice(0, 160)',
    returnByValue: true
  });
  console.log('title/dom:', dom.result && dom.result.result && dom.result.result.value);

  const shot = await send('Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync(OUT, Buffer.from(shot.result.data, 'base64'));
  console.log('saved:', OUT);
  ws.close();
}

main().catch((err) => {
  console.error('FAIL:', err.message);
  process.exitCode = 1;
});

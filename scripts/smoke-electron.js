'use strict';

/**
 * 端到端冒烟测试（不需要真实店铺账号）。
 *
 * 在隐藏窗口里加载 mock 页面，注入拼多多适配器，依次验证：
 *   1. collect() 能读到会话
 *   2. open() 能切换会话
 *   3. messages() 能读到消息
 *   4. send() 能把文本发出去并收到回显
 *
 * 运行：npm run smoke
 */

const { app, BrowserWindow } = require('electron');
const path = require('path');
const fs = require('fs');
const assert = require('assert');

app.disableHardwareAcceleration();

const MOCK = path.join(__dirname, '../fixtures/pdd-mock.html');
const ADAPTER = path.join(__dirname, '../src/injected/pdd.js');

function fail(message) {
  console.error('FAIL:', message);
  app.exit(1);
}

app.whenReady().then(async () => {
  const win = new BrowserWindow({
    show: false,
    width: 1200,
    height: 800,
    webPreferences: {
      partition: 'persist:smoke-' + Date.now(),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });

  const evaluate = (code) => win.webContents.executeJavaScript(code, true);

  try {
    await win.loadFile(MOCK);
    const injected = await evaluate(fs.readFileSync(ADAPTER, 'utf8'));
    console.log('inject:', injected);
    assert.ok(/^ok:/.test(String(injected)), '适配器注入失败');

    const snap = await evaluate('window.__sp.collect()');
    console.log('collect:', JSON.stringify(snap));
    assert.ok(snap && snap.ok, 'collect 失败');
    assert.ok(snap.conversations.length >= 3, '会话数量不足');
    assert.strictEqual(snap.conversations[0].title, '小鹿要装修');

    const firstId = snap.conversations[1].id;
    const opened = await evaluate(`window.__sp.open(${JSON.stringify(firstId)})`);
    assert.ok(opened && opened.ok, 'open 失败');

    const msgs = await evaluate('window.__sp.messages()');
    console.log('messages:', JSON.stringify(msgs));
    assert.ok(msgs && msgs.ok && msgs.messages.length >= 1, 'messages 失败');

    const text = '冒烟测试回复 ' + new Date().toISOString().slice(11, 19);
    const sent = await evaluate(`window.__sp.send(${JSON.stringify({ chatId: firstId, text })})`);
    console.log('send:', JSON.stringify(sent));
    assert.ok(sent && sent.ok, 'send 失败: ' + (sent && sent.error));
    assert.ok(sent.confirmed, '发送后 3 秒内没有收到回显');

    const diag = await evaluate('window.__sp.diagnose()');
    assert.ok(diag && diag.ok, 'diagnose 失败');

    console.log('PASS: 采集 / 打开会话 / 读消息 / 发送回显 全部通过');
    app.exit(0);
  } catch (err) {
    fail(err && err.stack || String(err));
  }
});

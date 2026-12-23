'use strict';

/**
 * 端到端冒烟测试（Node + jsdom，不需要 GUI）。
 *
 * 和 scripts/smoke-electron.js 断言完全一致，只是把宿主换成 jsdom：
 * 加载 fixtures/pdd-mock.html → 注入 src/injected/pdd.js → 走一遍
 * collect / open / messages / send。
 */

const fs = require('fs');
const path = require('path');
const assert = require('assert');
const { JSDOM } = require('jsdom');

const MOCK = path.join(__dirname, '../fixtures/pdd-mock.html');
const ADAPTER = path.join(__dirname, '../src/injected/pdd.js');

async function main() {
  const dom = new JSDOM(fs.readFileSync(MOCK, 'utf8'), {
    runScripts: 'dangerously',
    pretendToBeVisual: true,
    url: 'https://mms.pinduoduo.com/chat-merchant/index'
  });

  const win = dom.window;
  const injected = win.eval(fs.readFileSync(ADAPTER, 'utf8'));
  console.log('inject :', injected);
  assert.ok(/^ok:/.test(String(injected)), '适配器注入失败');

  const sp = win.__sp;
  assert.ok(sp, '__sp 未挂载到 window');

  const snap = sp.collect();
  console.log('collect:', JSON.stringify(snap));
  assert.ok(snap.ok, 'collect 返回失败');
  assert.ok(snap.conversations.length >= 3, '会话数量不足');
  assert.strictEqual(snap.conversations[0].title, '小鹿要装修');
  assert.strictEqual(snap.conversations[0].unread, 2);

  const target = snap.conversations[1];
  const opened = sp.open(target.id);
  console.log('open   :', JSON.stringify(opened));
  assert.ok(opened.ok, '切换会话失败');

  const msgs = sp.messages();
  console.log('messages:', JSON.stringify(msgs));
  assert.ok(msgs.ok && msgs.messages.length >= 1, '读取消息失败');
  assert.ok(msgs.messages.every((m) => m.role === 'buyer' || m.role === 'seller' || m.role === 'unknown'));

  const text = '冒烟测试回复 ' + new Date().toISOString().slice(11, 19);
  const sent = await sp.send({ chatId: target.id, text });
  console.log('send   :', JSON.stringify(sent));
  assert.ok(sent.ok, '发送失败: ' + sent.error);
  assert.ok(sent.confirmed, '发送后没有收到回显');

  const after = sp.messages();
  const last = after.messages[after.messages.length - 1];
  assert.strictEqual(last.role, 'seller', '最后一条不是客服消息');
  assert.ok(last.text.includes(text), '回显内容不一致');

  const diag = sp.diagnose();
  assert.ok(diag.ok, 'diagnose 失败');
  console.log('diagnose:', Object.keys(diag.selectors).map((k) => `${k}=${diag.selectors[k].count}`).join(' '));

  console.log('\nPASS: 采集 / 切换会话 / 读消息 / 发送回显 全部通过');
  dom.window.close();
}

main().catch((err) => {
  console.error('\nFAIL:', err && err.message || err);
  process.exitCode = 1;
});

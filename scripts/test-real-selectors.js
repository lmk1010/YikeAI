'use strict';

/**
 * 用 vendor 里的真实选择器验证适配器（不需要商家账号）。
 *
 * fixtures/pdd-real-dom.html 的 DOM 结构按他们脚本里的选择器构造：
 *   div.chat-item-box.transition / .user-name / [data-uid] / .message-item / textarea / .send-btn
 * 如果这里能取到数据，说明登录后大概率也能取到。
 */

const fs = require('fs');
const path = require('path');
const assert = require('assert');
const { JSDOM } = require('jsdom');

const CASES = [
  { file: '../fixtures/pdd-real-dom.html', platform: 'pdd', firstTitle: '小鹿要装修', firstId: '1001', minConvs: 3 },
  { file: '../fixtures/douyin-real-dom.html', platform: 'douyin', firstTitle: '晴天小店', firstId: 'd-2001', minConvs: 2 }
];
const ADAPTER = path.join(__dirname, '../src/injected/pdd.js');
const PRESETS = JSON.parse(fs.readFileSync(path.join(__dirname, '../src/injected/presets.json'), 'utf8'));

async function runCase({ file, platform, firstTitle, firstId, minConvs }) {
  const FIXTURE = path.join(__dirname, file);
  const dom = new JSDOM(fs.readFileSync(FIXTURE, 'utf8'), {
    runScripts: 'dangerously',
    pretendToBeVisual: true,
    url: 'https://mms.pinduoduo.com/chat-merchant/index'
  });
  const win = dom.window;

  // 模拟宿主注入前写入平台与预设
  win.__YIKE_PLATFORM = platform;
  win.__YIKE_SELECTORS = PRESETS[platform] || {};

  // 先跑 vendor bundle（它负责创建 __zkPddPositionQueue），再注入适配器
  try { win.eval(fs.readFileSync(path.join(__dirname, '../src/injected/vendor.bundle.js'), 'utf8')); } catch (e) { console.log('vendor bundle:', e.message); }

  const injected = win.eval(fs.readFileSync(ADAPTER, 'utf8'));
  assert.ok(/^ok:|already/.test(String(injected)), '适配器注入失败: ' + injected);

  const sp = win.__sp;
  const snap = sp.collect();
  console.log('collect:', JSON.stringify(snap));
  assert.ok(snap.ok, 'collect 失败');
  assert.ok(snap.conversations.length >= minConvs, '用他们的选择器没取到会话');
  assert.strictEqual(snap.conversations[0].title, firstTitle);
  assert.strictEqual(snap.conversations[0].id, firstId, '应优先用 data-uid');

  sp.open(firstId);
  const msgs = sp.messages();
  console.log('messages:', msgs.messages.length, '条');
  assert.ok(msgs.messages.length >= 3, '没取到消息');
  assert.ok(msgs.messages.some((m) => m.role === 'seller'), '没识别出客服消息');

  const sent = await sp.send({ chatId: firstId, text: '真实选择器测试' });
  console.log('send:', JSON.stringify(sent));
  assert.ok(sent.ok && sent.confirmed, '发送或回显失败: ' + (sent.error || ''));

  // 队列要喂给 vendor 的消费方（读 .uid / .name）
  const q = win.__zkPddPositionQueue;
  assert.ok(q && typeof q.next === 'function', '队列未被初始化');
  const item = q.next();
  console.log('queue.next:', JSON.stringify(item));
  assert.ok(item && item.uid && item.name, 'queue 未拿到 uid/name');

  console.log('PASS[' + platform + ']: 采集/消息/发送/队列 全部通过\n');
  win.close();
}

async function main() {
  for (const c of CASES) await runCase(c);
  console.log('全部通过：' + CASES.map((c) => c.platform).join(' / '));
}

main().catch((err) => {
  console.error('\nFAIL:', err && err.message || err);
  process.exitCode = 1;
});

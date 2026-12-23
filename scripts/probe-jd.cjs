'use strict';
// 京东／京麦（咚咚工作台）真店只读标定脚本（开发用）。
// 复用本地持久分区登录一次 https://dongdong.jd.com/ 后，一次性核对所有适配器与京麦接口真实字段。
// 默认零写操作；加 --write 才会测试切换一次客服在线状态并立即切回。
// 用法：
//   node_modules/.bin/electron scripts/probe-jd.cjs
//   node_modules/.bin/electron scripts/probe-jd.cjs --write
const { app, BrowserWindow } = require('electron');
const fs = require('node:fs');
const path = require('node:path');
const readline = require('node:readline');
const { applyStealth } = require('../src/main/stealth');
const { createJdApi } = require('../src/main/jd-api');

const WRITE = process.argv.includes('--write');
const TARGET = 'https://dongdong.jd.com/';
const ADAPTER = fs.readFileSync(path.join(__dirname, '../src/injected/jd.js'), 'utf8');

app.setPath('userData', path.join(app.getPath('appData'), 'YikeAI-Probe-JD'));

function ask(q) {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  return new Promise(r => rl.question(q, ans => { rl.close(); r(ans); }));
}

app.whenReady().then(async () => {
  const win = new BrowserWindow({
    width: 1280,
    height: 860,
    title: '易客 · 京东咚咚标定窗口',
    webPreferences: {
      partition: 'persist:probe-jd',
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false
    }
  });
  await win.loadURL('about:blank');
  await applyStealth(win.webContents);
  await win.loadURL(TARGET);

  console.log('\n请在弹出的窗口中登录京东／京麦客服账号，并确认已进入 https://dongdong.jd.com/ 工作台。');
  await ask('进入咚咚工作台后，按回车开始只读标定…');

  const url = win.webContents.getURL();
  console.log('\n[当前页面]', url);
  const inj = await win.webContents.executeJavaScript(ADAPTER, true);
  console.log('[注入结果]', inj);

  const diag = await win.webContents.executeJavaScript('window.__sp && window.__sp.diagnose()', true);
  console.log('[diagnose]', JSON.stringify(diag));

  const list = await win.webContents.executeJavaScript('window.__sp && window.__sp.collect()', true);
  console.log('[collect]', JSON.stringify({ ok: list?.ok, count: list?.conversations?.length || 0, first: list?.conversations?.[0] || null }));

  const st = await win.webContents.executeJavaScript('window.__sp && window.__sp.status()', true);
  console.log('[status]', JSON.stringify(st));

  const prods = await win.webContents.executeJavaScript('window.__sp && window.__sp.products("")', true);
  console.log('[products]', JSON.stringify({ ok: prods?.ok, count: prods?.data?.length || 0 }));

  const ses = win.webContents.session;
  const jdApi = createJdApi({
    fetchForShop: async (_id, rawUrl, init = {}) => {
      const res = await ses.fetch(rawUrl, { ...init, credentials: 'include' });
      const text = await res.text();
      let json = null;
      try { json = JSON.parse(text); } catch {}
      return { ok: res.ok, status: res.status, text, json };
    }
  });

  const robot = await jdApi.getRobotStatus('probe').catch(e => ({ ok: false, error: e.message }));
  console.log('[jdApi.getRobotStatus]', JSON.stringify(robot));

  const afs = await jdApi.queryAftersale('probe', { page: 1, size: 5 }).catch(e => ({ ok: false, error: e.message }));
  console.log('[jdApi.queryAftersale]', JSON.stringify({ ok: afs?.ok, total: afs?.data?.total || 0, count: afs?.data?.items?.length || 0, error: afs?.error || '' }));

  const base = await jdApi.findShopBaseInfo('probe').catch(e => ({ ok: false, error: e.message }));
  console.log('[jdApi.findShopBaseInfo]', JSON.stringify(base));

  if (WRITE) {
    console.log('\n[写操作标定] 当前客服状态:', st?.onlineStatus);
    const next = st?.onlineStatus === 1 ? 2 : 1;
    const sw = await win.webContents.executeJavaScript(`window.__sp.setStatus({status:${next},confirm:true})`, true);
    console.log('[setStatus -> ' + next + ']', JSON.stringify(sw));
    if (sw?.ok) {
      const back = await win.webContents.executeJavaScript(`window.__sp.setStatus({status:${st.onlineStatus},confirm:true})`, true);
      console.log('[setStatus 恢复]', JSON.stringify(back));
    }
  }

  console.log('\n标定完成。');
  app.quit();
}).catch(e => {
  console.error('标定失败:', e);
  app.exit(1);
});

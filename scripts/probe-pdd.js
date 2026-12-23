'use strict';

/**
 * 探测真实平台页面：加载 URL，注入 vendor 脚本与平台适配器，输出结果。
 *
 * 用法：electron scripts/probe-pdd.js [url]
 */

const { app, BrowserWindow } = require('electron');
const { applyStealth } = require('../src/main/stealth');
const fs = require('fs');
const path = require('path');

const URL = process.argv[2] || 'https://mms.pinduoduo.com/chat-merchant/index';
const VENDOR = path.join(__dirname, '../src/injected/vendor.bundle.js');
const ADAPTER = path.join(__dirname, '../src/injected/pdd.js');

app.userAgentFallback = require('../src/main/stealth').browserUserAgent();
const SKIP=process.env.SKIP_INJECT==='1';

app.whenReady().then(async () => {
  const win = new BrowserWindow({
    show: false,
    width: 1440,
    height: 900,
    webPreferences: {
      partition: 'persist:probe-pdd',
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });
  await win.loadURL('about:blank');
  await applyStealth(win.webContents);

  const evaluate = (code) => win.webContents.executeJavaScript(code, true);

  try {
    await win.loadURL(URL).catch((e) => console.log('loadURL error:', e.message));
    await new Promise((r) => setTimeout(r, 8000));

    const info = await evaluate(`(() => {
      const counts = {};
      ['.conversation-item','[class*="conversation"]','[class*="session"]','textarea','[contenteditable="true"]','[class*="message"]','iframe','canvas','img'].forEach(sel => {
        counts[sel] = document.querySelectorAll(sel).length;
      });
      return {
        url: location.href,
        title: document.title,
        ready: document.readyState,
        text: (document.body.innerText || '').replace(/\\s+/g, ' ').slice(0, 400),
        counts
      };
    })()`);

    console.log(JSON.stringify(info, null, 2));

    if (SKIP || IS_LOGIN) { console.log('跳过注入（SKIP 或登录页）'); console.log('text:', info.text); return; }
    const vendor = await evaluate(fs.readFileSync(VENDOR, 'utf8')).catch((e) => 'ERR:' + e.message);
    console.log('vendor :', vendor);
    const loaded = await evaluate(`(function(){var v=window.__yikeVendor;if(!v)return 'no-vendor';var n=v.load('common');n+=v.load(${JSON.stringify(PLATFORM)});return n;})()`).catch((e) => 'ERR:' + e.message);
    console.log('loaded :', loaded);
    const adapter = await evaluate(fs.readFileSync(ADAPTER, 'utf8')).catch((e) => 'ERR:' + e.message);
    console.log('adapter:', adapter);

    const report = await evaluate(`JSON.stringify({
      vendor: window.__yikeVendor ? {
        counts: window.__yikeVendor.counts,
        loaded: window.__yikeVendor.report.loaded,
        templates: (window.__yikeVendor.report.templates || []).length,
        errors: window.__yikeVendor.report.errors.slice(0, 5)
      } : null,
      adapter: window.__sp ? window.__sp.diagnose() : null
    })`);
    console.log('report :', report);
    const caps = await evaluate('JSON.stringify(window.__sp&&window.__sp.capabilities?window.__sp.capabilities():null)').catch((e) => 'ERR:' + e.message);
    console.log('caps   :', caps);
  } catch (err) {
    console.error('probe failed:', err.message);
  } finally {
    app.exit(0);
  }
});

'use strict';

/**
 * 指纹体检：打印页面能看到的环境特征，用来对比"我们的 Electron"和"真实 Chrome"。
 * 用法：electron scripts/fingerprint.js [url]
 */

const { app, BrowserWindow } = require('electron');
const { applyStealth } = require('../src/main/stealth');

const URL = process.argv[2] || 'https://mms.pinduoduo.com/login/';

app.userAgentFallback = require('../src/main/stealth').browserUserAgent();

app.whenReady().then(async () => {
  const win = new BrowserWindow({
    show: false,
    width: 1280,
    height: 860,
    webPreferences: { partition: 'persist:fp-' + Date.now(), contextIsolation: true, nodeIntegration: false, sandbox: true }
  });
  await win.loadURL('about:blank');
  await applyStealth(win.webContents);

  try {
    await win.loadURL(URL).catch((e) => console.log('load error:', e.message));
    await new Promise((r) => setTimeout(r, 4000));

    const fp = await win.webContents.executeJavaScript(`(() => {
      const uaData = navigator.userAgentData || null;
      return {
        ua: navigator.userAgent,
        webdriver: navigator.webdriver,
        languages: navigator.languages,
        platform: navigator.platform,
        vendor: navigator.vendor,
        plugins: navigator.plugins.length,
        mimeTypes: navigator.mimeTypes.length,
        hardwareConcurrency: navigator.hardwareConcurrency,
        deviceMemory: navigator.deviceMemory,
        hasChrome: typeof window.chrome,
        chromeRuntime: !!(window.chrome && window.chrome.runtime),
        brands: uaData ? uaData.brands.map(b => b.brand + '/' + b.version) : null,
        mobile: uaData ? uaData.mobile : null,
        permissionsNotification: typeof Notification !== 'undefined' ? Notification.permission : 'n/a',
        webglVendor: (() => { try { const c = document.createElement('canvas').getContext('webgl'); const d = c.getExtension('WEBGL_debug_renderer_info'); return d ? c.getParameter(d.UNMASKED_VENDOR_WEBGL) : 'n/a'; } catch { return 'err'; } })(),
        hasProcess: typeof process,
        hasRequire: typeof require
      };
    })()`, true);

    console.log(JSON.stringify(fp, null, 2));
  } catch (err) {
    console.error('FAIL', err.message);
  } finally {
    process.exit(0);
  }
});

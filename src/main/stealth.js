'use strict';

/**
 * 让官方页面看到的是「一台普通 Chrome」，并且每个渠道上说法一致。
 *
 * 飞鸽两条提示的根因（2026-12 定位）：
 *   「飞鸽版本过低，浏览器用户请刷新页面」—— UA 里带 `Electron/39.x`。飞鸽桌面客户端本身是 Electron，
 *     页面看到 Electron 就把我们当成旧版飞鸽客户端，去找客户端桥接/版本号，找不到就报版本过低。
 *   「当前环境存在风险」—— 指纹自相矛盾：JS 补丁把 brands 改成 Google Chrome，但 UA 串仍是 Electron、
 *     请求头 sec-ch-ua 仍是 Chromium-only、Accept-Language 是 en-US，且补丁本身是 JS getter（非 native）。
 *
 * 所以这里不再用 JS 改 navigator，而是走 Chromium 自己的 UA 覆盖（CDP Emulation.setUserAgentOverride）：
 * UA 串、sec-ch-ua* 请求头、navigator.userAgentData（含 getHighEntropyValues）、navigator.language(s)
 * 全部由内核给出、同源一致、属性仍是 native。app.userAgentFallback / session.setUserAgent 兜底
 * Service Worker 等不经过 CDP 的请求。
 *
 * 注入时机必须在页面脚本之前：调用方先 loadURL('about:blank') 再 applyStealth，再载入真实页面。
 */

const os = require('node:os');

// 只写语言列表，q 值由 Chromium 自己补（写了 q 会变成 zh;q=0.9;q=0.9）。
const ACCEPT_LANGUAGE = 'zh-CN,zh';

function fullChromeVersion() {
  return String(process.versions.chrome || '142.0.0.0');
}
function chromeMajor() {
  return fullChromeVersion().split('.')[0];
}

// 与真实 Chrome 同格式的 UA：去掉 Electron/x 与应用名，版本号按 UA 精简规则写成 MAJOR.0.0.0。
function browserUserAgent() {
  const plat = process.platform === 'darwin'
    ? 'Macintosh; Intel Mac OS X 10_15_7'
    : process.platform === 'win32'
      ? 'Windows NT 10.0; Win64; x64'
      : 'X11; Linux x86_64';
  return `Mozilla/5.0 (${plat}) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${chromeMajor()}.0.0.0 Safari/537.36`;
}

// Chrome 的 GREASE 品牌与排序（components/embedder_support/user_agent_utils.cc），以主版本为种子。
// 例：131 → Google Chrome, Chromium, Not_A Brand;v=24；142 → Chromium, Google Chrome, Not_A Brand;v=99。
function brandList(full) {
  const major = String(full).split('.')[0];
  const seed = Number(major) || 0;
  const chars = [' ', '(', ':', '-', '.', '/', ')', ';', '=', '?', '_'];
  const versions = ['8', '99', '24'];
  const greaseName = 'Not' + chars[seed % chars.length] + 'A' + chars[(seed + 1) % chars.length] + 'Brand';
  const greaseMajor = versions[seed % versions.length];
  const orders = [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]];
  const order = orders[seed % 6];
  const make = (v, grease) => {
    const out = [];
    out[order[0]] = { brand: greaseName, version: grease };
    out[order[1]] = { brand: 'Chromium', version: v };
    out[order[2]] = { brand: 'Google Chrome', version: v };
    return out;
  };
  return { brands: make(major, greaseMajor), fullVersionList: make(String(full), greaseMajor + '.0.0.0') };
}

// Windows 的 platformVersion 是 UniversalApiContract 版本：Win10 ≤ 10，Win11 ≥ 13（24H2 为 19）。
function windowsPlatformVersion() {
  const build = Number(String(os.release()).split('.')[2]) || 0;
  if (build >= 26100) return '19.0.0';
  if (build >= 22000) return '15.0.0';
  return '10.0.0';
}

function userAgentMetadata() {
  const full = fullChromeVersion();
  const { brands, fullVersionList } = brandList(full);
  const arm = process.arch === 'arm64' || process.arch === 'arm';
  let platform = 'Linux', platformVersion = '';
  if (process.platform === 'darwin') {
    platform = 'macOS';
    try { platformVersion = process.getSystemVersion(); } catch { platformVersion = ''; }
    if (platformVersion && platformVersion.split('.').length === 2) platformVersion += '.0';
  } else if (process.platform === 'win32') {
    platform = 'Windows';
    platformVersion = windowsPlatformVersion();
  }
  return {
    brands, fullVersionList, fullVersion: full,
    platform, platformVersion,
    architecture: arm ? 'arm' : 'x86',
    model: '', mobile: false, bitness: '64', wow64: false, formFactors: ['Desktop']
  };
}

function navigatorPlatform() {
  return process.platform === 'darwin' ? 'MacIntel' : process.platform === 'win32' ? 'Win32' : 'Linux x86_64';
}

// 剩下内核覆盖不到的两处差异，仍在页面脚本之前补：
//   Notification.permission：权限处理器全拒时 Electron 报 denied 没问题；只有 granted 时改回 default。
//   window.chrome：Electron 页面上完全没有这个对象，真实 Chrome 一直有（loadTimes/csi/app）。
const SOURCE = `(() => {
  if (window.__yikeStealth) return;
  Object.defineProperty(window, '__yikeStealth', { value: 1, enumerable: false });
  try {
    if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
      Object.defineProperty(Notification, 'permission', { get: () => 'default', configurable: true });
    }
  } catch (e) {}
  try {
    if (!window.chrome) Object.defineProperty(window, 'chrome', { value: {}, writable: true, configurable: true, enumerable: true });
    const c = window.chrome;
    if (!c.app) c.app = { isInstalled: false, InstallState: { DISABLED: 'disabled', INSTALLED: 'installed', NOT_INSTALLED: 'not_installed' }, RunningState: { CANNOT_RUN: 'cannot_run', READY_TO_RUN: 'ready_to_run', RUNNING: 'running' }, getDetails: () => null, getIsInstalled: () => false };
    if (!c.csi) c.csi = () => ({ startE: Date.now(), onloadT: Date.now(), pageT: performance.now(), tran: 15 });
    if (!c.loadTimes) c.loadTimes = () => ({ requestTime: Date.now() / 1000, startLoadTime: Date.now() / 1000, commitLoadTime: Date.now() / 1000, finishDocumentLoadTime: 0, finishLoadTime: 0, firstPaintTime: 0, firstPaintAfterLoadTime: 0, navigationType: 'Other', wasFetchedViaSpdy: true, wasNpnNegotiated: true, npnNegotiatedProtocol: 'h2', wasAlternateProtocolAvailable: false, connectionInfo: 'h2' });
  } catch (e) {}
})();`;

/**
 * 给一个 webContents 装上 UA 覆盖与修补脚本，之后每次导航都生效（debugger 保持 attach）。
 * debugger 已被占用（例如打开了 DevTools）时只做 session 级兜底，不影响主流程。
 */
// 低熵 Client Hints 请求头。真实 Chrome 每个 https 请求（含页面导航）都带这三项；
// Electron 的主框架/子框架导航完全不带，Service Worker 发出的请求又只带 Chromium 品牌——都在这里补齐。
function clientHintHeaders() {
  const m = userAgentMetadata();
  return {
    'sec-ch-ua': m.brands.map((b) => `"${b.brand}";v="${b.version}"`).join(', '),
    'sec-ch-ua-mobile': '?0',
    'sec-ch-ua-platform': `"${m.platform}"`
  };
}
const hinted = new WeakSet();
function installClientHints(ses) {
  if (!ses || hinted.has(ses)) return;
  hinted.add(ses);
  const hints = clientHintHeaders();
  ses.webRequest.onBeforeSendHeaders({ urls: ['https://*/*'] }, (details, done) => {
    const headers = details.requestHeaders || {};
    const existing = Object.keys(headers).find((k) => k.toLowerCase() === 'sec-ch-ua');
    if (!existing || !/Google Chrome/.test(headers[existing])) {
      for (const k of Object.keys(headers)) if (/^sec-ch-ua(-mobile|-platform)?$/i.test(k)) delete headers[k];
      Object.assign(headers, hints);
    }
    done({ requestHeaders: headers });
  });
}

async function applyStealth(webContents) {
  const userAgent = browserUserAgent();
  try { webContents.session.setUserAgent(userAgent, 'zh-CN,zh'); } catch (e) {}
  try { installClientHints(webContents.session); } catch (e) {}
  try { webContents.setUserAgent(userAgent); } catch (e) {}
  try {
    if (!webContents.debugger.isAttached()) webContents.debugger.attach('1.3');
    // Page 域不 enable，addScriptToEvaluateOnNewDocument 不会生效
    await webContents.debugger.sendCommand('Page.enable');
    await webContents.debugger.sendCommand('Emulation.setUserAgentOverride', {
      userAgent, acceptLanguage: ACCEPT_LANGUAGE, platform: navigatorPlatform(), userAgentMetadata: userAgentMetadata()
    });
    const r = await webContents.debugger.sendCommand('Page.addScriptToEvaluateOnNewDocument', { source: SOURCE });
    console.log('[yike] stealth 已装:', JSON.stringify(r));
    return true;
  } catch (err) {
    console.warn('[yike] stealth 注入失败（不影响打开页面）:', err.message);
    return false;
  }
}

module.exports = { applyStealth, SOURCE, chromeMajor, browserUserAgent, brandList, userAgentMetadata, clientHintHeaders, ACCEPT_LANGUAGE };

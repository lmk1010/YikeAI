'use strict';
// 开发模式：工作台窗口和每个官方渠道页按 F12 各自打开/关闭 DevTools。
// 打包后的正式版默认关闭；需要临时打开时设 YIKE_DEVTOOLS=1。
const { app } = require('electron');

function devtoolsEnabled() {
  return !app.isPackaged || process.env.YIKE_LOCAL_DEV === '1' || process.env.YIKE_DEVTOOLS === '1';
}

function attachDevTools(webContents, enabled = devtoolsEnabled()) {
  if (!enabled || !webContents || webContents.isDestroyed()) return;
  webContents.on('before-input-event', (event, input) => {
    if (input.type !== 'keyDown' || input.key !== 'F12') return;
    event.preventDefault();
    try {
      if (webContents.isDevToolsOpened()) webContents.closeDevTools();
      else webContents.openDevTools({ mode: 'detach' });
    } catch (e) {}
  });
}

module.exports = { attachDevTools, devtoolsEnabled };
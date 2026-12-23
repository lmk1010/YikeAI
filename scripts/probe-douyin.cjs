'use strict';
// 抖店真实页面标定窗口（开发用）。
// 可见窗口 + 独立持久分区 + 与产品相同的 stealth；只在 127.0.0.1 开 CDP 端口，供 scripts/cdp.cjs 读页面结构。
// 不注入任何适配器或 vendor 脚本，不保存账号密码；登录状态只留在本分区。
// 用法：node_modules/.bin/electron scripts/probe-douyin.cjs [url]
const {app,BrowserWindow}=require('electron');
const {applyStealth}=require('../src/main/stealth');
const PORT=process.env.YIKE_PROBE_PORT||'9339';
app.commandLine.appendSwitch('remote-debugging-port',PORT);
app.commandLine.appendSwitch('remote-debugging-address','127.0.0.1');
app.setPath('userData',require('node:path').join(app.getPath('appData'),'YikeAI-Probe-Douyin'));
const START=process.argv.find(a=>/^https:\/\//.test(a))||'https://fxg.jinritemai.com/login/common';
app.whenReady().then(async()=>{
 const win=new BrowserWindow({width:1440,height:900,title:'易客 · 抖店标定',webPreferences:{partition:'persist:probe-douyin',contextIsolation:true,nodeIntegration:false,sandbox:true}});
 // 飞鸽常以新窗口打开：在同一窗口内跳转，便于 CDP 跟踪。
 win.webContents.setWindowOpenHandler(({url})=>{if(/^https:\/\/([a-z0-9-]+\.)*jinritemai\.com\//i.test(url))setImmediate(()=>win.loadURL(url));return {action:'deny'};});
 await win.loadURL('about:blank');await applyStealth(win.webContents);
 await win.loadURL(START).catch(e=>console.log('load error',e.message));
 console.log('抖店标定窗口已打开，CDP 127.0.0.1:'+PORT);
});
app.on('window-all-closed',()=>app.quit());

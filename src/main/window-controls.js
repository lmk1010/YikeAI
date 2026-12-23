'use strict';
// 自绘「三大金刚」（Windows/Linux）：系统 caption 已移除，最小化/最大化/关闭由渲染层按钮经 IPC 驱动。
// macOS 保留原生红绿灯，不注册本模块。守卫与工作台 bind() 同口径：仅本地主框架可调用。
const {ipcMain}=require('electron');
const {sameShellUrl}=require('./shell-url');
const state=win=>({maximized:win.isMaximized(),maximizable:win.isMaximizable(),minimized:win.isMinimized()});
function install({getWin,shellHref}){
 const guard=(e,fn)=>{
  const win=getWin();
  if(!win||win.isDestroyed()||e.sender!==win.webContents||e.senderFrame!==win.webContents.mainFrame||!sameShellUrl(e.senderFrame?.url,shellHref))throw new Error('仅本地工作台可使用此操作');
  return fn(win);
 };
 ipcMain.handle('window:minimize',e=>guard(e,win=>{win.minimize();return state(win)}));
 ipcMain.handle('window:maximize-toggle',e=>guard(e,win=>{
  if(!win.isMaximizable())return state(win); // 登录窗不可最大化，与原生 caption 行为一致
  if(win.isMaximized())win.unmaximize();else win.maximize();
  return state(win);
 }));
 ipcMain.handle('window:close',e=>guard(e,win=>{win.close();return true}));
 ipcMain.handle('window:state',e=>guard(e,state));
}
// 最大化/还原/可最大化状态变化时推给渲染层。setMaximizable/setResizable 不发事件，
// 由 window-geometry 的 apply() 在改完后调用 returned push()。
function watch(win){
 const push=()=>{if(!win.isDestroyed()&&!win.webContents.isDestroyed())win.webContents.send('window:state',state(win));};
  for(const ev of ['maximize','unmaximize','minimize','restore','enter-full-screen','leave-full-screen'])win.on(ev,push);
 return push;
}
module.exports={install,watch};

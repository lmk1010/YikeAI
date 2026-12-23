'use strict';
// 自绘三大金刚（Windows/Linux）。mac 用原生红绿灯，这里不显示。
// 按钮 fixed 在窗口右上角，登录页与工作台共用；最大化状态由主进程推送。
(()=>{
 const kind=new URLSearchParams(location.search).get('chrome');
 if(kind==='mac'||!window.yike?.winMinimize)return;
 const box=document.getElementById('window-controls'),min=document.getElementById('win-min'),max=document.getElementById('win-max'),close=document.getElementById('win-close');
 if(!box)return;
 box.hidden=false;
 function paint(s){
  if(!s)return;
  max.disabled=!s.maximizable;
  max.setAttribute('aria-label',s.maximizable?(s.maximized?'还原':'最大化'):'最大化');
  max.title=max.getAttribute('aria-label');
  box.dataset.maximized=String(!!s.maximized);
 }
 min.addEventListener('click',()=>void window.yike.winMinimize().catch(failed));
  max.addEventListener('click',()=>void window.yike.winMaximizeToggle().then(paint).catch(failed));
  close.addEventListener('click',()=>void window.yike.winClose().catch(failed));
  function failed(e){try{console.warn('[yike] 窗口控制失败:',e&&e.message||e)}catch(_){}}
 window.yike.onWinState(paint);
 void window.yike.winState().then(paint).catch(()=>{});
 // 双击标题栏空白处最大化/还原（Windows 习惯）；按钮与输入区除外。
 document.addEventListener('dblclick',e=>{
  const t=e.target;
  if(t.closest('button,input,textarea,select,a,[role=button],.window-controls'))return;
  const bar=t.closest('header.topbar,.auth-drag');
  if(bar&&!max.disabled)void window.yike.winMaximizeToggle().then(paint).catch(()=>{});
 });
})();
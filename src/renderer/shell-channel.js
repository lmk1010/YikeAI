'use strict';
// Compute screen geometry only in the trusted local renderer, never in platform content.
(()=>{
 const host=document.getElementById('channel-host'),api=window.yike;
 if(!host||!api?.layoutChannel)return;
 let failedProjection=null;
 let frame=0,desired='',revision=0,projected=false,expect=null;
 function currentTab(){return host.dataset.tab==='admin'?'admin':'main';}
 function publish(data){
  // A native child sits above HTML even on a Chromium error document. Detach it so the retry UI is usable.
  if(data.state==='error'&&projected){
   failedProjection=[host.dataset.shopId,host.dataset.preview,currentTab(),host.dataset.retry||''].join(':');
   unproject();
  }
  host.dataset.channelState=data.state;
  const line=document.getElementById('channel-status');
  if(line)line.textContent=data.message||(data.state==='loading'?'正在打开渠道…':'');
  host.dispatchEvent(new CustomEvent('channel-status',{detail:data,bubbles:true}));
 }
 function unproject(force=false){
  if(!projected&&!force)return;
  const rev=++revision;desired='';expect=null;projected=false;
  void api.hideChannel().then(()=>{
   if(rev===revision&&!projected)host.dispatchEvent(new Event('channel-detached'));
  }).catch(()=>{
   if(rev===revision&&!projected)publish({state:'error',message:'浏览器暂未收起，请重试。'});
  });
 }
 function hide(force=false){
  failedProjection=null;unproject(force);
  if(host.dataset.channelState!=='hidden')publish({state:'hidden',message:''});
 }
 function allowed(){
  // 渠道更多菜单是左侧栏里的 <dialog>，不覆盖右侧原生视图；只有真正遮挡工作区的弹层才隐藏视图。
  if(document.documentElement.dataset.authState!=='authenticated'||host.dataset.browserStarted!=='true'||host.dataset.active!=='true'||!host.dataset.shopId||host.dataset.obscured==='true'||document.querySelector('dialog[open]:not(.desk-menu-dialog)'))return false;
  if(document.hidden||!host.isConnected||!host.getClientRects().length)return false;
  return true;
 }

 function sync(){
  frame=0;if(document.body.dataset.sidebarResizing==='true'){unproject();return;}
  if(!allowed())return hide();
  const r=host.getBoundingClientRect(),x=Math.max(0,r.left),y=Math.max(0,r.top),right=Math.min(innerWidth,r.right),bottom=Math.min(innerHeight,r.bottom);
  if(right-x<24||bottom-y<24)return hide();
  const shopId=host.dataset.shopId||null,preview=!(host.dataset.preview==='false'&&host.dataset.liveApproved==='true'),tab=currentTab();
  const data={x,y,width:right-x,height:bottom-y,shopId,preview,tab,retry:host.dataset.retry||''},key=JSON.stringify(data);
  if(key===desired||failedProjection===[shopId,host.dataset.preview,tab,data.retry].join(':'))return;
  failedProjection=null;
  const rev=++revision;
  projected=true;desired=key;expect={shopId,preview,tab,projection:rev};
  api.layoutChannel({...data,projection:rev}).then(out=>{if(rev===revision&&allowed()&&out&&!out.stale)publish(out)},()=>{if(rev===revision&&allowed())publish({state:'error',message:'渠道暂不可用，请重试。'});});
 }
 function schedule(){
  if(document.body.dataset.sidebarResizing==='true'){
   if(frame)cancelAnimationFrame(frame);frame=0;
   unproject();
   return;
  }
  if(!allowed()){if(frame)cancelAnimationFrame(frame);frame=0;hide();return;}
  const shopId=host.dataset.shopId||null,preview=!(host.dataset.preview==='false'&&host.dataset.liveApproved==='true');
  if(expect&&(expect.shopId!==shopId||expect.preview!==preview)){hide();publish({state:'loading'});}
  if(!frame)frame=requestAnimationFrame(sync);
 }
 host.addEventListener('channel-collapse',()=>{
  if(frame)cancelAnimationFrame(frame);frame=0;
  hide(true);
 });
 api.onChannelState(state=>{if(allowed()&&expect&&state.shopId===expect.shopId&&state.preview===expect.preview&&(state.tab||'main')===expect.tab&&state.projection===expect.projection)publish(state)});
 api.onChannelSearch(()=>{const input=document.getElementById('inbox-search');if(!document.querySelector('dialog[open]')){const inbox=document.querySelector('button[data-view="inbox"]');if(inbox?.getAttribute('aria-pressed')!=='true')inbox?.click();input?.focus();input?.select();}});
 const observer=new MutationObserver(schedule);
 observer.observe(document.body,{subtree:true,attributes:true,attributeFilter:['hidden','open','data-active','data-browser-started','data-obscured','data-shop-id','data-preview','data-live-approved','data-tab','data-retry']});
 const resize=new ResizeObserver(schedule);resize.observe(host);
 document.addEventListener('yike:sidebar-drag',schedule);
 addEventListener('resize',schedule);document.addEventListener('scroll',schedule,true);document.addEventListener('visibilitychange',schedule);
 observer.observe(document.documentElement,{attributes:true,attributeFilter:['data-auth-state']});
 addEventListener('pagehide',()=>hide());schedule();
})();

'use strict';
(()=>{
 const host=document.getElementById('channel-host'),tools=document.querySelector('.channel-browser-tools');
 if(!host||!tools)return;
 const buttons=Object.fromEntries(['back','forward','reload','home'].map(k=>[k,document.getElementById('cb-'+k)]));
 const origin=document.getElementById('cb-origin'),state=document.getElementById('cb-state');
 const launch=document.getElementById('cb-launch'),launcher=document.getElementById('cb-launcher'),collapse=document.getElementById('cb-collapse');
 const heading=document.getElementById('cb-launch-heading'),emptyTitle=document.getElementById('channel-empty-title');
 const source=document.getElementById('cb-source'),dialog=document.getElementById('cb-source-dialog');
 const jdAdminBtn=document.getElementById('channel-jd-admin'),tabBar=document.getElementById('cb-tabs'),tabMain=document.getElementById('cb-tab-main'),tabAdmin=document.getElementById('cb-tab-admin');
 const DUAL_TABS={jd:{main:'咚咚客服',admin:'京麦后台'},pdd:{main:'客服工作台',admin:'商家后台'}};
 const shopTabs=new Map();
 let current=null,restoreFocusTo=null,inspectedShop=null,collapseFocus=null,lastNotice='';
 source.addEventListener('click',()=>{
  const v=current?.source;if(!v||host.dataset.browserStarted!=='true'||host.dataset.shopId!==current.shopId)return;
  document.getElementById('cb-source-description').textContent=v.kind==='official'?'这是平台自己的网页。账号信息仅在该平台页面内填写，不是易客账号。':'这是随应用提供的离线示例，不连接商家或使用真实账号。';
  document.getElementById('cb-source-location').textContent=v.address;
  inspectedShop=current.shopId;dialog.showModal();
 });
 dialog.addEventListener('close',()=>{restoreFocusTo=inspectedShop;inspectedShop=null;if(!source.disabled){source.focus();restoreFocusTo=null;}});

 function paintLaunch(){
  const hasShop=!!host.dataset.shopId,started=host.dataset.browserStarted==='true';
  launcher.hidden=!hasShop||started;collapse.hidden=!hasShop||!started;
  host.classList.toggle('cb-at-launcher',!launcher.hidden);
  const unsupported=host.dataset.supported==='false';
  launch.disabled=!hasShop||unsupported;launch.hidden=unsupported;
  if(!started){
   const live=host.dataset.liveApproved==='true';
   const platform=document.getElementById('channel-platform')?.textContent||'店铺';
   heading.textContent=unsupported?'该平台暂未接入':live?platform+'商家工作台':'渠道工作区预览';
   launch.textContent=live?'打开官方后台':'打开本地预览';
   document.getElementById('cb-launch-description').textContent=unsupported?'此平台暂不支持内嵌网页。':live?'登录后会话自动接入 AI 客服':'离线示例，不连接真实店铺';
   origin.textContent='页面来源';source.disabled=true;
   if(tabBar)tabBar.hidden=true;
   if(jdAdminBtn&&!hasShop)jdAdminBtn.hidden=true;
  }
 }
 function syncTabs(platformHint){
  const shopId=host.dataset.shopId||'',started=host.dataset.browserStarted==='true',isLive=host.dataset.preview==='false'&&host.dataset.liveApproved==='true';
  const platform=host.dataset.platform||platformHint||'';
  const spec=shopId&&isLive?DUAL_TABS[platform]:null;
  const wanted=spec&&shopTabs.get(shopId)==='admin'?'admin':'main';
  if(host.dataset.tab!==wanted)host.dataset.tab=wanted;
  if(!tabBar||!tabMain||!tabAdmin)return;
  tabBar.hidden=!(spec&&started);
  if(spec){
   tabMain.textContent=spec.main;tabAdmin.textContent=spec.admin;
   tabMain.setAttribute('aria-selected',String(wanted==='main'));
   tabAdmin.setAttribute('aria-selected',String(wanted==='admin'));
  }
 }
 function start(){if(!host.dataset.shopId||host.dataset.supported==='false')return;collapseFocus=null;host.dataset.browserStarted='true';paintLaunch();}
 launch.addEventListener('click',start);
 collapse.addEventListener('click',()=>{
  collapseFocus=host.dataset.shopId;
  host.dataset.browserStarted='false';paintLaunch();
  host.dispatchEvent(new Event('channel-collapse'));
 });
 host.addEventListener('channel-detached',()=>{
  const shop=collapseFocus;collapseFocus=null;
  if(shop&&shop===host.dataset.shopId&&host.dataset.active==='true'&&host.dataset.browserStarted!=='true'&&!launcher.hidden&&!launch.disabled&&
     [null,document.body,document.documentElement,collapse,launch].includes(document.activeElement))launch.focus({preventScroll:true});
 });
 for(const id of ['channel-start','channel-preview','login'])document.getElementById(id)?.addEventListener('click',start);
 document.getElementById('shops')?.addEventListener('click',e=>{
  if(e.target.closest('.shop-link')&&!document.getElementById('channel-workspace').hidden)start();
 });
 new MutationObserver(()=>{paintLaunch();syncTabs();}).observe(host,{attributes:true,attributeFilter:['data-shop-id','data-platform','data-browser-started','data-live-approved','data-supported','data-tab']});
 paintLaunch();syncTabs();
 function render(s={}){
  current=s;
  if(s.state==='error'){
   emptyTitle.textContent=s.errorCode==='jd_web_offline'?'网页版咚咚已停服或跳转':'渠道页面未能打开';
   document.getElementById('channel-status').textContent=s.message||'请检查网络后重试。';
  }else if(s.state==='loading'){emptyTitle.textContent='正在打开渠道';}
  else if(!host.dataset.shopId){emptyTitle.textContent='还没有店铺';}
  if(jdAdminBtn)jdAdminBtn.hidden=!(s.state==='error'&&s.errorCode==='jd_web_offline'&&(s.tab||'main')==='main');
  for(const [k,b] of Object.entries(buttons))b.disabled=!s[k];
  tools.setAttribute('aria-busy',String(!!s.loading));
  const verified=s.state==='ready'&&s.shopId===host.dataset.shopId?s.source:null;
  origin.textContent=verified?.label||'页面来源';source.disabled=!verified;source.setAttribute('aria-label',verified?'查看页面来源：'+verified.label:'页面来源尚未确认');paintLaunch();syncTabs(s.platform);
  if(verified&&restoreFocusTo===s.shopId&&!dialog.open){source.focus({preventScroll:true});restoreFocusTo=null;}
  // 提示从工具栏文字改成 toast：地址栏最右那格字小且长，点了没反应时用户根本看不见写了什么。
  if(s.notice&&s.notice!==lastNotice)document.dispatchEvent(new CustomEvent('yike:toast',{detail:{text:s.notice,bad:true}}));
  lastNotice=s.notice||'';
  state.textContent=s.state==='error'?'未连接':s.state==='loading'||s.loading?'载入中':'';
 }
 host.addEventListener('channel-status',e=>render(e.detail));
 for(const [action,b] of Object.entries(buttons))b.addEventListener('click',async()=>{
  const selected=current;
  if(!selected?.[action]||host.dataset.browserStarted!=='true'||host.dataset.active!=='true'||document.querySelector('dialog[open]'))return;
  // Browser commands are scoped to this selected shop. Never pass an address from the renderer.
  try{
   const out=await window.yike.channelCommand({shopId:selected.shopId,preview:selected.preview,tab:selected.tab||'main',action});
   if(current===selected&&host.dataset.browserStarted==='true'&&out?.shopId===selected.shopId&&out?.preview===selected.preview&&(out?.tab||'main')===(selected.tab||'main')&&out?.projection===selected.projection)render(out);
  }catch{if(current===selected&&host.dataset.browserStarted==='true')state.textContent='操作未完成，请重试。';}
 });
 function selectTab(nextTab){
  const shopId=host.dataset.shopId;
  if(!shopId||host.dataset.preview!=='false'||host.dataset.liveApproved!=='true'||document.querySelector('dialog[open]'))return;
  const spec=DUAL_TABS[host.dataset.platform||current?.platform||''];
  if(!spec)return;
  const tab=nextTab==='admin'?'admin':'main';
  shopTabs.set(shopId,tab);
  host.dataset.browserStarted='true';
  host.dataset.tab=tab;
  syncTabs();
 }
 if(jdAdminBtn)jdAdminBtn.addEventListener('click',()=>selectTab('admin'));
 if(tabMain)tabMain.addEventListener('click',()=>selectTab('main'));
 if(tabAdmin)tabAdmin.addEventListener('click',()=>selectTab('admin'));
})();

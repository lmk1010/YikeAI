'use strict';
const {WebContentsView}=require('electron');
const path=require('node:path'),fs=require('node:fs'),{pathToFileURL}=require('node:url');
const {randomUUID}=require('node:crypto');
const {applyStealth}=require('./stealth');
const demoPath=path.join(__dirname,'../channel-demo/index.html'),demoUrl=pathToFileURL(process.platform==='win32'?demoPath.replace(/^[a-z]:/,d=>d.toUpperCase()):demoPath).href;
const VENDOR=fs.readFileSync(path.join(__dirname,'../injected/vendor.bundle.js'),'utf8');
const ADAPTER=fs.readFileSync(path.join(__dirname,'../injected/pdd.js'),'utf8');
const ADAPTERS={pdd:ADAPTER};
// 脚本热更 override：与 workbench-browser 同口径，签名包优先、损坏回退内置。
const hotUpdater=()=>require('./updater').createUpdater({dir:require('node:path').join(require('electron').app.getPath('userData'),'updates'),origin:process.env.YIKE_UPDATE_ORIGIN||require('./account-session').PROD_ORIGIN,appVersion:require('electron').app.getVersion()});
const adapterFor=p=>{try{const ov=hotUpdater().adapterSource(p);if(ov)return ov;}catch{}return ADAPTERS[p]||ADAPTERS.pdd;};
// 各平台的选择器预设。真实页面标定后填在这里，注入时优先于通用候选。
const SELECTOR_PRESETS=require('../injected/presets.json');
const guarded=new WeakSet();
function publicAddress(raw,target,domain){
 if(!allowedTop(raw,target,false,domain))return '';
 const u=new URL(raw);
 // Strip queries/fragments entirely; never put user IDs or opaque tokens from path segments in chrome.
 const safeSegments=new Set([...new URL(target).pathname.split('/'),'login','common','sso','passport','auth','index','home','dashboard','workbench','console']);
 const display=u.pathname.split('/').map(seg=>safeSegments.has(seg)?seg:'…').join('/');
 return u.origin+display;
}
function tracePublic(entry,code,title){
 if(entry.preview||entry.publicVerified||Date.now()-entry.createdAt>20000||process.env.YIKE_PUBLIC_LOAD_CHECK!=='1'||!process.env.YIKE_USER_DATA)return;
 const url=publicAddress(entry.view.webContents.getURL(),entry.target,entry.domain);
 if(!url||url!==publicAddress(entry.target,entry.target,entry.domain))return;
 const expected=entry.target.includes('mms.pinduoduo.com')?'拼多多':'抖店';
 const hasName=typeof title==='string'&&title.includes(expected);
 if(typeof code==='number'||hasName)console.log('[公开入口]',code||'',url,hasName?'页面标题包含平台名':'');
 if(hasName)entry.publicVerified=true;
}
// 登录态必须真的落盘：persist: 分区只保证「有磁盘目录」，不会自己定期 flush。
// 平台登录 Cookie 多为会话级或短过期，Chromium 只在正常退出/host 切换时写库，
// 强杀进程（开发时常见）或页面 reload 后就会丢，表现为「每次启动都要重新扫码」。
// 所以：任何一级主框架导航或关闭前，主动 flushStore，一次都不漏。
const flushing=new WeakSet();
function flushCookies(ses){
 if(!ses||flushing.has(ses))return;
 flushing.add(ses);
 try{void ses.cookies.flushStore().catch(()=>{}).finally(()=>flushing.delete(ses));}catch{flushing.delete(ses);}
}
function secureSession(ses,preview){
 if(guarded.has(ses))return;
 guarded.add(ses);
 ses.setPermissionRequestHandler((_contents,_permission,done)=>done(false));
 ses.setPermissionCheckHandler(()=>false);
 ses.on('will-download',(e)=>e.preventDefault());
 if(preview)ses.webRequest.onBeforeRequest({urls:['http://*/*','https://*/*','ws://*/*','wss://*/*']},(_details,done)=>done({cancel:true}));
 // 收到子域响应就落一次：登录成功的那一跳（PASS_ID 写入）立刻持久化，不必等退出。
 else ses.webRequest.onCompleted({urls:['https://*/*']},details=>{if(details.resourceType==='mainFrame')flushCookies(ses)});
}
// 允许的导航范围：正式页面是「本平台的官方域」而不是「同一个源」。
// 拼多多的客服平台、售后工作台、站内工具分布在 mms/chat-merchant/agentseller 等多个子域，
// 按 origin 判断会把它们全拦掉（抖店走 workbench-browser 的 hostIn 域判断，所以能进飞鸽）。
// domain 来自 platform/registry.js（如 pinduoduo.com），只放行 https + 该域及其子域。
function inDomain(host,domain){return !!domain&&(host===domain||host.endsWith('.'+domain));}
function allowedTop(raw,target,preview,domain){
 try{
  const url=new URL(raw);if(url.username||url.password)return false;
  if(preview){url.hash='';return url.href===target;}
  if(url.protocol!=='https:')return false;
  if(url.origin===new URL(target).origin)return true;
  return inDomain(url.hostname,String(domain||'').toLowerCase());
 }catch{return false}
}
// 商家页面点了会开新窗口的入口（拼多多「客服平台」等）时，本平台官方域内的就载入同一个视图，而不是静默吞掉点击。
// 片段（#/workbench）地址在这里去掉：Electron 收到已经带片段的地址，页面脚本不会再自己换成对应子页面。
// 跨平台域名一律不跟随，同一防线的另一半仍是 allowedTop 的 will-navigate 校验。
function windowTarget(raw,target,preview,domain){
 if(!allowedTop(raw,target,preview,domain))return '';
 try{const url=new URL(raw);if(preview)return url.href;url.hash='';return url.href;}catch{return ''}
}
function channelController({ui,getShop,platforms,mock,namespace}){
 let current=null,mounted=false,geometry=null,wants=false;
 const retained=new Map();
 function detach(){
  if(!mounted)return;
  const win=ui();if(win&&!win.isDestroyed()&&current)win.contentView.removeChildView(current.view);
  mounted=false;
 }
 function drop(entry){
  if(!entry)return;if(current===entry){detach();current=null;}
  // 关掉页面前把 cookie 落盘：隐藏页面被回收、店铺删除都走这里，否则登录态可能只留在内存。
  if(!entry.view.webContents.isDestroyed())flushCookies(entry.view.webContents.session);
  retained.delete(entry.key);if(!entry.view.webContents.isDestroyed())entry.view.webContents.close();
 }
 function removeShop(id){for(const entry of retained.values())if(entry.shopId===id)drop(entry);}
 function dispose(){for(const entry of retained.values())drop(entry);}
 function hide(){wants=false;geometry=null;detach();return {state:'hidden'};}
 function rect(raw,win){
  const zoom=win.webContents.getZoomFactor(),[width,height]=win.getContentSize();
  if(![raw.x,raw.y,raw.width,raw.height].every(Number.isFinite))return null;
  const x=Math.max(0,Math.ceil(raw.x*zoom)),y=Math.max(42,Math.ceil(raw.y*zoom));
  const right=Math.min(width,Math.floor((raw.x+raw.width)*zoom)),bottom=Math.min(height,Math.floor((raw.y+raw.height)*zoom));
  return right>x+20&&bottom>y+20?{x,y,width:right-x,height:bottom-y}:null;
 }
 function display(){
  const win=ui();if(!win||win.isDestroyed()||!current||current.state!=='ready'||!wants||!geometry)return;
  current.view.setBounds(geometry);
  if(!mounted){win.contentView.addChildView(current.view);mounted=true;}
 }
 // 注入逆向得到的 vendor 脚本与平台适配器。页面跳转会清掉上下文，所以每个 ready 都重跑一次。
 async function inject(entry){
  const wc=entry?.view?.webContents;
  if(!wc||wc.isDestroyed()||entry.injecting||!allowedTop(wc.getURL(),entry.target,entry.preview,entry.domain))return;
  // 登录/风控页不注入：未登录时他们的脚本会去打接口，反而触发 402
  if(!entry.preview&&/\/(login|passport|sign|sso|verify)/i.test(wc.getURL()))return;
  entry.injecting=true;
  const platform=entry.platform||'pdd';
  try{
   const vendor=await wc.executeJavaScript(VENDOR,true).catch(e=>'ERR:'+e.message);
   // 只加载公共组 + 当前平台组，避免把别家脚本塞进这个页面
   const loaded=await wc.executeJavaScript(`(function(){var v=window.__yikeVendor;if(!v)return 'no-vendor';var n=v.load('common');if(v.groups.indexOf(${JSON.stringify(platform)})>=0)n+=v.load(${JSON.stringify(platform)});return n;})()`,true).catch(e=>'ERR:'+e.message);
   // 平台名与选择器预设必须先写进页面，适配器注入时才读得到
   await wc.executeJavaScript(`window.__YIKE_PLATFORM=${JSON.stringify(platform)};window.__YIKE_SELECTORS=${JSON.stringify(SELECTOR_PRESETS[platform]||{})};true`,true).catch(()=>{});
   const adapter=await wc.executeJavaScript(adapterFor(platform),true).catch(e=>'ERR:'+e.message);
   entry.injected=true;
   console.log('[yike] 注入',platform,vendor,'groups='+loaded,adapter);
  }finally{entry.injecting=false}
 }
 async function diagnose(shopId){
  if(!current||current.shopId!==shopId)return {ok:false,error:'渠道未打开'};
  const wc=current.view.webContents;
  if(wc.isDestroyed())return {ok:false,error:'页面已关闭'};
  return wc.executeJavaScript('window.__sp?window.__sp.diagnose():{ok:false,error:"adapter not injected"}',true);
 }
 // Never return a full URL, query, hash, history entry or raw net error to the shell.
 function historyIndex(entry,direction){
  const wc=entry.view.webContents;if(wc.isDestroyed())return -1;
  const nav=wc.navigationHistory,i=nav.getActiveIndex()+direction;
  if(i<0||i>=nav.length())return -1;
  try{return allowedTop(nav.getEntryAtIndex(i)?.url,entry.target,entry.preview,entry.domain)?i:-1}catch{return -1}
 }
 function status(){
  if(!current)return {state:'hidden'};
  const entry=current,wc=entry.view.webContents,alive=!wc.isDestroyed();
  const loading=alive&&(entry.state==='loading'||wc.isLoadingMainFrame());
  const root=entry.preview?'本地演示':((alive&&publicAddress(wc.getURL(),entry.target,entry.domain))||publicAddress(entry.target,entry.target,entry.domain));
  return {state:entry.state,shopId:entry.shopId,preview:entry.preview,message:entry.message||'',
   origin:root,loading,notice:entry.notice||'',
   back:alive&&!loading&&historyIndex(entry,-1)>=0,forward:alive&&!loading&&historyIndex(entry,1)>=0,
   home:alive&&!loading&&(entry.state==='error'||wc.getURL()!==entry.target),
   reload:alive&&!loading&&entry.state==='ready'};
 }
 function notify(){const win=ui();if(win&&!win.isDestroyed()&&!win.webContents.isDestroyed())win.webContents.send('channel:state',status());}
 function project(raw={}){
  const win=ui();if(!win||win.isDestroyed())return hide();
  const bounds=rect(raw,win);if(!bounds)return hide();
  const shop=raw.shopId?getShop(raw.shopId):null;
  // A live page can be requested only by the trusted shell, via the explicit official-entry action.
  const preview=mock;
  if(!mock&&raw.preview!==false){hide();return {state:'hidden',shopId:shop?.id??null,preview:false,message:'请选择渠道并启动官方网页。'};}
  const target=preview?demoUrl:(shop&&platforms[shop.platform]?.url);
  // 该平台允许的官方域（platform/registry.js 的 domain），决定导航与弹窗跟着去哪儿。
  const domain=preview?'':(shop&&platforms[shop.platform]?.domain)||'';
  if(!target){hide();current=null;return {state:'unsupported',preview,shopId:shop?.id??null,message:'该渠道暂未配置官方网页入口，请使用平台官方客户端。'};}
  const shopId=shop?.id??null,key=JSON.stringify([shopId,preview]),retry=typeof raw.retry==='string'?raw.retry.slice(0,40):'';
  wants=true;geometry=bounds;
  if(current?.key!==key){detach();current=null;}
  let cached=retained.get(key);
  if(cached?.view.webContents.isDestroyed()||(cached?.state==='error'&&cached.retry!==retry)){drop(cached);cached=null;}
  if(cached){current=cached;current.used=Date.now();display();return status();}
  // Limit disposable sample pages. An official page may hold an unsent form; never evict it silently.
  if(preview){
   const demos=[...retained.values()].filter(x=>x.preview).sort((a,b)=>a.used-b.used);
   if(demos.length>=8)drop(demos[0]);
  }
  const view=new WebContentsView({webPreferences:{
   partition:preview?'yike-preview-'+randomUUID():'persist:yike-account-'+namespace+'-shop-'+shop.id,
   nodeIntegration:false,contextIsolation:true,sandbox:true,webSecurity:true,allowRunningInsecureContent:false,
   webviewTag:false,disableDialogs:true,backgroundThrottling:true
  }});
  const entry={view,key,shopId,preview,target,domain,retry,createdAt:Date.now(),state:'loading',message:'',notice:'',used:Date.now(),platform:shop?.platform||null,injecting:false,injected:false};retained.set(key,entry);current=entry;
  const wc=view.webContents;secureSession(wc.session,preview);
  const fail=()=>{if(retained.get(key)!==entry)return;entry.state='error';entry.message=entry.notice||(preview?'演示页暂不可用，请重新加载。':'连接官方后台失败，请检查网络后重试。');if(current===entry){detach();notify();}};
  // 被拒时提示里带上目标域名：排查「点了没反应」时不用再猜它想跳到哪。
  const rejectNavigation=e=>{
   let host='';try{host=new URL(e.url).hostname}catch{}
   e.preventDefault();entry.notice='此入口仅允许本平台官方域（'+(domain||'当前站点')+'），不会打开'+(host?' '+host:'其他站点')+'。';
   if(current===entry)notify();};
  const changed=()=>{if(current===entry)notify();};
  // Never claim to be a normal browser or bypass the platform's embedded-login policy.
  wc.setWindowOpenHandler(({url:raw})=>{
   const u=windowTarget(raw,target,preview,domain);
   if(u){entry.notice='';setImmediate(()=>{if(!wc.isDestroyed())void wc.loadURL(u).catch(()=>{});});return {action:'deny'};}
   entry.notice='商家页面请求打开外部窗口，工作区内不会打开。';changed();return {action:'deny'};
  });
  wc.on('will-attach-webview',e=>e.preventDefault());
  wc.on('will-navigate',e=>{if(!allowedTop(e.url,target,preview,domain))rejectNavigation(e)});
  wc.on('will-frame-navigate',e=>{if(e.isMainFrame&&!allowedTop(e.url,target,preview,domain))rejectNavigation(e)});
  wc.on('will-redirect',e=>{if(e.isMainFrame&&!allowedTop(e.url,target,preview,domain))rejectNavigation(e)});
  wc.on('did-start-loading',changed);
  wc.on('did-navigate-in-page',(_e,_url,top)=>{if(top){entry.notice='';changed();}});
  // 每一级主框架导航完成就落盘一次：登录跳转、子域切换、客服平台都不漏。
  wc.on('did-navigate',(_e,_url,code)=>{entry.notice='';tracePublic(entry,code,wc.getTitle());flushCookies(wc.session);changed();});
  wc.on('will-prevent-unload',e=>{flushCookies(wc.session);e.preventDefault();});
  wc.on('page-title-updated',(_e,title)=>{tracePublic(entry,'标题更新',title);});
  wc.on('did-stop-loading',()=>{
   if(retained.get(key)!==entry)return;
   if(entry.state!=='error'&&allowedTop(wc.getURL(),target,preview,domain)){
    entry.state='ready';entry.message='';if(current===entry)display();void inject(entry);
   }
   changed();
  });
  wc.on('render-process-gone',fail);
  wc.on('did-fail-load',(_e,_code,_msg,_url,mainFrame)=>{if(mainFrame&&_code!==-3)fail();});
  wc.on('before-input-event',(e,input)=>{
   if(input.type==='keyDown'&&!input.isComposing&&!input.alt&&!input.shift&&(process.platform==='darwin'?input.meta:input.control)&&String(input.key).toLowerCase()==='k'){
    e.preventDefault();win.webContents.focus();win.webContents.send('channel:focus-search');
   }
  });
  // 先落一个空白页，把 stealth 装上，再导航到真实站点：
  // CDP 的 addScriptToEvaluateOnNewDocument 只对之后的文档生效，顺序不能反。
  (async()=>{
   try{await wc.loadURL('about:blank');await applyStealth(wc);}catch(e){console.warn('[yike] stealth 未装:',e.message);}
   if(wc.isDestroyed())return;
   wc.loadURL(target).then(()=>{
    if(retained.get(key)!==entry||wc.isDestroyed())return;
    if(!allowedTop(wc.getURL(),target,preview,domain)){fail();return;}
    entry.state='ready';entry.message='';if(current===entry){display();notify();}void inject(entry);
   },fail);
  })();
  return status();
 }
 function command({shopId,preview,action}={}){
  if(!current||!wants||current.shopId!==shopId||current.preview!==preview)return {state:'hidden'};
  const e=current,wc=e.view.webContents;
  if(wc.isDestroyed()||!['back','forward','reload','home'].includes(action))return status();
  const st=status();if(!st[action])return st;
  e.notice='';
  if(action==='back'||action==='forward'){
   const i=historyIndex(e,action==='back'?-1:1);if(i>=0){if(e.state==='error')e.state='loading';wc.navigationHistory.goToIndex(i);}
  }else if(action==='reload'){if(allowedTop(wc.getURL(),e.target,e.preview,e.domain))wc.reload();}
  else if(action==='home'){
   if(e.state==='error')e.state='loading';e.message='';
   void wc.loadURL(e.target).catch(()=>{if(!wc.isDestroyed()&&retained.get(e.key)===e){e.state='error';e.message='无法打开渠道首页，请重新加载。';if(e===current){detach();notify();}}});
  }
  return status();
 }
 // 退出前把所有渠道分区的登录 Cookie 落盘；返回 Promise 供工作台在退出时等待。
 async function flushAll(){
  const done=[];
  for(const entry of retained.values()){
   const wc=entry?.view?.webContents;
   if(!wc||wc.isDestroyed())continue;
   try{done.push(wc.session.cookies.flushStore())}catch{}
  }
  await Promise.allSettled(done);
 }
 return {project,command,hide,dispose,removeShop,diagnose,run,flushAll};

}
module.exports={channelController,allowedTop,publicAddress,windowTarget,secureSession,flushCookies};

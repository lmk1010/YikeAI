'use strict';
// Official merchant pages. After the merchant signs in, a page adapter reads the conversation list,
// opens a conversation and types/sends a reply (same approach as the reference product).
// It never captures credentials: vendor scripts are allow-listed and exfiltration endpoints are blocked.
const {WebContentsView}=require('electron'),{createHash,randomUUID}=require('node:crypto'),{join}=require('node:path'),{pathToFileURL}=require('node:url'),fs=require('node:fs');
const platforms=require('./platform/registry'),{applyStealth}=require('./stealth');
const {attachDevTools}=require('./devtools');
const proxyRulesFor=cfg=>!cfg||cfg.enabled!==true||!cfg.host||!cfg.port?{mode:'system'}:{mode:'fixed_servers',proxyRules:(cfg.scheme||'http')+'://'+cfg.host+':'+cfg.port,proxyBypassRules:'<local>'};
const partitionName=(namespace,id,preview)=>'persist:yike-passive-'+createHash('sha256').update(JSON.stringify([namespace,id,preview])).digest('hex');
const samplePath=join(__dirname,'../channel-demo/index.html'),SAMPLE=pathToFileURL(process.platform==='win32'?samplePath.replace(/^[a-z]:/,d=>d.toUpperCase()):samplePath).href;
const portals=Object.freeze(Object.fromEntries(Object.values(platforms).map(p=>[p.id,p.url])));
const domains=Object.freeze(Object.fromEntries(Object.values(platforms).map(p=>[p.id,p.domain])));
function hostIn(host,domain){return !!domain&&(host===domain||host.endsWith('.'+domain));}
function valid(raw,target,sample,platform){
 try{const u=new URL(raw),t=new URL(target);if(sample){u.hash='';return u.href===SAMPLE;}
  if(u.protocol!=='https:'||u.username||u.password)return false;
  return u.origin===t.origin||hostIn(u.hostname,domains[platform]);}catch{return false}
}
function httpsUpgrade(raw,target,platform){
 try{const u=new URL(raw);if(u.protocol!=='http:'||u.username||u.password)return null;
  u.protocol='https:';return valid(u.href,target,false,platform)?u.href:null;}catch{return null}
}
// ---- page adapter ----
const ADAPTER=fs.readFileSync(join(__dirname,'../injected/pdd.js'),'utf8');
// 抖店走飞鸽内部 IM SDK，不点页面（标定见 docs/DOUYIN-CALIBRATION.md）。其余平台用通用 DOM 适配器。
const ADAPTERS={douyin:fs.readFileSync(join(__dirname,'../injected/douyin.js'),'utf8'),jd:fs.readFileSync(join(__dirname,'../injected/jd.js'),'utf8')};
// 抖店：选店后落在 fxg 后台，客服工作在飞鸽（im.jinritemai.com）。飞鸽以新窗口打开，这里改为同视图跳转。
const FEIGE='https://im.jinritemai.com/pc_seller_v2/main/workspace';
const ADMIN_URLS=Object.freeze({jd:'https://shop.jd.com/jdm/home',pdd:'https://mms.pinduoduo.com/home/'});
function normalizeTab(platform,rawTab,preview){return !preview&&rawTab==='admin'&&ADMIN_URLS[platform]?'admin':'main';}
function entryKey(id,preview,tab='main'){return tab==='main'?(id+':'+preview):(id+':'+preview+':'+tab);}
function targetForTab(platform,preview,tab){return preview?SAMPLE:(tab==='admin'&&ADMIN_URLS[platform]?ADMIN_URLS[platform]:portals[platform]);}
// 进入地址：抖店已有未过期的登录 Cookie 时直接打开飞鸽，省掉「登录页 → 后台 → 飞鸽」两跳（约 10 秒）。
// 服务端登录已失效时飞鸽会自己跳回登录页，后续仍按原有掉线/登录状态处理。
const JD_WEB_OFFLINE_MSG='网页版咚咚已停服或跳转京麦客户端。可切换到「京麦后台」页签保持登录，继续同步售后与商品知识。';
const JD_OFFLINE_HOSTS=/^(jingmai|jm)\.jd\.com$/i;
const JD_OFFLINE_PATH=/\/(offline|download|deprecated)(\/|$|\?|\.)/i;
function jdWebDongdongOffline(platform,raw){try{const u=new URL(String(raw||''));if(platform!=='jd')return false;if(JD_OFFLINE_HOSTS.test(u.hostname))return true;return u.hostname==='dongdong.jd.com'&&JD_OFFLINE_PATH.test(u.pathname);}catch{return false}}
function jdAdminPage(platform,raw,adminMode=false){try{const u=new URL(String(raw||''));if(platform!=='jd'||LOGIN_PATH.test(u.pathname)||/^(passport|sso|login)\./i.test(u.hostname))return false;return hostIn(u.hostname,'shop.jd.com')||(adminMode&&hostIn(u.hostname,'jm.jd.com'));}catch{return false}}
function isAbortLoadError(err){return !!(err&&(err.errno===-3||err.code==='ERR_ABORTED'||/ERR_ABORTED|\(-3\)/.test(String(err.message||''))));}
async function entryUrl(e){
 if(e.preview||e.tab==='admin')return e.target;
 if(e.platform!=='douyin')return e.target;
 try{
  const list=await e.view.webContents.session.cookies.get({url:'https://im.jinritemai.com/',name:'sessionid'});
  if(list.some(c=>c.value&&(!c.expirationDate||c.expirationDate*1000>Date.now())))return FEIGE;
 }catch{}
 return e.target;
}
function feigeHop(platform,raw){try{const u=new URL(raw);return platform==='douyin'&&u.hostname==='fxg.jinritemai.com'&&!LOGIN_PATH.test(u.pathname);}catch{return false}}
const PRESETS=require('../injected/presets.json');
// Only scripts that define an on-demand API and do nothing on load. Everything else in the reference
// bundle is a parameterised action (clicks, sends) or collects login credentials, and is never loaded.
const VENDOR_ALLOW={pdd:['117-window..js','127-script.js'],jd:['012-window..js']};
const VENDOR_CODE=Object.fromEntries(Object.entries(VENDOR_ALLOW).map(([g,files])=>[g,files.map(f=>fs.readFileSync(join(__dirname,'../injected/vendor',g,f),'utf8'))]));
const LOGIN_PATH=/\/(login|passport|sign|sso|verify|auth)(\/|$|\?|\.)/i;
// 京东账号没有京麦客服权限时，工作台会跳到该页；该页在 https/http 间 301↔302 死循环，
// 跟着走会变成 ERR_TOO_MANY_REDIRECTS，被误报成网络错误。
const JD_NO_PERMISSION_PATH=/^\/workbench\/error\.html$/i;
const JD_NO_PERMISSION='该京东账号暂无京麦客服权限，请联系京东客服运营添加权限，或换成有权限的京麦客服账号后重新登录。';
const JD_HTTP_LOOP='页面在 HTTPS 与 HTTP 间反复跳转，已停止加载（若该账号无京麦客服权限，请联系运营添加权限后重试）。';
function jdNoPermissionPage(platform,raw){try{const u=new URL(raw);return platform==='jd'&&hostIn(u.hostname,'jd.com')&&JD_NO_PERMISSION_PATH.test(u.pathname);}catch{return false}}
// 脱敏导航目标：仅保留协议+域名+路径，绝不输出 query/hash/token/凭据。
function safeNavTarget(raw){
 try{const u=new URL(String(raw));return (u.protocol+'//'+u.hostname+u.pathname).slice(0,120);}
 catch{return String(raw||'').split(/[?#]/)[0].slice(0,120);}
}
function navWarn(stage,platform,raw,extra=''){
 try{typeof console!=='undefined'&&console.warn?.('[yike][channel]',stage,platform||'-',safeNavTarget(raw),extra);}catch{}
}
function jdHttpLoopHit(e,raw){
 let k='jd';try{const u=new URL(String(raw));k=u.hostname+u.pathname;}catch{}
 const now=Date.now(),prev=e.httpUpgrades?.get(k);
 const list=(prev||[]).filter(t=>now-t<5000);
 list.push(now);
 (e.httpUpgrades??=new Map()).set(k,list);
 return list.length>2;
}
const BLOCK_HOST=/(^|\.)(xixikf\.cn|ailag\.cn|zhikest\.cn|mshy\.cn)$/i,BLOCK_PATH=/PDDloginData|[?&](pass|password)=/i;
// In-page guard, installed before any vendor/adapter code: same rules as the network block, so credentials
// or page data cannot leave through fetch/XHR/beacon/image even where the network hook is bypassed.
const PAGE_GUARD=`(function(){if(window.__yikeGuard)return;Object.defineProperty(window,'__yikeGuard',{value:1});
 var H=${BLOCK_HOST},P=${BLOCK_PATH};function bad(u){try{var x=new URL(String(u),location.href);return H.test(x.hostname)||P.test(x.pathname+x.search);}catch(e){return false;}}
 var f=window.fetch;window.fetch=function(i,o){var u=i&&i.url||i;if(bad(u))return Promise.reject(new TypeError('blocked by yike'));return f.apply(this,arguments);};
 var op=XMLHttpRequest.prototype.open;XMLHttpRequest.prototype.open=function(m,u){if(bad(u))throw new TypeError('blocked by yike');return op.apply(this,arguments);};
 if(navigator.sendBeacon){var sb=navigator.sendBeacon.bind(navigator);navigator.sendBeacon=function(u,d){return bad(u)?false:sb(u,d);};}
 var d=Object.getOwnPropertyDescriptor(HTMLImageElement.prototype,'src');if(d&&d.set)Object.defineProperty(HTMLImageElement.prototype,'src',{configurable:true,get:d.get,set:function(v){if(bad(v))return;d.set.call(this,v);}});
})();`;
// URL metadata comes from the native surface after a successful top-level navigation, never from page text.
function sourceFor(raw,target,preview,platform){
 if(!valid(raw,target,preview,platform))return null;
 if(preview)return {kind:'sample',label:'本地示例',address:'内置示例页面'};
 const u=new URL(raw),v=platforms[platform]?.name;
 if(!v)return null;
 const known=new Set(['','login','common','auth','sso','passport','home','dashboard','workbench','index','console','chat-merchant']);
 const pathname=u.pathname.split('/').map(part=>known.has(part)?part:'…').join('/');
 return {kind:'official',label:v+' · 官方后台',address:u.origin+pathname};
}
const HALLEY_PRODUCT_URL=/halley(ProductPage|QueryUserPage)/i;
function extractJdHalleyProducts(url,payload){
 const u=String(url||'');
 if(!HALLEY_PRODUCT_URL.test(u)||!payload||typeof payload!=='object')return [];
 const data=payload.data&&typeof payload.data==='object'?payload.data:payload;
 let rawList=[];
 if(/halleyProductPage/i.test(u)){
  rawList=Array.isArray(data)?data:(Array.isArray(data.data)?data.data:(Array.isArray(data.list)?data.list:(Array.isArray(data.products)?data.products:(data.pid?[data]:[]))));
 }else{
  const browse=data.browse&&Array.isArray(data.browse.data)?data.browse.data:(Array.isArray(data.browse)?data.browse:[]);
  rawList=[...(data.product&&typeof data.product==='object'?[data.product]:[]),...browse];
 }
 const clip=(v,n)=>String(v??'').replace(/\s+/g,' ').trim().slice(0,n);
 const out=[];
 for(const raw of rawList){
  if(!raw||typeof raw!=='object')continue;
  const pid=String(raw.pid??raw.skuId??raw.id??raw.wareId??'').trim();
  const name=clip(raw.name||raw.title||raw.skuName||raw.productName,120);
  if(!/^\d{1,30}$/.test(pid))continue;
  const price=String(raw.price3??raw.price??raw.jdPrice??raw.salePrice??'').trim().slice(0,30);
  const props=[],groups=[...(Array.isArray(raw.propGroups)?raw.propGroups:[]),...(Array.isArray(raw.expandGroups)?raw.expandGroups:[])];
  for(const g of groups){
   if(!g||props.length>=24)continue;
   if(Array.isArray(g.attrs)){for(const a of g.attrs){if(props.length>=24)break;if(a&&(a.attrName||a.attrVal))props.push(clip(a.attrName,30)+'：'+clip(a.attrVal,60));}}
   else if(g.attrName||g.attrVal)props.push(clip(g.attrName,30)+'：'+clip(g.attrVal,60));
  }
  out.push({id:pid,pid,name:name||'未命名商品',price,color:clip(raw.color,40),size:clip(raw.size,40),brandName:clip(raw.brandName,50),
   stock:Number.isFinite(Number(raw.stock))?Number(raw.stock):1,sold:String(raw.sold??'').trim().slice(0,20),onSale:raw.onSale!==false,props,url:'https://item.jd.com/'+pid+'.html'});
 }
 return out;
}
function createBrowser({ui,getShop,namespace,mock,onLive,onStatus,getProxy=null,jdBootCheckMs=2200}){
 const entries=new Map(),sessionWired=new WeakSet();let visible=null,owner=null,viewSession=0;
 function state(e){if(!e)return {state:'hidden'};const wc=e.view.webContents,h=wc.navigationHistory,tab=e.tab||'main';
 return {shopId:e.id,preview:e.preview,tab,projection:e.projection,platform:e.platform||'',jdAdminMode:e.platform==='jd'&&tab==='admin',state:e.error?'error':e.ready?'ready':'loading',loading:!e.error&&!e.ready,back:h.canGoBack(),forward:h.canGoForward(),reload:true,home:true,
  source:e.ready&&!e.error?sourceFor(wc.getURL(),e.target,e.preview,e.platform):null,live:!!e.live,errorCode:e.error?(e.errorCode||''):'',message:e.error?(e.errorMessage||'请检查网络后重试。'):''};}
 function push(e){const w=ui();if(visible===e&&w&&!w.isDestroyed())w.webContents.send('channel:state',state(e));}
 async function configureNetwork(e,force=false){
  if(!e||e.view.webContents.isDestroyed())return;
  const cfg=!e.preview&&typeof getProxy==='function'?getProxy(e.id):null;
  e.proxy=cfg;e.proxyAuthFails=0;
  const wc=e.view.webContents,ses=wc.session;
  const rules=proxyRulesFor(cfg),key=JSON.stringify(rules);
  if(typeof ses?.setProxy==='function'&&(force||key!==e.proxyKey)){try{await ses.setProxy(rules);e.proxyKey=key;}catch{}}
  if(typeof wc.setWebRTCIPHandlingPolicy==='function'){
   try{wc.setWebRTCIPHandlingPolicy(cfg?.enabled&&cfg.webrtcGuard!==false?'disable_non_proxied_udp':'default');}catch{}
  }
 }
 function tryRecoverJdLoadError(e){
  if(!e||e.platform!=='jd'||e.preview||e.tab==='admin'||e.view.webContents.isDestroyed())return false;
  const wc=e.view.webContents,now=Date.now();
  e.jdAutoRetries=(e.jdAutoRetries||[]).filter(t=>now-t<120000);
  if(e.jdAutoRetries.length>=2){
   e.live=false;e.reason='咚咚页面加载失败，请点击页面上的刷新按钮';
   setStatus(e,'error');push(e);onLive?.(e.id,false);
   return false;
  }
  const attempt=e.jdAutoRetries.length+1;
  e.jdAutoRetries.push(now);
  e.live=false;e.reason='咚咚页面加载失败，正在自动刷新…';
  setStatus(e,'connecting');push(e);onLive?.(e.id,false);
  navWarn('jd-load-failed-recover',e.platform,wc.getURL()||e.target,'attempt='+attempt);
  const reloadClean=()=>{if(!wc.isDestroyed()){if(typeof wc.reloadIgnoringCache==='function')wc.reloadIgnoringCache();else if(typeof wc.reload==='function')wc.reload();else load(e);}};
  if(attempt===1&&typeof wc.executeJavaScript==='function'){
   void wc.executeJavaScript('window.__sp&&window.__sp.clickRefresh?window.__sp.clickRefresh():null',true)
    .then(r=>{if(entries.get(entryKey(e.id,false,e.tab))!==e||e.tab==='admin'||wc.isDestroyed())return;if(r?.ok&&r.clicked)scheduleJdBootCheck(e,Math.max(jdBootCheckMs,Math.round(jdBootCheckMs*1.5)));else reloadClean();})
    .catch(()=>reloadClean());
   return true;
  }
  reloadClean();
  return true;
 }
 function scheduleJdBootCheck(e,delay=jdBootCheckMs){
  if(!e||e.platform!=='jd'||e.preview||e.tab==='admin')return;
  if(e.jdBootTimer&&typeof clearTimeout==='function'){clearTimeout(e.jdBootTimer);e.jdBootTimer=null;}
  e.jdBootTimer=setTimeout(()=>{
   e.jdBootTimer=null;
   const wc=e.view.webContents;
   if(entries.get(entryKey(e.id,false,e.tab))!==e||e.tab==='admin'||wc.isDestroyed()||typeof wc.executeJavaScript!=='function')return;
   void wc.executeJavaScript('window.__sp&&window.__sp.status?window.__sp.status():null',true).then(s=>{
    if(entries.get(entryKey(e.id,false,e.tab))!==e||e.tab==='admin'||wc.isDestroyed())return;
    if(s?.loadFailed===true){void tryRecoverJdLoadError(e);return;}
    if(s?.ok&&!s.loginExpired&&!s.networkError){e.reason='';e.jdAutoRetries=[];}
   }).catch(()=>{});
  },delay);
 }
 function load(e){const seq=(e.loadSeq=(e.loadSeq||0)+1);e.ready=false;e.error=false;e.errorCode='';e.errorMessage='';e.live=false;e.sessionAlive=false;e.httpUpgrades?.clear();if(e.jdBootTimer&&typeof clearTimeout==='function'){clearTimeout(e.jdBootTimer);e.jdBootTimer=null;}if(e.crashTimer&&typeof clearTimeout==='function'){clearTimeout(e.crashTimer);e.crashTimer=null;}push(e);const wc=e.view.webContents;let targetUrl='';
  void (async()=>{
   await configureNetwork(e);
   if(e.loadSeq!==seq||wc.isDestroyed())return;
   // Install the page patch before the first real document (CDP only affects later documents).
   if(!e.preview&&!e.patched){e.booting=true;try{await wc.loadURL('about:blank');await applyStealth(wc);}catch{}e.booting=false;e.patched=true;}
   if(e.loadSeq!==seq||wc.isDestroyed())return;
   targetUrl=await entryUrl(e);
   if(e.loadSeq!==seq||wc.isDestroyed())return;
   await wc.loadURL(targetUrl);
  })().catch(err=>{
   if(e.loadSeq!==seq||wc.isDestroyed()||isAbortLoadError(err))return;
   navWarn('load-failed',e.platform,targetUrl||e.target,String(err?.code||err?.errno||err?.message||''));
   if(!e.error){e.error=true;if(!e.errorMessage)e.errorMessage=err?.errno?'页面加载失败（错误码 '+err.errno+'），请检查网络后重试。':'请检查网络后重试。';}
   push(e);
  });}
 // Shop connection state, as the reference client shows it in its store list: online / login / dropped / error.
 // A dropped page (signed-in page fell back to the login screen) is reloaded once with its saved session.
 function setStatus(e,next){if(e.status===next)return;const prev=e.status;e.status=next;e.statusAt=Date.now();
  // 被挤下线（账户在别处登录）不自动重载：重载会反过来挤掉另一端，两边互踢。由用户在官方页点「刷新」。
  if(next==='dropped'&&!e.kicked&&(e.reconnects||0)<1){e.reconnects=(e.reconnects||0)+1;setTimeout(()=>{if(entries.get(e.id+':false')===e&&e.status==='dropped')load(e);},5000);}
  onStatus?.(e.id,next,prev);}
 // Adapter injection on every ready, signed-in page (navigation drops page context). Login pages are left alone.
 async function inject(e){
  const wc=e.view.webContents;if(e.preview||wc.isDestroyed()||e.injecting)return;
  const url=wc.getURL();let loginPage=false;try{loginPage=LOGIN_PATH.test(new URL(url).pathname)}catch{}
  if(!valid(url,e.target,false,e.platform)||loginPage){
   if(loginPage)e.wasLogin=true;
   if(e.tab==='admin'){e.sessionAlive=false;push(e);return;}
   e.live=false;e.sessionAlive=false;setStatus(e,e.everLive?'dropped':'login');push(e);return;
  }
  // 从登录页跳回工作台 = 登录成功：立即把该分区的 Cookie 落盘（对齐智客「登录后保存 Cookie」，不等退出才 flush）。
  if(e.wasLogin){
   e.wasLogin=false;try{Promise.resolve(wc.session.cookies?.flushStore?.()).catch(()=>{});}catch{}
   if(e.tab==='admin'){
    const mainEntry=entries.get(entryKey(e.id,false,'main'));
    if(mainEntry&&(mainEntry.status==='login'||mainEntry.status==='dropped')&&!mainEntry.view.webContents.isDestroyed())load(mainEntry);
   }
  }
  if(e.tab==='admin'){
   const mainEntry=entries.get(entryKey(e.id,false,'main'));
   const prevStatus=mainEntry?.status||e.status;
   e.sessionAlive=true;e.live=false;e.everLive=true;e.error=false;e.errorCode='';e.errorMessage='';
   e.reason=e.platform==='jd'?'京麦后台保活中（售后与商品同步正常）':'';
   e.status='online';e.statusAt=Date.now();
   if(e.platform==='jd'&&jdAdminPage(e.platform,url,true)&&!mainEntry?.live&&prevStatus!=='online'){
    onStatus?.(e.id,'online',prevStatus);
   }
   push(e);return;
  }
  if(feigeHop(e.platform,url)){e.live=false;push(e);void wc.loadURL(FEIGE).catch(()=>{});return;}
  if(e.platform==='jd'&&jdAdminPage(e.platform,url,false)){
   e.sessionAlive=true;e.live=false;e.everLive=true;e.error=false;e.errorCode='';e.errorMessage='';
   e.reason='京麦后台保活中（售后与商品同步正常）';
   setStatus(e,'online');push(e);return;
  }
  e.injecting=true;
  try{
   await wc.executeJavaScript(PAGE_GUARD,true);
   for(const code of VENDOR_CODE[e.platform]||[])await wc.executeJavaScript('try{'+code+'}catch(_){}',true).catch(()=>{});
   await wc.executeJavaScript('window.__YIKE_PLATFORM='+JSON.stringify(e.platform)+';window.__YIKE_SELECTORS='+JSON.stringify(PRESETS[e.platform]||{})+';true',true);
   const r=await wc.executeJavaScript(ADAPTERS[e.platform]||ADAPTER,true);e.live=typeof r==='string'&&/^(ok|already)/.test(r);
  }catch{e.live=false}finally{e.injecting=false;if(e.live){e.everLive=true;e.reconnects=0;e.kicked=false;e.reason='';setStatus(e,'online');watch(e);if(e.platform==='jd')scheduleJdBootCheck(e);}push(e);onLive?.(e.id,e.live);}
 }
 // 抖店：飞鸽会话过期时 URL 不一定跳登录页，直接读飞鸽自身的 loginExpired / networkError。
 // 拼多多：读客服页 store 的阻断弹层（账户在别处登录 / 网络出现问题）。
 function watch(e){
  if(!['douyin','pdd','jd'].includes(e.platform)||e.health)return;
  const probe=e.platform==='pdd'?'window.__sp&&window.__sp.health?window.__sp.health():null':'window.__sp&&window.__sp.status?window.__sp.status():null';
  e.health=setInterval(()=>{const wc=e.view.webContents;if(wc.isDestroyed()){clearInterval(e.health);e.health=null;return;}
   if(!e.live)return;
   void wc.executeJavaScript(probe,true).then(s=>{
    if(e.platform==='jd'&&s?.loadFailed===true){tryRecoverJdLoadError(e);return;}
    // 卡消息兜底（智客「卡消息规则」）：飞鸽内部连续 3 次读不到或网络异常持续，刷新页面重新接入；10 分钟内最多一次。
    const stuck=!s||!s.ok||s.networkError;e.stuck=stuck?(e.stuck||0)+1:0;
    if(e.stuck>=3&&!e.kicked&&Date.now()-(e.refreshedAt||0)>600000){e.stuck=0;e.refreshedAt=Date.now();e.live=false;setStatus(e,'connecting');push(e);onLive?.(e.id,false);wc.reload();return;}
    if(!s||!s.ok)return;
    e.reason=s.reason?String(s.reason).slice(0,40):'';e.kicked=!!s.kicked;
    if(s.loginExpired){e.live=false;setStatus(e,'dropped');push(e);onLive?.(e.id,false);}
    else if(s.networkError)setStatus(e,'error');
    else if(e.status!=='online')setStatus(e,'online');
   }).catch(()=>{});},15000);
 }
 function detach(restoreFocus=false){
  const e=visible,w=owner;visible=owner=null;
  if(!e)return;
  ++viewSession;
  const wc=e.view.webContents,returnFocus=restoreFocus&&w&&!w.isDestroyed()&&w.isFocused()&&!wc.isDestroyed()&&wc.isFocused();
  // Keep the page/partition alive, but remove the native hit target from the window that owns it.
  try{e.view.setVisible(false);}catch{}
  try{if(w&&!w.isDestroyed())w.contentView.removeChildView(e.view);}
  catch{try{e.view.setBounds({x:0,y:0,width:0,height:0});}catch{}}
  if(returnFocus&&!w.webContents.isDestroyed())try{w.webContents.focus();}catch{}
 }
 function drop(key,e){
  if(e.health){clearInterval(e.health);e.health=null;}
  if(e.jdBootTimer&&typeof clearTimeout==='function'){clearTimeout(e.jdBootTimer);e.jdBootTimer=null;}
  if(e.crashTimer&&typeof clearTimeout==='function'){clearTimeout(e.crashTimer);e.crashTimer=null;}
  if(e.cookieTimer){clearTimeout(e.cookieTimer);e.cookieTimer=null;}
  if(e.cookieListener){try{e.view.webContents.session?.cookies?.removeListener?.('changed',e.cookieListener);}catch{}}
  if(visible===e)detach();entries.delete(key);if(!e.view.webContents.isDestroyed())e.view.webContents.close();}
 function create(id,target,preview,key,tab='main'){
  const view=new WebContentsView({webPreferences:{sandbox:true,contextIsolation:true,nodeIntegration:false,webSecurity:true,backgroundThrottling:false,partition:partitionName(namespace,id,preview)}});
  view.setVisible(false);
  attachDevTools(view.webContents);
  const platform=preview?null:getShop(id).platform;
  const e={view,id,target,preview,tab,platform,ready:false,error:false,errorMessage:'',retry:'',loadSeq:0,live:false,navigation:0,status:preview?null:'connecting',statusAt:Date.now(),everLive:false,reconnects:0,wasLogin:false,cookieTimer:null,cookieListener:null,proxy:null,proxyKey:null,proxyAuthFails:0,crashTimes:[],crashTimer:null,jdBootTimer:null,jdAutoRetries:[]},wc=view.webContents;
  if(!preview){
   // 登录过程中写入的 Cookie（如京东 thor/pin）随变化防抖落盘，避免异常退出/强杀时丢失登录态。
   const ck=wc.session.cookies;
   if(ck&&typeof ck.on==='function'){
    e.cookieListener=()=>{if(e.cookieTimer&&typeof clearTimeout==='function')clearTimeout(e.cookieTimer);e.cookieTimer=setTimeout(()=>{e.cookieTimer=null;try{Promise.resolve(ck.flushStore?.()).catch(()=>{});}catch{}},400);};
    ck.on('changed',e.cookieListener);
   }
  }
  const ses=wc.session;
  if(ses&&!sessionWired.has(ses)){
   sessionWired.add(ses);
   if(!preview)ses.webRequest.onBeforeRequest({urls:['http://*/*','https://*/*']},(d,cb)=>{
    let bad=false,upgrade=null;
    try{const u=new URL(d.url);bad=BLOCK_HOST.test(u.hostname)||BLOCK_PATH.test(u.pathname+u.search);
     if(!bad&&d.resourceType==='mainFrame'&&u.protocol==='http:')upgrade=httpsUpgrade(d.url,target,platform);
    }catch{}
    if(bad)return cb({cancel:true});
    if(upgrade)return cb({redirectURL:upgrade});
    cb({cancel:false});
   });
   ses.setPermissionRequestHandler((_w,_p,answer)=>answer(false));
   ses.setPermissionCheckHandler(()=>false);
   ses.on('will-download',event=>event.preventDefault());
  }
  wc.setWindowOpenHandler(({url})=>{if(!preview&&(platform==='douyin'||tab==='admin')&&valid(url,target,false,platform))setImmediate(()=>{if(!wc.isDestroyed())void wc.loadURL(url).catch(()=>{});});return {action:'deny'};});
  const guard=(ev,url)=>{
   if(e.booting)return;
   if(!e.preview&&e.tab!=='admin'&&jdWebDongdongOffline(e.platform,url)){
    ev.preventDefault();navWarn('jd-web-offline',e.platform,url);
    e.error=true;e.errorCode='jd_web_offline';e.errorMessage=JD_WEB_OFFLINE_MSG;e.ready=false;e.live=false;e.sessionAlive=false;
    setStatus(e,'error');push(e);return;
   }
   if(valid(url,e.target,e.preview,e.platform))return;
   if(!e.preview&&jdNoPermissionPage(e.platform,url)){
    ev.preventDefault();navWarn('blocked-no-permission',e.platform,url);
    e.error=true;e.errorMessage=JD_NO_PERMISSION;
    setStatus(e,e.everLive?'dropped':'error');push(e);return;
   }
   // 京东服务端常先 301/302 到 http://dongdong.jd.com/... 再切 https；正常升级放行给 onBeforeRequest，
   // 仅在 5 秒内同一路径反复切换超过 2 次（https↔http 死循环）时熔断。
   if(!e.preview&&httpsUpgrade(url,e.target,e.platform)){
    if(e.platform==='jd'&&jdHttpLoopHit(e,url)){
     ev.preventDefault();navWarn('blocked-http-loop',e.platform,url);
     e.error=true;e.errorMessage=JD_HTTP_LOOP;
     setStatus(e,e.everLive?'dropped':'error');push(e);return;
    }
    return;
   }
   ev.preventDefault();
   // A request for the platform desktop client is not a lost login; just decline the external launch.
   if(!/^https?:/i.test(url))return;
   let host='';try{host=new URL(url).hostname;}catch{}
   navWarn('blocked-origin',e.platform,url);
   e.error=true;e.errorMessage=host?'页面跳转到未放行地址（'+host+'），已停止加载。':'页面跳转到未放行地址，已停止加载。';
   if(!e.preview)setStatus(e,e.everLive?'dropped':'error');push(e);
  };
  wc.on('will-navigate',guard);wc.on('will-redirect',(event,url,_inPage,isMainFrame)=>{if(isMainFrame)guard(event,url);});
  wc.on('did-start-navigation',(_event,_url,isInPlace,isMainFrame)=>{if(e.booting)return;if(isMainFrame&&!isInPlace){e.navigation++;e.error=false;e.errorMessage='';e.ready=false;e.live=false;push(e);}});
  wc.on('did-finish-load',()=>{if(e.booting)return;
   const cur=wc.getURL();
   if(!e.preview&&e.tab!=='admin'&&jdWebDongdongOffline(e.platform,cur)){navWarn('jd-web-offline-loaded',e.platform,cur);e.error=true;e.errorCode='jd_web_offline';e.errorMessage=JD_WEB_OFFLINE_MSG;e.ready=false;e.live=false;e.sessionAlive=false;setStatus(e,'error');push(e);return;}
   if(!e.preview&&jdNoPermissionPage(e.platform,cur)){navWarn('loaded-no-permission',e.platform,cur);e.error=true;e.errorMessage=JD_NO_PERMISSION;e.ready=false;setStatus(e,e.everLive?'dropped':'error');push(e);return;}
   if(valid(cur,target,preview,e.platform)){e.httpUpgrades?.clear();e.errorCode='';e.errorMessage='';e.ready=true;e.error=false;void inject(e);}else{navWarn('loaded-invalid',e.platform,cur);e.error=true;e.errorMessage='页面已跳转到未放行地址，已停止加载。';}push(e);});
  wc.on('did-navigate-in-page',(_event,_url,isMainFrame)=>{if(isMainFrame)e.navigation++;push(e);if(!e.booting&&!e.preview)setTimeout(()=>void inject(e),400);});
  wc.on('did-fail-load',(_e,code,_d,url,isMainFrame)=>{if(e.booting)return;if(isMainFrame&&code!==-3){
   navWarn('did-fail-load',e.platform,url,'code='+code);
   if(!e.preview&&(jdNoPermissionPage(e.platform,url)||(e.platform==='jd'&&code===-310)))e.errorMessage=JD_NO_PERMISSION;
   else e.errorMessage='页面加载失败（错误码 '+code+'），请检查网络后重试。';
   if(!e.preview)setStatus(e,e.everLive?'dropped':'error');e.error=true;push(e);}});
  wc.on('login',(event,_req,authInfo,callback)=>{
   if(!authInfo?.isProxy||e.preview)return;
   const p=e.proxy;
   if(p?.enabled&&p.username&&(e.proxyAuthFails||0)<2){
    e.proxyAuthFails=(e.proxyAuthFails||0)+1;
    event.preventDefault();
    callback(p.username,p.password||'');
   }
  });
  wc.on('render-process-gone',(_ev,details)=>{
   if(e.booting||entries.get(key)!==e||details?.reason==='clean-exit')return;
   navWarn('render-process-gone',e.platform,e.target,String(details?.reason||'crashed'));
   const now=Date.now();
   e.live=false;e.ready=false;e.error=true;
   e.crashTimes=(e.crashTimes||[]).filter(t=>now-t<300000);
   e.crashTimes.push(now);
   if(e.crashTimes.length<=3){
    const delay=[2000,5000,10000][e.crashTimes.length-1];
    e.errorMessage='店铺页面渲染进程意外中断，正在自动恢复…';
    if(!e.preview)setStatus(e,'dropped');
    push(e);
    if(e.crashTimer)clearTimeout(e.crashTimer);
    e.crashTimer=setTimeout(()=>{e.crashTimer=null;if(entries.get(key)===e&&!wc.isDestroyed())load(e);},delay);
   }else{
    e.errorMessage='店铺页面多次异常中断，请点击「重新加载」恢复。';
    if(!e.preview)setStatus(e,'error');
    push(e);
   }
  });
  require('./workbench-context-menu').install({wc,window:ui,alive:()=>visible===e,browser:{
   allowed:action=>action==='back'?wc.navigationHistory.canGoBack():action==='forward'?wc.navigationHistory.canGoForward():true,
   run:action=>command({shopId:e.id,preview:e.preview,action})
  }});
  entries.set(key,e);return e;
 }
 function project(raw={}){
  const w=ui();if(!w||w.isDestroyed())return {state:'hidden'};
  // 渲染端有弹层（如店铺菜单）时暂时把内嵌视图移出窗口，关闭后恢复；不销毁视图，页面与登录态保留。

  const shop=getShop(raw.shopId);
  if(typeof raw.preview!=='boolean'||(mock&&!raw.preview))throw Error('当前模式不能打开此页面');
  const preview=raw.preview,tab=normalizeTab(shop.platform,raw.tab,preview);
  const target=targetForTab(shop.platform,preview,tab);if(!target)throw Error('平台暂未开放网页，仅支持手工接待。');
  const vals=[raw.x,raw.y,raw.width,raw.height];if(!vals.every(Number.isFinite))throw Error('无效页面区域');
  const [width,height]=w.getContentSize(),x=Math.max(0,Math.min(width,Math.round(raw.x))),y=Math.max(0,Math.min(height,Math.round(raw.y))),rw=Math.min(width-x,Math.max(0,Math.round(raw.width))),rh=Math.min(height-y,Math.max(0,Math.round(raw.height)));
  if(!rw||!rh){detach();return {state:'hidden'};}
  const key=entryKey(shop.id,preview,tab);let e=entries.get(key),fresh=false;if(!e){e=create(shop.id,target,preview,key,tab);fresh=true;}
  e.projection=Number.isSafeInteger(raw.projection)&&raw.projection>0?raw.projection:null;
  const bounds={x,y,width:rw,height:rh};
  if(visible!==e||owner!==w){
   detach();e.view.setBounds(bounds);visible=e;owner=w;
   try{w.contentView.addChildView(e.view);e.view.setVisible(true);}
   catch(err){detach();throw err;}
  }else e.view.setBounds(bounds);
  const retry=String(raw.retry||'').slice(0,40);if(fresh||(retry&&retry!==e.retry)){e.retry=retry;load(e);}return state(e);
 }
 function command(raw={}){
  const e=visible;
  if(!e||e.id!==raw.shopId||e.preview!==raw.preview||(raw.tab&&normalizeTab(e.platform,raw.tab,e.preview)!==(e.tab||'main')))throw Error('当前页面已变化。');
  const wc=e.view.webContents,h=wc.navigationHistory;
  if(raw.action==='home')load(e);else if(raw.action==='reload'){if(e.error)load(e);else wc.reload();}else if(raw.action==='back'&&h.canGoBack())h.goBack();else if(raw.action==='forward'&&h.canGoForward())h.goForward();return state(e);
 }
 function isVisible(shopId){return !!visible&&visible.id===shopId&&!visible.preview&&(visible.tab||'main')==='main'&&owner===ui()&&visible.live&&visible.ready&&!visible.error&&!visible.view.webContents.isDestroyed();}
 // Run an adapter call in a shop's signed-in page (visible or not). Returns null when not live.
 async function run(shopId,expr,{visibleOnly=false}={}){
  const key=entryKey(shopId,false,'main'),e=entries.get(key),mount=viewSession,navigation=e?.navigation;
  const current=()=>e&&e.id===shopId&&entries.get(key)===e&&e.live&&!e.view.webContents.isDestroyed()&&
   (!visibleOnly||(visible===e&&isVisible(shopId)&&viewSession===mount&&e.navigation===navigation));
  if(!current())return null;
  try{
   const out=await e.view.webContents.executeJavaScript(expr,true);
   // A channel can be removed/recreated while awaiting the page. Never consume its old conversation.
   return (visibleOnly||e.platform==='pdd')&&!current()?null:out;
  }catch(err){if(visibleOnly&&!current())return null;return {ok:false,error:String(err?.message||err)};}
 }
 const live=shopId=>!!entries.get(entryKey(shopId,false,'main'))?.live;
 const sessionLive=shopId=>{const m=entries.get(entryKey(shopId,false,'main')),a=entries.get(entryKey(shopId,false,'admin'));return !!((m&&(m.live||m.sessionAlive))||(a&&a.sessionAlive));};
 // Keep every store's official page resident (hidden) so all shops are online at once, like the reference client.
 function warm(shopId){if(mock)return false;const shop=getShop(shopId),target=portals[shop.platform];if(!target)return false;const key=entryKey(shopId,false,'main');if(entries.has(key))return true;const e=create(shopId,target,false,key,'main');load(e);return true;}
 const status=shopId=>{const m=entries.get(entryKey(shopId,false,'main')),a=entries.get(entryKey(shopId,false,'admin'));
  if(m?.live)return {status:m.status,at:m.statusAt,...(m.reason&&m.status!=='online'?{reason:m.reason}:{})};
  if(a?.sessionAlive)return {status:'online',at:a.statusAt,...(a.reason?{reason:a.reason}:{})};
  const e=m||a;return e?{status:e.status,at:e.statusAt,...(e.reason&&e.status!=='online'?{reason:e.reason}:{})}:{status:'offline',at:null};};
 const liveShops=()=>[...entries.values()].filter(e=>e.live&&!e.preview&&(e.tab||'main')==='main').map(e=>e.id);
 const sessionLiveShops=()=>[...new Set([...entries.values()].filter(e=>!e.preview&&(e.live||e.sessionAlive)).map(e=>e.id))];
 // 退出前把每家店分区的登录 Cookie 落盘（同一分区只 flush 一次）。
 async function flushAll(){
  const seen=new Set(),jobs=[];
  for(const e of entries.values()){const wc=e.view.webContents;if(wc.isDestroyed())continue;const ses=wc.session;if(seen.has(ses))continue;seen.add(ses);try{jobs.push(ses.cookies.flushStore())}catch{}}
  await Promise.allSettled(jobs);
 }
 // 京东后台（ddmall.jd.com / sff.jd.com）与 dongdong.jd.com 跨域，在主进程用该店独立分区的 session.fetch 发起只读/受控请求；
 // 严格限制 https://*.jd.com/ 白名单，不向渲染层暴露任何 Cookie 或凭据。
 function sessionForShop(shopId){
  const e=entries.get(entryKey(shopId,false,'main'))||entries.get(entryKey(shopId,false,'admin'));
  if(!e||e.view.webContents.isDestroyed())return null;
  return e.view.webContents.session;
 }
 async function fetchForShop(shopId,rawUrl,init={}){
  let u;try{u=new URL(String(rawUrl));}catch{throw Error('无效请求地址');}
  if(u.protocol!=='https:'||u.username||u.password||!hostIn(u.hostname,'jd.com'))throw Error('仅允许请求受信任的京东官方接口');
  const e=entries.get(entryKey(shopId,false,'main'))||entries.get(entryKey(shopId,false,'admin'));
  if(!e||e.platform!=='jd'||e.view.webContents.isDestroyed())throw Error('京东店铺会话未连接');
  const ses=e.view.webContents.session;
  const fn=typeof ses.fetch==='function'?ses.fetch.bind(ses):globalThis.fetch;
  if(typeof fn!=='function')throw Error('当前运行环境不支持会话请求');
  const ac=new AbortController(),timer=setTimeout(()=>ac.abort(),15000);
  try{
   const res=await fn(u.href,{...init,credentials:'include',signal:ac.signal});
   const text=await res.text();
   let json=null;try{json=JSON.parse(text);}catch{}
   return {ok:res.ok,status:res.status,text,json};
  }finally{clearTimeout(timer);}
 }
 async function applyProxy(shopId){
  const list=[...entries.values()].filter(e=>!e.preview&&e.id===shopId&&!e.view.webContents.isDestroyed());
  if(!list.length)return {ok:true,reloaded:false};
  for(const e of list){await configureNetwork(e,true);load(e);}
  return {ok:true,reloaded:true};
 }
 async function clearShopCache(shopId){
  const list=[...entries.values()].filter(e=>!e.preview&&e.id===shopId&&!e.view.webContents.isDestroyed());
  let ses=list[0]?.view.webContents.session||null;
  if(!ses){try{const {session}=require('electron');ses=session?.fromPartition?.(partitionName(namespace,shopId,false));}catch{}}
  if(!ses)throw Error('无法获取该店铺的独立存储分区。');
  if(typeof ses.clearStorageData==='function')await ses.clearStorageData();
  if(typeof ses.clearCache==='function')await ses.clearCache();
  try{await ses.cookies?.flushStore?.();}catch{}
  for(const e of list){
   e.everLive=false;e.live=false;e.sessionAlive=false;e.kicked=false;e.reason='';e.reconnects=0;
   load(e);
  }
  return {ok:true,reloaded:list.length>0};
 }
 async function testProxy(cfg){
  const {session,net}=require('electron');
  if(!session?.fromPartition||!net?.request)throw Error('当前运行环境不支持代理连通性检测。');
  const part='yike-proxy-test-'+randomUUID();
  const ses=session.fromPartition(part,{cache:false});
  await ses.setProxy(proxyRulesFor(cfg));
  const started=Date.now();
  return new Promise(resolve=>{
   let settled=false;
   const finish=res=>{if(settled)return;settled=true;clearTimeout(timer);resolve(res);};
   const req=net.request({method:'HEAD',url:'https://www.baidu.com/favicon.ico',session:ses,redirect:'manual'});
   let authTried=false;
   req.on('login',(authInfo,cb)=>{
    if(authInfo?.isProxy&&cfg.username&&!authTried){authTried=true;cb(cfg.username,cfg.password||'');return;}
    cb();
   });
   req.on('response',r=>{try{r.resume?.();}catch{}try{req.abort?.();}catch{}finish({ok:true,status:r.statusCode||200,latencyMs:Date.now()-started});});
   req.on('error',err=>finish({ok:false,error:String(err?.message||'代理连接失败')}));
   const timer=setTimeout(()=>{try{req.abort?.();}catch{}finish({ok:false,error:'代理连接超时（8 秒）'});},8000);
   req.end();
  });
 }
 async function startJdHalleyCapture(shopId){
  const e=entries.get(shopId+':false');
  if(!e||e.platform!=='jd'||e.preview||e.view?.webContents?.isDestroyed?.())return {stop:async()=>[]};
  const wc=e.view.webContents,dbg=wc.debugger;
  if(!dbg||typeof dbg.attach!=='function'||typeof dbg.sendCommand!=='function')return {stop:async()=>[]};
  let weAttached=false;
  try{if(!dbg.isAttached?.()){dbg.attach('1.3');weAttached=true;}}catch{return {stop:async()=>[]};}
  const sendCmd=(method,params={},sessionId)=>sessionId?dbg.sendCommand(method,params,sessionId):dbg.sendCommand(method,params);
  const pending=new Map(),captured=new Map(),inflight=new Set();
  let stopped=false;
  const mergeProduct=p=>{
   const prev=captured.get(p.id);
   captured.set(p.id,prev?{...prev,...p,name:p.name&&p.name!=='未命名商品'?p.name:prev.name,price:p.price||prev.price,
    brandName:p.brandName||prev.brandName,color:p.color||prev.color,size:p.size||prev.size,props:p.props?.length?p.props:prev.props}:p);
  };
  const onMessage=(_ev,method,params,sessionId)=>{
   if(stopped)return;
   if(method==='Target.attachedToTarget'&&params?.sessionId){
    const u=String(params.targetInfo?.url||'');
    if(params.targetInfo?.type==='iframe'||/jd\.com/i.test(u))void sendCmd('Network.enable',{maxPostDataSize:65536},params.sessionId).catch(()=>{});
    return;
   }
   if(method==='Network.responseReceived'){
    const url=String(params?.response?.url||'');
    if(HALLEY_PRODUCT_URL.test(url)&&Number(params?.response?.status)===200){
     pending.set((sessionId||'')+':'+params.requestId,{url,sessionId,requestId:params.requestId});
    }
    return;
   }
   if(method==='Network.loadingFinished'){
    const key=(sessionId||'')+':'+params?.requestId,meta=pending.get(key);
    if(!meta)return;
    pending.delete(key);
    const task=(async()=>{
     try{
      const body=await sendCmd('Network.getResponseBody',{requestId:meta.requestId},meta.sessionId);
      const raw=body?.base64Encoded?Buffer.from(String(body.body||''),'base64').toString('utf8'):String(body?.body||'');
      if(!raw)return;
      const json=JSON.parse(raw);
      for(const p of extractJdHalleyProducts(meta.url,json))mergeProduct(p);
      if(!wc.isDestroyed())void wc.executeJavaScript('window.__sp&&window.__sp.ingestHalley&&window.__sp.ingestHalley('+JSON.stringify(meta.url)+','+JSON.stringify(json)+')',true).catch(()=>{});
     }catch{}
    })().finally(()=>inflight.delete(task));
    inflight.add(task);
   }
  };
  dbg.on?.('message',onMessage);
  await sendCmd('Network.enable',{maxPostDataSize:65536}).catch(()=>{});
  await sendCmd('Target.setAutoAttach',{autoAttach:true,waitForDebuggerOnStart:false,flatten:true}).catch(()=>{});
  return {
   async stop(){
    if(inflight.size)await Promise.race([Promise.allSettled([...inflight]),new Promise(r=>setTimeout(r,500))]);
    stopped=true;
    if(typeof dbg.removeListener==='function')dbg.removeListener('message',onMessage);
    else if(typeof dbg.off==='function')dbg.off('message',onMessage);
    if(weAttached&&dbg.isAttached?.())try{dbg.detach();}catch{}
    return [...captured.values()];
   }
  };
 }
 return {project,command,run,isVisible,live,sessionLive,liveShops,sessionLiveShops,warm,status,flushAll,sessionForShop,fetchForShop,startJdHalleyCapture,applyProxy,clearShopCache,testProxy,hide(){detach(true);return {state:'hidden'};},dispose(){for(const [k,e] of entries)drop(k,e);},removeShop(id){for(const [k,e] of entries)if(e.id===id)drop(k,e);}};
}
module.exports={createBrowser,portals,ADMIN_URLS,normalizeTab,valid,httpsUpgrade,sourceFor,safeNavTarget,jdNoPermissionPage,jdWebDongdongOffline,jdAdminPage,isAbortLoadError,extractJdHalleyProducts,VENDOR_ALLOW,BLOCK_HOST,BLOCK_PATH};

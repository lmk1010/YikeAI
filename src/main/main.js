'use strict';
const {app,BrowserWindow,ipcMain,clipboard,screen,nativeTheme}=require('electron');
const {plan,nativeWindowSizer}=require('./window-geometry');
const path=require('node:path'),fs=require('node:fs'),{pathToFileURL}=require('node:url');
const {AsyncLocalStorage}=require('node:async_hooks');
const {createAuth}=require('./account-session'),{createStore}=require('./store'), ai=require('./ai'), platforms=require('./platform/registry'), {createWorkspace}=require('./workspace');
const MOCK=process.env.SHOP_PILOT_MOCK==='1';
// Detached, temp-profile QA must not capture the operator's keystrokes. Normal startup remains interactive.
const QA_BACKGROUND=process.env.YIKE_TEST_BACKGROUND==='1'&&!!process.env.YIKE_USER_DATA;
const START_INACTIVE=QA_BACKGROUND||process.env.YIKE_PREVIEW_INACTIVE==='1';
const OPEN_PLATFORM=!MOCK&&['pdd','douyin'].includes(process.env.YIKE_OPEN_OFFICIAL)?process.env.YIKE_OPEN_OFFICIAL:null;
let pendingPlatform=OPEN_PLATFORM;
function selectOfficialShop(platform){
 if(MOCK||!['pdd','douyin'].includes(platform))return null;
 const existing=store.list().find(s=>s.platform===platform);
 return (existing||store.add({platform,name:platform==='pdd'?'拼多多商家后台':'抖店商家后台'})).id;
}
const POLL_MS=Math.max(1000,Math.min(20000,Number(process.env.SHOP_PILOT_POLL_MS)||3000));
if(process.env.YIKE_USER_DATA && path.isAbsolute(process.env.YIKE_USER_DATA))app.setPath('userData',process.env.YIKE_USER_DATA);
else app.setPath('userData',path.join(app.getPath('userData'),MOCK?'offline-demo-v2':'account-workbench-v1'));
// 平台风控会识别 Electron 默认 UA，这里统一成普通 Chrome
app.userAgentFallback=require('./stealth').browserUserAgent();

const renderer=path.join(__dirname,'../renderer/index.html'), shellUrl=pathToFileURL(process.platform==='win32'?renderer.replace(/^[a-z]:/,d=>d.toUpperCase()):renderer);
shellUrl.searchParams.set('chrome',({darwin:'mac',win32:'windows'})[process.platform]||'native');
// Windows 盘符大小写：pathToFileURL 保留 __dirname 的小写盘符，Chromium 加载后规范化为大写（E:/）。
// IPC 守卫按字符串全等比对 frame.url，这里统一成 Chromium 的规范化形式，否则 prod 客户端所有 IPC 被拒。
const shellHref=(()=>{const u=new URL(shellUrl.href);if(u.protocol==='file:'&&/^\/[a-z]:\//.test(u.pathname))u.pathname=u.pathname[0]+u.pathname[1].toUpperCase()+u.pathname.slice(2);return u.href;})();
const fixture=platforms.pdd.mockUrl();
const code=fs.readFileSync(path.join(__dirname,'../injected/pdd.js'),'utf8');
let ui=null,timer=null,windowSizer=null,chromeTheme=null;
function colors(mode,work){const dark=mode==='dark'||(!mode&&nativeTheme.shouldUseDarkColors);return {bg:work?(dark?'#1b1e24':'#f2f4f8'):(dark?'#16181d':'#f7f9fc')};}
function applyChrome(work){
 if(!ui||ui.isDestroyed())return;
 ui.setBackgroundColor(colors(chromeTheme,work).bg);
}
const rememberedWorkspaceBounds=new Map();
const scope=new AsyncLocalStorage();
const auth=createAuth({rawOrigin:process.env.YIKE_AUTH_ORIGIN,mock:MOCK,onUnlock(c){
 const dir=path.join(app.getPath('userData'),'accounts',c.namespace);
 c.store=createStore(dir);c.workspace=createWorkspace(dir);c.windows=new Map();c.locks=new Map();c.collecting=null;
 c.recent=require('./recent-history').createRecentHistory(dir,{lookup(refs){
  const shops=new Map(c.store.list().map(s=>[s.id,s])),needed=new Map();
  for(const r of refs){if(r.kind!=='chat'||!shops.has(r.shopId))continue;if(!needed.has(r.shopId))needed.set(r.shopId,new Set());needed.get(r.shopId).add(r.chatId.slice(7));}
  const titles=needed.size?c.workspace.recentChatTitles(needed):new Map();
  return r=>{const shop=shops.get(r.shopId);if(!shop)return null;const title=r.kind==='chat'?titles.get(r.shopId+':'+r.chatId.slice(7)):shop.name;
   return title?{title,shopName:shop.name,platform:shop.platform}:null;};
 }});
 c.channels=require('./channel-view').channelController({ui:()=>ui,getShop,platforms,mock:c.demo,namespace:c.namespace});
 scope.run(c,()=>{c.startupShopId=selectOfficialShop(pendingPlatform);if(c.demo&&!store.list().length)store.add({platform:'pdd',name:'演示店 · 拼多多'});});
 applyChrome(true);windowSizer?.setAccount(c.namespace);
},onLock(prev,reason){
 prev.channels?.hide();prev.channels?.dispose();
 for(const window of prev.windows?.values()||[])if(!window.isDestroyed())window.destroy();
 prev.windows?.clear();prev.locks?.clear();prev.token=null;
 // Destroy the old renderer document: drafts, partially filled dialogs and article text must not survive account changes.
 if(ui&&!ui.isDestroyed()&&!ui.webContents.isDestroyed()){
  ui.webContents.send('auth:locked',reason);applyChrome(false);windowSizer?.setAccount(null);ui.webContents.reload();
 }
}});
function account(){return auth.assert(scope.getStore())}
function scoped(which){return new Proxy({}, {get:(_,k)=>(...args)=>{const obj=account()[which];return obj[k](...args)}});}
const w=scoped('workspace'),store=scoped('store'),channels=scoped('channels'),locks=scoped('locks'),windows=scoped('windows');
function requiredId(value){if(typeof value!=='string'||!value||value.length>160)throw new Error('无效会话 ID');return value}
function getShop(id){const s=store.get(id);if(!s)throw new Error('店铺不存在');return s}
function locked(key,callback){
 const run=(locks.get(key)||Promise.resolve()).catch(()=>{}).then(callback);
 const l=account().locks;l.set(key,run);run.finally(()=>{if(l.get(key)===run)l.delete(key)}).catch(()=>{});return run;
}
// Only the local workspace is a launch surface. The shop fixtures never become visible.
function focusWorkspace(){
 if(!ui||ui.isDestroyed()){if(app.isReady())createUI();return}
 if(ui.isMinimized())ui.restore();
 if(!ui.isVisible()&&ui.webContents.isLoadingMainFrame())return;
 if(QA_BACKGROUND)ui.showInactive();else{ui.show();ui.focus();}
}
function createUI(){
 if(ui&&!ui.isDestroyed())return;
 const palette=colors(chromeTheme,false);
 const frame=process.platform==='darwin'?{titleBarStyle:'hiddenInset',trafficLightPosition:{x:13,y:14}}
  :process.platform==='win32'?{titleBarStyle:'hidden'}:{};
 const compact=plan(screen.getDisplayNearestPoint(screen.getCursorScreenPoint()),MOCK?'demo':'login');
 const win=new BrowserWindow({title:MOCK?'易客 AI · 离线演示':process.env.YIKE_LOCAL_DEV==='1'?'易客 AI · 本机开发':'易客 AI · 商家工作台',show:false,focusable:!QA_BACKGROUND,...compact,minimizable:true,closable:true,autoHideMenuBar:true,
  backgroundColor:palette.bg,...frame,webPreferences:{preload:path.join(__dirname,'../preload/preload.js'),contextIsolation:true,nodeIntegration:false,sandbox:true}});
 ui=win;
 const pushWinState=process.platform!=='darwin'?require('./window-controls').watch(win):null;
 windowSizer=nativeWindowSizer({win,screen,offline:MOCK,remember:rememberedWorkspaceBounds,onState:pushWinState});
 win.webContents.setWindowOpenHandler(()=>({action:'deny'}));
 win.webContents.on('will-navigate',(e,u)=>{if(u!==shellHref)e.preventDefault()});
 win.webContents.on('did-start-navigation',(_e,_url,isInPlace,isMainFrame)=>{if(isMainFrame&&!isInPlace)auth.current?.channels.hide()});
 win.on('closed',()=>{if(ui===win){ui=null;windowSizer=null;}auth.logout()});
 win.once('ready-to-show',()=>{if(!win.isDestroyed()){
  if(START_INACTIVE)win.showInactive();else{win.show();win.focus()}
  if(process.env.YIKE_CHECK_WINDOW==='1'&&(process.env.YIKE_LOCAL_DEV==='1'||QA_BACKGROUND)){
   const b=win.getBounds();console.log('[本机窗口]',win.getTitle(),b.width+'×'+b.height,'visible='+win.isVisible());
  }
 }});
 win.on('page-title-updated',e=>e.preventDefault());
 win.loadURL(shellHref).catch(e=>{if(!win.isDestroyed()){console.error('[yike] 无法打开工作台:',e.message);app.quit()}});
 win.on('closed',()=>{if(ui===win)ui=null;if(process.platform!=='darwin'&&MOCK)app.quit()});
}
async function ensureFixture(shop){
 if(!MOCK)throw new Error('只能在本地演示页使用此适配器');
 let win=windows.get(shop.id);
 if(!win||win.isDestroyed()){
  win=new BrowserWindow({show:false,width:1000,height:740,title:'易客 AI · 本地演示 · '+shop.name,webPreferences:{partition:'yike-mock-'+shop.id,contextIsolation:true,nodeIntegration:false,sandbox:true}});
  windows.set(shop.id,win);
  win.webContents.setWindowOpenHandler(()=>({action:'deny'}));
  win.webContents.on('will-navigate',(e,url)=>{if(url!==fixture)e.preventDefault()});
  const map=account().windows;win.on('closed',()=>{if(map.get(shop.id)===win)map.delete(shop.id)});
  try{await win.loadURL(fixture)}catch(e){if(!win.isDestroyed())win.destroy();throw e}
 }
 if(win.webContents.getURL()!==fixture)throw new Error('演示页面未就绪');
 account();await win.webContents.executeJavaScript(code);
 return win;
}
async function act(shop,expr){
 const win=await ensureFixture(shop);account();
 if(win.webContents.getURL()!==fixture)throw new Error('演示页面已变化');
 return win.webContents.executeJavaScript('window.__sp.'+expr,true);
}
function classifyChat(id){return id.startsWith('manual:')?id.slice(7):null}
function snap(shop,result){
 const extras=w.conversations(shop.id).map(c=>({...c,id:'manual:'+c.id,manual:true}));
 const holds=w.handoffs(shop.id);const list=[...(result?.conversations??[]),...extras].map(c=>({...c,handoff:Object.hasOwn(holds,c.id)}));const unique=[...new Map(list.map(x=>[x.id,x])).values()];
 return {id:shop.id,name:shop.name,platform:shop.platform,ok:true,conversations:unique,error:result?.error??null,mode:MOCK?'mock':'manual'};
}
function collect(){
 const c=account();if(c.collecting)return c.collecting;
 c.collecting=(async()=>{
  const all=await Promise.all(store.list().map(async s=>{
   if(!MOCK)return snap(s);
   try{return snap(s,await locked(s.id,()=>act(s,'collect()')))}
   catch{return snap(s,{error:'演示页面暂不可用；手动会话仍可使用。'})}
  }));
  account();const last={mock:MOCK,at:Date.now(),shops:all};
  if(ui&&!ui.isDestroyed())ui.webContents.send('state:update',last);
  return last;
 })().finally(()=>{c.collecting=null});return c.collecting;
}
async function readMessages(shop,id,mark=true){
 const manual=classifyChat(id);if(manual)return w.chat(shop.id,manual,mark);
 if(!MOCK)throw new Error('真实店铺请先粘贴消息，不会自动读取页面');
 return locked(shop.id,async()=>{
  const opened=await act(shop,'open('+JSON.stringify(id)+')');
  if(!opened?.ok)throw new Error('会话未打开，未读取其他会话');
  const out=await act(shop,'messages()');
  if(!out?.ok||out.chatId!==id)throw new Error('无法确认当前会话');
  return out;
 });
}
function bind(key,handler,open=false){
 ipcMain.handle(key,async(e,...args)=>{
  if(!ui||ui.isDestroyed()||e.sender!==ui.webContents||e.senderFrame?.url!==shellHref)throw new Error('仅本地工作台可使用此操作');
  if(open)return handler(...args);
  const c=await auth.verify();return scope.run(c,async()=>{account();const result=await handler(...args);account();return result;});
 });
}
function register(){
 if(process.platform!=='darwin')require('./window-controls').install({getWin:()=>ui,shellHref});
 bind('window:theme',mode=>{if(mode!=='dark'&&mode!=='light')throw Error('无效外观');chromeTheme=mode;applyChrome(!!auth.current);return true},true);
 bind('auth:state',async()=>{if(auth.current)await auth.verify().catch(()=>{});return {...auth.state(),localDevelopment:process.env.YIKE_LOCAL_DEV==='1'}},true);bind('auth:login',raw=>auth.login(raw),true);bind('auth:demo',()=>auth.demo(),true);bind('auth:logout',()=>auth.logout(),true);
 bind('app:info',()=>({mock:MOCK,launchShopId:process.env.YIKE_LOCAL_DEV==='1'?null:account().startupShopId,pollMs:POLL_MS,ai:!MOCK&&ai.config().key?'model':'fallback',platforms:Object.values(platforms).map(p=>({id:p.id,name:p.name,canOpen:!!p.url}))}));
 bind('recent:list',()=>account().recent.list());
 bind('recent:visit',raw=>account().recent.visit(raw));
 bind('recent:clear',()=>account().recent.clear());
 bind('shops:list',()=>store.list());
 bind('shops:add',async(data={})=>{if(!Object.hasOwn(platforms,data.platform))throw new Error('不支持的平台');const s=store.add(data);await collect();return s});
 bind('shops:remove',async(id)=>{getShop(id);channels.removeShop(id);const win=windows.get(id);if(win&&!win.isDestroyed())win.destroy();const list=store.remove(id);try{account().recent.forgetShop(id)}catch{/* list() also excludes removed shops. */}await collect();return list});
 bind('shops:login',async(id)=>{
  const shop=getShop(id);
  if(MOCK)throw new Error('本地演示不需要登录。');
  throw new Error('请在渠道工作区中打开官方后台。');
 });
 bind('channel:layout',raw=>channels.project(raw));
 bind('channel:hide',()=>channels.hide());
 bind('channel:command',input=>channels.command(input));
 bind('channel:diagnose',shopId=>channels.diagnose(shopId));
 bind('chat:capabilities',shopId=>channels.run(shopId,'(function(){return window.__sp?window.__sp.capabilities():{error:"adapter not injected"}})()'));
 bind('chat:aftersale',({shopId,action,args})=>{
  const allowed=['inspect','apply','refund','returnRefund','replenishment','exchange','repair'];
  if(!allowed.includes(action))throw new Error('不支持的售后动作：'+action);
  const expr=`(function(){var a=window.__sp&&window.__sp.aftersale();if(!a)return {ok:false,error:'售后模块未加载（需登录并进入拼多多客服页）'};return a[${JSON.stringify(action)}].apply(null,${JSON.stringify(args||[])});})()`;
  return channels.run(shopId,expr);
 });
 bind('state:collect',()=>collect());
 bind('workspace:view',(id)=>{getShop(id);return w.view(id)});
 bind('workspace:add',async({shopId,kind,data}={})=>{getShop(shopId);const result=w.add(shopId,kind,data);if(kind==='ticket')w.event(shopId,'ticket');if(kind==='chat'){w.event(shopId,'import');await collect()};return result});
 bind('workspace:remove',({shopId,kind,id}={})=>{getShop(shopId);return w.remove(shopId,kind,id)});
 bind('workspace:ticket',({shopId,id,status}={})=>{getShop(shopId);return w.ticket(shopId,id,status)});
 bind('workspace:settings',({shopId,cloud}={})=>{getShop(shopId);return w.settings(shopId,{cloud:!MOCK&&cloud===true})});
 bind('workspace:report',(shopId)=>{const ids=shopId?[getShop(shopId).id]:store.list().map(s=>s.id);return w.report(ids)});
 bind('chat:open',async({shopId,chatId}={})=>{const r=await readMessages(getShop(shopId),requiredId(chatId));if(classifyChat(chatId))await collect();return r;});
 bind('chat:append',async({shopId,chatId,text}={})=>{getShop(shopId);const id=classifyChat(requiredId(chatId));if(!id)throw new Error('只有手动会话可以粘贴新来信');const result=w.append(shopId,id,text,'buyer');w.event(shopId,'import');await collect();return result});
 bind('ai:draft',async({shopId,chatId,allowRemote}={})=>{
  const shop=getShop(shopId),history=await readMessages(shop,requiredId(chatId),false),s=w.view(shopId);
  const res=await ai.draft({messages:history.messages,knowledge:s.knowledge,allowCloud:s.cloud&&allowRemote===true,mock:MOCK});w.event(shopId,'draft');return res;
 });
 bind('chat:send',async({shopId,chatId,text}={})=>{
  const shop=getShop(shopId),id=requiredId(chatId),message=typeof text==='string'?text.trim():'';
  if(!message||message.length>4000)throw new Error('回复内容无效');
  if(Object.hasOwn(w.handoffs(shopId),id))throw new Error('此会话已转人工，请恢复接待后再回复');
  // A local audit failure must never turn a completed external clipboard action into an invitation to retry.
  const logDelivery=(metric,state)=>{try{w.event(shopId,metric);w.workflowLog(shopId,id,state)}catch(err){console.warn('[yike] 无法保存本地投递记录')}};
  if(!MOCK){await readMessages(shop,id,false);account();clipboard.writeText(message);logDelivery('copied','copied');return {ok:true,mode:'copied',confirmed:false}}
  const manual=classifyChat(id);
  if(manual){const out=w.append(shopId,manual,message);logDelivery('sent','demo_sent');return {...out,mode:'demo',confirmed:true}}
  const res=await locked(shopId,()=>act(shop,'send('+JSON.stringify({chatId:id,text:message})+')'));
  logDelivery(res?.confirmed?'sent':'unconfirmed',res?.confirmed?'demo_sent':'unconfirmed');return {...res,mode:'demo'};
 });
}
// Electron's process singleton is keyed by userData, so live, demo and isolated QA can coexist.
if(!app.requestSingleInstanceLock({official:OPEN_PLATFORM})){
 app.quit();
}else{
app.on('second-instance',(_e,_argv,_cwd,data)=>{
 focusWorkspace();
 if(!MOCK&&['pdd','douyin'].includes(data?.official)){
  pendingPlatform=data.official;
  if(auth.current)void auth.verify().then(c=>scope.run(c,()=>{account();const id=selectOfficialShop(pendingPlatform);c.startupShopId=id;if(id&&ui&&!ui.isDestroyed())ui.webContents.send('channel:open-official',id)})).catch(()=>{});
 }
});
app.whenReady().then(async()=>{
 if(process.platform==='darwin'){if(QA_BACKGROUND)app.dock.hide();else app.dock.setIcon(path.join(__dirname,'../renderer/assets/yike-mark-256.png'));}
 register();createUI();
 timer=setInterval(()=>{if(ui&&auth.current)void auth.verify().then(c=>{if(c.demo)return scope.run(c,collect)}).catch(()=>{})},MOCK?POLL_MS:15000);
 app.on('activate',focusWorkspace);
}).catch(e=>{console.error('[yike] 启动失败:',e.message);app.exit(1)});
app.on('window-all-closed',()=>{if(process.platform!=='darwin')app.quit()});
app.on('before-quit',()=>{clearInterval(timer);auth.current?.channels.dispose();for(const win of auth.current?.windows.values()||[])if(!win.isDestroyed())win.destroy()});
}

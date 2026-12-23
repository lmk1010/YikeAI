'use strict';
// Actual Electron, actual ephemeral localhost auth server + SQLite. Browser fixture uses .invalid and intercepted HTTPS;
// never contact a merchant, authenticate at a third-party site, or run this against an existing user profile.
const assert=require('node:assert/strict'),fs=require('node:fs/promises'),{join}=require('node:path'),os=require('node:os');
const {randomBytes}=require('node:crypto'),{once}=require('node:events');
const {openStore}=require('../apps/auth/store'),{createApp}=require('../apps/auth/server');
const {serviceOrigin}=require('../src/main/account-session');
const {_electron}=require(process.env.PLAYWRIGHT_CORE_PATH||'playwright-core');
(async()=>{
 const tmp=await fs.mkdtemp(join(os.tmpdir(),'yike-accounts-e2e-')),root=join(__dirname,'..');
 const pw=()=>randomBytes(28).toString('base64url');
 const passA=pw(),passB=pw();const store=openStore({dir:join(tmp,'server')});
 const short=openStore({dir:join(tmp,'server'),ttlMs:2200});
 const srv=createApp({store:{...store,login:(name,pass)=>(name==='qa.short'?short:store).login(name,pass)}});let app;
 try{
  for(const url of ['http://example.com','https://a:b@example.com','https://test.invalid/path','ftp://localhost'])assert.throws(()=>serviceOrigin(url));
  await store.create('qa.operator',passA,'operator');await store.create('qa.admin',passB,'admin');await store.create('qa.short',passB);
  srv.listen(0,'127.0.0.1');await once(srv,'listening');
  const addr='http://127.0.0.1:'+srv.address().port,entry=join(tmp,'qa.cjs');
  await fs.writeFile(entry,`const {app}=require('electron');if(process.platform==='darwin')app.setActivationPolicy('accessory');
   const reg=require(${JSON.stringify(join(root,'src/main/platform/registry.js'))});reg.pdd.url='https://merchant.test.invalid/login/';
   app.on('session-created',ses=>{ses.protocol.handle('https',r=>new Response(new URL(r.url).hostname==='merchant.test.invalid'?'Synthetic local page':'No external access',{headers:{'Content-Type':'text/plain'}}));});require(${JSON.stringify(join(root,'src/main/main.js'))});`);
  const env={...process.env,YIKE_USER_DATA:join(tmp,'desktop'),YIKE_AUTH_ORIGIN:addr,YIKE_TEST_BACKGROUND:'1',SHOP_PILOT_AI_KEY:'',YIKE_OPEN_OFFICIAL:'',SHOP_PILOT_MOCK:'0'};
  app=await _electron.launch({executablePath:require('electron'),args:[entry,'--disable-background-networking'],env});
  let p;for(let n=0;n<120&&!p;n++){p=app.windows().find(x=>x.url().includes('/renderer/index.html'));if(!p)await new Promise(r=>setTimeout(r,50));}
  assert.ok(p);p.setDefaultTimeout(10000);
  const native=()=>app.evaluate(({BrowserWindow,screen})=>{const w=BrowserWindow.getAllWindows().find(w=>w.webContents.getURL().includes('/renderer/index.html'));const b=w.getBounds(),area=screen.getDisplayMatching(b).workArea;return {b,area,closable:w.isClosable(),minimizable:w.isMinimizable(),resize:w.isResizable()};});
  const size=({width,height})=>[width,height],seen=new Set();
  async function compact(){const {b,area,closable,minimizable,resize}=await native();assert.deepEqual(size(b),[Math.min(area.width,440),Math.min(area.height,510)]);assert.equal(closable&&minimizable,true);assert.equal(resize,false);assert.ok(Math.abs(b.x-area.x-(area.width-b.width)/2)<=1);assert.ok(Math.abs(b.y-area.y-(area.height-b.height)/2)<=1);seen.add('login='+size(b).join('×')); }
  const locked=async()=>{await p.locator('#auth-form').waitFor();await p.waitForFunction(()=>document.documentElement.dataset.authState==='locked');assert.equal(await p.locator('.shell').isVisible(),false);await compact();};
  const signin=async(name,password)=>{await p.locator('#auth-username').fill(name);await p.locator('#auth-password').fill(password);await p.locator('#auth-submit').click();};
  const signed=async()=>{await p.locator('.shell').waitFor();await p.waitForFunction(()=>typeof S!=='undefined'&&!!S.info);};
  const merchantCount=()=>app.evaluate(({webContents})=>webContents.getAllWebContents().filter(w=>w.getURL().startsWith('https://merchant.test.invalid/')).length);
  const denied=()=>p.evaluate(async()=>{const calls=[()=>yike.info(),()=>yike.listShops(),()=>yike.collect(),()=>yike.workspace('dummy'),()=>yike.layoutChannel({}),()=>yike.draft({}),()=>yike.send({}),()=>yike.offlineDemo()];for(const fn of calls){try{await fn();return false}catch{}}return true;});
  const enter=async()=>{await p.locator('#cb-launch').click();await p.waitForFunction(()=>document.getElementById('channel-host').dataset.channelState==='ready');assert.equal(await merchantCount(),1);};
  const marker=action=>app.evaluate(({webContents},a)=>{const w=webContents.getAllWebContents().find(w=>w.getURL()==='https://merchant.test.invalid/login/');if(!w)throw Error('missing QA page');
    const s=w.session;if(a==='set')return s.cookies.set({url:'https://merchant.test.invalid',name:'synthetic_test',value:'account-a'});
    return s.cookies.get({url:'https://merchant.test.invalid',name:'synthetic_test'}).then(xs=>xs.length);},action);
  await locked();assert.equal(await merchantCount(),0);assert.equal(await denied(),true);
  const layout=await p.evaluate(()=>{const gate=document.getElementById('auth-screen'),form=document.getElementById('auth-form'),brand=document.querySelector('.auth-brand-id');const f=form.getBoundingClientRect();return {art:getComputedStyle(document.querySelector('.auth-art')).display,brandStart:brand.getBoundingClientRect().top,formBottom:f.bottom,height:innerHeight,hasWidthOverflow:gate.scrollWidth>gate.clientWidth,hasHeightOverflow:gate.scrollHeight>gate.clientHeight+1};});
  assert.equal(layout.art,'none');assert.equal(layout.hasWidthOverflow,false);if(layout.height>=500){assert.equal(layout.hasHeightOverflow,false);assert.ok(layout.brandStart>=38);assert.ok(layout.formBottom<layout.height);}

  await signin('qa.operator',pw());await p.waitForFunction(()=>document.getElementById('auth-error').textContent.includes('不正确'));assert.equal(await p.locator('#auth-password').inputValue(),'');assert.equal(await merchantCount(),0);
  await signin('qa.operator',passA);await signed();
  const expanded=await native();assert.deepEqual(size(expanded.b),[Math.min(expanded.area.width,1320),Math.min(expanded.area.height,845)]);assert.equal(expanded.resize,true);seen.add('work='+size(expanded.b).join('×'));
  // Save and restore a deliberately different normal window size for this account only.
  const custom=await app.evaluate(({BrowserWindow,screen})=>{const w=BrowserWindow.getAllWindows().find(w=>w.webContents.getURL().includes('/renderer/index.html'));const a=screen.getDisplayMatching(w.getBounds()).workArea;w.setSize(Math.min(1015,a.width),Math.min(650,a.height));return [w.getBounds().width,w.getBounds().height];});
  const st=await p.evaluate(()=>yike.authState());assert.deepEqual(st.user,{username:'qa.operator',role:'operator'});assert.equal('token' in st,false);
  const shopA=await p.evaluate(async()=>{const s=await yike.addShop({name:'甲账户单独渠道',platform:'pdd'});await yike.addRecord({shopId:s.id,kind:'knowledge',data:{title:'甲账号知识',body:'不可跨账号渲染'}});return s.id;});
  await p.reload();await signed();await enter();await marker('set');assert.equal(await marker('get'),1);
  await p.evaluate(()=>{const box=document.querySelector('#draft');box.value='甲账号未发送草稿';});
  await p.locator('.yk-nav [data-view=appearance]').click().then(()=>p.locator('#auth-logout').click());await locked();assert.equal(await merchantCount(),0);assert.equal(await denied(),true);
  await signin('qa.admin',passB);await signed();assert.deepEqual(await p.evaluate(()=>yike.listShops()),[]);assert.equal(await p.locator('#draft').inputValue(),'');
  assert.equal((await p.evaluate(()=>yike.authState())).user.role,'admin');
  assert.equal(await p.evaluate(async id=>{try{await yike.workspace(id);return false}catch{return true}},shopA),true);
  await p.evaluate(()=>yike.addShop({name:'乙账户单独渠道',platform:'pdd'}));await p.reload();await signed();await enter();assert.equal(await marker('get'),0);
  store.manage('qa.admin','revoke');
  await p.evaluate(()=>yike.collect().catch(()=>{})).catch(()=>{});await locked();assert.equal(await merchantCount(),0);assert.equal(await denied(),true);
  await signin('qa.operator',passA);await signed();assert.deepEqual(size((await native()).b),custom);seen.add('restored='+custom.join('×'));assert.equal((await p.evaluate(()=>yike.listShops())).length,1);await enter();assert.equal(await marker('get'),1);
  await p.locator('.yk-nav [data-view=appearance]').click().then(()=>p.locator('#auth-logout').click());await locked();await signin('qa.short',passB);await signed();
  // No renderer action: the exact server expiry deadline itself locks and destroys the merchant surface.
  await locked();assert.match(await p.locator('#auth-error').textContent(),/过期/);
  await signin('qa.operator',passA);await signed();await enter();
  // A revoked or disconnected session must not pop a minimized app in front of the user.
  const switchMin=async which=>app.evaluate(async({BrowserWindow},which)=>{
   const w=BrowserWindow.getAllWindows().find(w=>w.webContents.getURL().includes('/renderer/index.html'));
   const event=which==='min'?'minimize':'restore';await new Promise((resolve,reject)=>{const fail=setTimeout(()=>reject(Error('native window '+event+' timeout')),3500);w.once(event,()=>{clearTimeout(fail);resolve()});if(which==='min')w.minimize();else w.restore();});
   return w.isMinimized();
  },which);
  assert.equal(await switchMin('min'),true);
  await new Promise(r=>{srv.close(r);srv.closeAllConnections();});
  await p.evaluate(()=>yike.collect().catch(()=>{})).catch(()=>{});
  assert.equal(await app.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows().find(w=>w.webContents.getURL().includes('/renderer/index.html')).isMinimized()),true);
  assert.equal(await switchMin('restore'),false);await locked();assert.equal(await merchantCount(),0);await signin('qa.operator',passA);await p.waitForFunction(()=>document.getElementById('auth-error').textContent.includes('无法连接'));
  console.log('PASS: native getBounds: '+[...seen].join(', ')+'; 退出/撤销/空闲到期/断网后原生窗口均收拢。');
  console.log('PASS: 登录前拒绝 IPC/嵌入、错误密码、真实账号登录和角色、退出清空、跨账号数据/草稿/商家会话隔离、服务端撤销、闲置到期与断网锁定、回原账号恢复。');
 }finally{await app?.close();if(srv.listening)await new Promise(r=>{srv.close(r);srv.closeAllConnections();});short.close();store.close();await fs.rm(tmp,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exitCode=1;});

'use strict';
// Native process restart, real loopback account server, dedicated temporary profile. No merchant actions.
const assert=require('node:assert/strict'),fs=require('node:fs/promises'),path=require('node:path'),os=require('node:os'),{randomBytes}=require('node:crypto'),{once}=require('node:events');
const {openStore}=require('../apps/auth/store'),{createApp}=require('../apps/auth/server');
const {_electron}=require(process.env.PLAYWRIGHT_CORE_PATH||'playwright-core');
(async()=>{
 const tmp=await fs.mkdtemp(path.join(os.tmpdir(),'yike-recent-e2e-')),root=path.join(__dirname,'..'),db=openStore({dir:path.join(tmp,'auth')});
 const srv=createApp({store:db}),qa=path.join(tmp,'entry.cjs'),apass=randomBytes(26).toString('hex'),bpass=randomBytes(26).toString('hex');let app,p;
 const A='qa.historya',B='qa.historyb',channel='甲专属渠道',chat='甲专属本地会话',body='仅测试会话正文不复制到最近记录';
 try{
  await db.create(A,apass);await db.create(B,bpass);srv.listen(0,'127.0.0.1');await once(srv,'listening');
  await fs.writeFile(qa,`const {app}=require('electron');if(process.platform==='darwin')app.setActivationPolicy('accessory');
    app.on('browser-window-created',(_e,w)=>w.setFocusable(false));
    app.on('session-created',s=>s.webRequest.onBeforeRequest({urls:['https://*/*','http://*/*']},(_d,cb)=>cb({cancel:true})));
    const registry=require(${JSON.stringify(path.join(root,'src/main/platform/registry.js'))});registry.historyqa={id:'historyqa',name:'合成测试渠道',url:null};
    require(${JSON.stringify(path.join(root,'src/main/main.js'))});`);
  const newApp=async()=>{
   const env={...process.env,YIKE_TEST_BACKGROUND:'1',YIKE_LOCAL_DEV:'1',YIKE_USER_DATA:path.join(tmp,'desktop'),YIKE_AUTH_ORIGIN:'http://127.0.0.1:'+srv.address().port,SHOP_PILOT_MOCK:'0',YIKE_OPEN_OFFICIAL:'',SHOP_PILOT_AI_KEY:''};
   app=await _electron.launch({executablePath:require('electron'),args:[qa,'--disable-background-networking'],env});p=undefined;
   for(let i=0;i<100&&!p;i++){p=app.windows().find(w=>w.url().includes('/renderer/index.html'));if(!p)await new Promise(r=>setTimeout(r,50));}
   assert.ok(p);p.setDefaultTimeout(9000);await locked();assert.equal(await app.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows().every(w=>!w.isFocusable())),true);
  };
  const locked=async()=>{await p.waitForFunction(()=>document.documentElement.dataset.authState==='locked');assert.equal(await p.evaluate(async()=>{try{await yike.recentList();return true}catch{return false}}),false);};
  const sign=async(name,pass)=>{await p.locator('#auth-username').fill(name);await p.locator('#auth-password').fill(pass);await p.locator('#auth-submit').click();await p.waitForFunction(()=>document.documentElement.dataset.authState==='authenticated'&&!!document.querySelector('[data-view=recent]').onclick);};
  const home=p=>p.locator('[data-view=recent]');
  const empty=async()=>{await home(p).click();await p.locator('.recent-empty').waitFor();assert.equal(await p.locator('.recent-link').count(),0);};
  await newApp();await sign(A,apass);await empty();
  const id=await p.evaluate(async({channel,chat,body})=>{const shop=await yike.addShop({platform:'historyqa',name:channel});const row=await yike.addRecord({shopId:shop.id,kind:'chat',data:{title:chat,body}});await refresh();return{shopId:shop.id,chatId:'manual:'+row.id};},{channel,chat,body});
  await p.locator('[data-view=channel]').click();await p.locator('#shops .shop-link').first().click();await p.waitForFunction(async()=> (await yike.recentList()).length===1);
  await p.locator('[data-view=inbox]').click();await p.locator('.conv').filter({hasText:chat}).click();await p.waitForFunction(async()=> (await yike.recentList())[0]?.kind==='chat');
  await home(p).click();await p.locator('.recent-link').first().waitFor();assert.deepEqual(await p.locator('.recent-title').allTextContents(),[chat,channel]);assert.ok(!(await p.locator('#module').textContent()).includes(body));
  assert.deepEqual(await p.evaluate(async()=>{const x=await yike.recentList();return x.map(r=>Number.isFinite(r.at));}),[true,true]);
  await app.close();app=null;await newApp();await sign(B,bpass);await empty();
  assert.equal(await p.evaluate(async ref=>{try{await yike.recentVisit({...ref,kind:'chat'});return true}catch{return false}},id),false);
  const sb=await p.evaluate(async()=>{const s=await yike.addShop({platform:'historyqa',name:'乙专属渠道'});await refresh();return s.id;});
  await p.locator('[data-view=channel]').click();await p.locator('#shops .shop-link').first().click();
  await p.waitForFunction(async id=>(await yike.recentList())[0]?.shopId===id,sb);
  await home(p).click();await p.locator('.recent-title').waitFor();assert.deepEqual(await p.locator('.recent-title').allTextContents(),['乙专属渠道']);
  await p.locator('.yk-nav [data-view=appearance]').click().then(()=>p.locator('#auth-logout').click());await locked();assert.equal(await p.locator('.recent-title').count(),0);
  await sign(A,apass);await home(p).click();await p.locator('.recent-title').first().waitFor();
  assert.deepEqual(await p.locator('.recent-title').allTextContents(),[chat,channel]);
  await p.locator('.recent-link[data-kind=chat]').click();await p.waitForFunction(()=>S.ready&&S.view==='inbox'&&S.messages.length>0);
  assert.equal(await p.evaluate(()=>S.messages[0].text),body);
  await home(p).click();await p.locator('.recent-link[data-kind=channel]').click();await p.waitForFunction(id=>S.view==='channel'&&S.shop===id,id.shopId);
  await p.evaluate(async ref=>{await yike.removeShop(ref.shopId);await refresh();},id);await empty();
  console.log('PASS: real Electron restart + authenticated A/B isolation, correct history labels & timestamps, empty state, clear on logout, guarded target selection, return to original local message, deleted shop pruning.');
 }finally{await app?.close();if(srv.listening)await new Promise(r=>{srv.close(r);srv.closeAllConnections()});db.close();await fs.rm(tmp,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exitCode=1;});

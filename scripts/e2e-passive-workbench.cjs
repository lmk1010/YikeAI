'use strict';
// No external sites, real profiles, merchant messages, credentials or system clipboard.
const {join}=require('node:path'),fs=require('node:fs/promises'),os=require('node:os'),assert=require('node:assert/strict'),{once}=require('node:events'),{randomBytes}=require('node:crypto');
const {openStore}=require('../apps/auth/store'),{createApp}=require('../apps/auth/server'),{_electron}=require(process.env.PLAYWRIGHT_CORE_PATH||'playwright-core');
(async()=>{
 const root=join(__dirname,'..'),dir=await fs.mkdtemp(join(os.tmpdir(),'yike-passive-test-'));
 const store=openStore({dir:join(dir,'db')}),server=createApp({store}),pw=randomBytes(20).toString('hex');let app;
 try{
  const pkg=require('../package.json');assert.equal(pkg.main,'src/main/workbench-main.js');
  const entry=join(dir,'entry.cjs');await fs.writeFile(entry,`global.qaLoadedModules=()=>Object.keys(require.cache);const e=require('electron');e.app.on('browser-window-created',(_evt,w)=>{w.setFocusable(false);w.setOpacity(0)});if(process.platform==='darwin')e.app.setActivationPolicy('accessory');e.clipboard.writeText=t=>{global.qaCopied=t};require(${JSON.stringify(join(root,pkg.main))})`);
  await store.create('operator.qa',pw,'operator');server.listen(0,'127.0.0.1');await once(server,'listening');
  app=await _electron.launch({executablePath:require('electron'),args:[entry,'--disable-background-networking'],env:{...process.env,YIKE_USER_DATA:join(dir,'profile'),YIKE_AUTH_ORIGIN:'http://127.0.0.1:'+server.address().port,YIKE_TEST_BACKGROUND:'1',SHOP_PILOT_MOCK:'0',YIKE_OPEN_OFFICIAL:'',SHOP_PILOT_AI_KEY:''}});
  const p=await app.firstWindow();await p.locator('#auth-form').waitFor();if(process.platform==='darwin')assert.deepEqual(await app.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows()[0].getSize()),[440,510]);assert.equal(await p.evaluate(()=>yike.collect().then(()=>false,()=>true)),true);
  await p.locator('#auth-username').fill('operator.qa');await p.locator('#auth-password').fill(pw);await p.locator('#auth-submit').click();await p.locator('.shell').waitFor();await p.locator('#add-shop:not(:disabled)').waitFor();
  const r=await p.evaluate(async()=>{const s=await yike.addShop({platform:'pdd',name:'合成测试渠道'});const chat=await yike.addRecord({shopId:s.id,kind:'chat',data:{title:'QA',body:'是否支持本地配送？'}}),id='manual:'+chat.id;
   const m=await yike.openChat({shopId:s.id,chatId:id}),d=await yike.draft({shopId:s.id,chatId:id,allowRemote:false}),out=await yike.send({shopId:s.id,chatId:id,text:'已核实，请手动粘贴。'});return {s:s.id,m:m.messages.length,d:d.source,out};});
  assert.equal(r.m,1);assert.equal(r.d,'fallback');assert.equal(r.out.mode,'copied');assert.equal(r.out.confirmed,false);assert.equal(await app.evaluate(()=>global.qaCopied),'已核实，请手动粘贴。');
  // Explicitly project only the bundled synthetic page and inspect its top-level URL, not page contents.
  await p.evaluate(id=>yike.layoutChannel({shopId:id,preview:true,x:400,y:110,width:350,height:250}),r.s);
  for(let i=0;i<50;i++){if(await app.evaluate(({webContents})=>webContents.getAllWebContents().some(c=>c.getURL().includes('/channel-demo/index.html'))))break;await p.waitForTimeout(30);}
  assert.equal(await app.evaluate(({webContents})=>webContents.getAllWebContents().some(c=>c.getURL().includes('/channel-demo/index.html'))),true);
  assert.equal(await app.evaluate(({webContents})=>webContents.getAllWebContents().some(c=>/^https?:/.test(c.getURL()))),false);
  assert.equal(await app.evaluate(()=>global.qaLoadedModules().some(v=>/\/injected\/|\/stealth\.js$|\/channel-view\.js$/.test(v))),false);
  store.manage('operator.qa','revoke');await p.evaluate(()=>yike.collect().catch(()=>{})).catch(()=>{});await p.locator('#auth-form').waitFor();
  assert.equal(await p.evaluate(()=>yike.listShops().then(()=>false,()=>true)),true);
  assert.equal(await app.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows().filter(x=>x.webContents.getURL().includes('/renderer/index.html')).length),1);
  console.log('PASS real isolated Electron: locked → login → manual inbox, local draft, simulated clipboard-only reply → local native sample → revoked and locked; zero merchant pages or legacy modules.');
 }finally{await app?.close();if(server.listening)await new Promise(r=>{server.close(r);server.closeAllConnections()});store.close();await fs.rm(dir,{recursive:true,force:true});}
})().catch(e=>{console.error(e.message);process.exitCode=1});

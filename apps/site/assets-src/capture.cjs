'use strict';
// 官网用的产品截图：离线演示数据（虚构），隐藏窗口，阻断全部外网请求。
// 用法：PLAYWRIGHT_CORE_PATH=$PWD/scripts/qa/node_modules/playwright-core node apps/site/assets-src/capture.cjs <输出目录> [explore]
const path=require('node:path'),fs=require('node:fs/promises'),os=require('node:os');
const root=path.resolve(__dirname,'../../..'),{_electron}=require(process.env.PLAYWRIGHT_CORE_PATH||'playwright-core');
(async()=>{
 const out=path.resolve(process.argv[2]||'/tmp/yike-site-shots');await fs.mkdir(out,{recursive:true});
 const profile=await fs.mkdtemp(path.join(os.tmpdir(),'yike-site-cap-'));let app;
 try{
  require('./seed.cjs')(path.join(profile,'d'));
  const entry=path.join(profile,'entry.cjs');
  await fs.writeFile(entry,`const e=require('electron');if(process.platform==='darwin')e.app.setActivationPolicy('accessory');
   e.app.on('browser-window-created',(_,w)=>{w.setFocusable(false);w.webContents.setBackgroundThrottling(false);for(const k of ['show','showInactive','focus'])w[k]=()=>{};});
   e.app.on('session-created',s=>s.webRequest.onBeforeRequest({urls:['http://*/*','https://*/*','ws://*/*','wss://*/*']},(_r,done)=>done({cancel:true})));
   require(${JSON.stringify(path.join(root,'src/main/workbench-main.js'))});`);
  app=await _electron.launch({executablePath:require(path.join(root,'node_modules/electron')),args:[entry,'--disable-background-networking','--force-device-scale-factor=2'],
   env:{...Object.fromEntries(['PATH','HOME','TMPDIR','LANG'].filter(k=>process.env[k]).map(k=>[k,process.env[k]])),YIKE_USER_DATA:path.join(profile,'d'),SHOP_PILOT_MOCK:'1',YIKE_TEST_BACKGROUND:'1',SHOP_PILOT_AI_KEY:''}});
  const p=await app.firstWindow();p.setDefaultTimeout(6000);
  await app.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows()[0].setContentSize(1360,860));
  global.p=p;global.app=app;global.out=out;
  const shot=async n=>{await p.waitForTimeout(400);await p.screenshot({path:path.join(out,n+'.png')});console.log('shot',n);};
  global.shot=shot;
  await p.locator('#auth-demo').waitFor();await shot('00-auth');
  await p.locator('#auth-demo').click();await p.locator('#add-shop:enabled').waitFor();await p.waitForTimeout(800);await shot('01-home');
  const script=process.env.CAP_SCRIPT;
  if(script)await require(path.resolve(script))({p,app,shot,out});
  else{
   console.log(await p.$$eval('[data-view]',x=>x.map(n=>n.dataset.view+'|'+n.textContent.trim().slice(0,20)+'|'+(n.offsetParent?'v':'h'))));
  }
 }finally{await app?.close();await fs.rm(profile,{recursive:true,force:true});}
})().catch(e=>{console.error(e.stack);process.exitCode=1});

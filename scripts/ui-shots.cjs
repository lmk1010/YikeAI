'use strict';
// Visual review harness: real main+renderer, disposable auth server/account, synthetic shops.
// Usage: PLAYWRIGHT_CORE_PATH=scripts/qa/node_modules/playwright-core node scripts/ui-shots.cjs <outDir> [light|dark]
const path=require('node:path'),fs=require('node:fs/promises'),os=require('node:os'),{randomBytes}=require('node:crypto'),{once}=require('node:events'),{_electron}=require(process.env.PLAYWRIGHT_CORE_PATH||'playwright-core');
const {openStore}=require('../apps/auth/store'),{createApp}=require('../apps/auth/server');
(async()=>{
 const out=path.resolve(process.argv[2]||'/tmp/yike-shots/now'),theme=process.argv[3]||'light',root=path.join(__dirname,'..');
 await fs.mkdir(out,{recursive:true});
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'yike-shots-')),db=openStore({dir:path.join(dir,'auth')}),srv=createApp({store:db}),entry=path.join(dir,'entry.cjs'),pass=randomBytes(16).toString('hex');let app;
 try{
  await fs.writeFile(entry,`const e=require('electron');if(process.platform==='darwin')e.app.setActivationPolicy('accessory');
  e.app.on('session-created',s=>s.webRequest.onBeforeRequest({urls:['http://*/*','https://*/*','ws://*/*','wss://*/*']},(d,cb)=>cb({cancel:!d.url.startsWith('http://127.0.0.1')})));
  e.app.on('browser-window-created',(_e,w)=>{w.setFocusable(false);w.show=w.showInactive=w.focus=()=>{};w.webContents.setBackgroundThrottling(false)});require(${JSON.stringify(path.join(root,'src/main/workbench-main.js'))});`);
  await db.create('shots.admin',pass,'admin');srv.listen(0,'127.0.0.1');await once(srv,'listening');
  const env={...Object.fromEntries(['PATH','HOME','TMPDIR','LANG','SHELL','USER'].filter(k=>process.env[k]).map(k=>[k,process.env[k]])),YIKE_USER_DATA:path.join(dir,'profile'),YIKE_AUTH_ORIGIN:'http://127.0.0.1:'+srv.address().port,YIKE_TEST_BACKGROUND:'1',SHOP_PILOT_MOCK:'0',SHOP_PILOT_AI_KEY:''};
  app=await _electron.launch({executablePath:require('electron'),args:[entry,'--disable-background-networking'],env});
  const p=await app.firstWindow();p.setDefaultTimeout(8000);const errors=[];p.on('pageerror',e=>errors.push(e.message));
  await app.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows()[0].setContentSize(1280,800));
  const shot=async n=>{await p.waitForTimeout(250);await p.screenshot({path:path.join(out,n+'.png'),scale:'css'});console.log('shot',n);};
  await p.waitForFunction(()=>document.documentElement.dataset.authState==='locked'&&!document.querySelector('#auth-submit').disabled);
  await p.locator('#auth-appearance').selectOption(theme);await shot('00-login');
  await p.fill('#auth-username','shots.admin');await p.fill('#auth-password',pass);await p.click('#auth-submit');
  await p.waitForFunction(()=>!!document.querySelector('.hub-account [data-view=appearance]').onclick);
  await p.evaluate(async()=>{
   const a=await yike.addShop({platform:'jd',name:'南川旗舰店'}),b=await yike.addShop({platform:'pdd',name:'南川拼多多店'});await yike.addShop({platform:'douyin',name:'南川抖店'});
   for(const [t,body] of [['王女士','这件外套有 XL 码吗？'],['李先生','昨天下的单什么时候发货？'],['张同学','面料起球吗？想退货']])await yike.addRecord({shopId:a.id,kind:'chat',data:{title:t,body}});
   await yike.addRecord({shopId:b.id,kind:'chat',data:{title:'陈先生',body:'能改地址吗'}});
   await yike.addRecord({shopId:a.id,kind:'knowledge',data:{title:'尺码',tags:'尺码,XL',body:'外套 S–XXL 均有现货，XL 适合 175–180cm。'}});
   await yike.addRecord({shopId:a.id,kind:'knowledge',data:{title:'发货时间',tags:'发货,物流',body:'下单后 48 小时内从杭州仓发出，默认中通。'}});
   await yike.addRecord({shopId:a.id,kind:'ticket',data:{title:'王女士订单补发',category:'shipping',body:'缺一只袖扣，核对后补发。'}});
   await refresh();
  });
  const views=(process.env.SHOT_VIEWS||'channel,inbox,knowledge,ticket,report,appearance').split(',');
  for(const v of views){await p.locator('[data-view="'+v+'"]:visible').first().click();await p.waitForTimeout(500);await shot('10-'+v);}
  const tabs=await p.$$eval('[id^=settings-tab-],[id^=settings-nav-]',x=>x.map(n=>n.id));
  for(const id of tabs){await p.click('#'+id);await p.waitForTimeout(400);await shot('20-'+id.replace(/^settings-(tab|nav)-/,''));}
  if(process.env.SHOT_FLOW){
   if(await p.locator('#settings-back').isVisible())await p.click('#settings-back');
   await p.locator('[data-view="inbox"]:visible').first().click();await p.locator('#conversations .conv').filter({hasText:'王女士'}).click();await p.waitForTimeout(900);await shot('30-chat');
   await p.locator('[data-view="knowledge"]:visible').first().click();await p.waitForTimeout(400);await p.getByRole('button',{name:'新增商品知识'}).click();await p.waitForTimeout(400);await shot('31-dialog');await p.keyboard.press('Escape');
  }
  if(errors.length)console.log('page errors:',errors);
 }finally{await app?.close();if(srv.listening)await new Promise(r=>{srv.close(r);srv.closeAllConnections()});db.close();await fs.rm(dir,{recursive:true,force:true});}
})().catch(e=>{console.error(e.stack);process.exitCode=1});

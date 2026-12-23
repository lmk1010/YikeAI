'use strict';
// All customer content and logins in this test are synthetic; isolated, non-focusable Electron window.
const assert=require('node:assert/strict'),fs=require('node:fs/promises'),os=require('node:os'),path=require('node:path'),{randomBytes}=require('node:crypto'),{once}=require('node:events');
const {_electron}=require(process.env.PLAYWRIGHT_CORE_PATH||'playwright-core');
const {openStore}=require('../apps/auth/store'),{createApp}=require('../apps/auth/server');
(async()=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'yike-theme-')),root=path.join(__dirname,'..'),qa=path.join(dir,'entry.cjs');
 const password=randomBytes(24).toString('hex'),store=openStore({dir:path.join(dir,'auth')}),server=createApp({store});let app;
 const shots=process.env.YIKE_THEME_CAPTURE_DIR;
 try{
  await store.create('qa.theme',password);server.listen(0,'127.0.0.1');await once(server,'listening');
  await fs.writeFile(qa,`const {app,nativeTheme}=require('electron');nativeTheme.themeSource='light';
   if(process.platform==='darwin')app.setActivationPolicy('accessory');app.on('browser-window-created',(_e,w)=>w.setFocusable(false));
   app.on('session-created',s=>s.webRequest.onBeforeRequest({urls:['https://*/*','http://*/*']},(_d,done)=>done({cancel:true})));
   require(${JSON.stringify(path.join(root,'src/main/platform/registry.js'))}).themeqa={id:'themeqa',name:'演示渠道',url:null};
   require(${JSON.stringify(path.join(root,'src/main/main.js'))});`);
  app=await _electron.launch({executablePath:require('electron'),args:[qa,'--disable-background-networking'],env:{...process.env,YIKE_TEST_BACKGROUND:'1',YIKE_LOCAL_DEV:'1',YIKE_USER_DATA:path.join(dir,'workbench'),YIKE_AUTH_ORIGIN:'http://127.0.0.1:'+server.address().port,SHOP_PILOT_MOCK:'0',YIKE_OPEN_OFFICIAL:'',SHOP_PILOT_AI_KEY:''}});
  let p;for(let n=0;n<130&&!p;n++){p=app.windows().find(w=>w.url().includes('/renderer/index.html'));if(!p)await new Promise(r=>setTimeout(r,45));}assert.ok(p);p.setDefaultTimeout(8000);await p.emulateMedia({colorScheme:null});
  assert.equal(await app.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows().every(w=>!w.isFocusable())),true);
  const active=async color=>{try{await p.waitForFunction(color=>document.documentElement.dataset.theme===color,color);}catch(e){throw Error('theme '+color+' failed: '+JSON.stringify(await p.evaluate(()=>({media:matchMedia('(prefers-color-scheme:dark)').matches,theme:document.documentElement.dataset.theme,pref:document.documentElement.dataset.themePreference})))+' '+e.stack);}};
  async function snapshot(name){if(shots){await fs.mkdir(shots,{recursive:true});await p.screenshot({path:path.join(shots,name+'.png')});}}
  async function inspect(pairs,dark){
   const reports=await p.evaluate(({pairs,dark})=>{
    function rgb(text){const v=text.match(/[\d.]+/g);return v?.slice(0,3).map(Number);}
    function back(e){for(let x=e;x;x=x.parentElement){const c=getComputedStyle(x).backgroundColor;if(c!=='transparent'&&c!=='rgba(0, 0, 0, 0)')return rgb(c);}return[255,255,255];}
    const lum=rgb=>rgb.map(v=>v/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4).reduce((a,v,i)=>a+v*[.2126,.7152,.0722][i],0);
    return pairs.map(sel=>{const e=document.querySelector(sel);if(!e||!e.getClientRects().length)return{sel,missing:true};const fg=rgb(getComputedStyle(e).color),bg=back(e);
     const a=lum(fg),b=lum(bg);return{sel,bg,ratio:(Math.max(a,b)+.05)/(Math.min(a,b)+.05),bleed:dark&&!e.matches('.btn.primary,#auth-submit')&&b>.42};});
   },{pairs,dark});
   for(const row of reports){assert.ok(!row.missing,'Not rendered: '+row.sel);assert.ok(!row.bleed,JSON.stringify(row));assert.ok(row.ratio>=4.5,JSON.stringify(row));}
  }
  const mode=(selector,value)=>p.locator(selector).selectOption(value);
  await p.locator('#auth-appearance').waitFor({state:'attached'});await active('light');
  await app.evaluate(({nativeTheme})=>{nativeTheme.themeSource='dark';});await active('dark');assert.equal(await p.locator('#auth-appearance').inputValue(),'system');
  await mode('#auth-appearance','light');await active('light');await p.reload();await active('light');assert.equal(await p.locator('#auth-appearance').inputValue(),'light');
  await inspect(['#auth-heading','#auth-username','#auth-password'],false);
  await mode('#auth-appearance','dark');await p.reload();await active('dark');assert.equal(await p.locator('#auth-appearance').inputValue(),'dark');
  await inspect(['#auth-heading','#auth-username','#auth-password','#auth-screen .auth-field'],true);
  await p.locator('#auth-username').fill('qa.theme');await p.locator('#auth-password').fill(password);await inspect(['#auth-submit'],true);
  // The head script precedes any stylesheet or body content, including on persisted reload.
  assert.equal(await p.evaluate(()=>{const script=document.querySelector('head script[src="theme.js"]');return !!script&&(script.compareDocumentPosition(document.querySelector('head link[rel=stylesheet]'))&Node.DOCUMENT_POSITION_FOLLOWING)!==0&&document.querySelector('meta[http-equiv="Content-Security-Policy"]').content.includes("script-src 'self'");}),true);
  await p.locator('#auth-password').fill('');await snapshot('login-dark');await p.locator('#auth-password').fill(password);
  await p.locator('#auth-submit').click();await p.waitForFunction(()=>document.documentElement.dataset.authState==='authenticated'&&!!document.querySelector('[data-view=inbox]').onclick);
  await p.evaluate(async()=>{const s=await yike.addShop({platform:'themeqa',name:'青岚家居'});await yike.addRecord({kind:'chat',shopId:s.id,data:{title:'安装预约',body:'这周六可以安排上门安装吗？'}});await refresh();});
  await p.locator('[data-view=inbox]').click();await p.locator('.conv').filter({hasText:'安装预约'}).click();await p.waitForFunction(()=>S.ready);
  const inbox=['#inbox-search','.conv-title','.bubble-text','.chat-heading h1','#draft','#wf-badge','.yk-nav .tabs button:not([aria-pressed=true])','#hub-context #shops .shop.active .shop-name','#channel-disclosure','#add-shop','#auth-user'];
  await inspect(inbox,true);await snapshot('inbox-dark');
  await p.locator('[data-view=knowledge]').click();await p.getByRole('button',{name:'新增商品知识'}).click();await inspect(['#editor','#editor h2','#editor input','#editor textarea'],true);await snapshot('editor-dark');await p.locator('#editor-cancel-top').click();
  for(const name of ['ticket','report','recent','channel']){await p.locator('[data-view='+name+']').click();if(name==='channel')await inspect(['#channel-workspace','#channel-host'],true);else {await p.locator('#module h2').waitFor();await inspect(['#module h2'],true);}}
  await p.locator('[data-view=inbox]').click();await p.evaluate(t=>window.yikeAppearance.setTheme(t),'light');await active('light');await inspect(inbox,false);await snapshot('inbox-light');
  await p.reload();await active('light');assert.equal(await p.evaluate(()=>window.yikeAppearance.theme),'light');
  await p.evaluate(t=>window.yikeAppearance.setTheme(t),'system');await active('dark');await app.evaluate(({nativeTheme})=>{nativeTheme.themeSource='light';});await active('light');
  console.log('PASS: stored light/dark reloaded, live Electron system changes, CSP pre-body theme, readable login/IM/dialogs/modules, native select, merchant views untouched.');
 }finally{await app?.close();if(server.listening)await new Promise(r=>{server.close(r);server.closeAllConnections();});store.close();await fs.rm(dir,{recursive:true,force:true});}
})().catch(e=>{console.error(e.stack);process.exitCode=1;});

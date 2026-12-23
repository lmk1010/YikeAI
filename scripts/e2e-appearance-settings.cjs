'use strict';
// Use the actual local shell HTML and CSS with a UI-only, inert fixture preload.
// Never require either merchant runtime, start a merchant BrowserView or contact a service.
const assert=require('node:assert/strict'),fs=require('node:fs/promises'),path=require('node:path'),os=require('node:os');
const {_electron}=require(process.env.PLAYWRIGHT_CORE_PATH||'playwright-core');
(async()=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'yk-appearance-settings-')),root=path.join(__dirname,'..'),entry=path.join(dir,'fixture.cjs'),preload=path.join(dir,'preload.cjs');
 let app,p;const shots=process.env.YIKE_THEME_CAPTURE_DIR;
 try{
  await fs.writeFile(preload,`const {contextBridge}=require('electron');const shop={id:'fixture-one',name:'本机演示店',platform:'fixture'};
   const none=()=>()=>{};contextBridge.exposeInMainWorld('yike',{
    authState:async()=>({authenticated:true,user:{username:'演示用户',role:'operator'}}),info:async()=>({mock:false,platforms:[{id:'fixture',name:'手动录入',canOpen:false}]}),
    listShops:async()=>[shop],collect:async()=>({shops:[{...shop,conversations:[{id:'manual:fixture',title:'演示会话',last:'仅限本机',unread:1}]}]}),
    workspace:async()=>({chat:[],snippet:[],knowledge:[],ticket:[],handoffs:{},flowEvents:[]}),recentList:async()=>[],onState:none,onOpenOfficial:none,onAuthLocked:none,onChannelSearch:none,onChannelState:none,
    hideChannel:async()=>{},setChromeTheme:async()=>{}
   });`);
  await fs.writeFile(entry,`const {app,BrowserWindow,nativeTheme}=require('electron');if(process.platform==='darwin')app.setActivationPolicy('accessory');
    app.setPath('userData',${JSON.stringify(path.join(dir,'only-test-profile'))});nativeTheme.themeSource='light';app.on('session-created',s=>s.webRequest.onBeforeRequest({urls:['https://*/*','http://*/*']},(_d,done)=>done({cancel:true})));
    app.whenReady().then(()=>{global.win=new BrowserWindow({show:false,focusable:false,width:1160,height:740,webPreferences:{preload:${JSON.stringify(preload)},contextIsolation:true,sandbox:true,nodeIntegration:false,backgroundThrottling:false}});win.loadFile(${JSON.stringify(path.join(root,'src/renderer/index.html'))});});`);
  async function start(){
   app=await _electron.launch({executablePath:require('electron'),args:[entry,'--disable-background-networking']});p=await app.firstWindow();p.setDefaultTimeout(7000);
   await p.waitForFunction(()=>!!document.querySelector('[data-view=appearance]')?.onclick);
   assert.equal(await app.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows().every(w=>!w.isFocusable()&&!w.isVisible())),true);
   await p.locator('[data-view=appearance]').click();await p.locator('#appearance-title').waitFor();
  }
  await start();
  const combo=id=>p.locator('#appearance-'+id),choice=(id,key)=>p.locator('#appearance-'+id+'-opt-'+key);
  const state=()=>p.evaluate(()=>({pref:document.documentElement.dataset.themePreference,actual:document.documentElement.dataset.theme,density:document.documentElement.dataset.density}));
  const densityHeight=async()=>{await p.locator('[data-view=inbox]').click();const h=await p.locator('#inbox .conv').first().evaluate(x=>x.getBoundingClientRect().height);await p.locator('[data-view=appearance]').click();return h;};
  const standard=await densityHeight();
  const initial=await state();assert.deepEqual(initial,{pref:'system',actual:'light',density:'standard'});
  let theme=combo('theme'),density=combo('density');
  await theme.focus();await theme.press('Enter');assert.equal(await theme.getAttribute('aria-expanded'),'true');await theme.press('End');
  assert.equal(await theme.getAttribute('aria-activedescendant'),'appearance-theme-opt-dark');assert.equal(await choice('theme','system').getAttribute('aria-selected'),'true');
  await theme.press('Escape');assert.equal(await theme.getAttribute('aria-expanded'),'false');assert.deepEqual(await state(),initial);
  await theme.press('ArrowDown');await theme.press('End');await theme.press('Enter');assert.equal((await state()).actual,'dark');assert.equal(await p.evaluate(()=>window.yikeAppearance.theme),'dark');
  await density.focus();await density.press('Space');await density.press('ArrowDown');await density.press('Enter');assert.equal((await state()).density,'compact');
  assert.ok((await densityHeight())<standard,'Density should change the real inbox row, not just its sample');
  await theme.click();await choice('theme','light').click();assert.equal((await state()).actual,'light');
  await theme.click();await theme.press('End');await theme.press('Tab');assert.equal((await state()).pref,'light');assert.equal(await theme.getAttribute('aria-expanded'),'false');
  await theme.click();await p.locator('#appearance-title').click();assert.equal(await theme.getAttribute('aria-expanded'),'false');
  async function contrast(selectors){
   const pairs=await p.evaluate(sels=>{const rgb=c=>(c.match(/[\d.]+/g)||[]).slice(0,3).map(Number),lum=a=>a.map(v=>v/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4).reduce((s,n,i)=>s+n*[.2126,.7152,.0722][i],0);
    return sels.map(s=>{const e=document.querySelector(s);if(!e?.getClientRects().length)return {s,ratio:0};const fg=lum(rgb(getComputedStyle(e).color));let c=null;
     for(let i=e;i&&!c;i=i.parentElement){const b=getComputedStyle(i).backgroundColor;if(b!=='transparent'&&b!=='rgba(0, 0, 0, 0)')c=b;}
     const bg=lum(rgb(c||'rgb(255,255,255)'));return{s,ratio:(Math.max(fg,bg)+.05)/(Math.min(fg,bg)+.05)};});},selectors);
   for(const pair of pairs)assert.ok(pair.ratio>=4.5,JSON.stringify(pair));
  }
  async function checkMenu(mode){
   await p.evaluate(t=>window.yikeAppearance.setTheme(t),mode);await theme.click();
   await contrast(['#appearance-title','#appearance-theme-hint','#appearance-theme','.appearance-option[data-active=true]','.appearance-option[data-active=false]','#appearance-density']);
   if(shots){await fs.mkdir(shots,{recursive:true});await p.screenshot({path:path.join(shots,'settings-'+mode+'.png')});}
   await theme.press('Escape');
  }
  await checkMenu('light');await checkMenu('dark');
  await app.close();app=null;await start();
  assert.deepEqual(await state(),{pref:'dark',actual:'dark',density:'compact'});
  assert.equal(await combo('theme').innerText(),'深色');assert.equal(await combo('density').innerText(),'紧凑');
  console.log('PASS: offline hidden Electron, settings nav, two custom listboxes + keyboard/Tab/Escape/pointer, actual density, theme quick-control sync, both contrasts >= 4.5, true process restart persistence.');
 }finally{await app?.close();await fs.rm(dir,{recursive:true,force:true});}
})().catch(e=>{console.error(e.stack);process.exitCode=1});

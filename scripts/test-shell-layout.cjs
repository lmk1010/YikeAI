'use strict';
// Real native geometry and local-only sample shops. Windows renderer projection is not Windows OS validation.
const assert=require('node:assert/strict'),fs=require('node:fs/promises'),os=require('node:os'),path=require('node:path');
const {_electron}=require(process.env.PLAYWRIGHT_CORE_PATH||'playwright-core');
(async()=>{
 const root=path.join(__dirname,'..'),dir=await fs.mkdtemp(path.join(os.tmpdir(),'yike-shell-design-'));let app;
 try{
  const entry=path.join(dir,'entry.cjs'),main=require('../package.json').main;assert.equal(main,'src/main/workbench-main.js');
  await fs.writeFile(entry,`const e=require('electron');if(process.platform==='darwin')e.app.setActivationPolicy('accessory');e.app.on('session-created',s=>s.webRequest.onBeforeRequest({urls:['http://*/*','https://*/*']},(_d,cb)=>cb({cancel:true})));e.app.on('browser-window-created',(_ev,w)=>{w.setFocusable(false);w.show=w.showInactive=w.focus=()=>{};w.webContents.setBackgroundThrottling(false);});require(${JSON.stringify(path.join(root,main))});`);
  app=await _electron.launch({executablePath:require('electron'),args:[entry,'--disable-background-networking'],env:{...process.env,YIKE_USER_DATA:dir,SHOP_PILOT_MOCK:'1',YIKE_TEST_BACKGROUND:'1',SHOP_PILOT_AI_KEY:''}});
  let p;for(let i=0;i<100&&!p;i++){p=app.windows().find(x=>x.url().includes('renderer/index.html'));if(!p)await new Promise(r=>setTimeout(r,50));}
  assert.ok(p);p.setDefaultTimeout(8000);
  const dims=()=>p.evaluate(()=>{const r=id=>{const e=document.querySelector(id);if(!e)return null;const a=e.getBoundingClientRect();return{x:a.x,y:a.y,w:a.width,h:a.height,right:a.right,bottom:a.bottom,display:getComputedStyle(e).display}};return {width:innerWidth,height:innerHeight,login:r('#auth-screen'),rail:r('.yk-nav'),ctx:r('#hub-context'),top:r('header.topbar'),toolbar:r('.channel-browser-tools'),head:r('.channel-header'),host:r('#channel-host'),search:r('header.topbar .queue-search'),toggle:r('#rail-width'),mode:r('#mode'),scroll:document.documentElement.scrollWidth>innerWidth+1,color:getComputedStyle(document.querySelector('#hub-context')).backgroundColor};});
  const setSize=(w,h)=>app.evaluate(({BrowserWindow},[w,h])=>{const win=BrowserWindow.getAllWindows().find(w=>w.webContents.getURL().includes('renderer/index.html'));win.setContentSize(w,h);},[w,h]);
  const native=()=>app.evaluate(({BrowserWindow})=>{const win=BrowserWindow.getAllWindows().find(w=>w.webContents.getURL().includes('renderer/index.html'));return {bounds:win.getBounds(),child:win.contentView.children.filter(v=>v.webContents?.getURL().includes('/channel-demo/index.html')).map(v=>v.getBounds()),bg:win.getBackgroundColor()};});
  const shot=async(name)=>{if(process.env.YIKE_SHELL_QA_DIR){await fs.mkdir(process.env.YIKE_SHELL_QA_DIR,{recursive:true});await p.screenshot({path:path.join(process.env.YIKE_SHELL_QA_DIR,name+'.png'),scale:'css'});}};
  await p.locator('#auth-appearance').selectOption('light');await p.locator('#auth-demo').waitFor();assert.equal((await native()).bounds.width,440);
  await p.locator('#auth-demo').click();await p.locator('.yk-nav [data-view=channel]').click();await p.locator('#cb-launch').waitFor();await p.locator('#cb-launch').click();
  await p.waitForFunction(()=>document.querySelector('#channel-host').dataset.channelState==='ready');
  async function align(){
   for(let i=0;i<30;i++){const d=await dims(),[c]=(await native()).child;const v=d.host;
    if(c&&['x','y','width','height'].every(k=>Math.abs(c[k]-({x:v.x,y:v.y,width:v.w,height:v.h})[k])<=2))return d;
    await new Promise(r=>setTimeout(r,60));}
   throw Error('native merchant view failed to follow its local host');
  }
  for(const [w,h] of [[1320,845],[830,610]]){
   await setSize(w,h);await p.waitForFunction(x=>Math.abs(innerWidth-x)<2,w);
   const d=await align();assert(!d.scroll);assert.equal(Math.round(d.rail.w),72);assert(Math.abs(d.ctx.w-248)<2);assert(d.toggle.x>d.ctx.x&&d.toggle.right<=d.ctx.right);assert.equal(d.search.display,'none');
   assert(Math.abs(d.ctx.right-d.head.x)<2);assert(Math.abs(d.top.bottom-d.head.y)<2);assert(Math.abs(d.head.y-d.toolbar.y)<2);assert(d.host.y<95);assert(Math.abs(d.host.bottom-h)<=2);
   await p.locator('#rail-width').click();await p.waitForFunction(()=>document.body.classList.contains('rail-compact'));const q=await align();assert(q.ctx.w<80);assert(q.host.w>d.host.w+110);await p.locator('#rail-width').click();await p.waitForFunction(()=>!document.body.classList.contains('rail-compact'));await align();
   // Render the Windows CSS in the Electron renderer only, without fabricating native controls.
   const platform=await p.evaluate(()=>[document.documentElement.dataset.chrome,document.documentElement.dataset.shellChrome]);await p.evaluate(()=>{document.documentElement.dataset.chrome='windows';document.documentElement.dataset.shellChrome='windows';});
   const z=await dims();assert(z.mode.right<=w-138);assert(!z.scroll);
   await p.evaluate(([a,b])=>{document.documentElement.dataset.chrome=a;document.documentElement.dataset.shellChrome=b;},platform);
  }
  await setSize(1320,845);await p.keyboard.press(process.platform==='darwin'?'Meta+K':'Control+K');await p.waitForFunction(()=>document.activeElement.id==='inbox-search'&&document.body.dataset.page==='inbox');const sb=await dims();assert.equal(sb.search.display,'flex');
  await p.locator('[data-view=recent]').click();await p.getByRole('heading',{name:/最近访问/}).first().waitFor();
  assert.equal((await native()).child.length,0);
  await p.locator('[data-view=inbox]').click();await p.locator('#conversations .conv').first().click();await p.locator('#messages .bubble').first().waitFor();
  for(const theme of ['light','dark']){
   await p.evaluate(t=>window.yikeAppearance.setTheme(t),theme);await p.waitForFunction(t=>document.documentElement.dataset.theme===t,theme);await new Promise(r=>setTimeout(r,150));
   assert.equal((await native()).bg.toLowerCase(),theme==='dark'?'#1f2024':'#eef1f6');await shot('workspace-'+theme);
  }
  await p.locator('.yk-nav [data-view=appearance]').click().then(()=>p.locator('#auth-logout').click());await p.locator('#auth-demo').waitFor();assert.equal((await native()).bounds.width,440);
  console.log('PASS real native Mac chrome, v6 light/dark window backgrounds, 72px nav + 248px shop column, native channel geometry, 1320/830 workspaces, shop-column collapse/expand, Ctrl/⌘K search routes to inbox; Windows renderer caption safe-area at both sizes, not a Windows VM.');
 }finally{await app?.close();await fs.rm(dir,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exitCode=1;});

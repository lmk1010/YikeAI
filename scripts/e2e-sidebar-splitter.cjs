'use strict';
// Test only the allowlisted passive workbench and its own file:// demo in an isolated local profile.
// No native window is shown/focused; prevent any HTTP/S navigation. No Electron page injections.
const a=require('node:assert/strict'),fs=require('node:fs/promises'),os=require('node:os'),path=require('node:path'),{_electron}=require(process.env.PLAYWRIGHT_CORE_PATH||'playwright-core');
(async()=>{
 const root=path.join(__dirname,'..'),rel=require('../package.json').main;a.equal(rel,'src/main/workbench-main.js');
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'yike-splitter-')),entry=path.join(dir,'entry.cjs'),profile=path.join(dir,'profile');
 let app,p;const localEnv=Object.fromEntries(['PATH','HOME','TMPDIR','LANG','LC_ALL','SHELL','USER'].filter(k=>process.env[k]).map(k=>[k,process.env[k]]));
 try{
  await fs.writeFile(entry,`const e=require('electron');if(process.platform==='darwin')e.app.setActivationPolicy('accessory');global.outbound=0;
  e.app.on('session-created',s=>s.webRequest.onBeforeRequest({urls:['http://*/*','https://*/*']},(_d,cb)=>{global.outbound++;cb({cancel:true});}));
  e.app.on('browser-window-created',(_e,w)=>{require(${JSON.stringify(path.join(root,'scripts/qa/ghost-window.cjs'))}).ghostWindow(w);w.webContents.setBackgroundThrottling(false);});
  require(${JSON.stringify(path.join(root,rel))});`);
  async function boot(){app=await _electron.launch({executablePath:require('electron'),args:[entry,'--disable-background-networking',...require('./qa/ghost-window.cjs').launchArgs()],env:{...localEnv,YIKE_USER_DATA:profile,SHOP_PILOT_MOCK:'1',YIKE_TEST_BACKGROUND:'1',SHOP_PILOT_AI_KEY:'',YIKE_OPEN_OFFICIAL:''}});
   p=await app.firstWindow();p.setDefaultTimeout(6000);await p.locator('#auth-demo').click();await p.waitForFunction(()=>!!document.querySelector('[data-view=knowledge]')?.onclick);await p.locator('.yk-nav [data-view=channel]').click();
  }
  const size=async w=>{await app.evaluate(({BrowserWindow},m)=>{const win=BrowserWindow.getAllWindows()[0];win.setMinimumSize(460,460);win.setContentSize(m,700);},w);await p.waitForFunction(n=>innerWidth===n,w);};
  const sep=()=>p.locator('#sidebar-splitter'),num=async a=>Number(await sep().getAttribute('aria-value'+a));
  const g=()=>p.evaluate(()=>{const r=document.querySelector('#hub-context').getBoundingClientRect(),h=document.querySelector('#channel-host').getBoundingClientRect(),b=document.querySelector('#sidebar-splitter').getBoundingClientRect();
   return {width:r.width,edge:r.right,divider:(b.left+b.right)/2,host:h.x,body:document.body.scrollWidth,viewport:innerWidth};});
  const child=()=>app.evaluate(({BrowserWindow})=>{const win=BrowserWindow.getAllWindows()[0],v=win.contentView.children.find(x=>x.webContents?.getURL().includes('/channel-demo/'));return v?{id:v.webContents.id,rect:v.getBounds()}:null;});
  async function checkWidth(expected){await p.waitForFunction(n=>Math.abs(document.querySelector('#hub-context').getBoundingClientRect().width-n)<=1,expected);const x=await g();a.ok(Math.abs(x.edge-x.divider)<=1);a.ok(x.host>=x.edge);a.equal(x.viewport,x.body);}
  await boot();await size(1120);if(await p.locator('#rail-width').getAttribute('aria-expanded')==='false')await p.locator('#rail-width').click();
  await checkWidth(248);a.equal(await sep().getAttribute('role'),'separator');a.equal(await sep().getAttribute('aria-orientation'),'vertical');
  const long='这是测试专用的超长渠道名称'.repeat(3);await p.locator('#add-shop').click();await p.getByRole('option',{name:'拼多多'}).click();await p.getByLabel('店铺名称',{exact:true}).fill(long);await p.locator('#editor').getByRole('button',{name:'保存'}).click();
  const shop=p.locator('#shops .shop-link').filter({hasText:'这是测试专用'});await shop.waitFor();a.ok((await shop.getAttribute('aria-label')).includes(long));a.equal(await shop.locator('.shop-name').evaluate(x=>x.scrollWidth>x.clientWidth&&getComputedStyle(x).textOverflow==='ellipsis'),true);
  await shop.click();await p.waitForFunction(()=>document.querySelector('#channel-host').dataset.channelState==='ready');const native=await child();a.ok(native,'local sample should be a real attached WebContentsView');
  const bounds=await sep().boundingBox(),x=bounds.x+bounds.width/2,y=bounds.y+bounds.height*.63;await p.mouse.move(x,y);await p.mouse.down();
  for(let i=0;i<30&&await child();i++)await new Promise(r=>setTimeout(r,15));a.equal(await child(),null,'native page is detached during a captured cross-boundary drag');await p.mouse.move(x+108,y,{steps:8});await p.mouse.up();await checkWidth(356);
  await p.waitForFunction(()=>document.querySelector('#channel-host').dataset.channelState==='ready');let restored=null;for(let i=0;i<30&&!(restored=await child());i++)await new Promise(r=>setTimeout(r,15));a.equal(restored?.id,native.id);a.ok(Math.abs(restored.rect.x-(await g()).host)<=2);
  await size(830);await checkWidth(314);a.equal(await num('max'),314);await size(1320);await checkWidth(356);
  await sep().focus();await sep().press('Home');await checkWidth(200);a.equal(await num('now'),await num('min'));await sep().press('ArrowRight');await checkWidth(208);await sep().press('Shift+ArrowRight');await checkWidth(240);await sep().press('End');await checkWidth(420);await sep().press('ArrowLeft');await checkWidth(412);
  await p.locator('#rail-width').click();a.equal(await sep().isVisible(),false);await p.locator('#rail-width').click();await checkWidth(412);
  const before=await sep().boundingBox();await p.mouse.move(before.x+3,before.y+48);await p.mouse.down();await p.mouse.move(before.x-52,before.y+48);await p.keyboard.press('Escape');await p.mouse.up();await checkWidth(412);
  await p.reload();await p.waitForFunction(()=>!!document.querySelector('[data-view=knowledge]')?.onclick);await p.locator('.yk-nav [data-view=channel]').click();await checkWidth(412);await app.close();app=null;await boot();await size(1120);await checkWidth(412);
  await sep().press('Enter');await checkWidth(248);await sep().press('End');await sep().dblclick();await checkWidth(248);
  a.deepEqual(await app.evaluate(({BrowserWindow},offscreen)=>[global.outbound,BrowserWindow.getAllWindows().every(w=>!w.isFocusable()&&(!w.isVisible()||(w.getBounds().x<=offscreen&&w.getBounds().y<=offscreen)))],-32000),[0,true]);
  console.log('PASS 830/1120/1320 shop column: 248 default and reset, 200–420 keyboard limits, native sample detaches during real pointer drag and reattaches same webContents at new edge, narrow clamp restores desktop preference, Escape cancels, collapse/expand, reload and process restart, long channel ellipsis, no external requests or visible/focusable windows.');
 }finally{await app?.close();await fs.rm(dir,{recursive:true,force:true});}
})().catch(e=>{console.error(e.stack);process.exitCode=1;});

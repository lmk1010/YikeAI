'use strict';
// A real but transparent, nonfocusable Electron window with only the bundled sample. Never load a merchant page.
const fs=require('node:fs/promises'),path=require('node:path'),os=require('node:os'),assert=require('node:assert/strict');
const {_electron}=require(process.env.PLAYWRIGHT_CORE_PATH||'playwright-core');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{const dir=await fs.mkdtemp(path.join(os.tmpdir(),'yike-surface-')),root=path.join(__dirname,'..');
try{const wrapper=path.join(dir,'fixture.cjs'),entry=require('../package.json').main;assert.equal(entry,'src/main/workbench-main.js');
await fs.writeFile(wrapper,`const {app}=require('electron');app.on('browser-window-created',(_,w)=>{w.setFocusable(false);w.setOpacity(0);});require(${JSON.stringify(path.join(root,entry))});`);
for(const [n,scale,width] of [[1,1,830],[2,1.5,1080],[3,2,1320]]){let app;
try{app=await _electron.launch({executablePath:require('electron'),args:[wrapper,'--disable-background-networking','--force-device-scale-factor='+scale],env:{...process.env,YIKE_TEST_BACKGROUND:'1',YIKE_USER_DATA:path.join(dir,'profile-'+n),SHOP_PILOT_MOCK:'1',SHOP_PILOT_AI_KEY:''}});const p=await app.firstWindow();p.setDefaultTimeout(8000);
 const formName='星河生活品家居设计服务旗舰店 '+('Future Atelier '.repeat(4)).trim();
 const child=()=>app.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows()[0].contentView.children.length);
 await p.locator('#auth-demo').click();await p.locator('.yk-nav [data-view=channel]').click();await p.locator('#add-shop:not(:disabled)').waitFor();
 await app.evaluate(({BrowserWindow},width)=>BrowserWindow.getAllWindows()[0].setSize(width,640),width);await p.waitForFunction(w=>innerWidth===w,width);
 const actual=await p.evaluate(()=>devicePixelRatio);assert(Math.abs(actual-scale)<.01,'expected raster scale '+scale+', got '+actual);
 const sh=await p.evaluate(async name=>{const shops=await yike.listShops();for(const s of shops)await yike.removeShop(s.id);await refresh();return yike.addShop({platform:'pdd',name});},formName);
 await p.locator('#channel-empty-add').waitFor();assert.equal(await p.locator('#channel-empty-title').innerText(),'还没有店铺');
 await p.evaluate(()=>refresh());await p.locator('#cb-launch').waitFor();
 const long=await p.locator('#shops .shop-link').first().getAttribute('aria-label');assert(long.startsWith(formName));assert.equal(await p.locator('#channel-name').getAttribute('title'),formName);
 assert.equal(await p.locator('#channel-name').evaluate(e=>e.scrollWidth>e.clientWidth),true);
 await p.locator('.yk-nav [data-view=duty]').focus();await p.locator('.yk-nav [data-view=duty]').press('ArrowDown');assert.equal(await p.evaluate(()=>document.activeElement.dataset.view),'channel');
 await p.keyboard.press('End');assert.equal(await p.evaluate(()=>document.activeElement.dataset.view),'recent');await p.keyboard.press('Home');assert.equal(await p.evaluate(()=>document.activeElement.dataset.view),'duty');
 for(const theme of ['light','dark']){await p.evaluate(t=>window.yikeAppearance.setTheme(t),theme);const z=await p.evaluate(()=>{
   const L=c=>{const x=c.match(/[\d.]+/g).slice(0,3).map(v=>Number(v)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4);return x[0]*.2126+x[1]*.7152+x[2]*.0722;};const contrast=(a,b)=>{const x=L(a),y=L(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05);};const i=sel=>getComputedStyle(document.querySelector(sel));
   return {menu:contrast(i('.tabs [aria-pressed=true]').color,i('.tabs [aria-pressed=true]').backgroundColor),copy:contrast(i('#cb-launch-description').color,i('.browser-body').backgroundColor),hOverflow:document.documentElement.scrollWidth>innerWidth+1,launcher:i('#cb-launcher').display};});
   assert(z.menu>=4.5&&z.copy>=4.5&&!z.hOverflow&&z.launcher!=='none',JSON.stringify(z));
 }
 await p.evaluate(t=>window.yikeAppearance.setTheme(t),'light');
 if(process.env.YIKE_SURFACE_QA_DIR&&scale===1.5){await fs.mkdir(process.env.YIKE_SURFACE_QA_DIR,{recursive:true});await p.screenshot({path:path.join(process.env.YIKE_SURFACE_QA_DIR,'launcher.png'),scale:'css'});}
 await p.locator('#cb-launch').click();await p.waitForFunction(()=>document.getElementById('channel-host').dataset.channelState==='ready');assert.equal(await child(),1);
 // Simulate the same error notification the authenticated passive browser emits. The real local child must disappear, then reopen on Retry.
 await app.evaluate(({BrowserWindow},id)=>BrowserWindow.getAllWindows()[0].webContents.send('channel:state',{shopId:id,preview:true,state:'error',message:'sample unavailable'}),sh.id);
 await p.locator('#channel-retry').waitFor();for(let i=0;i<40&&await child();i++)await sleep(20);assert.equal(await child(),0);
 assert.equal(await p.locator('#channel-empty-title').innerText(),'渠道页面未能打开');
 // The previous action was a pointer click. Switch to actual keyboard modality before checking :focus-visible.
 await p.keyboard.press('Tab');await p.locator('#channel-retry').focus();assert.equal(await p.locator('#channel-retry').evaluate(e=>getComputedStyle(e).outlineStyle!=='none'),true);await p.keyboard.press('Enter');await p.waitForFunction(()=>document.getElementById('channel-host').dataset.channelState==='ready');assert.equal(await child(),1);
 await p.locator('#cb-collapse').click();await p.locator('#cb-launch').waitFor();
 // Synthetic unsupported registry attribute on our own sample only: actionable manual route instead of a dead CTA.
 await p.locator('#channel-host').evaluate(h=>h.dataset.supported='false');await p.locator('#cb-manual').waitFor();assert(!await p.locator('#cb-launch').isVisible());await p.locator('#cb-manual').click();await p.locator('#inbox').waitFor();
 assert.equal(await app.evaluate(({webContents})=>webContents.getAllWebContents().some(w=>/^https?:/i.test(w.getURL()))),false);
 console.log('PASS '+width+' CSS px at '+actual+'x: both themes + AA text, long names, keyboard rail, sample error detaches native child, focused retry + unsupported channel fallback.');
 }finally{await app?.close();}
}
}finally{await fs.rm(dir,{force:true,recursive:true});}})().catch(e=>{console.error(e.stack);process.exitCode=1;});

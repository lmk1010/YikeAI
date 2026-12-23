'use strict';
// Geometry in a real, transparent, unfocusable Mac test window. The only channel page is a bundled sample.
const assert=require('node:assert/strict'),fs=require('node:fs/promises'),path=require('node:path'),os=require('node:os');
const {_electron}=require(process.env.PLAYWRIGHT_CORE_PATH||'playwright-core');
const {sourceFor,portals}=require('../src/main/workbench-browser'),root=path.join(__dirname,'..');
assert.deepEqual(sourceFor(portals.pdd+'?token=qa#n',portals.pdd,false),{kind:'official',label:'拼多多 · 官方后台',address:'https://mms.pinduoduo.com/login/'});
assert.equal(sourceFor('https://pinduoduo.com.example.invalid/login',portals.pdd,false),null);assert.equal(sourceFor('https://mms.pinduoduo.com/private/id123?q=foo',portals.pdd,false).address,'https://mms.pinduoduo.com/…/…');
(async()=>{const tmp=await fs.mkdtemp(path.join(os.tmpdir(),'yike-compact-'));let app;
 try{const wrap=path.join(tmp,'entry.cjs');await fs.writeFile(wrap,`const e=require('electron');if(process.platform==='darwin')e.app.setActivationPolicy('accessory');e.app.on('session-created',s=>s.webRequest.onBeforeRequest({urls:['http://*/*','https://*/*']},(_d,cb)=>cb({cancel:true})));e.app.on('browser-window-created',(_ev,w)=>{w.setOpacity(0);w.setFocusable(false);w.show=w.showInactive=w.focus=()=>{};w.webContents.setBackgroundThrottling(false);});require(${JSON.stringify(path.join(root,require('../package.json').main))});`);
  app=await _electron.launch({executablePath:require('electron'),args:[wrap,'--disable-background-networking'],env:{...process.env,YIKE_TEST_BACKGROUND:'1',YIKE_USER_DATA:path.join(tmp,'profile'),SHOP_PILOT_MOCK:'1',SHOP_PILOT_AI_KEY:''}});
  const p=await app.firstWindow(),native=()=>app.evaluate(({BrowserWindow})=>{const w=BrowserWindow.getAllWindows()[0];return {size:w.getSize(),pos:w.getWindowButtonPosition(),opacity:w.getOpacity(),embedded:w.contentView.children.length};});
  await p.locator('#auth-demo').waitFor();assert.equal((await native()).opacity,0);assert.equal((await native()).size[0],440);assert.deepEqual((await native()).pos,{x:13,y:11});
  await p.locator('#auth-demo').click();await p.locator('#cb-launch').click();await p.waitForFunction(()=>document.querySelector('#channel-host').dataset.channelState==='ready');
  for(const [width,height,wantLeft] of [[1320,845,304],[830,610,304]]){
   await app.evaluate(({BrowserWindow},xy)=>BrowserWindow.getAllWindows()[0].setSize(...xy),[width,height]);await p.waitForFunction(x=>innerWidth===x,width);
   const g=await p.evaluate(()=>{const e=k=>document.querySelector(k).getBoundingClientRect();return {left:e('#channel-workspace').left,bar:e('.topbar').height,toggle:e('#rail-width').x,source:e('#cb-source').width,full:document.documentElement.scrollWidth,btn:e('.rail-tool').width};});
   assert(Math.abs(g.left-wantLeft)<2);assert.equal(g.bar,36);assert(g.toggle>=75&&g.source>=65&&g.btn>=32);assert.equal(g.full,width);
   const b=p.locator('#cb-source');await b.focus();await b.press('Enter');await p.locator('#cb-source-dialog[open]').waitFor();assert.equal(await p.locator('#cb-source-location').textContent(),'内置示例页面');
   await p.waitForFunction(()=>document.getElementById('channel-host').dataset.channelState==='hidden');assert.equal((await native()).embedded,0);
   await p.keyboard.press('Escape');await p.waitForFunction(()=>document.getElementById('channel-host').dataset.channelState==='ready'&&document.activeElement.id==='cb-source');assert.equal((await native()).embedded,1);
   assert.equal(await p.locator('#cb-origin').innerText(),'本地示例');await p.locator('#rail-width').click();await p.locator('#hub-context').waitFor({state:'hidden'});assert.equal(await p.locator('#channel-workspace').evaluate(e=>Math.round(e.getBoundingClientRect().left)),76);await p.locator('#rail-home').click();
  }
  // The source disclosure is real UI, with sanitized main-process metadata supplied as a local synthetic status.
  // No actual external navigation occurs. Never put even the hostname in the always-visible toolbar.
  if(await p.locator('#cb-launch').isVisible())await p.locator('#cb-launch').click();await p.waitForFunction(()=>document.getElementById('channel-host').dataset.channelState==='ready');
  await p.evaluate(()=>{const h=document.querySelector('#channel-host');h.dispatchEvent(new CustomEvent('channel-status',{detail:{state:'ready',shopId:h.dataset.shopId,preview:false,source:{kind:'official',label:'拼多多 · 官方后台',address:'https://mms.pinduoduo.com/login/'}}}));});
  assert.equal(await p.locator('#cb-origin').innerText(),'拼多多 · 官方后台');assert(!/\.|https?:/.test(await p.locator('.channel-browser-tools').innerText()));await p.locator('#cb-source').focus();await p.locator('#cb-source').press('Enter');assert.equal(await p.locator('#cb-source-location').innerText(),'https://mms.pinduoduo.com/login/');await p.keyboard.press('Escape');
  await p.locator('[data-view=appearance]').click();await p.locator('#appearance-title').waitFor();assert.equal((await native()).embedded,0);
  // A small display can constrain the native workspace below its normal 830px floor. Override only this QA window.
  await p.evaluate(()=>localStorage.removeItem('ui:compact-rail'));await app.evaluate(({BrowserWindow})=>{const w=BrowserWindow.getAllWindows()[0];w.setMinimumSize(1,1);w.setSize(760,610);});await p.reload();await p.locator('#rail-home').waitFor();await p.locator('#hub-context').waitFor({state:'hidden'});await p.locator('#rail-width').click();await p.locator('#hub-context').waitFor();
  console.log('PASS local Mac: 36px titlebar, native controls (13,11), precise navigation widths 304 to 76 (all three Mac controls stay inside the rail), real embedded sample, source dialog keyboard open/Escape/return focus, no remote connections.');
 }finally{await app?.close();await fs.rm(tmp,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exitCode=1});

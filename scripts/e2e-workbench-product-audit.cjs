'use strict';
// Product-facing regression: package.json.main only, offline fixtures, hidden windows.
// Covers geometry and keyboard access across modules; the separate e2e-human-reply
// verifies the authenticated copy/return/attestation workflow without the OS clipboard.
// Run: PLAYWRIGHT_CORE_PATH=/absolute/path/to/playwright-core node scripts/e2e-workbench-product-audit.cjs
// Omit PLAYWRIGHT_CORE_PATH when playwright-core is installed in this checkout.
const assert=require('node:assert/strict'),fs=require('node:fs/promises'),path=require('node:path'),os=require('node:os');
const root=path.resolve(__dirname,'..'),{_electron}=require(process.env.PLAYWRIGHT_CORE_PATH||'playwright-core');
async function run(){
 const profile=await fs.mkdtemp(path.join(os.tmpdir(),'yike-product-audit-'));let app;
 try{
  const manifest=require(path.join(root,'package.json'));
  assert.equal(manifest.main,'src/main/workbench-main.js','Use the manual-only product entry; review harness before changing.');
  const entry=path.join(profile,'only-local.cjs');
  await fs.writeFile(entry,`const e=require('electron');global.qaBlocked=0;
   if(process.platform==='darwin')e.app.setActivationPolicy('accessory');
   e.app.on('browser-window-created',(_,w)=>{w.setOpacity(0);require(${JSON.stringify(path.join(root,'scripts/qa/ghost-window.cjs'))}).ghostWindow(w);w.webContents.setBackgroundThrottling(false);});
   e.clipboard.writeText=()=>{throw Error('System clipboard disabled in QA');};
   e.app.on('session-created',s=>s.webRequest.onBeforeRequest({urls:['http://*/*','https://*/*','ws://*/*','wss://*/*']},(_r,done)=>{global.qaBlocked++;done({cancel:true})}));
   require(${JSON.stringify(path.join(root,manifest.main))});
  `);
  app=await _electron.launch({executablePath:require('electron'),args:[entry,'--disable-background-networking',...require('./qa/ghost-window.cjs').launchArgs()],env:{...Object.fromEntries(['PATH','HOME','USERPROFILE','SystemRoot','SYSTEMROOT','TEMP','TMP','TMPDIR','LANG','DISPLAY','WAYLAND_DISPLAY','XDG_RUNTIME_DIR'].filter(k=>process.env[k]).map(k=>[k,process.env[k]])),YIKE_USER_DATA:path.join(profile,'desktop'),SHOP_PILOT_MOCK:'1',YIKE_TEST_BACKGROUND:'1',YIKE_OPEN_OFFICIAL:'',SHOP_PILOT_AI_KEY:''}});
  const p=await app.firstWindow(),errors=[],findings=[];
  p.setDefaultTimeout(4500);p.on('pageerror',e=>errors.push(e.message));
  // First element: shown on screen. Windows test windows are shown off-screen (see qa/ghost-window.cjs).
  const native=()=>app.evaluate(({BrowserWindow},offscreen)=>BrowserWindow.getAllWindows().map(x=>{const b=x.getBounds();return [x.isVisible()&&!(b.x<=offscreen&&b.y<=offscreen),x.isFocusable(),x.getOpacity()]}),-32000);
  await p.locator('#auth-demo').waitFor();
  assert.deepEqual((await native())[0],[false,false,0]);
  assert.equal(await p.locator('.shell').isVisible(),false);
  await p.locator('#auth-demo').click();await p.locator('.yk-nav [data-view=channel]').click();await p.locator('#add-shop:enabled').waitFor();
  const nav=async(v,keyboard=false)=>{
   if(v!=='appearance'&&await p.locator('#settings-back').isVisible())await p.locator('#settings-back').click();
   const selector='button[data-view="'+v+'"]:not(.rail-settings)',button=p.locator(selector).first();
   if(!await button.isVisible())await p.locator('#rail-width').click();
   // Test real keyboard navigation separately in a stable viewport. A hidden, non-focusable
   // native test window can lose OS keyboard events while Chromium is applying zoom.
   // Diagnostic mode keeps those timing-sensitive observations visible instead of retrying a failure.
   await button.waitFor({state:'visible'});
   if(keyboard||process.argv.includes('--keyboard-matrix')){
    await button.focus();await p.waitForFunction(s=>document.activeElement===document.querySelector(s),selector);
    await button.press('Enter');
   }else await button.click();
   try{await p.waitForFunction(s=>document.querySelector(s)?.getAttribute('aria-pressed')==='true',selector,{timeout:1500});}
   catch{const frame=await p.evaluate(()=>({size:[innerWidth,innerHeight],theme:document.documentElement.dataset.theme,
    selected:[...document.querySelectorAll('[data-view][aria-pressed="true"]')].map(b=>b.dataset.view),
    focus:document.activeElement?.id||document.activeElement?.dataset.view||document.activeElement?.tagName,modal:!!document.querySelector('dialog[open]')}));
    throw Error('Keyboard navigation failed for '+v+': '+JSON.stringify(frame));}
  };
  const viewport=async(w,h,z)=>{await app.evaluate(({BrowserWindow},[w,h,z])=>{const b=BrowserWindow.getAllWindows()[0];b.setContentSize(w,h);b.webContents.setZoomFactor(z);},[w,h,z]);
   await p.waitForFunction(x=>Math.abs(innerWidth-x)<3,w/z);
  };
  const surface=async(sel,label)=>{
   const rect=await p.locator(sel).evaluate(e=>{
    const r=e.getBoundingClientRect();let y0=0,y1=innerHeight,x0=0,x1=innerWidth;
    for(let n=e.parentElement;n;n=n.parentElement){const b=n.getBoundingClientRect(),s=getComputedStyle(n);
     if(['hidden','clip'].includes(s.overflowY)){y0=Math.max(y0,b.top);y1=Math.min(y1,b.bottom);}
     if(['hidden','clip'].includes(s.overflowX)){x0=Math.max(x0,b.left);x1=Math.min(x1,b.right);}
    }
    return {width:r.width,height:r.height,w:innerWidth,h:innerHeight,left:r.left,right:r.right,top:r.top,bottom:r.bottom,
     cutoff:Math.max(0,x0-r.left,r.right-x1,y0-r.top,r.bottom-y1),bodyOverflow:document.documentElement.scrollWidth-innerWidth};
   });
   if(rect.width<1||rect.height<1||rect.cutoff>3||rect.bodyOverflow>2)findings.push({label,...rect});
  };
  // Pickers and long names are created using the same UI a user operates.
  await p.locator('#add-shop').click();const dialog=p.locator('#editor');
  const options=dialog.getByRole('option');const platformCount=await p.evaluate(()=>S.info.platforms.length);assert.equal(await options.count(),platformCount);
  await p.waitForFunction(n=>{const opts=Array.from(document.querySelectorAll('#editor [role="option"]'));return opts.length===n&&opts.every(o=>{const img=o.querySelector('img');return img?(img.complete&&img.naturalWidth>0&&img.src.startsWith('file:')):!!o.querySelector('.channel-identity svg');});},platformCount);
  const identityLabels=await options.allTextContents();assert.equal(new Set(identityLabels.map(s=>s.trim())).size,platformCount);
  const failedLogo=options.first();await failedLogo.locator('img').evaluate(i=>i.dispatchEvent(new Event('error')));await failedLogo.locator('.channel-identity svg').waitFor();assert.equal((await failedLogo.textContent()).trim(),identityLabels[0].trim());
  await options.first().focus();await options.first().press('End');
  assert.equal(await dialog.locator('select[name=platform]').inputValue(),'wechat');
  await p.keyboard.press('Tab');assert.equal(await p.evaluate(()=>document.activeElement.name),'name');
  const title='渠道名称用于测试中英文混排'.repeat(3)+'PREVIEW';
  await dialog.getByRole('textbox',{name:'店铺名称'}).fill(title);
  await dialog.getByRole('button',{name:'保存'}).click();await dialog.waitFor({state:'hidden'});
  const original=p.locator('#shops button').filter({hasText:'演示店'}).first();
  await nav('inbox',true);await original.click();
  await p.locator('#conversations .conv').first().click();await p.locator('#draft:enabled').waitFor();
  for(const [w,h,z] of [[1260,780,1],[830,590,1],[830,590,1.25]]){
   await viewport(w,h,z);
   for(const theme of ['light','dark']){
    await p.evaluate(v=>window.yikeAppearance.setTheme(v),theme);
    for(const view of ['channel','knowledge','ticket','report','appearance','inbox']){
     await nav(view);
     const panel=view==='channel'?'#channel-workspace':view==='inbox'?'#inbox':'#module';
     await p.locator(panel).waitFor();
     if(view==='inbox'){
      if(!await p.locator('#draft').isVisible()&&await p.locator('#conversations .conv').count())await p.locator('#conversations .conv').first().click();
      await p.locator('#draft:enabled').waitFor();await p.locator('#draft').fill(('段落，长中文URL https://example.invalid/path'+'z'.repeat(120)+'\n').repeat(6));
      await surface('#send',[w,h,z,theme,'draft confirmation'].join('/'));
     }
     if(view==='channel')await surface('#cb-launch',[w,h,z,theme,'launch channel'].join('/'));
     if(view==='appearance')await surface('#appearance-theme-opt-light',[w,h,z,theme,'appearance picker'].join('/'));
    }
    await nav('recent');await p.locator('#module').waitFor();
   }
  }
  await viewport(1260,780,1);
  await nav('channel');await p.locator('#cb-launch').click();
  await p.waitForFunction(()=>document.querySelector('#channel-host').dataset.channelState==='ready');
  await p.locator('#cb-source').focus();await p.locator('#cb-source').press('Enter');
  await p.locator('#cb-source-dialog[open]').waitFor();await p.keyboard.press('Escape');
  await p.waitForFunction(()=>document.activeElement.id==='cb-source');
  // The lower rail in the bug report must remain usable even with many real store records.
  await p.locator('#cb-collapse').click();await viewport(830,590,1);
  const added=await p.evaluate(async()=>{const ids=[];for(let i=0;i<18;i++){
   const s=await window.yike.addShop({platform:'pdd',name:'验收门店'+(i+1)});ids.push(s.id);
  }await refresh();return ids;});
  if(await p.locator('#hub-functions').isVisible())await p.locator('#nav-fold').click();
  const selectedLast=p.locator('#shops [data-shop-id="'+added.at(-1)+'"] .shop-link');
  await selectedLast.scrollIntoViewIfNeeded();await selectedLast.focus();
  const rail=await selectedLast.evaluate(e=>{const rect=e.getBoundingClientRect(),add=document.getElementById('add-shop').getBoundingClientRect();
   return {row:rect.bottom<=innerHeight&&rect.top>=0,plus:add.top>=0&&add.bottom<=innerHeight};});
  assert.deepEqual(rail,{row:true,plus:true},'Last store and add remain available at min working height');
  await p.evaluate(async id=>{await window.yike.manageShop({id,op:'pin',value:true});await refresh();},added[0]);
  assert.equal(await p.evaluate(()=>document.activeElement.closest('[data-shop-id]')?.dataset.shopId),added.at(-1),'store focus survives a refreshed/reordered directory');
  const before=await p.locator('#shops .shop-link[aria-pressed="true"]').getAttribute('title');
  await selectedLast.press('Home');await p.waitForFunction(()=>document.activeElement===document.querySelector('#shops .shop-link'));
  await p.keyboard.press('ArrowDown');await p.waitForFunction(()=>document.activeElement===document.querySelectorAll('#shops .shop-link')[1]);
  await p.keyboard.press('End');await p.waitForFunction(()=>document.activeElement===Array.from(document.querySelectorAll('#shops .shop-link')).at(-1));
  assert.equal(await p.locator('#shops .shop-link[aria-pressed="true"]').getAttribute('title'),before);
  assert.ok((await native()).every(x=>x[0]===false&&x[1]===false));
  assert.deepEqual(errors,[]);assert.equal(await app.evaluate(()=>global.qaBlocked),0,'Unexpected remote request');
  assert.deepEqual(findings,[],'Essential controls clipped: '+JSON.stringify(findings));
  console.log('PASS real product entry, hidden/offline: login gate, channel picker, 6 modules + recent, 36 light/dark/scale module states, long draft, source disclosure/focus, scroll to last store at minimum height and retain row focus after reorder.');
 }finally{await app?.close();await fs.rm(profile,{recursive:true,force:true});}
}
run().catch(e=>{console.error(e.stack);process.exitCode=1});

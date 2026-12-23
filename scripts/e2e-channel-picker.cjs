'use strict';
// Synthetic offline profile, no real merchants or passwords. Capture only the add-channel dialog if requested.
const a=require('node:assert/strict'),fs=require('node:fs/promises'),os=require('node:os'),{join}=require('node:path');
const {_electron}=require(process.env.PLAYWRIGHT_CORE_PATH||'playwright-core');
(async()=>{const root=join(__dirname,'..'),tmp=await fs.mkdtemp(join(os.tmpdir(),'yike-channel-picker-'));let app;
 try{
  const env={...process.env,YIKE_USER_DATA:tmp,SHOP_PILOT_MOCK:'1',YIKE_TEST_BACKGROUND:'1',SHOP_PILOT_AI_KEY:'',YIKE_OPEN_OFFICIAL:''};
  app=await _electron.launch({executablePath:require('electron'),args:[root,'--disable-background-networking'],env});
  const p=await app.firstWindow();p.setDefaultTimeout(7000);const errs=[],network=[];p.on('pageerror',err=>errs.push(String(err)));p.on('request',r=>{if(/^https?:/.test(r.url()))network.push(new URL(r.url()).hostname)});
  await p.locator('#auth-demo').click();await p.locator('#add-shop').waitFor();await p.locator('.yk-nav [data-view=channel]').click();await p.locator('#add-shop:enabled').waitFor();
  const dialog=p.locator('#editor'),opts=dialog.getByRole('option'),select=dialog.locator('select[name=platform]'),name=dialog.getByRole('textbox',{name:'店铺名称'});
  const values=['pdd','douyin','xhs','kuaishou','taobao','jd','wechat'];
  const size=async(w,h)=>{await app.evaluate(({BrowserWindow},size)=>{const win=BrowserWindow.getAllWindows().find(w=>w.webContents.getURL().includes('/renderer/index.html'));if(win.isFocusable())throw Error('Unexpected focusable QA app');win.setMinimumSize(1,1);win.setContentSize(...size)},[w,h]);await p.waitForFunction(w=>Math.abs(innerWidth-w)<3,w)};
  for(const theme of ['light','dark']){
   await p.evaluate(t=>window.yikeAppearance.setTheme(t),theme);await p.waitForFunction(t=>document.documentElement.dataset.theme===t,theme);
   for(const [w,h] of [[1200,760],[830,590],[440,510]]){
   await size(w,h);
   // Exercise the accessible entry at every native size; the save loop below separately tests pointer activation.
   await p.locator('#add-shop').focus();await p.keyboard.press('Enter');await opts.first().waitFor();a.equal(await opts.count(),7);
   await p.waitForFunction(()=>[...document.querySelectorAll('.identity-option img')].length===7&&[...document.querySelectorAll('.identity-option img')].every(i=>i.complete&&i.naturalWidth>=24&&i.src.startsWith('file:')));
   const bounds=await dialog.evaluate(d=>{const r=d.getBoundingClientRect();return {left:r.left,right:r.right,top:r.top,bottom:r.bottom,w:innerWidth,h:innerHeight,overflow:d.scrollWidth>d.clientWidth+1,hidden:[...d.querySelectorAll('[role=option],input[name=name],#editor-form>.primary')].filter(x=>{const k=x.getBoundingClientRect();return k.left<r.left||k.right>r.right||k.top<r.top||k.bottom>r.bottom}).length}});a.ok(!bounds.overflow&&bounds.hidden===0&&bounds.left>=0&&bounds.right<=bounds.w&&bounds.top>=0&&bounds.bottom<=bounds.h,JSON.stringify(bounds));
   await opts.first().press('End');a.equal(await select.inputValue(),'wechat');await p.keyboard.press('Home');a.equal(await select.inputValue(),'pdd');await p.keyboard.press('ArrowDown');a.equal(await select.inputValue(),w<=560?'xhs':'douyin');
   await p.keyboard.press('Tab');a.equal(await p.evaluate(()=>document.activeElement.name),'name');
   for(const [i,id] of values.entries()){await opts.nth(i).click();a.equal(await select.inputValue(),id);a.equal(await opts.nth(i).getAttribute('aria-selected'),'true');a.equal(await dialog.locator('.identity-selected-name').innerText(),await opts.nth(i).innerText());}
   await name.fill('仅测试的店铺别名');await opts.first().click();a.equal(await name.inputValue(),'仅测试的店铺别名');
   const contrast=await dialog.evaluate(d=>{
    const rgb=s=>s.match(/[\d.]+/g).slice(0,3).map(Number),lin=x=>(x/=255)<=.04045?x/12.92:((x+.055)/1.055)**2.4;
    const lum=c=>{const [r,g,b]=rgb(c).map(lin);return .2126*r+.7152*g+.0722*b};
    const ratio=(fg,bg)=>{const x=lum(fg),y=lum(bg);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05)};
    const bg=getComputedStyle(d).backgroundColor,option=d.querySelector('[role=option][aria-selected=true]'),muted=d.querySelector('.identity-method');
    return [ratio(getComputedStyle(muted).color,bg),ratio(getComputedStyle(option).color,getComputedStyle(option).backgroundColor),lum(bg)];
   });a.ok(contrast[0]>=4.5&&contrast[1]>=4.5,'Low contrast '+JSON.stringify({theme,contrast}));a.equal(contrast[2]<.5,theme==='dark');
   await name.fill('');await name.focus();
   if(process.env.YIKE_PICKER_SHOT_DIR)await dialog.screenshot({path:join(process.env.YIKE_PICKER_SHOT_DIR,'channel-picker-'+theme+'-'+w+'.png'),scale:'css'});
   await p.keyboard.press('Escape');await dialog.waitFor({state:'hidden'});
   }
  }
  await size(1000,700);
  for(const [i,id] of values.entries()){
   await p.locator('#add-shop').click();await opts.nth(i).click();await name.fill('本地验收 '+id);await dialog.getByRole('button',{name:'保存'}).click();await dialog.waitFor({state:'hidden'});
   const row=p.locator('#shops').getByRole('button',{name:new RegExp('本地验收 '+id)});await row.waitFor();a.equal(await row.locator('.channel-identity img').evaluate(n=>n.complete&&n.naturalWidth>0),true);
  }
  a.deepEqual(errs,[]);a.deepEqual(network,[]);console.log('PASS: seven local images decoded, seven channels selectable/savable with sidebar labels; keyboard/focus/Escape; real light/dark with contrast >=4.5:1; 1200, 830 and 440px widths with every option and submit in bounds; no external renderer requests.');
 }finally{await app?.close();await fs.rm(tmp,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exitCode=1});

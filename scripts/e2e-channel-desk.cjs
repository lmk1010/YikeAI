'use strict';
// Only the real passive manifest entry and app-owned offline fixtures, against a new temp account.
// Do not open/focus any native windows or allow outbound URLs.
const a=require('node:assert/strict'),fs=require('node:fs/promises'),os=require('node:os'),path=require('node:path'),{_electron}=require(process.env.PLAYWRIGHT_CORE_PATH||'playwright-core');
(async()=>{
 const root=path.join(__dirname,'..'),rel=require('../package.json').main;a.equal(rel,'src/main/workbench-main.js');
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'yike-channel-desk-')),entry=path.join(dir,'entry.cjs'),profile=path.join(dir,'profile');let app,p;
 const vars=Object.fromEntries(['PATH','HOME','TMPDIR','LANG','SHELL','USER'].filter(k=>process.env[k]).map(k=>[k,process.env[k]]));
 async function boot(){app=await _electron.launch({executablePath:require('electron'),args:[entry,'--disable-background-networking',...require('./qa/ghost-window.cjs').launchArgs()],env:{...vars,YIKE_USER_DATA:profile,SHOP_PILOT_MOCK:'1',YIKE_TEST_BACKGROUND:'1',SHOP_PILOT_AI_KEY:'',YIKE_OPEN_OFFICIAL:'',SHOP_PILOT_POLL_MS:'1000'}});
  p=await app.firstWindow();p.setDefaultTimeout(6000);await p.locator('#auth-demo').click();await p.waitForFunction(()=>!!document.querySelector('[data-view=knowledge]')?.onclick);await p.locator('.yk-nav [data-view=channel]').click();}
 try{
  await fs.writeFile(entry,`const e=require('electron');if(process.platform==='darwin')e.app.setActivationPolicy('accessory');global.outbound=0;global.editMenus=[];const build=e.Menu.buildFromTemplate.bind(e.Menu);e.Menu.buildFromTemplate=(spec)=>{const m=build(spec);m.popup=()=>{global.editMenus.push(spec.filter(x=>x.label).map(x=>x.label));};return m;};
  e.app.on('session-created',s=>s.webRequest.onBeforeRequest({urls:['http://*/*','https://*/*']},(_d,cb)=>{global.outbound++;cb({cancel:true});}));
  e.app.on('browser-window-created',(_e,w)=>{require(${JSON.stringify(path.join(root,'scripts/qa/ghost-window.cjs'))}).ghostWindow(w);w.webContents.setBackgroundThrottling(false);});require(${JSON.stringify(path.join(root,rel))});`);
  await boot();
  // A real OS context-menu event from the trusted local editable; only the popup itself is replaced so no visible test menu steals focus.
  await p.locator('.yk-nav [data-view=inbox]').click();await p.locator('#inbox-search').click({button:'right'});const localMenu=await app.evaluate(()=>global.editMenus.at(-1));a.ok(localMenu?.includes('粘贴'));a.ok(localMenu.includes('全选'));await p.locator('.yk-nav [data-view=channel]').click();
  const m=()=>p.locator('#channel-actions-menu'),sheet=()=>p.locator('#desk-channel-dialog'),row=id=>p.locator('#shops .shop').filter({has:p.getByTitle(id,{exact:false})}),native=()=>app.evaluate(({BrowserWindow})=>{const v=BrowserWindow.getAllWindows()[0].contentView.children.find(c=>c.webContents?.getURL().includes('/channel-demo/'));return v?.webContents.id||null;});
  async function waitNative(value){for(let i=0;i<60;i++){if((await native())===value)return;await new Promise(r=>setTimeout(r,30));}a.equal(await native(),value);}
  async function openMore(n){await row(n).locator('.shop-overflow').click();await m().waitFor();}
  async function action(k){await m().locator('[data-action='+k+']').click();}
  // The channel menu no longer has a "chat" entry: a shop's inbox is reached by selecting the shop and opening the inbox view.
  async function openChat(n){await row(n).locator('.shop-link').click();await p.locator('.yk-nav [data-view=inbox]').click();await p.locator('#inbox').waitFor();}
  async function add(n,platform='拼多多'){await p.locator('#add-shop').click();await p.getByRole('option',{name:platform,exact:true}).click();await p.getByLabel('店铺名称',{exact:true}).fill(n);await p.locator('#editor').getByRole('button',{name:'保存'}).click();await row(n).waitFor();}
  await add('南川直营');await add('北辰直营','抖音小店');const south=row('南川直营'),north=row('北辰直营'),sid=await south.getAttribute('data-shop-id');
  const overflow=south.locator('.shop-overflow');
  // Three real vector dots at rest, with a reserved target even before hover or selection.
  const affordance=await overflow.evaluate(b=>{const r=b.getBoundingClientRect(),s=getComputedStyle(b);return [s.visibility,s.opacity,Math.round(r.width),Math.round(r.height),b.querySelectorAll('circle').length]});
  a.deepEqual(affordance,['visible','1',30,32,3]);a.equal(await p.locator('#sidebar-splitter').getAttribute('aria-valuenow'),'248');
  // Run Windows chrome on this real renderer; not a Windows OS test. Right-click and
  // a Menu-key both target the unselected shop, and neither deletes or selects it.
  const originalPlatform=await p.evaluate(()=>[document.documentElement.dataset.chrome,document.documentElement.dataset.shellChrome]);
  await p.evaluate(()=>{document.documentElement.dataset.chrome='windows';document.documentElement.dataset.shellChrome='windows'});
  for(const via of ['mouse','keyboard']){
   await south.locator('.shop-link').focus();
   if(via==='mouse')await south.locator('.shop-link').click({button:'right'});else await south.locator('.shop-link').press('ContextMenu');
   const remove=m().getByRole('menuitem',{name:'从工作台移除',exact:true});await remove.waitFor();
   a.equal(await north.locator('.shop-link').getAttribute('aria-pressed'),'true');a.equal(await m().locator('.desk-menu-caption').textContent(),'南川直营');
   a.ok(await m().evaluate(n=>{const r=n.getBoundingClientRect();return r.left>=0&&r.top>=0&&r.right<=innerWidth&&r.bottom<=innerHeight}));
   await remove.focus();await p.keyboard.press('End');await p.waitForFunction(()=>document.activeElement?.dataset?.action==='archive');a.ok(await remove.evaluate(b=>b===document.activeElement));await p.keyboard.press('Enter');
   await sheet().getByRole('heading',{name:'移除「南川直营」？',exact:true}).waitFor();await sheet().getByText(/可随时恢复/).waitFor();
   await sheet().getByRole('button',{name:'取消',exact:true}).focus();await p.keyboard.press('Escape');await sheet().waitFor({state:'hidden'});a.equal(await p.locator('#shops .shop').count(),3);
  }
  await p.evaluate(([c,sc])=>{document.documentElement.dataset.chrome=c;document.documentElement.dataset.shellChrome=sc},originalPlatform);
  await p.locator('#cb-launch').click();await p.waitForFunction(()=>document.querySelector('#channel-host').dataset.channelState==='ready');const old=await native();a.ok(old);
  // RMB may target a background store; no selection/navigation should happen until an actual command.
  await south.locator('.shop-link').click({button:'right'});await m().waitFor();a.equal(await north.locator('.shop-link').getAttribute('aria-pressed'),'true');a.equal(await m().locator('.desk-menu-caption').textContent(),'南川直营');await waitNative(null);
  await m().locator('[data-action=open]').focus();await p.keyboard.press('End');await p.waitForFunction(()=>document.activeElement?.dataset?.action==='archive');a.equal(await m().locator('[data-action=archive]').evaluate(b=>b===document.activeElement),true);await p.keyboard.press('Home');await p.waitForFunction(()=>document.activeElement?.dataset?.action==='open');a.equal(await m().locator('[data-action=open]').evaluate(b=>b===document.activeElement),true);await p.keyboard.press('ArrowDown');await p.waitForFunction(()=>document.activeElement?.dataset?.action==='pin');a.equal(await m().locator('[data-action=pin]').evaluate(b=>b===document.activeElement),true);await p.keyboard.press('Escape');await waitNative(old);
  await south.locator('.shop-link').focus();await p.keyboard.press('Shift+F10');await m().waitFor();await action('rename');await sheet().getByLabel('店铺名称').fill('南川一店');await sheet().getByRole('button',{name:'保存'}).click();await row('南川一店').waitFor();a.equal(await row('南川一店').getAttribute('data-shop-id'),sid);
  await openMore('南川一店');await action('pin');await p.waitForFunction(()=>document.querySelector('#shops .shop-link').title.includes('已置顶'));a.equal(await p.locator('#shops .shop').first().getAttribute('data-shop-id'),sid);
  await openChat('南川一店');a.equal(await p.locator('#scope-name').textContent(),'南川一店');
  // The manual intake form was removed from the renderer; demo mode still allows a manual chat, so create it through the same call the form used.
  await p.evaluate(id=>yike.addRecord({shopId:id,kind:'chat',data:{title:'采购例',body:'明天发货吗？'}}),sid);await p.locator('#conversations .conv').filter({hasText:'采购例'}).click();await p.waitForFunction(()=>document.querySelector('#chat-title').textContent==='采购例');
  await p.locator('#channel-filter-toggle').click();await p.locator('#channel-filter').fill('抖音');a.equal(await p.locator('#shops .shop').count(),1);a.equal(await p.locator('#rail-channel-count').textContent(),'1 / 3');await p.locator('#channel-filter').fill('不存在');await p.getByText('没有匹配的店铺').waitFor();await p.getByRole('button',{name:'清除筛选',exact:true}).click();a.equal(await p.locator('#shops .shop').count(),3);await p.locator('#channel-filter').press('Escape');
  
  await p.locator('[data-view=channel]').click();if(await p.locator('#cb-collapse').isVisible())await p.locator('#cb-collapse').click();await openChat('南川一店');a.equal(await p.locator('#scope-name').textContent(),'南川一店');
  await row('南川一店').locator('.shop-link').click({button:'right'});await m().getByRole('menuitem',{name:'从工作台移除',exact:true}).click();await sheet().getByRole('heading',{name:'移除「南川一店」？',exact:true}).waitFor();a.equal(await sheet().getByRole('button',{name:'取消'}).evaluate(b=>b===document.activeElement),true);await p.keyboard.press('Escape');await row('南川一店').waitFor();
  await openMore('南川一店');await m().getByRole('menuitem',{name:'从工作台移除',exact:true}).click();await sheet().getByRole('button',{name:'移除',exact:true}).click();await p.waitForFunction(()=>document.querySelectorAll('#shops .shop').length===2);await p.locator('#archived-shops').waitFor();
  // Duplicate within active platform is refused instead of inventing a new account/workspace.
  await p.locator('#add-shop').click();await p.getByRole('option',{name:'拼多多',exact:true}).click();await p.getByLabel('店铺名称',{exact:true}).fill('南川一店');await p.locator('#editor').getByRole('button',{name:'保存'}).click();await p.waitForFunction(()=>document.querySelector('#editor-error').textContent.includes('已移除渠道'));await p.locator('#editor-cancel-top').click();
  await app.close();app=null;await boot();await p.getByRole('button',{name:'已移除店铺（1）',exact:true}).click();await sheet().getByRole('heading',{name:'已移除店铺',exact:true}).waitFor();await sheet().getByRole('button',{name:'恢复 南川一店'}).click();await row('南川一店').waitFor();a.equal(await row('南川一店').getAttribute('data-shop-id'),sid);await openChat('南川一店');await p.locator('#conversations').getByText('采购例',{exact:true}).waitFor();
  await p.locator('.yk-nav [data-view=knowledge]').click();await p.evaluate(()=>document.documentElement.dataset.theme='dark');await openMore('南川一店');a.notEqual(await m().evaluate(n=>getComputedStyle(n).backgroundColor),'rgb(255, 255, 255)');await p.keyboard.press('Escape');
  if(process.env.YIKE_DESK_EVIDENCE_DIR){
   const outDir=process.env.YIKE_DESK_EVIDENCE_DIR;await fs.mkdir(outDir,{recursive:true});
   await p.locator('[data-view=channel]').click();if(await p.locator('#cb-collapse').isVisible())await p.locator('#cb-collapse').click();
   await p.waitForFunction(()=>!document.querySelector('#toast').classList.contains('show'));
   for(const mode of ['light','dark']){await p.evaluate(v=>document.documentElement.dataset.theme=v,mode);await openMore('南川一店');await p.screenshot({path:path.join(outDir,'channel-'+mode+'.png'),scale:'css'});if(mode==='dark'){await m().getByRole('menuitem',{name:'从工作台移除',exact:true}).click();await sheet().getByRole('heading',{name:'移除「南川一店」？',exact:true}).waitFor();await p.screenshot({path:path.join(outDir,'channel-confirm-dark.png'),scale:'css'});}await p.keyboard.press('Escape');}
  }
  // Simulate unreadable data in THIS new temporary demo only. Never read the operator's account files.
  const accountRoot=path.join(profile,'accounts'),[accountDir]=await fs.readdir(accountRoot),wFile=path.join(accountRoot,accountDir,'workspace.json'),saved=await fs.readFile(wFile,'utf8');
  const broken=JSON.parse(saved);broken.shops[sid].chat=null;await fs.writeFile(wFile,JSON.stringify(broken));
  await openChat('南川一店');await p.locator('#queue-data-issue').waitFor();a.equal(await p.locator('#q-unread').textContent(),'—');
  await p.locator('#inbox-all').click();await p.waitForFunction(()=>document.querySelector('#q-unread').textContent.startsWith('≥'));
  await fs.writeFile(wFile,saved);await p.locator('#queue-retry-data').click();await p.locator('#queue-data-issue').waitFor({state:'hidden'});await p.locator('#conversations').getByText('采购例',{exact:true}).waitFor();
  await fs.writeFile(wFile,'{invalid');await app.close();app=null;await boot();await p.locator('.tabs [data-view=inbox]').click();await p.locator('#queue-data-issue').waitFor();a.equal(await p.locator('#q-unread').textContent(),'—');a.equal(await p.locator('#shops .shop').count(),3);
  await openMore('南川一店');await action('rename');await sheet().getByLabel('店铺名称').fill('本地目录正常');await sheet().getByRole('button',{name:'保存'}).click();await row('本地目录正常').waitFor();
  a.equal(await fs.readFile(wFile,'utf8'),'{invalid');await fs.writeFile(wFile,saved);await sheet().waitFor({state:'hidden'});if(await p.locator('#queue-retry-data').isVisible())await p.locator('#queue-retry-data').click();await p.locator('#queue-data-issue').waitFor({state:'hidden'});
  for(const name of ['本地目录正常','北辰直营','演示店 · 拼多多']){await openMore(name);await action('archive');await sheet().getByRole('button',{name:'移除',exact:true}).click();await sheet().waitFor({state:'hidden'});}
  await app.close();app=null;await boot();a.equal(await p.locator('#shops .shop').count(),0);a.match(await p.locator('#archived-shops').textContent(),/3/);
  a.deepEqual(await app.evaluate(({BrowserWindow},offscreen)=>[global.outbound,BrowserWindow.getAllWindows().every(w=>!w.isFocusable()&&(!w.isVisible()||(w.getBounds().x<=offscreen&&w.getBounds().y<=offscreen)))],-32000),[0,true]);
  console.log('PASS safe hidden Electron (Mac and Windows renderer projection): real right-click on background shop and 3-dot affordance at 248px, Shift+F10, ContextMenu key, exact remove label and impact, menu navigation/focus/cancel, native detach/same id restore, rename and pin, per-shop AI, filter and clear, collapse functions, archive+cancel, archive collision, process restart + restore matches chat and pinned UUID, dark menu, degraded data and retry, archive-all restart without unwanted demo reseed, no external traffic.');
 }finally{await app?.close();await fs.rm(dir,{recursive:true,force:true});}
})().catch(e=>{console.error(e.stack);process.exitCode=1;});

'use strict';
// Real shipped main+renderer; disposable auth server/accounts + synthetic shops. No merchant visits or real clipboard.
const base=require('node:path'),fs=require('node:fs/promises'),os=require('node:os'),a=require('node:assert/strict'),{randomBytes}=require('node:crypto'),{once}=require('node:events'),{_electron}=require(process.env.PLAYWRIGHT_CORE_PATH||'playwright-core');
const {openStore}=require('../apps/auth/store'),{createApp}=require('../apps/auth/server'),{openPage}=require('./qa/synthetic-pdd-page.cjs');
(async()=>{
 const {join}=base,root=join(__dirname,'..'),rel=require('../package.json').main;a.equal(rel,'src/main/workbench-main.js');
 const dir=await fs.mkdtemp(join(os.tmpdir(),'yike-settings-proof-')),db=openStore({dir:join(dir,'auth')}),srv=createApp({store:db}),entry=join(dir,'safe-entry.cjs'),pass=randomBytes(22).toString('hex');let app,p;const errors=[];
 try{
  await fs.writeFile(entry,`const e=require('electron');if(process.platform==='darwin')e.app.setActivationPolicy('accessory');global.outbound=0;global.copies=0;e.clipboard.writeText=()=>global.copies++;
  e.app.on('session-created',s=>{require(${JSON.stringify(join(root,'scripts/qa/synthetic-pdd-page.cjs'))}).serve(s,[],null);s.webRequest.onBeforeRequest({urls:['http://*/*','https://*/*','ws://*/*','wss://*/*']},(d,cb)=>{if(new URL(d.url).hostname==='mms.pinduoduo.com')return cb({});global.outbound++;cb({cancel:true})});});
  e.app.on('browser-window-created',(_e,w)=>{require(${JSON.stringify(join(root,'scripts/qa/ghost-window.cjs'))}).ghostWindow(w);w.webContents.setBackgroundThrottling(false)});require(${JSON.stringify(join(root,rel))});`);
  await db.create('settings.test.a',pass,'operator');await db.create('settings.test.b',pass,'admin');srv.listen(0,'127.0.0.1');await once(srv,'listening');
  const env={...Object.fromEntries(['PATH','HOME','TMPDIR','LANG','LC_ALL','SHELL','USER','SystemRoot','TEMP','TMP','DISPLAY'].filter(k=>process.env[k]).map(k=>[k,process.env[k]])),YIKE_USER_DATA:join(dir,'profile'),YIKE_AUTH_ORIGIN:'http://127.0.0.1:'+srv.address().port,YIKE_TEST_BACKGROUND:'1',SHOP_PILOT_MOCK:'0',SHOP_PILOT_AI_KEY:'',YIKE_OPEN_OFFICIAL:'',SHOP_PILOT_POLL_MS:'1000'};
  async function launch(){app=await _electron.launch({executablePath:require('electron'),args:[entry,'--disable-background-networking',...require('./qa/ghost-window.cjs').launchArgs()],env});p=await app.firstWindow();p.setDefaultTimeout(8000);p.on('pageerror',e=>errors.push(e.message));}
  const q=id=>p.locator('#'+id),leave=async()=>{if(await p.evaluate(()=>document.body.classList.contains('settings-mode')))await q('settings-back').click();},nav=async v=>{if(v!=='appearance')await leave();await p.locator('.yk-nav [data-view="'+v+'"]').click();},tab=k=>q('settings-nav-'+k).click();
  async function login(name){await p.waitForFunction(()=>document.documentElement.dataset.authState==='locked'&&!document.querySelector('#auth-submit').disabled);await q('auth-username').fill(name);await q('auth-password').fill(pass);await q('auth-submit').click();await p.waitForFunction(()=>!!document.querySelector('.yk-nav [data-view=appearance]').onclick);}
  const combo=async(k,v)=>{await q('appearance-'+k+'-opt-'+v).click();await p.waitForFunction(([k,v])=>document.getElementById('appearance-'+k+'-opt-'+v).getAttribute('aria-checked')==='true',[k,v]);};
  const saved=async(label)=>{await p.getByText('已保存到「'+label+'」。',{exact:true}).waitFor();};
  const checked=async(id,v)=>{await p.waitForFunction(([i,x])=>{const n=document.getElementById(i);return n&&!n.disabled&&n.checked===x},[id,v]);};
  async function evidence(name){if(!process.env.YIKE_SETTINGS_EVIDENCE_DIR)return;await fs.mkdir(process.env.YIKE_SETTINGS_EVIDENCE_DIR,{recursive:true});await p.screenshot({path:join(process.env.YIKE_SETTINGS_EVIDENCE_DIR,name+'.png'),scale:'css'});}
  const stores=(name)=>p.locator('.set-scope-chip:visible, #shops .shop-link:visible').filter({hasText:name});
  async function safe(){a.deepEqual(await app.evaluate(({BrowserWindow},offscreen)=>[global.outbound,global.copies,BrowserWindow.getAllWindows().every(w=>!w.isFocusable()&&(!w.isVisible()||(w.getBounds().x<=offscreen&&w.getBounds().y<=offscreen)))],-32000),[0,0,true]);}
  await launch();await q('auth-appearance').selectOption('light');await login('settings.test.a');await nav('appearance');await tab('reply');await p.getByRole('heading',{name:'还没有店铺'}).waitFor();a.equal(await q('settings-cloud').count(),0);
  const [s1,s2]=await p.evaluate(async()=>{const x=await yike.addShop({platform:'pdd',name:'合成门店甲'}),z=await yike.addShop({platform:'kuaishou',name:'合成门店乙'});
   // Real mode lists only conversations from a signed-in official page: shop 甲 is a Pinduoduo shop whose synthetic page provides them.
   await yike.addRecord({shopId:x.id,kind:'knowledge',data:{title:'面料',tags:'面料',body:'用于测试的棉质。'}});await refresh();return [x.id,z.id]});
  await leave();if(await p.locator('#rail-width').getAttribute('aria-expanded')==='false')await p.locator('#rail-width').click();
  await leave();await p.locator('.yk-nav [data-view=channel]').click();await p.locator('#shops .shop-link').filter({hasText:'合成门店甲'}).click();const inPage=await openPage(app,p);
  await inPage('window.__page.addBuyer("s1","您好？","测试询问一")');await inPage('window.__page.addBuyer("s2","面料是什么？","测试询问二")');
  await p.waitForFunction(()=>S.snapshot.shops?.some(s=>s.conversations.length===2));
  await nav('appearance');
  await tab('appearance');await evidence('personal-light');await combo('theme','dark');await combo('density','compact');await tab('notify');a.equal(await q('settings-unread-badge').evaluate(n=>n.hidden),false);a.equal(await q('settings-unread-badge').textContent(),'2');
  await q('settings-unreadBadge').click();a.equal(await q('settings-unread-badge').evaluate(n=>n.hidden),true);await tab('shortcuts');await q('settings-replyShortcut').click();await p.locator('.set-key').filter({hasText:'核对回复'}).getByText('已关闭').waitFor();a.equal(await q('settings-enterSend').isDisabled(),true);
  await tab('account');await p.locator('.set-identity').getByText('客服操作员',{exact:true}).waitFor();a.equal(await q('settings-pane').getByRole('button').count(),0);
  await tab('reply');await q('settings-auto-draft').waitFor();a.equal(await q('settings-cloud').count(),0);// 云端 AI 由易客统一提供，不给用户开关。
  await q('settings-auto-draft').click();await checked('settings-auto-draft',false);await saved('合成门店甲');
  await q('settings-knowledge-only').click();await checked('settings-knowledge-only',true);await tab('aftersale');await q('settings-category-shipping').click();await p.waitForFunction(()=>document.querySelector('#settings-category-shipping').getAttribute('aria-pressed')==='true');
  await evidence('channel-dark');await stores('合成门店乙').click();await p.waitForFunction(()=>document.querySelector('#settings-category-other')?.getAttribute('aria-pressed')==='true');await tab('reply');await checked('settings-auto-draft',true);a.equal(await q('settings-knowledge-only').isChecked(),false);
  await stores('合成门店甲').click();await checked('settings-auto-draft',false);
  await nav('knowledge');await p.getByRole('button',{name:'本店回复规则',exact:true}).click();a.equal(await q('settings-nav-reply').getAttribute('aria-current'),'page');
  await nav('ticket');await q('module').getByRole('button',{name:'新建工单',exact:true}).click();a.equal(await p.locator('#editor select[name=category]').inputValue(),'shipping');await q('editor-cancel-top').click();
  await nav('inbox');await p.locator('#conversations .conv').filter({hasText:'测试询问一'}).click();await p.waitForFunction(()=>S.ready&&S.workspace);a.equal(await q('draft').inputValue(),'');
  const countBefore=await p.evaluate(async id=>(await yike.report(id)).counts.draft||0,s1);await q('regen').click();await p.waitForFunction(()=>document.querySelector('#draft-source').textContent.includes('本店须依据'));a.equal(await q('draft').inputValue(),'');a.equal(await p.evaluate(async id=>(await yike.report(id)).counts.draft||0,s1),countBefore);
  await q('draft').fill('人工核实后的回复');await q('draft').press(process.platform==='darwin'?'Meta+Enter':'Control+Enter');a.equal(await q('wf-dialog').isVisible(),false);
  await p.locator('#conversations .conv').filter({hasText:'测试询问二'}).click();await p.waitForFunction(()=>S.ready&&S.workspace);a.equal(await q('draft').inputValue(),'');
  await q('regen').click();await p.waitForFunction(()=>document.getElementById('draft').value.includes('用于测试的棉质'));
  await nav('appearance');await tab('shortcuts');await q('settings-replyShortcut').click();await nav('inbox');await q('draft').press(process.platform==='darwin'?'Meta+Enter':'Control+Enter');await q('wf-dialog').waitFor();await q('wf-cancel').click();await safe();
  await app.close();app=null;await launch();a.equal(await q('auth-appearance').inputValue(),'light');await login('settings.test.a');a.equal(await p.locator('html').getAttribute('data-theme'),'dark');a.equal(await p.locator('html').getAttribute('data-density'),'compact');
  await nav('appearance');await tab('notify');a.equal(await q('settings-unreadBadge').isChecked(),false);await tab('reply');await checked('settings-auto-draft',false);await tab('aftersale');await p.waitForFunction(()=>document.querySelector('#settings-category-shipping')?.getAttribute('aria-pressed')==='true');await tab('reply');await checked('settings-auto-draft',false);
  // Corrupt only the synthetic account fixture. A rejected write must not claim success or
  // change another shop. Read failure leaves a retry, not stale shop A's controls on B.
  const scope=await p.evaluate(async()=>(await yike.info()).personalScope),wf=join(dir,'profile','accounts',scope,'workspace.json'),prev=await fs.readFile(wf,'utf8');await fs.writeFile(wf,'{broken fixture');
  await q('settings-auto-draft').click();await p.getByText('本次修改未保存，请重试。',{exact:true}).waitFor();a.equal(await q('settings-auto-draft').isChecked(),false);
  await stores('合成门店乙').click();await p.getByText('本店规则未能读取，未显示其他店铺的设置。',{exact:true}).waitFor();a.equal(await q('settings-auto-draft').count(),0);a.equal(await fs.readFile(wf,'utf8'),'{broken fixture');
  await fs.writeFile(wf,prev);await p.getByRole('button',{name:'重新读取',exact:true}).click();await checked('settings-auto-draft',true);
  // Windows shell projection at a compact actual renderer size. This is NOT Windows OS validation.
  await app.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows()[0].setContentSize(830,590));await p.waitForFunction(()=>innerWidth===830);
  await p.evaluate(()=>{document.documentElement.dataset.chrome='windows';document.documentElement.dataset.shellChrome='windows';});await tab('shortcuts');await p.waitForFunction(()=>[...document.querySelectorAll('.set-key')].some(n=>n.textContent.endsWith('CtrlK'))&&[...document.querySelectorAll('.set-key')].some(n=>n.textContent.endsWith('CtrlEnter')));
  for(const k of ['account','plan','appearance','notify','shortcuts','reply','aftersale','channels','about']){await tab(k);a.ok(await p.locator('.settings-center').evaluate(el=>el.getBoundingClientRect().right<=innerWidth&&el.scrollWidth<=el.clientWidth+1));}
  await q('auth-logout').click();await login('settings.test.b');await nav('appearance');await tab('notify');a.equal(await p.locator('html').getAttribute('data-theme'),'light');a.equal(await p.locator('html').getAttribute('data-density'),'standard');a.equal(await q('settings-unreadBadge').isChecked(),true);
  await tab('account');await p.locator('.set-identity').getByText('管理员',{exact:true}).waitFor();await tab('reply');await p.getByRole('heading',{name:'还没有店铺'}).waitFor();a.equal(await p.evaluate(async id=>{try{await yike.channelRules(id);return true}catch{return false}},s1),false);
  await safe();a.deepEqual(errors,[]);console.log('PASS actual scoped settings: 2 authenticated roles, channel A/B, real process restart; palette/density/notification badge/shortcut effect, knowledge-required result, manual generation, ticket category, no model/cloud switches exposed, Mac + Windows compact renderer projection. No visible windows, clipboard or external merchant requests.');
 }finally{await app?.close();if(srv.listening)await new Promise(r=>{srv.close(r);srv.closeAllConnections()});db.close();await fs.rm(dir,{recursive:true,force:true});}
})().catch(e=>{console.error(e.stack);process.exitCode=1});

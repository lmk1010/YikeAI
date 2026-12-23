'use strict';
// Uses only the production sign-in fields, renderer modules, account/session store and loopback auth service.
// Runs behind an invisible, nonfocusable temporary Electron window. No workbench/merchant modules,
// actual keychain, developer accounts, or app-data folders are used.
const assert=require('node:assert/strict'),crypto=require('node:crypto'),fs=require('node:fs/promises'),os=require('node:os'),path=require('node:path'),{once}=require('node:events');
const {_electron}=require(process.env.PLAYWRIGHT_CORE_PATH||'./qa/node_modules/playwright-core');
const {openStore}=require('../apps/auth/store'),{createApp}=require('../apps/auth/server');
(async()=>{
 const root=path.resolve(__dirname,'..'),renderer=path.join(root,'src','renderer'),dir=await fs.mkdtemp(path.join(os.tmpdir(),'yike-login-picker-')),store=openStore({dir:path.join(dir,'auth')});
 const source=await fs.readFile(path.join(renderer,'index.html'),'utf8'),login=source.match(/<main id="auth-screen"[\s\S]*?<\/main>/)?.[0];
 assert.ok(login&&login.includes('auth-history-toggle'),'actual production login surface required');
 const profile=path.join(dir,'profile'),fixture=path.join(dir,'fixture.cjs'),safeKey=crypto.randomBytes(32).toString('hex');
 const service=createApp({store}),password=crypto.randomBytes(20).toString('hex'),wrong=crypto.randomBytes(20).toString('hex');
 const a='qa.alice',b='qa.bob';let app,page;
 try{
  await store.create(a,password,'operator');await store.create(b,password,'operator');
  service.listen(0,'127.0.0.1');await once(service,'listening');const origin='http://127.0.0.1:'+service.address().port;
  const scripts=['login-accounts.js','auth-visibility.js','auth-shell.js'],css=['theme.css','v6.css','login-accounts.css'];
  for(const file of [...scripts,...css])await fs.copyFile(path.join(renderer,file),path.join(dir,file));
  await fs.mkdir(path.join(dir,'assets'));for(const file of ['yike-mark.svg','auth-confluence.webp'])await fs.copyFile(path.join(renderer,'assets',file),path.join(dir,'assets',file));
  await fs.writeFile(path.join(dir,'login.html'),'<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src \'self\'; style-src \'self\' \'unsafe-inline\'; script-src \'self\'">'+'<style>*{box-sizing:border-box}body{margin:0} [hidden]{display:none!important} button,input{font:inherit}</style>'+css.map(f=>'<link rel="stylesheet" href="'+f+'">').join('')+'</head><body>'+login+'<div id="auth-user"></div><div id="auth-role"></div><button id="auth-logout">退出登录</button>'+scripts.map(f=>'<script src="'+f+'"></script>').join('')+'</body></html>');
  // Use only the real Yike preload bridge, including its actual IPC method names.
  await fs.copyFile(path.join(root,'src/preload/preload.js'),path.join(dir,'preload.js'));
  await fs.writeFile(fixture,`
const {app,BrowserWindow,ipcMain,session}=require('electron'),path=require('node:path'),crypto=require('node:crypto');
app.setPath('userData',process.env.FIXTURE_PROFILE);app.setPath('sessionData',path.join(process.env.FIXTURE_PROFILE,'chromium'));if(process.platform==='darwin')app.setActivationPolicy('accessory');
const dir=app.getPath('userData'),key=Buffer.from(process.env.FIXTURE_KEY,'hex');
const safeStorage={isEncryptionAvailable:()=>process.env.FIXTURE_VAULT!=='off',getSelectedStorageBackend:()=>'gnome_libsecret',encryptString(t){const iv=crypto.randomBytes(12),c=crypto.createCipheriv('aes-256-gcm',key,iv),body=Buffer.concat([c.update(t),c.final()]);return Buffer.concat([iv,c.getAuthTag(),body]);},decryptString(b){const d=crypto.createDecipheriv('aes-256-gcm',key,b.subarray(0,12));d.setAuthTag(b.subarray(12,28));return Buffer.concat([d.update(b.subarray(28)),d.final()]).toString();}};
const auth=require(${JSON.stringify(path.join(root,'src/main/account-session.js'))}).createAuth({rawOrigin:process.env.FIXTURE_ORIGIN,mock:process.env.FIXTURE_DEMO==='1',vault:require(${JSON.stringify(path.join(root,'src/main/secure-session-store.js'))}).createSessionVault({dir,safeStorage}),loginAccounts:require(${JSON.stringify(path.join(root,'src/main/login-account-store.js'))}).createLoginAccountStore({dir,safeStorage}),onUnlock(){},onLock(){}});
app.whenReady().then(async()=>{session.defaultSession.webRequest.onBeforeRequest({urls:['http://*/*','https://*/*','ws://*/*','wss://*/*']},(_,cb)=>cb({cancel:true}));
const w=new BrowserWindow({show:false,focusable:false,useContentSize:true,width:440,height:510,webPreferences:{preload:path.join(__dirname,'preload.js'),sandbox:true,contextIsolation:true,backgroundThrottling:false}});w.setOpacity(0);
const bind=(channel,fn)=>ipcMain.handle(channel,async(event,p)=>{if(event.sender!==w.webContents||event.senderFrame!==w.webContents.mainFrame)throw Error('local sign-in frame only');const out=await fn(p);if(channel==='auth:logout')setTimeout(()=>{if(!w.isDestroyed())w.webContents.reload();},5);return out;});
require(${JSON.stringify(path.join(root,'src/main/login-ipc.js'))}).bindLoginHandlers(bind,auth,{localDevelopment:true});
await w.loadFile(path.join(__dirname,'login.html'));});`);
  async function start(o=origin,opts={}){
   await fs.mkdir(opts.profile||profile,{recursive:true});
   app=await _electron.launch({executablePath:require('electron'),args:[fixture,'--disable-background-networking'],env:{...process.env,FIXTURE_PROFILE:opts.profile||profile,FIXTURE_KEY:safeKey,FIXTURE_ORIGIN:o,FIXTURE_VAULT:opts.vault||'on',FIXTURE_DEMO:opts.demo?'1':'0'}});
   page=await app.firstWindow();page.setDefaultTimeout(6000);page.on('pageerror',e=>console.error('Renderer exception: '+e.name));
   assert.deepEqual(await app.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows().map(w=>[w.isVisible(),w.isFocusable()])),[[false,false]]);
   await locked();
  }
  const el=id=>page.locator('#auth-'+id);
  const locked=()=>page.waitForFunction(()=>document.documentElement.dataset.authState==='locked'&&!document.getElementById('auth-submit').disabled);
  const logged=()=>page.waitForFunction(()=>document.documentElement.dataset.authState==='authenticated');
  async function close(){await app.close();app=null;}
  async function logout(){await el('logout').click();await locked();}
  const states=()=>page.evaluate(async()=>(await yike.authState()).loginAccounts);
  const option=n=>page.getByRole('option',{name:n,exact:false});
  await start();await el('history-toggle').click();assert.match(await el('history-empty').innerText(),/未保存/);await el('username').press('Escape');
  const oldKey='yike.login-name.v1:'+crypto.createHash('sha256').update(origin).digest('hex');
  await page.evaluate(([k,n])=>localStorage.setItem(k,n),[oldKey,'legacy.operator']);await page.reload();await locked();
  assert.equal(await el('username').inputValue(),'legacy.operator');assert.equal(await el('remember').isChecked(),true);assert.equal(await el('save').isChecked(),false);
  assert.equal(await page.evaluate(k=>localStorage.getItem(k),oldKey),null);
  await el('username').fill(a);await el('password').fill(wrong);await el('save').check();assert.equal(await el('remember').isChecked(),true);await el('submit').click();await page.waitForFunction(()=>document.getElementById('auth-error').textContent.includes('不正确'));
  assert.deepEqual((await states()).map(x=>x.username),['legacy.operator']);
  await el('password').fill(password);await el('submit').click();await logged();await logout();
  assert.equal(await el('username').inputValue(),a);assert.equal(await el('save').isChecked(),true);assert.equal(await el('password').inputValue(),'');assert.equal(await el('reveal').isVisible(),false);
  await el('username').fill(b);await el('password').fill(password);await el('remember').check();await el('save').uncheck();await el('submit').click();await logged();await close();
  await start();assert.equal(await el('username').inputValue(),b);
  assert.deepEqual(await states(),[{username:b,hasSavedPassword:false},{username:a,hasSavedPassword:true},{username:'legacy.operator',hasSavedPassword:false}]);
  await el('username').focus();await el('username').press('ArrowDown');await el('username').press('ArrowDown');await el('username').press('Enter');
  assert.equal(await el('username').inputValue(),a);assert.equal(await el('password').inputValue(),'');assert.equal(await el('password').getAttribute('placeholder'),'已保存密码，点登录即可');
  assert.equal(await el('screen').isVisible(),true,'choosing an account never signs in on its own');
  await el('submit').click();await logged();assert.equal(await el('user').innerText(),a);await logout();
  await el('history-toggle').click();await option(b).click();await el('password').fill(wrong);await el('history-toggle').click();await option(a).click();
  assert.equal(await el('password').inputValue(),'','different accounts never share typed text');
  // Canceling password memory deletes only the credential now, without a sign-in or deleting the username.
  await el('save').uncheck();await page.waitForFunction(async()=>!(await yike.authState()).loginAccounts.find(x=>x.username==='qa.alice')?.hasSavedPassword);await close();
  await start();assert.equal(await el('username').inputValue(),a);assert.equal(await el('save').isChecked(),false);assert.equal(await el('password').inputValue(),'');
  await el('password').fill(password);await el('save').check();await el('submit').click();await logged();await logout();
  // Rejected saved credentials do not auto-loop; the username stays, the secret is forgotten and a password field gets focus.
  store.manage(a,'disable');await el('submit').click();await page.waitForFunction(()=>document.getElementById('auth-error').textContent.includes('已保存的密码已失效'));
  assert.equal(await el('username').inputValue(),a);assert.equal(await el('save').isChecked(),false);assert.equal(await el('password').inputValue(),'');
  store.manage(a,'enable');await el('password').fill(password);await el('save').check();await el('submit').click();await logged();await logout();
  await el('history-toggle').click();const dims=await page.evaluate(()=>{const b=document.getElementById('auth-account-pop').getBoundingClientRect();return {w:innerWidth,h:innerHeight,inView:b.left>=0&&b.right<=innerWidth&&b.top>=0&&b.bottom<=innerHeight};});assert.deepEqual(dims,{w:440,h:510,inView:true});
  await el('username').press('Escape');
  await el('history-toggle').click();await el('history-manage').click();await page.getByRole('button',{name:'移除 '+a,exact:true}).click();await el('history-cancel').click();assert((await states()).find(x=>x.username===a).hasSavedPassword);
  await page.getByRole('button',{name:'移除 '+a,exact:true}).click();await el('history-forget').click();await page.waitForFunction(async()=>!(await yike.authState()).loginAccounts.some(x=>x.username==='qa.alice'));
  assert.equal(await el('username').inputValue(),'');await close();
  await start();assert.deepEqual((await states()).map(x=>x.username),[b,'legacy.operator']);
  await el('history-toggle').click();await el('username').press('Escape');assert.equal(await el('account-pop').isVisible(),false);
  await el('history-toggle').click();await el('username').press('ArrowDown');await el('username').press('End');await el('username').press('Enter');assert.equal(await el('username').inputValue(),'legacy.operator');
  await el('remember').uncheck();await page.waitForFunction(async()=>!(await yike.authState()).loginAccounts.some(x=>x.username==='legacy.operator'));await close();
  await start('http://localhost:'+service.address().port);assert.deepEqual(await states(),[]);await close();
  await start('invalid auth origin');assert.deepEqual(await states(),[]);assert.equal(await el('history-toggle').isVisible(),false);assert.equal(await el('remember-row').isVisible(),false);await close();
  await start(origin,{vault:'off'});assert.equal(await el('username').inputValue(),b);assert.equal(await el('save').isDisabled(),true);assert.equal(await el('keep').isDisabled(),true);await close();
  await start(origin,{profile:path.join(dir,'another-profile')});assert.deepEqual(await states(),[]);await close();
  await start(origin,{demo:true});assert.equal(await el('form').isVisible(),false);assert.equal(await el('history-toggle').isVisible(),false);await close();
  console.log('PASS hidden Electron sign-in + real isolated SQLite: opt-in, legacy migration, MRU dropdown, rejected sign-in, explicit saved-password sign-in, no DOM password, 440×510, keyboard/mouse, account removal/cancel, forget only password, stale password recovery, restart, origin/profile separation and secure storage unavailable. OS encryption replaced in this test; no merchant pages.');
 }finally{if(app)await app.close();if(service.listening)await new Promise(r=>{service.close(r);service.closeAllConnections();});store.close();await fs.rm(dir,{recursive:true,force:true});}
})().catch(e=>{console.error(e.stack);process.exitCode=1;});

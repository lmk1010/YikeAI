'use strict';
// Injection line end-to-end against a SYNTHETIC merchant chat page served for https://mms.pinduoduo.com.
// No real platform traffic: every https request is answered locally. Verifies: login redirect → adapter
// injection → page conversations in inbox → read → reviewed send with page echo → automatic reception
// (welcome, knowledge reply, after-sale handoff) → vendor allow-list and exfiltration block.
const base=require('node:path'),fs=require('node:fs/promises'),os=require('node:os'),a=require('node:assert/strict'),{randomBytes}=require('node:crypto'),{once}=require('node:events'),{_electron}=require(process.env.PLAYWRIGHT_CORE_PATH||'playwright-core');
const {openStore}=require('../apps/auth/store'),{createApp}=require('../apps/auth/server');
const PAGE=`<!doctype html><meta charset=utf-8><title>拼多多 商家后台（合成）</title><body>
<div id=list></div><div id=msgs class="message-list"></div><textarea></textarea><button class="send-btn">发送</button>
<script>
const convs=[{uid:'u1',name:'王女士',msgs:[{r:'buyer',t:'这件外套有 XL 码吗？'}],unread:1},{uid:'u2',name:'李先生',msgs:[{r:'buyer',t:'在吗'}],unread:0}];let cur=null;
window.__page={convs,blocked:[],addBuyer(uid,t,name){let c=convs.find(x=>x.uid===uid);if(!c){c={uid,name:name||uid,msgs:[],unread:0};convs.push(c);}c.msgs.push({r:'buyer',t});if(cur!==uid)c.unread++;draw();},
 sellerTexts(uid){return convs.find(x=>x.uid===uid).msgs.filter(m=>m.r==='seller').map(m=>m.t);},
 async probe(){for(const u of ['/PDDloginData?user=a&pass=b','https://c2mbc.api.xixikf.cn/x']){try{await fetch(u);}catch{window.__page.blocked.push(u);}}return window.__page.blocked;}};
function draw(){const L=document.getElementById('list');L.innerHTML='';for(const c of convs){const d=document.createElement('div');d.className='chat-item-box transition'+(c.uid===cur?' active':'');d.dataset.uid=c.uid;
 d.innerHTML='<span class="nickname"></span><span class="last-msg"></span>'+(c.unread?'<i class="unread">'+c.unread+'</i>':'');d.querySelector('.nickname').textContent=c.name;d.querySelector('.last-msg').textContent=(c.msgs.at(-1)||{}).t||'';
 d.onclick=()=>{cur=c.uid;c.unread=0;draw();};L.append(d);}
 const M=document.getElementById('msgs');M.innerHTML='';const c=convs.find(x=>x.uid===cur);for(const m of c?c.msgs:[]){const n=document.createElement('div');n.className='message-item '+m.r;n.textContent=m.t;M.append(n);}}
document.querySelector('.send-btn').onclick=()=>{const ta=document.querySelector('textarea'),c=convs.find(x=>x.uid===cur);if(!c||!ta.value.trim())return;setTimeout(()=>{c.msgs.push({r:'seller',t:ta.value});ta.value='';draw();},150);};
draw();</script>`;
(async()=>{
 const {join}=base,root=join(__dirname,'..');
 const dir=await fs.mkdtemp(join(os.tmpdir(),'yike-live-')),db=openStore({dir:join(dir,'auth')}),srv=createApp({store:db}),entry=join(dir,'entry.cjs'),pass=randomBytes(16).toString('hex');let app;
 try{
  await fs.writeFile(join(dir,'page.html'),PAGE);
  await fs.writeFile(entry,`const e=require('electron'),fs=require('fs');if(process.platform==='darwin')e.app.setActivationPolicy('accessory');global.hits=[];
  const page=fs.readFileSync(${JSON.stringify(join(dir,'page.html'))},'utf8');
  e.app.on('session-created',s=>{s.protocol.handle('https',req=>{const u=new URL(req.url);global.hits.push(u.hostname+u.pathname);
   if(u.hostname==='mms.pinduoduo.com'&&u.pathname.startsWith('/login'))return new Response('<script>location.replace("/chat-merchant/index.html")</script>',{headers:{'content-type':'text/html'}});
   if(u.hostname==='mms.pinduoduo.com')return new Response(page,{headers:{'content-type':'text/html; charset=utf-8'}});
   return new Response('',{status:404});});});
  e.app.on('browser-window-created',(_e,w)=>{require(${JSON.stringify(join(root,'scripts/qa/ghost-window.cjs'))}).ghostWindow(w);w.webContents.setBackgroundThrottling(false)});require(${JSON.stringify(join(root,'src/main/workbench-main.js'))});`);
  await db.create('live.qa',pass,'operator');srv.listen(0,'127.0.0.1');await once(srv,'listening');
  const env={...Object.fromEntries(['PATH','HOME','TMPDIR','LANG','SHELL','USER'].filter(k=>process.env[k]).map(k=>[k,process.env[k]])),YIKE_USER_DATA:join(dir,'profile'),YIKE_AUTH_ORIGIN:'http://127.0.0.1:'+srv.address().port,YIKE_TEST_BACKGROUND:'1',SHOP_PILOT_MOCK:'0',SHOP_PILOT_AI_KEY:'',SHOP_PILOT_POLL_MS:'1000'};
  app=await _electron.launch({executablePath:require('electron'),args:[entry,'--disable-background-networking',...require('./qa/ghost-window.cjs').launchArgs()],env});
  const p=await app.firstWindow();p.setDefaultTimeout(10000);const errors=[];p.on('pageerror',e=>errors.push(e.message));
  await p.waitForFunction(()=>document.documentElement.dataset.authState==='locked'&&!document.querySelector('#auth-submit').disabled);
  await p.fill('#auth-username','live.qa');await p.fill('#auth-password',pass);await p.click('#auth-submit');await p.waitForFunction(()=>!!document.querySelector('.yk-nav [data-view=appearance]').onclick);
  const shop=await p.evaluate(async()=>{const s=await yike.addShop({platform:'pdd',name:'合成拼多多店'});await yike.addRecord({shopId:s.id,kind:'knowledge',data:{title:'尺码',tags:'尺码,XL',body:'外套 S–XXL 均有现货。'}});await refresh();return s.id;});
  // Open the official page; login path redirects into the (synthetic) chat workbench where the adapter is injected.
  await p.locator('[data-view="channel"]:visible').first().click();await p.locator('#cb-launch').click();
  const inPage=expr=>app.evaluate(async({webContents},x)=>{const wc=webContents.getAllWebContents().find(w=>w.getURL().startsWith('https://mms.pinduoduo.com/chat-merchant'));return wc?wc.executeJavaScript(x,true):'no-page';},expr);
  for(let i=0;i<60&&await inPage('!!window.__sp')!==true;i++)await p.waitForTimeout(200);
  a.equal(await inPage('!!window.__sp'),true,'adapter injected after login redirect');
  a.deepEqual(await inPage('[typeof window.pddAftersale,typeof window.__pddPopupGuard,typeof window.__zhikeLoginCapturePdd,typeof window.__zhikeLoginCaptureDy,typeof window.__zhikeLittlePayState]'),['object','object','undefined','undefined','undefined'],'only allow-listed vendor scripts');
  const blocked=await inPage('window.__page.probe()');a.equal(blocked.length,2,'credential/third-party requests blocked: '+JSON.stringify(blocked));
  a.ok(!(await app.evaluate(()=>global.hits)).some(h=>/PDDloginData|xixikf/.test(h)),'blocked requests never reach the network layer');
  // Page conversations show up in the inbox.
  await p.locator('[data-view="inbox"]:visible').first().click();
  await p.locator('#conversations .conv').filter({hasText:'王女士'}).filter({has:p.locator('.conv-live')}).waitFor();
  await p.locator('#conversations .conv').filter({hasText:'王女士'}).click();
  await p.locator('#messages .bubble-text').getByText('这件外套有 XL 码吗？').waitFor();
  await p.waitForFunction(()=>document.querySelector('#draft').value.includes('S–XXL'));
  a.equal(await p.locator('#send').textContent(),'发送');
  await p.locator('#send').click();await p.locator('#wf-effect').getByText(/官方页面/).waitFor();await p.getByRole('dialog').getByRole('button',{name:'发送到官方页面'}).click();
  await p.waitForFunction(()=>document.getElementById('toast').textContent.includes('已发送'));
  a.deepEqual(await inPage('window.__page.sellerTexts("u1")'),['您好，关于尺码：外套 S–XXL 均有现货。']);
  // Automatic reception: welcome for a new conversation, knowledge answer, after-sale handoff without sending.
  await p.evaluate(async id=>{await yike.settings({shopId:id,welcome:'您好，欢迎光临合成店！'});await yike.settings({shopId:id,welcomeEnabled:true});await yike.settings({shopId:id,autoReply:true,avoidHuman:false});},shop);
  await inPage('window.__page.addBuyer("u3","你好，请问 XL 码有吗","赵小姐")');
  for(let i=0;i<40&&(await inPage('window.__page.sellerTexts("u3")')).length<1;i++)await p.waitForTimeout(250);
  a.deepEqual(await inPage('window.__page.sellerTexts("u3")'),['您好，欢迎光临合成店！'],'welcome first');
  await inPage('window.__page.addBuyer("u3","XL 尺码现在有货吗")');
  for(let i=0;i<40&&(await inPage('window.__page.sellerTexts("u3")')).length<2;i++)await p.waitForTimeout(250);
  a.equal((await inPage('window.__page.sellerTexts("u3")'))[1],'您好，关于尺码：外套 S–XXL 均有现货。','knowledge reply');
  await inPage('window.__page.addBuyer("u2","我要退货退款")');
  let holds={};for(let i=0;i<40&&!Object.keys(holds).length;i++){await p.waitForTimeout(250);holds=(await p.evaluate(id=>yike.workspace(id),shop)).handoffs||{};}
  a.ok(Object.hasOwn(holds,'live:u2'),'after-sale goes to handoff');a.deepEqual(await inPage('window.__page.sellerTexts("u2")'),[],'no reply sent for after-sale');
  const counts=(await p.evaluate(id=>yike.report(id),shop)).counts;a.ok(counts.auto>=2&&counts.sent>=3,'events '+JSON.stringify(counts));
  // Avoid-human: a trusted input event in the page pauses automatic sending.
  await p.evaluate(id=>yike.settings({shopId:id,avoidHuman:true}),shop);
  // Input is only delivered to a page view that is attached to the window, so show the channel view first.
  await p.locator('[data-view="channel"]:visible').first().click();await p.waitForFunction(()=>document.querySelector('#channel-host').dataset.channelState==='ready');
  await app.evaluate(({webContents})=>{const wc=webContents.getAllWebContents().find(w=>w.getURL().startsWith('https://mms.pinduoduo.com/chat-merchant'));wc.sendInputEvent({type:'mouseMove',x:30,y:30});});
  await inPage('window.__page.addBuyer("u3","XL 有吗 再问一次")');await p.waitForTimeout(1500);
  a.equal((await inPage('window.__page.sellerTexts("u3")')).length,2,'held while a person is operating');
  a.deepEqual(errors,[]);
  console.log('PASS injection line (synthetic page): login redirect → allow-listed vendor + adapter, credential/third-party requests blocked, page conversations in inbox, reviewed send confirmed by page echo, auto reception welcome → knowledge → after-sale handoff, avoid-human hold. No real platform traffic.');
 }finally{await app?.close();if(srv.listening)await new Promise(r=>{srv.close(r);srv.closeAllConnections()});db.close();await fs.rm(dir,{recursive:true,force:true});}
})().catch(e=>{console.error(e.stack);process.exitCode=1});

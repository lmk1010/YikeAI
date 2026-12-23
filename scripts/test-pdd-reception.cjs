'use strict';
// Real package main + IPC/preload + adapter. Electron, page, cloud and workspace are in-memory doubles.
// No user profile, browser session, disk writes, sockets, external models or platform operations.
const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),{JSDOM}=require('jsdom');
const entry=require.resolve('../'+require('../package.json').main);
const source=f=>fs.readFileSync(path.join(__dirname,'..',f),'utf8');
const adapter=source('src/injected/pdd.js'), rules=require('../src/main/channel-preferences');
const handoff={message:{role:'assistant',tool_calls:[{id:'h',type:'function',function:{name:'handoff_to_human',arguments:'{"reason":"needs review"}'}}]}};
const normal={message:{role:'assistant',content:'regular reply'}};
const knowledgeCall={message:{role:'assistant',tool_calls:[{id:'k',type:'function',function:{name:'search_knowledge',arguments:'{"query":"尺码"}'}}]}};
const billingDenial=(status,code)=>new Response(JSON.stringify({error:{code}}),{status});
const syntheticOrigin='https://brain.invalid';
// Real transactional journal with in-memory file operations, shareable across synthetic restarts.
function journal(files){
 const mod={exports:{}},disk={
  readFileSync(p){if(!files.has(p))throw Object.assign(Error('not found'),{code:'ENOENT'});return files.get(p);},
  mkdirSync(){},writeFileSync(p,data){files.set(p,data);},renameSync(from,to){files.set(to,files.get(from));files.delete(from);},
  rmSync(p){files.delete(p);}
 };
 vm.runInNewContext(source('src/main/workspace.js'),{module:mod,require:key=>{
  if(key==='node:fs')return disk;
  if(key==='node:crypto'||key==='node:path')return require(key);
  if(key==='./channel-preferences')return rules;
  throw Error('unexpected dependency '+key);
 }});
 return mod.exports.createWorkspace('synthetic');
}
function workbench(t,{question='test',model=()=>normal,settings={},knowledge=[],ids=['a'],files=new Map(),
 platform='pdd',legacyCloud,legacyKey=false,origin=syntheticOrigin,token='synthetic-session',partner,demo=false,offlineMock=false}={}){
 const receipts=journal(files);
 const events=[],requests=[],providerRequests=[],billingErrors=[],out=[],alerts=[],copied=[],partnerRequests=[],entitlements=[],holds={},rooms={},stores={},human={};
 for(const id of ids){
  holds[id]={};stores[id]={id,name:id,platform};
  const dom=new JSDOM('<div class="chat-item-box transition active" data-uid="11" data-need-reply="1"><span class="nickname">Test</span><i class="unread">1</i></div>'+
   '<main data-chat-id="11"><div class="message-item" data-role="buyer" data-server-id="b1"></div></main><textarea></textarea><button class="send-btn">go</button>',{runScripts:'outside-only'});
  const w=rooms[id]=dom.window;t.after(()=>w.close());
  const listen=w.document.addEventListener.bind(w.document);
  w.document.addEventListener=(type,fn,opts)=>{if(type==='mousedown')human[id]=()=>fn({isTrusted:true});return listen(type,fn,opts);};
  w.document.querySelector('.message-item').textContent=question+' '+id;
  if(platform!=='pdd'){
   // Non-PDD shares the account routing but uses its own channel adapter, not PDD tickets.
   w.__sp={collect:()=>({ok:true,conversations:[{id:'11',title:'Synthetic',unread:1}]}),presence:()=>({humanActive:false}),
    open:uid=>({ok:uid==='11'}),messages:()=>({ok:true,chatId:'11',messages:[{id:'b1',role:'buyer',text:question+' '+id}]}),
    send:({text})=>{out.push([id,text]);return {confirmed:true};}};
   continue;
  }
  w.__YIKE_PLATFORM='pdd';w.__YIKE_SELECTORS=require('../src/injected/presets.json').pdd;w.eval(adapter);
  w.document.querySelector('button').onclick=()=>{
   const box=w.document.querySelector('textarea'),n=w.document.createElement('div');n.className='message-item';
   n.dataset.role='seller';n.dataset.serverId='s'+out.length;n.textContent=box.value;
   out.push([id,box.value]);box.value='';w.document.querySelector('main').append(n);
  };
 }
 // Use the real cloud request serializer and billing errors, replacing only transport. No sockets or real environment variables.
 const aiModule={exports:{}};
 const fetch=async(url,init)=>{
  if(url!==syntheticOrigin+'/v1/ai/chat'){providerRequests.push(url);throw Error('not the synthetic unified cloud');}
  assert.equal(init.method,'POST');assert.equal(init.headers.authorization,'Bearer '+token);
  assert.equal(init.headers['x-yike-device'],'synthetic-device-key');
  const body=JSON.parse(init.body);requests.push(body);
  const reply=await model(body,rooms);return reply instanceof Response?reply:Response.json(reply);
 };
 vm.runInNewContext(source('src/main/ai.js'),{process:{env:legacyKey?{SHOP_PILOT_AI_KEY:'synthetic-legacy-key',SHOP_PILOT_AI_BASE:'https://legacy.invalid'}:{}},
  module:aiModule,URL,AbortSignal,AbortController,setTimeout,clearTimeout,fetch,
  require:k=>{
   if(k==='./workspace')return {rankedKnowledge:require('../src/main/workspace').rankedKnowledge};
   if(k==='./cloud-billing')return {getDevice:()=>'synthetic-device-key',reportError:e=>billingErrors.push(e.code)};
   throw Error('unexpected AI dependency '+k);
  }});
 const ai=aiModule.exports;
 const surface={shop:ids[0],mount:0};
 const c={namespace:'offline',token,demo,autoBusy:new Set(),autoDone:new Map(),locks:new Map(),liveRev:new Map(),liveCache:new Map(),waiting:new Map(),convSeen:new Set(),
  store:{get:id=>stores[id],list:()=>Object.values(stores)},
  channels:{isVisible:id=>surface.shop===id,live:id=>!!rooms[id],liveShops:()=>ids,status:()=>({status:'online'}),run:async(id,expr,{visibleOnly=false}={})=>{
   const mount=surface.mount;if(visibleOnly&&surface.shop!==id)return null;
   const out=await rooms[id].eval(expr);return visibleOnly&&(surface.shop!==id||surface.mount!==mount)?null:out;
  }},
  workspace:{
   ...receipts,
   view:id=>{
    const state=receipts.view(id);
    if(legacyCloud===null)delete state.cloud;else if(legacyCloud!==undefined)state.cloud=legacyCloud;
    return {...state,knowledge,handoffs:{...receipts.handoffs(id),...holds[id]},replyPreferences:{autoReply:true,welcomeEnabled:true,welcome:'welcome',...settings,...state.replyPreferences}};
   },
   liveReadState(){},handoffs:id=>({...receipts.handoffs(id),...holds[id]}),event:(id,kind)=>events.push([id,kind]),workflowLog(){},
   add(id,kind,row){const result=receipts.add(id,kind,row);assert.equal(kind,'review');assert.equal(row.action,'handoff');holds[id][row.chatId]=row.reason;return result;}
  }};
 const auth={current:c,assert:x=>{assert.equal(x,c);return c;},verify:async()=>c};
 const handlers={},noop=()=>{},app={getPath:()=>__dirname,setPath:noop,setAppUserModelId:noop,requestSingleInstanceLock:()=>false,hasSingleInstanceLock:()=>false,commandLine:{appendSwitch:noop},quit:noop,exit:noop};
 const sender={mainFrame:{url:'offline'},send:(name,x)=>{if(name==='app:notify')alerts.push(x);}};
 const billing={
  isLocalOrigin:()=>false,loadDeviceKey:()=>'synthetic-device-key',deviceName:()=>'fixture-device',
  createBillingClient:()=>({me:async()=>{entitlements.push('me');if(partner?.me instanceof Error)throw partner.me;return partner?.me;}})
 };
 const addedProvider={enabled:()=>partner?.enabled===true,reply:async input=>{partnerRequests.push(input);return {text:'fixture partner draft'};}};
 const modules={electron:{app,clipboard:{writeText:token=>copied.push(token)},ipcMain:{handle:(k,v)=>{handlers[k]=v;}}},'./workbench-bounds':{createGeometryMemory:noop},
  './secure-session-store':{createSessionVault:noop},'./login-account-store':{createLoginAccountStore:noop},
  './account-session':{createAuth:()=>auth,PROD_ORIGIN:origin},'./login-ipc':{bindLoginHandlers:noop},'./window-controls':{install:noop},
  './window-geometry':{},'./workbench-shops':{},'./workspace':{},'./workbench-browser':{},
  './platform/registry':{},'./devtools':{attachDevTools:noop},'./shell-url':require('../src/main/shell-url'),'./cloud-billing':billing,'./stealth':{browserUserAgent:()=>'test-ua'},'./xiaotu':addedProvider,'./notify':{createWebhookNotifier:()=>({send:async()=>({ok:true})}),createNotifySettings:()=>({get:()=>({webhookUrl:''})})},'./channel-preferences':rules,'./ai':ai,'./pdd-diagnostics':require('../src/main/pdd-diagnostics'),
  './self-learning':{createAutoLearn:()=>({offer:noop}),createSelfLearning:()=>({match:()=>({items:[]})})}};
 const runtime=vm.createContext({__dirname:path.dirname(entry),URL,process:{platform:'win32',env:offlineMock?{SHOP_PILOT_MOCK:'1'}:{}},console:{warn:noop,error:noop},
  setInterval:noop,setTimeout:noop,fakeUI:{isDestroyed:()=>false,webContents:sender},require:key=>{
   if(['node:path','node:url','node:async_hooks'].includes(key))return require(key);
   assert.ok(Object.hasOwn(modules,key),'unmocked dependency: '+key);return modules[key];
  }});
 vm.runInContext(fs.readFileSync(entry,'utf8'),runtime,{filename:entry});
 vm.runInContext('ui=fakeUI; register()',runtime);
 sender.mainFrame.url=vm.runInContext('shellHref',runtime);
 let y;
 vm.runInNewContext(source('src/preload/preload.js'),{require:key=>{
  assert.equal(key,'electron');return {contextBridge:{exposeInMainWorld:(name,api)=>{if(name==='yike')y=api;}},
   ipcRenderer:{invoke:(name,...args)=>handlers[name]({sender,senderFrame:sender.mainFrame},...args)}};
 }});
 return {y,rooms,surface,out,copied,requests,providerRequests,partnerRequests,entitlements,billingErrors,alerts,holds,events,human,settings,receipts,run:()=>vm.runInContext('scope.run(auth.current,autoCycle)',runtime)};
}
const key={shopId:'a',chatId:'live:11'};

function localRenderer(t,y){
 const dom=new JSDOM(source('src/renderer/index.html'),{url:'file:///C:/synthetic/index.html?chrome=windows',runScripts:'outside-only',pretendToBeVisual:true});
 const w=dom.window,ctx=dom.getInternalVMContext();t.after(()=>w.close());
 w.yike={...y,recentVisit:async()=>{}};
 w.matchMedia=()=>({matches:true,addEventListener(){},removeEventListener(){}});
 w.ResizeObserver=class {observe(){}disconnect(){}};
 for(const file of ['yk-ui.js','channel-identity.js','channel-desk.js','inbox-queue.js','conversation-actions.js','ai-workflow.js','feige-tools.js','app.js'])vm.runInContext(source('src/renderer/'+file),ctx,{filename:file});
 vm.runInContext("document.documentElement.dataset.authState='authenticated';S.info={mock:false,platforms:[{id:'pdd',name:'拼多多',canOpen:true}]};S.shops=[{id:'a',name:'合成店铺',platform:'pdd'}];S.shop='a';S.view='inbox'",ctx);
 return {w,run:expr=>vm.runInContext(expr,ctx)};
}
async function waitForCondition(pred){
 for(let i=0;i<130;i++){if(pred())return;await new Promise(r=>setTimeout(r,15));}
 assert.ok(pred(),'asynchronous state did not settle');
}
test('manual open through preload waits for delayed highlighting and then its owned pane, without clearing a handoff',async t=>{
 const s=workbench(t,{settings:{autoReply:false,automaticDraft:false}}),w=s.rooms.a,d=w.document;
 s.receipts.add('a','review',{chatId:'live:22',action:'handoff',reason:'合成待人工'});
 assert.equal((await s.y.openChat(key)).chatId,key.chatId);
 let clicks=0;
 const row=addBuyer(s,'22',{delay:95,onClick:()=>clicks++});
 row.dataset.userId='u22'; // The native fixture has data-uid plus a prefixed data-user-id.
 const original=row.onclick;row.onclick=()=>w.setTimeout(original,58);
 const r=await s.y.openChat({...key,chatId:'live:22'});
 assert.equal(clicks,1);assert.equal(r.chatId,'live:22');
 assert.deepEqual(Array.from(r.messages,m=>m.text),['new question 22']);
 assert.equal(s.receipts.handoffs('a')['live:22'],'合成待人工');
 assert.equal(d.querySelector('main').dataset.chatId,'22');assert.equal(s.requests.length,0);assert.equal(s.out.length,0);
});
test('manual open uses the visible exact row, not a hidden obsolete copy of its ID',async t=>{
 const s=workbench(t,{settings:{autoReply:false}}),d=s.rooms.a.document;
 let visible=0,hidden=0;
 const target=addBuyer(s,'22',{onClick:()=>visible++}),shadow=target.cloneNode(true);
 shadow.setAttribute('aria-hidden','true');shadow.onclick=()=>hidden++;d.body.prepend(shadow);
 const r=await s.y.openChat({...key,chatId:'live:22'});
 assert.equal(r.chatId,'live:22');assert.equal(visible,1);assert.equal(hidden,0);
 assert.deepEqual(Array.from(r.messages,m=>m.id),['b22']);
});
test('manual open refuses a nickname-only match or two eligible visible rows with no definite selection',async t=>{
 const s=workbench(t,{settings:{autoReply:false}}),w=s.rooms.a,d=w.document;
 let clicks=0;
 const row=addBuyer(s,'22',{onClick:()=>clicks++});delete row.dataset.uid;
 const root=d.createElement('div');root.id='app';d.body.append(root);
 root.__vue__={$store:{state:{chatList:[{userInfo:{uid:'22',nickname:'Test'}}]}}};
 await assert.rejects(s.y.openChat({...key,chatId:'live:22'}),/无法唯一核对买家/);
 row.dataset.uid='22';const duplicate=row.cloneNode(true);row.before(duplicate);duplicate.onclick=()=>clicks++;
 await assert.rejects(s.y.openChat({...key,chatId:'live:22'}),/无法唯一核对买家/);
 assert.equal(clicks,0);assert.equal(s.requests.length,0);assert.equal(s.out.length,0);
});
test('manual open never consumes an old pane that gets relabelled without changing its messages',async t=>{
 const s=workbench(t,{settings:{autoReply:false}}),w=s.rooms.a,d=w.document;
 const row=addBuyer(s,'22');
 row.onclick=()=>{
  d.querySelector('.chat-item-box.active').classList.remove('active');row.classList.add('active');
  d.querySelector('main').dataset.chatId='22';
 };
 // The old messages have never been read by this workbench; they still cannot become the new buyer's history.
 await assert.rejects(s.y.openChat({...key,chatId:'live:22'}),/尚未确认这条会话的消息区/);
 assert.equal(w.__sp.messages('22').ok,false);assert.equal(s.requests.length,0);assert.equal(s.out.length,0);
});
test('background history never selects another conversation; explicit opens invalidate older auto tickets',async t=>{
 const s=workbench(t),w=s.rooms.a;
 let clicks=0;addBuyer(s,'22',{onClick:()=>clicks++});
 await assert.rejects(s.y.openChat({...key,chatId:'live:22',background:true}),/未自动切换/);
 assert.equal(clicks,0);
 const stale=w.__sp.receptionQueue().rows.find(r=>r.uid==='22');
 assert.ok(stale);
 await s.y.openChat(key);
 assert.equal((await w.__sp.open('22',{background:true,autoReply:true,ticket:stale})).ok,false);
 assert.equal(clicks,0);
 const r=await s.y.openChat({...key,background:true});assert.equal(r.chatId,key.chatId);
 assert.equal(s.requests.length,0);assert.equal(s.out.length,0);
});
test('manual cross-thread open preserves a draft already typed into the official page',async t=>{
 const s=workbench(t,{settings:{autoReply:false}}),w=s.rooms.a,d=w.document;
 let clicks=0;addBuyer(s,'22',{onClick:()=>clicks++});
 d.querySelector('textarea').value='合成的人工草稿';
 await assert.rejects(s.y.openChat({...key,chatId:'live:22'}),/保留官方页面中的草稿/);
 assert.equal(clicks,0);assert.equal(d.querySelector('textarea').value,'合成的人工草稿');
});
test('a second manual selection invalidates an older IPC result even while the older pane is loading',async t=>{
 const s=workbench(t,{settings:{autoReply:false}});
 let started;const clicked=new Promise(r=>{started=r;});
 addBuyer(s,'22',{delay:110,onClick:started});addBuyer(s,'33',{delay:120});
 const old=assert.rejects(s.y.openChat({...key,chatId:'live:22'}),/会话选择已变化/);
 await clicked;
 const visible=await s.y.openChat({...key,chatId:'live:33'});
 await old;
 assert.equal(visible.chatId,'live:33');assert.deepEqual(Array.from(visible.messages,m=>m.id),['b33']);
 assert.equal(s.requests.length,0);assert.equal(s.out.length,0);
});
test('renderer replaces permanent loading with retry, keeps sending locked and preserves local handoff',async t=>{
 const s=workbench(t,{settings:{autoReply:false,automaticDraft:false}}),w=s.rooms.a,d=w.document;
 s.receipts.saveDraft('a',key.chatId,{text:'转人工后保留的合成草稿'});
 s.receipts.add('a','review',{chatId:key.chatId,action:'handoff',reason:'人工跟进'});
 const u=localRenderer(t,s.y),ui=u.w.document;u.w.seed=await s.y.collect();u.run('snapshot(seed)');
 delete d.querySelector('.chat-item-box').dataset.uid;
 await u.run("openChat('a','live:11')");
 const failed=ui.querySelector('#messages .chat-read-error');
 assert.ok(failed);assert.match(failed.textContent,/无法唯一核对买家/);assert.doesNotMatch(failed.textContent,/正在读取会话/);
 assert.deepEqual(Array.from(failed.querySelectorAll('button'),e=>e.textContent),['重试读取','去官方后台核对','复制诊断信息']);
 assert.equal(ui.querySelector('#send').disabled,true);assert.equal(ui.querySelector('#send-image').disabled,true);
 assert.equal(s.requests.length,0);assert.equal(s.out.length,0);
 d.querySelector('.chat-item-box').dataset.uid='11';failed.querySelector('button').click();
 await waitForCondition(()=>u.run('S.ready'));
 assert.match(ui.querySelector('#messages').textContent,/test a/);assert.equal(ui.querySelector('#messages .chat-read-error'),null);
 assert.ok(s.receipts.handoffs('a')[key.chatId]);assert.equal(ui.querySelector('#draft').value,'转人工后保留的合成草稿');
 assert.equal(ui.querySelector('#send').disabled,true);assert.equal(ui.querySelector('#send-image').disabled,true);
 assert.equal(s.requests.length,0);assert.equal(s.out.length,0);
});
test('renderer ignores stale history failures and workspace results for another selected conversation',async t=>{
 const s=workbench(t,{settings:{autoReply:false,automaticDraft:false}}),pending=new Map(),workspace=[];
 const u=localRenderer(t,{...s.y,
  openChat:({chatId})=>new Promise((resolve,reject)=>pending.set(chatId,{resolve,reject})),
  workspace:()=>new Promise(resolve=>workspace.push(resolve))
 });
 const older=u.run("openChat('a','live:11')");
 const loading=u.run("openChat('a','live:22')");
 pending.get('live:22').resolve({ok:true,chatId:'live:22',messages:[{role:'buyer',text:'被替换的消息'}]});
 await waitForCondition(()=>workspace.length===1);
 const latest=u.run("openChat('a','live:33')");
 pending.get('live:33').resolve({ok:true,chatId:'live:33',messages:[{role:'buyer',text:'最新会话'}]});
 await waitForCondition(()=>workspace.length===2);
 workspace[1]({replyPreferences:{automaticDraft:false},fixture:'latest'});await latest;
 workspace[0]({replyPreferences:{automaticDraft:false},fixture:'stale'});pending.get('live:11').reject(Error('旧选择失败'));
 await Promise.all([loading,older]);
 assert.equal(u.run('S.chat'),'live:33');assert.equal(u.run('S.ready'),true);assert.equal(u.run('S.workspace.fixture'),'latest');
 const feed=u.w.document.querySelector('#messages');
 assert.equal(feed.querySelector('.chat-read-error'),null);assert.match(feed.textContent,/最新会话/);assert.doesNotMatch(feed.textContent,/被替换的消息/);
});

function pddNestedRow(s,id='11'){
 const d=s.rooms.a.document,row=d.querySelector('.chat-item-box.active');
 delete row.dataset.uid;row.querySelector('.nickname').innerHTML='<b></b> <small>下单数(5)</small>';
 row.querySelector('.nickname b').textContent='测**试';
 row.querySelector('.nickname b').setAttribute('data-uid',id);
 return {d,row};
}
test('manual opening an already-current buyer accepts a unique native descendant ID only when the pane owns that exact ID',async t=>{
 const s=workbench(t,{settings:{automaticDraft:false}}),{d,row}=pddNestedRow(s);
 s.receipts.add('a','review',{chatId:key.chatId,action:'handoff',reason:'合成待人工'});
 s.receipts.saveDraft('a',key.chatId,{text:'原会话草稿'});
 let clicks=0;row.addEventListener('click',()=>clicks++);
 const hidden=row.cloneNode(true);hidden.hidden=true;row.before(hidden);
 const res=await s.y.openChat(key);
 assert.equal(res.chatId,key.chatId);assert.equal(res.readOnly,true);
 assert.equal(res.savedDraft,undefined);assert.deepEqual(Array.from(res.messages,m=>m.id),['b1']);
 assert.equal(d.querySelector('main').dataset.chatId,'11');assert.equal(clicks,0);
 assert.equal(s.receipts.handoffs('a')[key.chatId],'合成待人工');assert.equal(s.receipts.savedDraft('a',key.chatId).text,'原会话草稿');
 await assert.rejects(s.y.draft({...key,allowRemote:true}),/未自动切换/);await s.run();
 assert.equal(s.requests.length,0);assert.equal(s.out.length,0);
});
test('native descendant reading rejects hidden, conflicting or duplicated candidates and never switches to another buyer',async t=>{
 const s=workbench(t,{settings:{autoReply:false}}),{d,row}=pddNestedRow(s);
 let clicks=0;row.addEventListener('click',()=>clicks++);
 const owner=row.querySelector('b');
 owner.setAttribute('data-user-id','22');
 await assert.rejects(s.y.openChat(key),/无法唯一核对买家/);
 owner.removeAttribute('data-user-id');owner.hidden=true;owner.setAttribute('data-random','11-1');
 await assert.rejects(s.y.openChat(key),/无法唯一核对买家/);owner.hidden=false;
 const copy=row.cloneNode(true);copy.classList.remove('active');row.before(copy);
 await assert.rejects(s.y.openChat(key),/无法唯一核对买家/);copy.remove();
 const other=addBuyer(s,'22',{onClick:()=>clicks++});other.classList.add('active');row.classList.remove('active');
 await assert.rejects(s.y.openChat(key),/无法唯一核对买家/);other.remove();row.classList.add('active');
 d.querySelector('main').dataset.chatId='22';
 await assert.rejects(s.y.openChat(key),/尚未确认这条会话的消息区/);
 assert.equal(clicks,0);assert.equal(s.requests.length,0);assert.equal(s.out.length,0);
});
test('a previously verified message row cannot acquire another owner just by relabelling the DOM',async t=>{
 const s=workbench(t,{settings:{autoReply:false}}),{d,row}=pddNestedRow(s);
 assert.equal((await s.y.previewOfficialChat({shopId:'a'})).messages[0].text,'test a');
 row.querySelector('.nickname b').setAttribute('data-uid','22');
 d.querySelector('main').setAttribute('data-chat-id','22');
 await assert.rejects(s.y.previewOfficialChat({shopId:'a'}),/无法核对消息区/);
 const old=d.querySelector('.message-item'),replacement=old.cloneNode();
 replacement.dataset.serverId='b22';replacement.textContent='new synthetic 22';old.replaceWith(replacement);
 const out=await s.y.openChat({shopId:'a',chatId:'live:22'});
 assert.equal(out.readOnly,true);assert.deepEqual(Array.from(out.messages,m=>m.text),['new synthetic 22']);
 assert.equal(s.requests.length,0);assert.equal(s.out.length,0);
});
test('explicit official preview reads only the currently visible shop and never binds or releases an old unresolved record',async t=>{
 const s=workbench(t,{ids:['a','b']}),{d}=pddNestedRow(s);
 const old='live:unresolved:1';
 s.receipts.add('a','review',{chatId:old,action:'handoff',reason:'合成待人工'});
 s.receipts.saveDraft('a',old,{text:'只保留在旧记录'});
 await assert.rejects(s.y.openChat({shopId:'a',chatId:old}),/无法唯一核对买家/);
 await assert.rejects(s.y.previewOfficialChat({shopId:'b'}),/当前显示/);
 const r=await s.y.previewOfficialChat({shopId:'a',chatId:old});
 assert.equal(r.shopId,'a');assert.equal(r.chatId,undefined);
 assert.equal(r.messages[0].text,'test a');assert.equal(r.messages[0].id,undefined);
 assert.equal(s.receipts.handoffs('a')[old],'合成待人工');assert.equal(s.receipts.savedDraft('a',old).text,'只保留在旧记录');
 assert.equal(s.receipts.savedDraft('a',key.chatId),null);
 s.rooms.b.document.querySelector('.chat-item-box').dataset.needReply='0';
 d.querySelector('main').removeAttribute('data-chat-id');
 await assert.rejects(s.y.previewOfficialChat({shopId:'a'}),/无法核对消息区/);
 await s.run();assert.equal(s.requests.length,0);assert.equal(s.out.length,0);
});
test('renderer shows verified descendant history read-only and does not ask the model or expose the draft',async t=>{
 const s=workbench(t,{settings:{autoReply:false}}),{d}=pddNestedRow(s);
 d.body.insertAdjacentHTML('beforeend','<div id="app"></div>');
 d.getElementById('app').__vue__={$store:{state:{chatList:[{userInfo:{uid:'11',nickname:'测**试'}}]}}};
 s.receipts.add('a','review',{chatId:key.chatId,action:'handoff',reason:'合成待人工'});
 s.receipts.saveDraft('a',key.chatId,{text:'不得在临时只读界面再载入的草稿'});
 const u=localRenderer(t,s.y),ui=u.w.document;u.w.seed=await s.y.collect();u.run('snapshot(seed)');
 assert.equal(u.w.seed.shops[0].conversations[0].identityConfirmed,false);
 ui.querySelector('#conversations .conv').click();await waitForCondition(()=>u.run('S.ready'));
 assert.match(ui.querySelector('#messages').textContent,/仅供查看.*test a/);
 assert.match(ui.querySelector('#conversations .conv-live').textContent,/仅查看/);
 assert.equal(ui.querySelector('#composer').hidden,true);assert.equal(ui.querySelector('#send').disabled,true);
 assert.equal(s.receipts.savedDraft('a',key.chatId).text,'不得在临时只读界面再载入的草稿');
 assert.equal(s.requests.length,0);assert.equal(s.out.length,0);
});
test('legacy uncertain row uses the official preview button; leaving the view discards delayed data',async t=>{
 const message='<b>合成官方消息</b>';
 const s=workbench(t,{question:message,settings:{autoReply:false}});pddNestedRow(s);
 const old='live:unresolved:1';
 s.receipts.add('a','review',{chatId:old,action:'handoff',reason:'合成待人工'});
 let gate;
 const u=localRenderer(t,{...s.y,
  info:async()=>({mock:false,platforms:[{id:'pdd',name:'拼多多',canOpen:true}]}),archivedShops:async()=>[],onState(){},onOpenOfficial(){},
  previewOfficialChat:code=>gate?new Promise(resolve=>{gate.resolve=()=>resolve(s.y.previewOfficialChat(code));}):s.y.previewOfficialChat(code)
 });
 const w=u.w,ui=w.document;w.yikeAppearance={bindAccount(){}};
 const dialog=ui.querySelector('#pdd-official-history');
 if(!dialog.showModal)dialog.showModal=()=>dialog.setAttribute('open','');
 if(!dialog.close)dialog.close=()=>{dialog.removeAttribute('open');dialog.dispatchEvent(new w.Event('close'));};
 await u.run('boot()');
 ui.querySelector('#conversations .conv').click();
 await waitForCondition(()=>!!ui.querySelector('#messages .chat-read-error'));
 assert.equal(Array.from(ui.querySelectorAll('#messages .chat-read-error button')).some(b=>b.textContent==='重试读取'),false);
 Array.from(ui.querySelectorAll('#messages .chat-read-error button')).find(b=>b.textContent==='去官方后台核对').click();
 assert.equal(u.run('S.view'),'channel');
 const host=ui.querySelector('#channel-host'),button=ui.querySelector('#pdd-read-current');
 host.dataset.browserStarted='true';host.dataset.channelState='ready';
 host.dispatchEvent(new w.CustomEvent('channel-status',{detail:{state:'ready',shopId:'a'}}));button.click();
 await waitForCondition(()=>dialog.open);
 assert.match(dialog.textContent,/不与原记录合并/);
 assert.equal(ui.querySelector('#pdd-official-messages p').textContent,message+' a');
 assert.equal(ui.querySelector('#pdd-official-messages b'),null);
 assert.equal(u.run('S.chat'),old);assert.equal(u.run('S.ready'),false);
 dialog.close();
 await waitForCondition(()=>ui.querySelector('#pdd-official-messages').childNodes.length===0);
 gate={};button.click();await waitForCondition(()=>!!gate.resolve);
 u.run("selectView('inbox')");
 gate.resolve();await waitForCondition(()=>u.run('officialPreviewBusy===false'));
 await new Promise(resolve=>setTimeout(resolve,100));
 assert.equal(dialog.open,false);assert.equal(ui.querySelector('#pdd-official-messages').childNodes.length,0);
 assert.equal(s.receipts.handoffs('a')[old],'合成待人工');assert.equal(s.requests.length,0);assert.equal(s.out.length,0);
});
test('reading diagnostics distinguish row shape, active state, native ID and the requested record without leaking values',async t=>{
 const s=workbench(t,{settings:{autoReply:false}}),d=s.rooms.a.document,row=d.querySelector('.chat-item-box'),message=d.querySelector('.message-item');
 let bodyReads=0,clicks=0;
 Object.defineProperty(message,'textContent',{get(){bodyReads++;return 'never returned content';}});
 row.addEventListener('click',()=>clicks++);
 const see=(reason,buckets)=>assert.rejects(s.y.previewOfficialChat({shopId:'a'}),new RegExp(reason+'\\|'+buckets));
 row.className='other';
 await see('ROWS_UNRECOGNIZED','000UU1');
 row.className='chat-item-box transition active';row.hidden=true;
 await see('ROWS_HIDDEN','100UU1');
 row.hidden=false;row.classList.remove('active');
 await see('ACTIVE_ROW_MISSING','110UU1');
 row.setAttribute('aria-selected','true');row.removeAttribute('data-uid');
 await see('ROW_ID_MISSING','1110U1');
 row.setAttribute('data-uid','fixture-private-uid');row.setAttribute('data-user-id','fixture-private-user');
 await see('ROW_IDS_CONFLICT','111MU1');
 row.removeAttribute('data-user-id');
 const other=row.cloneNode(true);other.removeAttribute('aria-selected');row.after(other);
 await see('ROW_ID_DUPLICATED','MM11U1');other.remove();
 await assert.rejects(s.y.openChat({...key,chatId:'live:unresolved:123456'}),/HISTORY\|SHOP\|ORIGINAL_REF_UNRESOLVED\|UUUUUU/);
 await assert.rejects(s.y.openChat({...key,chatId:'live:fixture-other-id'}),/HISTORY\|SHOP\|ACTIVE_NOT_REQUESTED\|111101\|10U00/);
 assert.equal(bodyReads,0);assert.equal(clicks,0);assert.equal(s.out.length,0);assert.equal(s.requests.length,0);
});
test('diagnosis separates missing pane ownership from a conflicting pane and stays read-only',async t=>{
 const s=workbench(t,{settings:{autoReply:false}}),{d}=pddNestedRow(s),pane=d.querySelector('main'),message=d.querySelector('.message-item');
 let reads=0;
 Object.defineProperty(message,'textContent',{get(){reads++;return 'fixture unused';}});
 pane.removeAttribute('data-chat-id');
 await assert.rejects(s.y.previewOfficialChat({shopId:'a'}),/PREVIEW\|VISIBLE\|PANE_OWNER_MISSING\|1111U1\|00U0U/);
 pane.setAttribute('data-chat-id','fixture-other-buyer');
 await assert.rejects(s.y.previewOfficialChat({shopId:'a'}),/PREVIEW\|VISIBLE\|PANE_OWNER_MISMATCH\|1111U1\|10U0U/);
 message.hidden=true;
 await assert.rejects(s.y.previewOfficialChat({shopId:'a'}),/PREVIEW\|VISIBLE\|MESSAGES_NOT_VISIBLE\|1111U0\|UUUUU/);
 assert.equal(reads,0);assert.equal(s.out.length,0);assert.equal(s.requests.length,0);
});
test('the reported row shape probes a pane without authorizing history even when attributes happen to match',async t=>{
 const s=workbench(t,{settings:{autoReply:false}}),{d,row}=pddNestedRow(s),msg=d.querySelector('.message-item'),pane=d.querySelector('main');
 row.querySelector('.nickname b').removeAttribute('data-uid');
 const hidden=row.cloneNode(true);hidden.hidden=true;hidden.dataset.uid='11';row.before(hidden);
 let bodyReads=0,messageIdReads=0,clicks=0;
 Object.defineProperty(msg,'textContent',{get(){bodyReads++;return 'fixture text must stay unread';}});
 const get=msg.getAttribute.bind(msg);msg.getAttribute=k=>{if(k==='data-server-id'||k==='data-message-id'||k==='data-msg-id')messageIdReads++;return get(k);};
 row.addEventListener('click',()=>clicks++);
 s.receipts.saveDraft('a',key.chatId,{text:'historical draft stays untouched'});
 s.receipts.add('a','review',{chatId:key.chatId,action:'handoff',reason:'fixture hold'});
 await assert.rejects(s.y.openChat(key),/PDD-2\|HISTORY\|SHOP\|ROW_ID_MISSING\|M11001\|10U01/);
 await assert.rejects(s.y.previewOfficialChat({shopId:'a'}),/PDD-2\|PREVIEW\|VISIBLE\|ROW_ID_MISSING\|M110U1\|10U0U/);
 // Even two matching ownership marks plus a synthetic explicit DOM linkage cannot authenticate an old local alias.
 row.id='fixture-current-tab';row.setAttribute('aria-controls','fixture-current-pane');
 pane.id='fixture-current-pane';pane.setAttribute('role','tabpanel');pane.setAttribute('aria-labelledby','fixture-current-tab');
 msg.setAttribute('data-chat-id','11');
 await assert.rejects(s.y.openChat(key),/PDD-2\|HISTORY\|SHOP\|ROW_ID_MISSING\|M11001\|11111/);
 await assert.rejects(s.y.previewOfficialChat({shopId:'a'}),/PDD-2\|PREVIEW\|VISIBLE\|ROW_ID_MISSING\|M110U1\|1111U/);
 msg.setAttribute('data-chat-id','fixture-other-buyer');
 await assert.rejects(s.y.previewOfficialChat({shopId:'a'}),/PDD-2\|PREVIEW\|VISIBLE\|ROW_ID_MISSING\|M110U1\|1101U/);
 msg.setAttribute('data-chat-id','11');
 const duplicate=pane.cloneNode(false);duplicate.hidden=true;pane.after(duplicate);
 await assert.rejects(s.y.previewOfficialChat({shopId:'a'}),/PDD-2\|PREVIEW\|VISIBLE\|ROW_ID_MISSING\|M110U1\|1110U/);
 assert.equal(s.receipts.handoffs('a')[key.chatId],'fixture hold');
 assert.equal(s.receipts.savedDraft('a',key.chatId).text,'historical draft stays untouched');
 assert.equal(bodyReads,0);assert.equal(messageIdReads,0);assert.equal(clicks,0);
 assert.equal(s.out.length,0);assert.equal(s.requests.length,0);
});
test('IPC enforces diagnostic allowlist; platform failure or clipboard cannot smuggle values',async t=>{
 const s=workbench(t,{settings:{autoReply:false}}),w=s.rooms.a;
 w.__sp.previewCurrentThread=()=>({ok:false,error:'fixture-secret raw error',diagnostic:{reason:'ROW_ID_MISSING',rows:1,visible:4,
  selected:'fixture-native-id',identities:0,extra:'fixture-data-that-must-not-leave'}});
 const expected='PDD-1|PREVIEW|VISIBLE|ROW_ID_MISSING|1UU0UU';
 await assert.rejects(s.y.previewOfficialChat({shopId:'a'}),err=>{
  assert.ok(err.message.endsWith('['+expected+']'));assert.doesNotMatch(err.message,/fixture-|raw error/);return true;
 });
 for(const invalid of [expected+'\n', '客户昵称：仅合成',expected.replace('ROW_ID_MISSING','NOT_A_DIAG'),expected.replace('ROW_ID_MISSING','RAWhttps://fake.invalid/fixture'),expected+'|11111',expected.replace('PDD-1','PDD-2')])
  await assert.rejects(s.y.copyPddDiagnostic(invalid),/不是有效/);
 assert.deepEqual(s.copied,[]);
 assert.equal(await s.y.copyPddDiagnostic(expected),true);assert.deepEqual(s.copied,[expected]);
 w.__sp.previewCurrentThread=undefined;
 await assert.rejects(s.y.previewOfficialChat({shopId:'a'}),/PREVIEW\|VISIBLE\|ADAPTER_UNAVAILABLE/);
 assert.equal(s.requests.length,0);assert.equal(s.out.length,0);
});
test('renderer keeps different diagnostic actions in the original record and the current official pane',async t=>{
 const s=workbench(t,{settings:{autoReply:false}});pddNestedRow(s);
 s.rooms.a.document.querySelector('.nickname b').removeAttribute('data-uid');
 const u=localRenderer(t,{...s.y,info:async()=>({mock:false,platforms:[{id:'pdd',name:'拼多多',canOpen:true}]}),
  archivedShops:async()=>[],onState(){},onOpenOfficial(){}});
 u.w.yikeAppearance={bindAccount(){}};
 const doc=u.w.document,host=doc.querySelector('#channel-host'),button=(root,name)=>Array.from(doc.querySelectorAll(root+' button')).find(b=>b.textContent===name);
 await u.run('boot()');doc.querySelector('#conversations .conv').click();
 await waitForCondition(()=>!!button('#messages','复制诊断信息'));
 assert.equal(button('#messages','重试读取'),undefined);button('#messages','复制诊断信息').click();
 await waitForCondition(()=>s.copied.length===1);
 assert.equal(s.copied[0],'PDD-1|HISTORY|SHOP|ORIGINAL_REF_UNRESOLVED|UUUUUU');
 button('#messages','去官方后台核对').click();
 host.dataset.browserStarted='true';host.dataset.channelState='ready';
 host.dispatchEvent(new u.w.CustomEvent('channel-status',{detail:{state:'ready',shopId:'a'}}));
 doc.querySelector('#pdd-read-current').click();
 await waitForCondition(()=>!!button('#pdd-preview-error','复制诊断信息'));
 assert.match(doc.querySelector('#pdd-preview-error').textContent,/当前会话行没有可核对的官方买家标识/);
 assert.doesNotMatch(doc.querySelector('#pdd-preview-error').textContent,/PDD-1|test a/);
 button('#pdd-preview-error','复制诊断信息').click();await waitForCondition(()=>s.copied.length===2);
 assert.equal(s.copied[1],'PDD-2|PREVIEW|VISIBLE|ROW_ID_MISSING|1110U1|10U0U');
 assert.match(doc.querySelector('#pdd-preview-error').textContent,/没有足够证据/);
 assert.doesNotMatch(doc.querySelector('#pdd-preview-error').textContent,/PDD-2/);
 u.run("selectView('inbox')");
 assert.equal(doc.querySelector('#pdd-preview-error').hidden,true);assert.equal(doc.querySelector('#pdd-preview-error').textContent,'');
 assert.equal(s.requests.length,0);assert.equal(s.out.length,0);
});
test('turn on AI reception through preload: a default shop uses account cloud without changing legacy cloud',async t=>{
 const s=workbench(t,{settings:{autoReply:false}});
 assert.equal(s.receipts.view('a').cloud,false);
 await s.run();assert.equal(s.requests.length,0);assert.equal(s.out.length,0);
 await s.y.settings({shopId:'a',autoReply:true});
 assert.equal(s.receipts.view('a').cloud,false);
 await s.run();
 assert.equal(s.requests.length,1);assert.equal(s.requests[0].auto,true);assert.equal(s.requests[0].shopId,'a');
 assert.equal(s.requests[0].purpose,'reply');assert.deepEqual(s.out,[['a','regular reply']]);
 assert.equal(s.receipts.pddHandled('a',key.chatId,'b1'),true);
});
test('legacy shop missing cloud preference still uses the unified account model',async t=>{
 const s=workbench(t,{legacyCloud:null,settings:{welcomeEnabled:false}});
 await s.run();assert.equal(s.requests.length,1);assert.equal(s.requests[0].auto,true);
 assert.deepEqual(s.out,[['a','regular reply']]);assert.equal(s.providerRequests.length,0);
});
for(const [name,options,calls,reason,bill] of [
 ['invalid cloud configuration',{origin:'http://invalid.example',legacyCloud:true,legacyKey:true},0,/未连接/],
 ['missing account token',{token:'',legacyCloud:true,legacyKey:true},0,/未连接/],
 ['expired login',{model:()=>billingDenial(401,'invalid_session')},1,/重新登录/],
 ['auto-reception feature denied',{model:()=>billingDenial(403,'feature_disabled')},1,/未开通/,'feature_disabled'],
 ['insufficient balance',{model:()=>billingDenial(402,'points_insufficient')},1,/余额不足/,'points_insufficient'],
 ['unavailable model',{model:()=>billingDenial(503,'ai_unavailable')},1,/不可用/],
 ['empty model reply',{model:()=>({message:{content:''}})},1,/无结果/]
]){
 test('automatic cloud failure never substitutes welcome/knowledge or retries: '+name,async t=>{
  const files=new Map(),s=workbench(t,{files,question:'尺码',knowledge:[{id:'size',title:'尺码',body:'标准 M 码',tags:['尺码']}],...options});
  await s.run();await s.run();
  const restarted=workbench(t,{files});await restarted.run();
  assert.equal(s.requests.length,calls);assert.equal(s.providerRequests.length,0);
  if(calls)assert.equal(s.requests[0].auto,true);
  assert.deepEqual(s.billingErrors,bill?[bill]:[]);
  assert.match(s.receipts.handoffs('a')[key.chatId],reason);
  assert.equal(s.alerts.length,1);assert.match(s.alerts[0].reason,reason);
  assert.equal(s.out.length,0);assert.equal(s.receipts.pddHandled('a',key.chatId,'b1'),false);
  assert.equal(restarted.requests.length,0);assert.equal(restarted.out.length,0);
 });
}
test('all model tool rounds have the auto flag, not the manual billing lane',async t=>{
 let n=0;
 const s=workbench(t,{settings:{welcomeEnabled:false},model:()=>n++===0?knowledgeCall:normal});
 await s.run();assert.deepEqual(s.requests.map(r=>r.auto),[true,true]);assert.deepEqual(s.out,[['a','regular reply']]);
});
test('turning off reception while a cloud tool round is pending prevents more requests or sends',async t=>{
 const s=workbench(t,{model:()=>{s.settings.autoReply=false;return knowledgeCall;}});
 await s.run();assert.equal(s.requests.length,1);assert.equal(s.out.length,0);assert.equal(s.alerts.length,0);
});
test('manual drafting still requires the explicit per-request choice, independently of auto reception',async t=>{
 const s=workbench(t,{settings:{welcomeEnabled:false}});
 assert.notEqual((await s.y.draft({...key,allowRemote:false})).source,'model');
 assert.notEqual((await s.y.draft(key)).source,'model');
 assert.equal(s.requests.length,0);assert.equal(s.out.length,0);
 const explicit=workbench(t,{legacyCloud:null,settings:{autoReply:false,welcomeEnabled:false}});
 assert.equal((await explicit.y.draft({...key,allowRemote:true})).source,'model');
 assert.equal(explicit.requests.length,1);assert.equal(Object.hasOwn(explicit.requests[0],'auto'),false);
 await explicit.run();assert.equal(explicit.requests.length,1);assert.equal(explicit.out.length,0);
});
test('shared non-PDD automatic reception uses account cloud and honors the local handoff rule first',async t=>{
 const s=workbench(t,{platform:'taobao'});
 await s.run();assert.equal(s.requests.length,1);assert.equal(s.requests[0].auto,true);
 assert.deepEqual(s.out,[['a','welcome']]);
 const local=workbench(t,{platform:'taobao',settings:{handoffWords:'test'}});
 await local.run();assert.equal(local.requests.length,0);assert.equal(local.out.length,0);
 assert.match(local.receipts.handoffs('a')[key.chatId],/转人工规则/);
 const denied=workbench(t,{platform:'taobao',model:()=>billingDenial(403,'feature_disabled')});
 await denied.run();assert.equal(denied.requests.length,1);assert.equal(denied.out.length,0);
 assert.match(denied.receipts.handoffs('a')[key.chatId],/未开通/);
});
test('configuring a partner never changes local, demo, mock or automatic reception into external partner drafting',async t=>{
 const handler={enabled:true};
 const local=workbench(t,{partner:handler,settings:{autoReply:false}});
 await local.y.draft({...key,allowRemote:false,manualProvider:'xiaotu'});
 assert.equal(local.partnerRequests.length,0);assert.equal(local.entitlements.length,0);assert.equal(local.requests.length,0);
 await local.y.draft({...key,allowRemote:true});
 assert.equal(local.requests.length,1);assert.equal(local.requests[0].auto,undefined);
 assert.equal(local.partnerRequests.length,0);
 for(const option of [{demo:true},{offlineMock:true}]){
  const offline=workbench(t,{...option,partner:handler,settings:{autoReply:false}});
  await offline.y.draft({...key,allowRemote:true,manualProvider:'xiaotu'});
  assert.equal(offline.partnerRequests.length,0);assert.equal(offline.entitlements.length,0);assert.equal(offline.requests.length,0);
 }
 const automatic=workbench(t,{partner:handler,model:()=>billingDenial(403,'feature_disabled')});
 await automatic.run();
 assert.equal(automatic.requests.length,1);assert.equal(automatic.requests[0].auto,true);
 assert.equal(automatic.partnerRequests.length,0);assert.equal(automatic.entitlements.length,0);assert.equal(automatic.out.length,0);
});
const entitled={plan:{id:'fixture-plan'},subscription:{status:'active'},devices:{current:{registered:true}},
 features:{agentTools:true},quota:{remaining:3},pricing:{purposes:{reply:1}}};
test('explicit manual partner is gated by the same local knowledge and a fresh current subscription and device',async t=>{
 const request={...key,allowRemote:true,manualProvider:'xiaotu'};
 for(const me of [{...entitled,subscription:{status:'expired'}},{...entitled,devices:{current:{registered:false}}},
  {...entitled,features:{}},{...entitled,quota:{remaining:0}},new Error('synthetic billing unavailable')]){
  const s=workbench(t,{partner:{enabled:true,me},settings:{autoReply:false}});
  const res=await s.y.draft(request);
  assert.notEqual(res.model,'小途');assert.equal(s.entitlements.length,1);assert.equal(s.partnerRequests.length,0);
  assert.equal(s.requests.length,0);assert.equal(s.out.length,0);
 }
 for(const opts of [{settings:{knowledgeRequired:true},question:'无匹配资料'},{question:'我要投诉退款'}]){
  const s=workbench(t,{...opts,partner:{enabled:true,me:entitled}});
  await s.y.draft(request);assert.equal(s.entitlements.length,0);assert.equal(s.partnerRequests.length,0);
 }
 const s=workbench(t,{partner:{enabled:true,me:entitled},question:'联系 fixture@example.invalid，尺码问题',settings:{knowledgeRequired:true},
  knowledge:[{id:'synthetic-guide',title:'尺码',tags:['尺码'],body:'参考尺码表'}]});
 const res=await s.y.draft(request);
 assert.equal(res.model,'小途');assert.equal(s.entitlements.length,1);assert.equal(s.partnerRequests.length,1);
 assert.equal(s.partnerRequests[0].buyerName,undefined);
 assert.doesNotMatch(s.partnerRequests[0].messages[0].text,/fixture@example/);
 assert.deepEqual(Array.from(s.partnerRequests[0].knowledge,e=>e.title),['尺码']);
 assert.equal(s.requests.length,0);assert.equal(s.out.length,0);
});
test('same buyer ID in two shops: IPC reads only its own visible history and rejects stale/unknown ownership',async t=>{
 const s=workbench(t,{ids:['a','b']});
 const doc=s.rooms.a.document;
 doc.body.insertAdjacentHTML('beforeend','<div hidden data-chat-id="22"><div class="message-item" data-role="buyer">foreign</div></div>');
 for(const shopId of ['a','b']){
  const r=await s.y.openChat({...key,shopId});
  assert.deepEqual(Array.from(r.messages,m=>m.text),['test '+shopId]);
 }
 doc.querySelector('main').dataset.chatId='22';
 await assert.rejects(s.y.openChat(key));await assert.rejects(s.y.draft({...key,allowRemote:true}));
 doc.querySelector('main').removeAttribute('data-chat-id');
 await assert.rejects(s.y.openChat(key));assert.equal(s.requests.length,0);
});
for(const [title,options,calls] of [
 ['explicit request from model',{model:()=>handoff},1],
 ['required knowledge missing',{settings:{knowledgeRequired:true}},0],
 ['conflicting knowledge',{question:'尺码',knowledge:[{id:'1',title:'尺码',tags:['尺码'],body:'L'},{id:'2',title:'尺码',tags:['尺码'],body:'XL'}]},0],
 ['aftercare',{question:'我要退款'},0],
 ['shop rule',{settings:{handoffWords:'test'}},0],
 ['model gave no usable answer',{model:()=>({message:{content:''}})},1]
]){
 test('local review outranks welcome: '+title,async t=>{
  const s=workbench(t,options);await s.run();
  assert.equal(s.requests.length,calls);assert.ok(s.holds.a[key.chatId]);assert.equal(s.out.length,0);
  assert.equal(s.alerts.length,1);assert.equal(s.alerts[0].type,'handoff');
  await s.run();assert.equal(s.alerts.length,1);assert.equal(s.out.length,0);
 });
}
test('manual draft respects takeover without sending or changing the shop queue',async t=>{
 const s=workbench(t,{legacyCloud:true,model:()=>handoff,settings:{autoReply:false}});
 const d=await s.y.draft({...key,allowRemote:true});
 assert.equal(d.triage.kind,'handoff');assert.notEqual(d.source,'welcome');
 await s.run();assert.equal(s.requests.length,1);assert.equal(s.out.length,0);assert.equal(s.alerts.length,0);
});
test('new message while model was responding: discard stale handoff',async t=>{
 const s=workbench(t,{model:(_,rooms)=>{rooms.a.document.querySelector('.message-item').dataset.serverId='new';return handoff;}});
 await s.run();assert.equal(s.requests.length,1);assert.equal(s.out.length,0);assert.equal(s.alerts.length,0);assert.equal(s.holds.a[key.chatId],undefined);
});
test('regular welcome still reaches a synthetic receipt once and does not include hidden history',async t=>{
 const s=workbench(t);s.rooms.a.document.body.insertAdjacentHTML('beforeend','<div style="display:none" data-chat-id="22"><div class="message-item" data-role="buyer">foreign</div></div>');
 await s.run();assert.equal(s.requests.length,1);assert.doesNotMatch(s.requests[0].messages[1].content,/foreign/);
 assert.deepEqual(s.out,[['a','welcome']]);assert.ok(s.events.some(([,kind])=>kind==='sent'));assert.equal(s.alerts.length,0);
});
test('unverified history neither reaches a model nor triggers a local takeover or send',async t=>{
 const s=workbench(t,{model:()=>handoff});s.rooms.a.document.querySelector('main').dataset.chatId='22';
 await s.run();assert.equal(s.requests.length,0);assert.equal(s.out.length,0);assert.equal(s.alerts.length,0);
});

// Explicit queue state is distinct from unread. Stop these fixtures at a local review, never at a real send.
function addBuyer(s,uid,{shop='a',delay=0,blocked=false,onClick=()=>{}}={}){
 const w=s.rooms[shop],doc=w.document,row=doc.querySelector('.chat-item-box').cloneNode(true);
 row.classList.remove('active');row.dataset.uid=uid;row.dataset.needReply='1';row.querySelector('i').textContent='0';
 doc.querySelector('main').before(row);
 row.onclick=()=>{
  onClick();
  if(blocked)return;
  doc.querySelectorAll('.chat-item-box').forEach(n=>n.classList.toggle('active',n===row));
  const render=()=>{
   const pane=doc.querySelector('main'),msg=doc.createElement('div');
   pane.dataset.chatId=uid;msg.className='message-item';msg.dataset.role='buyer';msg.dataset.serverId='b'+uid;
   msg.textContent='new question '+uid;pane.replaceChildren(msg);
  };
  if(delay)w.setTimeout(render,delay);else render();
 };
 return row;
}
for(const [name,flag,badge,calls] of [
 ['unread and pending','1','2',1],['already read but pending','1','0',1],
 ['unread but handled','0','1',0],['unknown despite buyer tail',null,'1',0],['invalid status','unknown','1',0]
]){
 test('pending signal: '+name,async t=>{
  const s=workbench(t,{model:()=>handoff}),doc=s.rooms.a.document,row=doc.querySelector('.chat-item-box');
  if(flag===null)delete row.dataset.needReply;else row.dataset.needReply=flag;
  row.querySelector('i').textContent=badge;
  if(!calls)assert.ok(s.rooms.a.__sp.open('11',{background:true}).ok); // Existing binding must not bypass the queue.
  await s.run();assert.equal(s.requests.length,calls);assert.equal(s.alerts.length,calls);assert.equal(s.out.length,0);
 });
}
test('read pending target replaces unrelated unread; wait for the correct pane, not just the highlight',async t=>{
 const s=workbench(t,{model:()=>handoff}),doc=s.rooms.a.document;
 doc.querySelector('.chat-item-box').dataset.needReply='0';
 const row=addBuyer(s,'22',{delay:85});await s.run();
 assert.ok(row.classList.contains('active'));assert.ok(s.holds.a['live:22']);assert.equal(s.holds.a['live:11'],undefined);
 assert.equal(s.requests.length,1);assert.match(s.requests[0].messages[1].content,/new question 22/);
 assert.doesNotMatch(s.requests[0].messages[1].content,/test a/);assert.equal(s.out.length,0);
});
test('vendor queue priority, stable last ID and explicit negative override stale waiting timestamp',async t=>{
 const s=workbench(t,{model:()=>handoff}),w=s.rooms.a,doc=w.document;
 addBuyer(s,'22');const late=addBuyer(s,'33');
 const rows=[{uid:'33',unReplyTs:123,msgId:'b33'},{uid:'22',unReplyTs:124,msgId:'b22'}];
 w.__zkPddPositionQueue={next:()=>({ok:true,row:rows[0],rows}),dump:()=>({ok:true,rows})};
 delete late.dataset.needReply;
 const root=doc.createElement('div');root.id='app';doc.body.append(root);
 root.__vue__={$store:{state:{chatList:[{uid:'33',need_reply:0,lastMessage:{msg_id:'b33'}}]}}};
 await s.run();assert.ok(s.holds.a['live:22']);assert.equal(s.requests.length,1);assert.equal(s.out.length,0);
});
test('native waiting time works without an injected vendor queue, an unread badge, or explicit DOM pending flag',async t=>{
 for(const [kind,extra,mid,calls] of [
  ['native wait',{unReplyTs:120},'b1',1],['message-level native wait',{lastWait:121},'b1',1],
  ['missing stable message ID',{unReplyTs:120},'',0],['spam',{unReplyTs:120,spam:true},'b1',0],
  ['disputed',{unReplyTs:120,isArgue:true},'b1',0],['explicitly handled',{unReplyTs:120,need_reply:0},'b1',0],
  ['no positive wait',{unReplyTs:0},'b1',0],['wrong stable message ID',{unReplyTs:120},'b2',0]
 ]){
  const s=workbench(t,{model:()=>handoff}),w=s.rooms.a,doc=w.document,row=doc.querySelector('.chat-item-box');
  delete row.dataset.needReply;row.querySelector('.unread').textContent='0';
  const root=doc.createElement('div');root.id='app';doc.body.append(root);
  const {lastWait,...rest}=extra;root.__vue__={$store:{state:{chatList:[{uid:'11',...rest,lastMessage:{msg_id:mid,last_unreply_time:lastWait}}]}}};
  assert.equal(w.__zkPddPositionQueue,undefined);await s.run();
  assert.equal(s.requests.length,calls,kind);assert.equal(s.alerts.length,calls,kind);assert.equal(s.out.length,0,kind);
 }
});
test('native store pending works without a badge; filtered, system and stale IDs do not enter a model',async t=>{
 const s=workbench(t,{model:()=>handoff}),w=s.rooms.a,doc=w.document;
 doc.querySelector('.chat-item-box').dataset.needReply='0';
 const root=doc.createElement('div');root.id='app';doc.body.append(root);
 const list=[];root.__vue__={$store:{state:{chatList:list}}};
 for(const uid of ['22','33','44','55']){
  const row=addBuyer(s,uid);delete row.dataset.needReply;
  list.push({userInfo:{uid},need_reply:1,chat_type_id:uid==='22'?9:1,lastMessage:{msg_id:uid==='44'?'stale':'b'+uid}});
 }
 const filtered={uid:'33',unReplyTs:100,msgId:'b33',filtered:true};
 w.__zkPddPositionQueue={next:()=>({ok:true,row:null,rows:[filtered]}),dump:()=>({ok:true,rows:[filtered]})};
 await s.run();assert.ok(s.holds.a['live:55']);assert.equal(s.requests.length,1);assert.equal(s.out.length,0);
});
test('blocked first candidate yields; handoffs stay excluded; per-shop attempts limited and rotating',async t=>{
 const s=workbench(t,{model:()=>handoff}),clicks=[];
 s.holds.a['live:11']='operator';
 for(const uid of ['22','33','44','55'])addBuyer(s,uid,{blocked:uid!=='55',onClick:()=>clicks.push(uid)});
 await s.run();assert.deepEqual(clicks,['22','33','44']);assert.equal(s.requests.length,0);
 await s.run();assert.deepEqual(clicks,['22','33','44','55']);assert.ok(s.holds.a['live:55']);assert.equal(s.requests.length,1);
});
test('a failed switch never drafts for the old bound buyer; next eligible target can proceed this tick',async t=>{
 const s=workbench(t,{model:()=>handoff});assert.ok(s.rooms.a.__sp.open('11',{background:true}).ok);
 s.rooms.a.document.querySelector('.chat-item-box').dataset.needReply='0';
 addBuyer(s,'22',{blocked:true});addBuyer(s,'33');
 await s.run();assert.equal(s.requests.length,1);assert.ok(s.holds.a['live:33']);assert.equal(s.out.length,0);
});
for(const why of ['disabled','operator','workbench','draft','during switch','pending cleared','setting cleared','pending changed id']){
 test('stop before model: '+why,async t=>{
  const s=workbench(t,{settings:{autoReply:why!=='disabled',avoidHuman:false},model:()=>handoff}),w=s.rooms.a,doc=w.document;
  doc.querySelector('.chat-item-box').dataset.needReply='0';
  let clicked=0;
  const row=addBuyer(s,'22',{onClick:()=>{
   clicked++;
   if(why==='during switch')w.setTimeout(()=>s.human.a(),5);
   if(why==='pending cleared')w.setTimeout(()=>{row.dataset.needReply='0';},5);
   if(why==='setting cleared')w.setTimeout(()=>{s.settings.autoReply=false;},5);
   if(why==='pending changed id')w.setTimeout(()=>{doc.querySelector('.message-item').dataset.serverId='new';},5);
  }});
  if(why==='operator')s.human.a();
  if(why==='workbench')await s.y.openChat(key);
  if(why==='draft')doc.querySelector('textarea').value='human draft';
  await s.run();assert.equal(clicked,['disabled','operator','workbench','draft'].includes(why)?0:1);
  assert.equal(s.requests.length,0);assert.equal(s.out.length,0);assert.equal(s.alerts.length,0);
 });
}
for(const why of ['operator','off','status','hold','page']){
 test('discard stale result after model: '+why,async t=>{
  const s=workbench(t,{model:()=>{
   const w=s.rooms.a;
   if(why==='operator')s.human.a();
   if(why==='off')s.settings.autoReply=false;
   if(why==='status')w.document.querySelector('.chat-item-box').dataset.needReply='0';
   if(why==='hold')s.holds.a['live:11']='operator';
   if(why==='page'){delete w.__sp;w.eval(adapter);w.__sp.open('11');}
   return normal;
  }});
  await s.run();assert.equal(s.requests.length,1);assert.equal(s.out.length,0);assert.equal(s.alerts.length,0);
  assert.equal(s.rooms.a.document.querySelector('textarea').value,'');
 });
}

test('same text in a full 60-message sliding window: new mid handled; duplicate and older mids never replay',async t=>{
 const files=new Map(),s=workbench(t,{files}),w=s.rooms.a,doc=w.document,pane=doc.querySelector('main');
 const first=pane.lastChild,original=first.cloneNode(true);
 for(let i=0;i<59;i++){
  const n=first.cloneNode(true);n.dataset.serverId='prior-'+i;n.textContent='prior';n.dataset.role=i%2?'buyer':'seller';pane.insertBefore(n,first);
 }
 const markers=[];w.__sp.markPendingHandled=(uid,mid)=>markers.push([uid,mid]);
 await s.run();assert.equal(s.out.length,1);assert.equal(pane.children.length,61);
 const b2=original.cloneNode(true);b2.dataset.serverId='b2';pane.append(b2);
 await s.run();assert.equal(s.out.length,2);assert.deepEqual(markers,[['11','b1'],['11','b2']]);
 const repeat=b2.cloneNode(true);repeat.textContent='edited body';pane.append(repeat);await s.run();
 pane.append(original);await s.run();assert.equal(s.requests.length,2);assert.equal(s.out.length,2);
 assert.ok(s.receipts.pddHandled('a','live:11','b1'));assert.ok(s.receipts.pddHandled('a','live:11','b2'));
 assert.equal(s.receipts.pddHandled('a','live:22','b1'),false);
 const restarted=workbench(t,{files});await restarted.run();assert.equal(restarted.requests.length,0);assert.equal(restarted.out.length,0);
});
test('same mid across shops and conversations stays independent',async t=>{
 const s=workbench(t,{ids:['a','b']});
 s.rooms.b.document.querySelector('.message-item').textContent='test a';
 await s.run();assert.equal(s.out.length,2);
 const row=addBuyer(s,'22'),original=row.onclick;
 row.onclick=()=>{original();const n=s.rooms.a.document.querySelector('.message-item');n.dataset.serverId='b1';n.textContent='test a';};
 await s.run();assert.equal(s.out.length,3);assert.ok(s.receipts.pddHandled('a','live:22','b1'));
});
test('manual send clears draft only with a new, bound receipt',async t=>{
 const s=workbench(t),opened=await s.y.openChat(key);
 await s.y.saveDraft({...key,text:'manual'});
 const result=await s.y.send({...key,text:'manual',pddTail:opened.messages.at(-1)});
 assert.equal(result.confirmed,true);assert.equal(s.receipts.savedDraft('a','live:11'),null);
 assert.ok(s.receipts.pddHandled('a','live:11','b1'));assert.deepEqual(s.out,[['a','manual']]);
});
for(const kind of ['bare success','attempt','uid','mid','page','revision','text','lost IPC','operator','different pane']){
 test('uncertain delivery: '+kind+' preserves draft and hold on restart, no mark or replay',async t=>{
  const files=new Map(),s=workbench(t,{files}),w=s.rooms.a,doc=w.document,adapterSend=w.__sp.send;
  let marked=0;w.__sp.markPendingHandled=()=>{marked++;};
  if(kind==='operator'||kind==='different pane'){
   const button=doc.querySelector('button'),click=button.onclick;
   button.onclick=()=>{click();if(kind==='operator')s.human.a();
    else {const pane=doc.querySelector('main');pane.replaceWith(pane.cloneNode(true));}};
  }
  w.__sp.send=async p=>{
   const result=await adapterSend({...p,timeoutMs:140});
   if(kind==='lost IPC')throw Error('lost acknowledgement');
   if(kind==='bare success')return {ok:true,confirmed:true,submitted:true};
   if(result.receipt)result.receipt[kind]='stale';
   return result;
  };
  await s.run();assert.equal(s.out.length,1);assert.equal(marked,0);
  assert.equal(s.events.some(([,e])=>e==='sent'||e==='auto'),false);
  assert.ok(s.events.some(([,e])=>e==='unconfirmed'));
  const state=s.receipts.view('a');
  assert.ok(state.pddPending['live:11']);assert.ok(state.handoffs['live:11']);assert.equal(state.drafts['live:11'].text,'welcome');
  assert.throws(()=>s.receipts.saveDraft('a','live:11',{text:''}));
  assert.throws(()=>s.receipts.clearDraft('a','live:11'));
  const restarted=workbench(t,{files});await restarted.run();await restarted.run();
  assert.equal(restarted.requests.length,0);assert.equal(restarted.out.length,0);
  assert.ok(restarted.receipts.handoffs('a')['live:11']);assert.equal(restarted.receipts.savedDraft('a','live:11').text,'welcome');
 });
}
test('an outgoing ID confirmed on a previous page cannot confirm a different question',async t=>{
 const files=new Map(),s=workbench(t,{files});await s.run();
 const next=workbench(t,{files});next.rooms.a.document.querySelector('.message-item').dataset.serverId='b2';
 await next.run();assert.equal(next.out.length,1);assert.equal(next.events.some(([,e])=>e==='sent'),false);
 assert.ok(next.receipts.handoffs('a')['live:11']);
});
test('legacy in-flight lock with no receipt proof remains held at restart',async t=>{
 const files=new Map(),s=workbench(t,{files});
 const token=s.receipts.beginPddDelivery('a','live:11','pending draft',true);
 assert.ok(token);assert.equal(s.receipts.settlePddDelivery('a','live:11',token,{ok:true,confirmed:true,submitted:true}),false);
 const restarted=workbench(t,{files});await restarted.run();assert.equal(restarted.requests.length,0);
 assert.equal(restarted.receipts.savedDraft('a','live:11').text,'pending draft');
});
test('workbench operator intervention during receipt prevents counting the in-flight echo',async t=>{
 const s=workbench(t),w=s.rooms.a,button=w.document.querySelector('button'),click=button.onclick;
 let opened;
 button.onclick=()=>{click();opened=s.y.openChat(key);};
 await s.run();await opened;
 assert.equal(s.out.length,1);assert.ok(s.receipts.handoffs('a')['live:11']);assert.equal(s.events.some(([,k])=>k==='sent'),false);
});

test('多个买家同时等待：从平台数据并行起草，再逐个切换核对后各自送达',async t=>{
 const {page:realPage,UID,OTHER}=require('./pdd-real-page.cjs');
 let inFlight=0,peak=0;
 const lastBuyer=body=>{const text=JSON.stringify(body.messages);const all=[...text.matchAll(/顾客：([^\\]+?)(?:\\n|")/g)];return all.length?all.at(-1)[1]:'';};
 const s=workbench(t,{settings:{welcomeEnabled:false},model:async body=>{
  inFlight++;peak=Math.max(peak,inFlight);await new Promise(r=>setTimeout(r,120));inFlight--;
  return {message:{role:'assistant',content:'回复：'+lastBuyer(body)}};
 }});
 const real=realPage(t,{otherWaiting:true});
 s.rooms.a=real.w;
 await s.run();
 assert.equal(peak,2,'两个买家的草稿应同时起草');
 const chats=real.ctl.state.chatList;
 for(const [uid,question] of [[UID,'这款有现货吗'],[OTHER,'别的买家']]){
  const last=chats.find(c=>c.userInfo.uid===uid).messageList.at(-1);
  assert.equal(last.from.role,'mall_cs',uid);
  assert.equal(last.to.uid,uid,'回复必须发到对应买家');
  assert.equal(last.content,'回复：'+question,uid);
 }
 assert.equal(real.ctl.buttonClicks,0);
 // 已回复的买家不再重复起草或发送。
 const before=s.requests.length;await s.run();assert.equal(s.requests.length,before);
});

test('并行起草期间买家又发了新消息：丢弃旧稿不发送，下一轮按最新消息重新起草',async t=>{
 const {page:realPage,UID}=require('./pdd-real-page.cjs');
 let real;
 const s=workbench(t,{settings:{welcomeEnabled:false},model:async()=>{
  const chat=real.ctl.state.chatList.find(c=>c.userInfo.uid===UID);
  if(chat.messageList.length===3){const m={msg_id:'1765640000004',from:{role:'user',uid:UID},to:{role:'mall_cs'},type:0,content:'还有别的颜色吗',status:'unread'};chat.messageList.push(m);chat.lastMessage=m;real.ctl.render(UID);}
  return {message:{role:'assistant',content:'旧问题的回复'}};
 }});
 real=realPage(t);
 s.rooms.a=real.w;
 await s.run();
 const chat=real.ctl.state.chatList.find(c=>c.userInfo.uid===UID);
 assert.equal(s.requests.length,1,'应已为旧消息起草过一次');
 assert.equal(chat.messageList.at(-1).content,'还有别的颜色吗','起草期间来新消息时不得发送旧稿');
});

// 临时性云端问题：不转人工、不记为已处理、不用欢迎语或知识代替；暂停该店接待并提醒一次，暂停期过后（或重启后）自动重试。
for(const [name,options,reason] of [
 ['daily quota',{model:()=>billingDenial(429,'quota_exceeded')},/额度已用完.*自动恢复/],
 ['network failure',{model:()=>{throw Error('synthetic offline');}},/请检查网络.*自动恢复/]
]){
 test('temporary cloud failure pauses reception without a handoff, then retries: '+name,async t=>{
  const files=new Map(),s=workbench(t,{files,question:'尺码',knowledge:[{id:'size',title:'尺码',body:'标准 M 码',tags:['尺码']}],...options});
  await s.run();await s.run();
  assert.equal(s.requests.length,1,'暂停期内不重复请求');
  assert.equal(s.receipts.handoffs('a')[key.chatId],undefined,'不转人工');
  assert.equal(s.alerts.length,1);assert.match(s.alerts[0].reason,reason);
  assert.equal(s.out.length,0);assert.equal(s.receipts.pddHandled('a',key.chatId,'b1'),false);
  const restarted=workbench(t,{files,model:()=>normal});await restarted.run();
  assert.equal(restarted.requests.length,1,'恢复后自动重试');
  assert.deepEqual(restarted.out,[['a','welcome']],'恢复后按正常流程接待（新会话先发欢迎语）');
 });
}

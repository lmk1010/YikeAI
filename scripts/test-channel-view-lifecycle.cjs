'use strict';
// Actual workbench IPC, preload, browser lifetime and channel UI using dummy Electron views.
// No platform scripts, browser profiles, network connections or local user records.
const {test}=require('node:test'),a=require('node:assert/strict'),{EventEmitter}=require('node:events');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),{JSDOM}=require('jsdom');
const entry=require.resolve('../'+require('../package.json').main);
const source=f=>fs.readFileSync(path.join(__dirname,'..',f),'utf8');
const noop=()=>{},platforms={pdd:{id:'pdd',name:'合成渠道',url:'https://merchant.fixture.invalid/chat',domain:'fixture.invalid'}};
function deferred(){let resolve;return {promise:new Promise(r=>{resolve=r;}),resolve};}
async function until(predicate,message='channel state did not settle'){
 for(let n=0;n<180;n++){if(predicate())return;await new Promise(r=>setTimeout(r,10));}
 a.ok(predicate(),message);
}
function lifecycle(t){
 const groups={},views=[],loads=[],changes=[],dispatch=new EventEmitter(),calls=[];
 const shops={a:{id:'a',name:'合成店 A',platform:'pdd'},b:{id:'b',name:'合成店 B',platform:'pdd'}};
 const sender={mainFrame:{url:''},isDestroyed:()=>false,send:(name,value)=>dispatch.emit(name,{},value)};
 function windowOf(){
  const children=[],w={children,inside:true,localFocuses:0,isDestroyed:()=>false,isFocused:()=>w.inside,getContentSize:()=>[1000,750]};
  w.webContents={...sender,focus:()=>{w.localFocuses++;children.forEach(v=>{v.webContents.focused=false;});}};
  w.contentView={
   addChildView:v=>{if(!children.includes(v))children.push(v);changes.push(['attach',v,w]);},
   removeChildView:v=>{const i=children.indexOf(v);if(i>=0)children.splice(i,1);changes.push(['detach',v,w]);}
  };
  return w;
 }
 const win=windowOf();let owner=win;
 class FakeWC extends EventEmitter{
  constructor(){
   super();this.url='about:blank';this.closed=false;this.focused=false;
   this.navigationHistory={canGoBack:()=>false,canGoForward:()=>false};
   this.session={webRequest:{onBeforeRequest:noop},setPermissionRequestHandler:noop,setPermissionCheckHandler:noop,on:noop};
  }
  isDestroyed(){return this.closed;}
  isFocused(){return this.focused;}
  getURL(){return this.url;}
  setWindowOpenHandler(){}
  async loadURL(url){loads.push(url);this.url=url;this.emit('did-finish-load');}
  close(){this.closed=true;}
  // page source is a placeholder; do not run third-party or platform code here.
  async executeJavaScript(){return 'ok:fixture';}
 }
 class FakeView{
  constructor(){this.webContents=new FakeWC();this.visible=true;this.rect=null;views.push(this);}
  setBounds(bounds){this.rect=bounds;}
  setVisible(value){this.visible=value;}
 }
 const cmod={exports:{}},browserDeps={
  electron:{WebContentsView:FakeView},'./platform/registry':platforms,'./stealth':{applyStealth:async()=>{}},
  './devtools':{attachDevTools:noop},fs:{readFileSync:()=>'(function(){})()'},
  '../injected/presets.json':{},'./workbench-context-menu':{install:noop}
 };
 vm.runInNewContext(source('src/main/workbench-browser.js'),{
  __dirname:path.dirname(entry),URL,module:cmod,process:{platform:process.platform},setTimeout,clearInterval,setInterval:()=>0,
  require:k=>Object.hasOwn(browserDeps,k)?browserDeps[k]:require(k)
 });
 const channels=cmod.exports.createBrowser({ui:()=>owner,getShop:id=>shops[id],namespace:'fixture',mock:false});
 const context={channels,store:{get:id=>shops[id]},locks:new Map(),token:'synthetic-session'};
 const control={gate:null,layoutGate:null,down:false,verifies:0};
 const auth={current:context,assert:c=>{a.equal(c,context);return c;},verify:async()=>{
  control.verifies++;
  if(control.down)throw Error('synthetic auth unavailable');
  const gate=control.gate;
  if(gate){control.gate=null;gate.called.resolve();await gate.release.promise;}
  return context;
 }};
 function delayNext(key='gate'){
  const gate={called:deferred(),release:deferred()};
  a.equal(control[key],null);control[key]=gate;t.after(()=>gate.release.resolve());
  return gate;
 }
 const app={getPath:()=>__dirname,setPath:noop,setAppUserModelId:noop,requestSingleInstanceLock:()=>false,hasSingleInstanceLock:()=>false,commandLine:{appendSwitch:noop},quit:noop,exit:noop};
 const modules={electron:{app,ipcMain:{handle:(k,v)=>{groups[k]=v;}}},'./workbench-bounds':{createGeometryMemory:noop},
  './secure-session-store':{createSessionVault:noop},'./login-account-store':{createLoginAccountStore:noop},
  './account-session':{createAuth:()=>auth},'./login-ipc':{bindLoginHandlers:noop},'./window-controls':{install:noop},
  './window-geometry':{},'./workbench-shops':{},'./workspace':{},'./workbench-browser':cmod.exports,
  './platform/registry':platforms,'./devtools':{attachDevTools:noop},'./shell-url':require('../src/main/shell-url'),
  './stealth':{browserUserAgent:()=>'offline-fixture'},'./notify':{createWebhookNotifier:()=>({send:noop})},'./cloud-billing':{},'./ai':{},'./pdd-diagnostics':require('../src/main/pdd-diagnostics')};
 const runtime=vm.createContext({__dirname:path.dirname(entry),URL,process:{platform:process.platform,env:{}},console:{warn:noop,error:noop},
  setInterval:noop,setTimeout:noop,fakeUI:win,require:k=>{
   if(['node:path','node:url','node:async_hooks'].includes(k))return require(k);
   a.ok(Object.hasOwn(modules,k),'unmocked workbench dependency '+k);return modules[k];
  }});
 vm.runInContext(fs.readFileSync(entry,'utf8'),runtime,{filename:entry});
 vm.runInContext('ui=fakeUI; register()',runtime);
 // Both the native window and its guarded shell events reference the same frame object.
 win.webContents.mainFrame.url=vm.runInContext('shellHref',runtime);
 let y;
 vm.runInNewContext(source('src/preload/preload.js'),{require:k=>{
  a.equal(k,'electron');
  return {contextBridge:{exposeInMainWorld:(name,v)=>{if(name==='yike')y=v;}},ipcRenderer:{
   on:(name,fn)=>dispatch.on(name,fn),removeListener:(name,fn)=>dispatch.removeListener(name,fn),
   invoke:async(name,...args)=>{const call={name,args,done:false};calls.push(call);
    try{const result=await groups[name]({sender:win.webContents,senderFrame:win.webContents.mainFrame},...args);
     if(name==='channel:layout'&&control.layoutGate){const gate=control.layoutGate;control.layoutGate=null;gate.called.resolve();await gate.release.promise;}
     return result;
    }
    finally{call.done=true;}
   }
  }};
 }});
 const dom=new JSDOM(source('src/renderer/index.html'),{runScripts:'outside-only',pretendToBeVisual:true});
 const w=dom.window,doc=w.document,host=doc.querySelector('#channel-host');
 const launch=doc.querySelector('#cb-launch'),collapse=doc.querySelector('#cb-collapse');
 w.yike=y;w.ResizeObserver=class{observe(){}disconnect(){}};
 let r={left:230,top:120,right:970,bottom:680};
 host.getBoundingClientRect=()=>r;host.getClientRects=()=>[r];
 Object.assign(host.dataset,{shopId:'a',active:'true',browserStarted:'false',supported:'true',preview:'false',liveApproved:'true',obscured:'false',channelState:'hidden'});
 for(let node=host;node;node=node.parentElement)node.hidden=false;
 doc.documentElement.dataset.authState='authenticated';
 for(const f of ['src/renderer/shell-channel.js','src/renderer/channel-browser.js'])vm.runInContext(source(f),dom.getInternalVMContext(),{filename:f});
 t.after(()=>{dom.window.close();channels.dispose();});
 function blocksRightArea(){
  const x=460,y=320;
  return win.children.some(v=>v.visible&&v.rect&&v.rect.x<=x&&v.rect.y<=y&&v.rect.x+v.rect.width>x&&v.rect.y+v.rect.height>y);
 }
 function clickLauncher(){
  a.equal(blocksRightArea(),false,'a native child still takes clicks in the launcher area');
  a.equal(launch.closest('[hidden]'),null);a.equal(launch.disabled,false);
  launch.click();
 }
 const layoutCount=()=>calls.filter(x=>x.name==='channel:layout').length;
 const untrustedHide=()=>groups['channel:hide']({sender:{},senderFrame:{url:'https://merchant.fixture.invalid/chat'}});
 return {y,w,doc,host,win,windowOf,setOwner:w=>{owner=w;},views,loads,changes,calls,channels,control,delayNext,layoutCount,untrustedHide,
  launch,collapse,blocksRightArea,clickLauncher,resize:r2=>{r=r2||r;w.dispatchEvent(new w.Event('resize'));}};
}

test('a delayed layout acknowledgement cannot attach after the user presses collapse',async t=>{
 const s=lifecycle(t),gate=s.delayNext('layoutGate');
 s.clickLauncher();await gate.called.promise;
 a.equal(s.win.children.length,1);
 s.collapse.focus();s.collapse.click();
 await until(()=>s.calls.some(x=>x.name==='channel:hide'&&x.done));
 gate.release.resolve();await until(()=>s.calls.some(x=>x.name==='channel:layout'&&x.done));
 a.equal(s.win.children.length,0,'late layout reattached over the launcher');
 a.equal(s.blocksRightArea(),false);
 a.equal(s.doc.activeElement,s.launch);
 s.clickLauncher();await until(()=>s.win.children.length===1);
});

test('collapse detaches and returns focus even during auth failure, and same-shop reopen preserves the live view',async t=>{
 const s=lifecycle(t);s.clickLauncher();
 await until(()=>s.host.dataset.channelState==='ready'&&s.channels.live('a'));
 const view=s.win.children[0],loads=s.loads.length,verifies=s.control.verifies;
 a.equal(s.blocksRightArea(),true);
 await a.rejects(s.untrustedHide(),/仅本地工作台/);a.equal(s.win.children[0],view);
 view.webContents.focused=true;s.control.down=true;
 s.collapse.focus();s.collapse.click();
 await until(()=>s.calls.some(x=>x.name==='channel:hide'&&x.done));
 a.equal(s.control.verifies,verifies,'a local hide should not depend on remote auth');
 a.equal(s.win.children.length,0);a.equal(view.visible,false);a.equal(view.webContents.isDestroyed(),false);
 a.equal(s.win.localFocuses,1);a.equal(s.doc.activeElement,s.launch);
 a.equal(s.channels.live('a'),true);a.equal(await s.channels.run('a','fixture monitoring'), 'ok:fixture');
 s.control.down=false;s.clickLauncher();
 await until(()=>s.host.dataset.channelState==='ready'&&s.win.children[0]===view);
 a.equal(s.loads.length,loads,'reopen must not reload or lose the signed-in page');
});

test('resize and a stale ready event do not reattach the collapsed view',async t=>{
 const s=lifecycle(t);s.clickLauncher();await until(()=>s.host.dataset.channelState==='ready');
 const view=s.win.children[0],gate=s.delayNext('layoutGate');
 s.resize({left:240,top:120,right:970,bottom:680});await gate.called.promise;
 s.doc.body.dataset.sidebarResizing='true';s.doc.dispatchEvent(new s.w.Event('yike:sidebar-drag'));
 await until(()=>s.win.children.length===0);
 s.collapse.click();s.doc.body.dataset.sidebarResizing='false';s.doc.dispatchEvent(new s.w.Event('yike:sidebar-drag'));
 gate.release.resolve();await until(()=>s.calls.filter(x=>x.name==='channel:layout').every(x=>x.done));
 view.webContents.emit('did-finish-load');s.resize();
 await until(()=>s.host.dataset.channelState==='hidden');
 a.equal(s.win.children.length,0);a.equal(s.blocksRightArea(),false);
 const before=s.layoutCount();s.clickLauncher();await until(()=>s.layoutCount()>before&&s.win.children[0]===view);
});

test('official conversation preview is bound to this mounted shop and cannot survive hide/reopen or delayed auth',async t=>{
 const s=lifecycle(t);s.clickLauncher();
 await until(()=>s.host.dataset.channelState==='ready'&&s.channels.live('a'));
 const view=s.win.children[0],waiting=deferred(),asked=deferred();let reads=0;
 view.webContents.executeJavaScript=async expr=>{
  if(!expr.includes('previewCurrentThread'))return 'ok:fixture';
  if(++reads===1){asked.resolve();await waiting.promise;}
  return {ok:true,readOnly:true,chatId:'native-fixture',messages:[{id:'fixture-mid',role:'buyer',text:'合成消息'}]};
 };
 t.after(()=>waiting.resolve());
 await a.rejects(s.y.previewOfficialChat({shopId:'b'}),/当前显示/);
 const old=a.rejects(s.y.previewOfficialChat({shopId:'a'}),/页面已切换/);
 await asked.promise;s.collapse.click();
 await until(()=>s.win.children.length===0);
 s.clickLauncher();await until(()=>s.win.children[0]===view&&s.host.dataset.channelState==='ready');
 waiting.resolve();await old;
 const gate=s.delayNext();
 const stale=s.y.previewOfficialChat({shopId:'a'});await gate.called.promise;
 s.collapse.click();await until(()=>s.win.children.length===0);
 s.clickLauncher();await until(()=>s.win.children[0]===view&&s.host.dataset.channelState==='ready');
 gate.release.resolve();a.equal((await stale).stale,true);a.equal(reads,1);
 const fresh=await s.y.previewOfficialChat({shopId:'a'});
 a.equal(fresh.messages[0].text,'合成消息');a.equal(fresh.messages[0].id,undefined);
});

test('detach removes from the window that owns the child, and never focuses another inactive window',async t=>{
 const s=lifecycle(t);s.clickLauncher();await until(()=>s.host.dataset.channelState==='ready');
 const view=s.win.children[0],replacement=s.windowOf();
 view.webContents.focused=true;s.win.inside=false;s.setOwner(replacement);
 s.collapse.click();await until(()=>s.calls.some(x=>x.name==='channel:hide'&&x.done));
 a.equal(s.win.children.length,0);a.equal(replacement.children.length,0);
 a.equal(s.win.localFocuses,0);a.equal(replacement.localFocuses,0);a.equal(view.webContents.isDestroyed(),false);
});

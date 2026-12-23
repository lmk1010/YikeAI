'use strict';
// The real workbench injector, with a synthetic WebContentsView. No browser session, native permission API or network.
const {test}=require('node:test'),assert=require('node:assert/strict'),{EventEmitter}=require('node:events');
const {JSDOM}=require('jsdom'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const platforms=require('../src/main/platform/registry'),presets=require('../src/injected/presets.json');
const read=file=>fs.readFileSync(path.join(__dirname,'../src',file),'utf8');
const adapter=read('injected/pdd.js'),marker='[data-yike-notice-close]';
const modal='<section role="dialog"><h2>浏览器未开启通知</h2><button id="enable">去开启</button><button id="later"><span>今天不再提示</span></button></section>';
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
function page(t,{html=modal,url=platforms.pdd.url,platform='pdd',native=true,inject=true}={}){
 const w=new JSDOM(html,{url,runScripts:'outside-only',pretendToBeVisual:true}).window;
 t.after(()=>w.close());
 const doc=w.document,clicks={later:0,enable:0,request:0},permissions=Object.freeze({permission:'default',requestPermission:()=>clicks.request++});
 w.Notification=permissions;
 doc.addEventListener('click',e=>{
  if(e.target.closest('#enable'))clicks.enable++;
  if(e.target.closest('#later')){clicks.later++;if(native)e.target.closest('section').remove();}
 });
 function load(){w.__YIKE_PLATFORM=platform;w.__YIKE_SELECTORS=presets[platform]||{};return w.eval(adapter);}
 if(inject)load();
 t.after(()=>{assert.equal(w.Notification,permissions);assert.equal(clicks.request,0);});
 return {w,doc,clicks,load,button:()=>doc.querySelector(marker),
  escape:()=>doc.body.dispatchEvent(new w.KeyboardEvent('keydown',{key:'Escape',bubbles:true,cancelable:true}))};
}
test('registered merchant page loads through workbench-browser: explicit close delegates once and requests no permission',async t=>{
 const tab=page(t,{inject:false}),noop=()=>{},mod={exports:{}};
 let permissionCheck,permissionRequest;
 class View {
  constructor(){
   const wc=this.webContents=new EventEmitter();
   let url='about:blank';
   Object.assign(wc,{session:{webRequest:{onBeforeRequest:noop},on:noop,
     setPermissionCheckHandler:f=>{permissionCheck=f;},setPermissionRequestHandler:f=>{permissionRequest=f;}},
    navigationHistory:{canGoBack:()=>false,canGoForward:()=>false},getURL:()=>url,
    setWindowOpenHandler:noop,isDestroyed:()=>false,close:noop,
    loadURL:async u=>{url=u;wc.emit('did-finish-load');},
    executeJavaScript:async code=>{if(code===adapter||code.startsWith('window.__YIKE_PLATFORM='))return tab.w.eval(code);}
   });
  }
  setVisible(){} setBounds(){}
 }
 const stub={electron:{WebContentsView:View},'./platform/registry':platforms,'../injected/presets.json':presets,
  './stealth':{applyStealth:noop},'./devtools':{attachDevTools:noop},'./workbench-context-menu':{install:noop}};
 vm.runInNewContext(read('main/workbench-browser.js'),{__dirname:path.resolve(__dirname,'../src/main'),URL,process:{platform:process.platform},module:mod,setInterval:()=>0,clearInterval:()=>{},
  require:k=>{if(['node:crypto','node:path','node:url','node:fs'].includes(k))return require(k);assert.ok(Object.hasOwn(stub,k),k);return stub[k];}});
 const frame={isDestroyed:()=>false,isFocused:()=>false,webContents:{send:noop},contentView:{addChildView:noop,removeChildView:noop},getContentSize:()=>[800,600]};
 const channel=mod.exports.createBrowser({ui:()=>frame,getShop:id=>({id,platform:'pdd'}),namespace:'test',mock:false});
 t.after(()=>channel.dispose());
 channel.project({shopId:'s',preview:false,x:0,y:0,width:800,height:600});
 await new Promise(r=>setImmediate(r));
 assert.equal(channel.live('s'),true);assert.ok(tab.button());assert.match(tab.button().title,/今天不再提示/);
 assert.equal(permissionCheck(),false);let granted;permissionRequest(null,'notifications',v=>{granted=v;});assert.equal(granted,false);
 assert.equal(tab.clicks.later,0);tab.button().click();
 assert.equal(tab.clicks.later,1);assert.equal(tab.clicks.enable,0);assert.equal(tab.doc.querySelector('section'),null);
});
test('async Vue dialog and reinjection: only one control; Escape clicks native today once',async t=>{
 const s=page(t,{html:''});s.doc.body.innerHTML=modal.replace('role="dialog"','class="el-dialog"').replace('<h2>','<h2><span>').replace('</h2>','</span></h2>');
 assert.match(s.load(),/^already:/);await sleep(140);
 assert.equal(s.doc.querySelectorAll(marker).length,1);assert.equal(s.clicks.later,0);
 assert.equal(s.escape(),false);s.escape();assert.equal(s.clicks.later,1);assert.equal(s.clicks.enable,0);
});
test('native enable remains solely a user choice; a rejected close never loops or hides the overlay',async t=>{
 const s=page(t,{native:false});s.doc.querySelector('#enable').click();
 assert.equal(s.clicks.enable,1);assert.equal(s.clicks.later,0);
 s.button().click();s.button().click();await sleep(750);
 assert.equal(s.clicks.later,1);assert.equal(s.clicks.enable,1);assert.ok(s.doc.querySelector('section'));
 assert.match(s.doc.querySelector('[role="status"]').textContent,/收起浏览器/);
});
test('the actual action must be unobstructed and current at activation',t=>{
 const s=page(t);s.doc.elementFromPoint=()=>s.doc.body;s.button().click();assert.equal(s.clicks.later,0);
 delete s.doc.elementFromPoint;s.doc.querySelector('#later').disabled=true;s.escape();assert.equal(s.clicks.later,0);
 s.doc.querySelector('#later').disabled=false;s.w.history.replaceState({},'','/chat-merchant/#/login');s.escape();assert.equal(s.clicks.later,0);
});
for(const [name,options] of [
 ['unrelated seller platform',{platform:'jd'}],['other host',{url:'https://example.invalid/chat-merchant/'}],
 ['login',{url:'https://mms.pinduoduo.com/login'}],['verification route',{url:'https://mms.pinduoduo.com/chat-merchant/#/verify'}],
 ['hidden',{html:'<div hidden>'+modal+'</div>'}],['no permission heading',{html:modal.replace('浏览器未开启通知','商家助手')}],
 ['no matching enable action',{html:modal.replace('去开启','确认')}],['no matching dismissal',{html:modal.replace('今天不再提示','稍后提醒')}],
 ['duplicate dismissal',{html:modal.replace('</section>','<button>今天不再提示</button></section>')}],
 ['chat history',{html:'<div class="message-item">'+modal+'</div>'}],['non-dialog text',{html:modal.replace('role="dialog"','')}],
 ['login challenge inside dialog',{html:modal.replace('</section>','<input type="password"></section>')}],
 ['payment confirmation on top',{html:modal+'<aside role="alertdialog"><button>确认支付</button></aside>'}],
 ['unrelated submit on same modal',{html:modal.replace('</section>','<button>确认提交</button></section>')}],
 ['disabled action',{html:modal.replace('id="later"','disabled id="later"')}],
 ['external link',{html:modal.replace('<button id="later">','<a id="later" href="https://example.invalid/">').replace('</span></button>','</span></a>')}]
]){
 test('do not intercept '+name,t=>{
  const s=page(t,options);assert.equal(s.button(),null);assert.equal(s.escape(),true);
  assert.equal(s.clicks.later,0);assert.equal(s.clicks.enable,0);assert.ok(s.doc.querySelector('section'));
 });
}

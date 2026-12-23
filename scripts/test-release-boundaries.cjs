'use strict';
const assert=require('node:assert/strict'),{test}=require('node:test'),fs=require('node:fs'),path=require('node:path'),{JSDOM}=require('jsdom');
const {sameShellUrl}=require('../src/main/shell-url');
test('IPC accepts equivalent shell drive/query encoding and rejects different frames/files',()=>{
 const shell='file:///E:/app/src/renderer/index.html?chrome=windows';
 assert.equal(sameShellUrl('file:///e:/app/src/renderer/index.html?chrome=%77indows#inbox',shell,'win32'),true);
 for(const frame of ['https://invalid.example','file://elsewhere/E:/app/src/renderer/index.html?chrome=windows','file:///E:/app/src/renderer/INDEX.html?chrome=windows','file:///E:/app/src/renderer/index.html?chrome=mac','file:///E:/app/src/renderer/other.html?chrome=windows'])assert.equal(sameShellUrl(frame,shell,'win32'),false,frame);
 assert.equal(sameShellUrl('file:///e:/app/src/renderer/index.html?chrome=windows',shell,'linux'),false);
});
const adapter=fs.readFileSync(path.join(__dirname,'../src/injected/pdd.js'),'utf8');
function platform(t){
 const {window:w}=new JSDOM('<div class="left-panel"><header class="header panel-tab-header"><i class="status online"><ul class="status-box"><li>上线离线说明</li><li>离线</li></ul></i></header></div>',{runScripts:'outside-only'});
 t.after(()=>w.close());w.eval(adapter);return w;
}
test('PDD availability requires confirmation, an exact unique visible option and a native receipt',async t=>{
 const w=platform(t),s=w.__sp,icon=w.document.querySelector('.status'),items=icon.querySelectorAll('li');let n=0;
 items[0].onclick=()=>assert.fail('informational menu item clicked');
 items[1].onclick=()=>{n++;icon.classList.replace('online','offline');};
 assert.equal(s.status().status,'online');assert.equal(s.setStatus({status:'offline'}).ok,false);assert.equal(n,0);
 const dup=items[1].cloneNode(true);items[1].after(dup);assert.equal(s.setStatus({status:'offline',confirm:true}).ok,false);dup.remove();
 items[1].style.display='none';assert.equal(s.setStatus({status:'offline',confirm:true}).ok,false);items[1].style.display='';
 const r=await s.setStatus({status:'offline',confirm:true});assert.equal(r.effective,true);assert.equal(n,1);
});
test('PDD status is never reported successful when the page does not reflect the requested status',async t=>{
 const w=platform(t),res=await w.__sp.setStatus({status:'offline',confirm:true});assert.equal(res.ok,false);
});

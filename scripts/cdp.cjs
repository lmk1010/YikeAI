'use strict';
// 最小 CDP 客户端（开发用）：连接本机标定窗口，执行表达式或模拟输入。
// node scripts/cdp.cjs eval  '<js 表达式>'      页面内求值（awaitPromise，returnByValue）
// node scripts/cdp.cjs evalf <file.js>           从文件读表达式
// node scripts/cdp.cjs type  '<文本>'            向当前焦点插入文本（Input.insertText）
// node scripts/cdp.cjs key   Enter|Backspace     按键
// node scripts/cdp.cjs click <x> <y>             鼠标点击视口坐标
// node scripts/cdp.cjs shot  <out.png>           截图
// node scripts/cdp.cjs targets                   列出页面
// 选择目标：YIKE_CDP_MATCH=子串（默认匹配 jinritemai 页面）
const WebSocket=require('ws'),fs=require('node:fs');
const PORT=process.env.YIKE_PROBE_PORT||'9339',MATCH=process.env.YIKE_CDP_MATCH||'jinritemai';
async function targets(){return (await fetch('http://127.0.0.1:'+PORT+'/json')).json();}
async function main(){
 const [cmd,...args]=process.argv.slice(2);const list=await targets();
 if(cmd==='targets'){for(const t of list)console.log(t.type,t.url.slice(0,160));return;}
 const t=list.find(x=>x.type==='page'&&x.url.includes(MATCH))||list.find(x=>x.type==='page');
 if(!t)throw Error('没有可用页面');
 const ws=new WebSocket(t.webSocketDebuggerUrl,{perMessageDeflate:false});await new Promise((y,n)=>{ws.once('open',y);ws.once('error',n);});
 let id=0;const pending=new Map();ws.on('message',m=>{const d=JSON.parse(m);if(d.id&&pending.has(d.id)){pending.get(d.id)(d);pending.delete(d.id);}});
 const send=(method,params={})=>new Promise(r=>{const i=++id;pending.set(i,r);ws.send(JSON.stringify({id:i,method,params}));});
 try{
  if(cmd==='eval'||cmd==='evalf'){
   const expr=cmd==='evalf'?fs.readFileSync(args[0],'utf8'):args[0];
   const r=await send('Runtime.evaluate',{expression:expr,awaitPromise:true,returnByValue:true,timeout:30000});
   if(r.result?.exceptionDetails)console.log('EXCEPTION',JSON.stringify(r.result.exceptionDetails.exception?.description||r.result.exceptionDetails.text));
   else{const v=r.result?.result?.value;console.log(typeof v==='string'?v:JSON.stringify(v,null,1));}
  }else if(cmd==='type')await send('Input.insertText',{text:args[0]});
  else if(cmd==='key'){const k=args[0],code={Enter:13,Backspace:8,Tab:9,Escape:27}[k]||0;
   for(const type of ['keyDown','keyUp'])await send('Input.dispatchKeyEvent',{type,key:k,code:k,windowsVirtualKeyCode:code,nativeVirtualKeyCode:code});}
  else if(cmd==='click'){const [x,y]=args.map(Number);
   for(const type of ['mousePressed','mouseReleased'])await send('Input.dispatchMouseEvent',{type,x,y,button:'left',clickCount:1});}
  else if(cmd==='shot'){const r=await send('Page.captureScreenshot',{format:'png'});fs.writeFileSync(args[0],Buffer.from(r.result.data,'base64'));console.log('saved',args[0]);}
  else throw Error('未知命令');
 }finally{ws.close();}
}
main().catch(e=>{console.error(e.message);process.exitCode=1;});

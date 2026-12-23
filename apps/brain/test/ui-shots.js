'use strict';
// 截图自查：用本机 Chrome（headless + DevTools 协议）登录演示服务（test/demo-server.js），逐页截深浅色两套图，
// 同时收集控制台报错与 CSP 违规。不属于 npm test。
// 用法：node test/ui-shots.js [输出目录] [基址=http://127.0.0.1:4900] [宽=1440] [高=900]
//   SHOTS=overview,users:drawer 只截指定页；ACTIONS 见 PAGES；SHOT_PACE=毫秒 每张图之间的停顿（默认 2500，避开 auth 限流）。
const {spawn}=require('node:child_process'),{mkdirSync,writeFileSync,mkdtempSync}=require('node:fs'),{join}=require('node:path'),{tmpdir}=require('node:os');
const out=process.argv[2]||join(__dirname,'..','admin-ui','assets-src','shots'),base=process.argv[3]||'http://127.0.0.1:4900';
const W=Number(process.argv[4]||1440),H=Number(process.argv[5]||900);
const CHROME=process.env.CHROME||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
// 每张图之间停顿：每个后台接口都会实时调 auth /v1/me，auth 按来源 IP 限 180 次 / 分钟，连续截图过快会得到 503（auth_unavailable）
const PACE=Number(process.env.SHOT_PACE??2500);

// [文件名, hash, 截图前在页面里执行的脚本（可选）, 是否整页]
const PAGES=[
 ['overview','overview',null,true],
 ['usage','usage',null,true],
 ['users','users',null,true],
 ['users-drawer','users/wang.hao',null,false],
 ['users-create','users',"document.querySelector('[data-act=create]').click()",false],
 ['quota','quota',null,true],
 ['audit','audit',null,true],
 ['settings','settings',null,true],
 ['notifications','overview',"document.querySelector('.top-actions .icon-btn').click()",false],
 ['search','overview',"(()=>{const i=document.querySelector('.top-search input');i.value='wa';i.dispatchEvent(new Event('input'))})()",false],
 ['collapsed','overview',"document.querySelector('.collapse-btn').click()",false],
 // 商业
 ['teams','teams',null,true],
 ['teams-drawer','teams/7e4a0000-0000-4000-8000-000000000001',null,false],
 ['teams-drawer-2','teams/7e4a0000-0000-4000-8000-000000000003',null,false],
 ['teams-create','teams',"document.querySelector('[data-act=create-team]').click()",false],
 ['team-addon','teams/7e4a0000-0000-4000-8000-000000000001',"[...document.querySelectorAll('.drawer .btn')].find(b=>b.textContent.includes('开通附加项')).click()",false],
 ['plans','plans',null,true],
 ['plans-edit','plans',"document.querySelector('.plan-matrix .p-tools .icon-btn').click()",false],
 ['plans-edit-year','plans',"document.querySelectorAll('.plan-matrix .p-tools')[2].querySelector('.icon-btn').click()",false],
 ['ledger','ledger',null,true],
 ['rules','rules',null,true],
 ['rules-welcome-off','rules',"(()=>{document.querySelector('[data-act=welcome-billing]').click();document.querySelector('.rule-adv').open=true})()",true],
 // AI 算力：团队详情（占用 / 电脑登录）、改额度、变更套餐（年付时长）、踢下线确认
 ['teams-drawer-usage','teams/7e4a0000-0000-4000-8000-000000000001',"[...document.querySelectorAll('.drawer-sec h4')].find(x=>x.textContent.startsWith('占用')).scrollIntoView()",false],
 ['teams-drawer-devices','teams/7e4a0000-0000-4000-8000-000000000001',"[...document.querySelectorAll('.drawer-sec h4')].find(x=>x.textContent.startsWith('能力与服务项')).scrollIntoView()",false],
 ['team-limits','teams/7e4a0000-0000-4000-8000-000000000001',"[...document.querySelectorAll('.drawer .btn')].find(b=>b.textContent.includes('自定义额度')).click()",false],
 ['team-plan','teams/7e4a0000-0000-4000-8000-000000000001',"[...document.querySelectorAll('.drawer .btn')].find(b=>b.textContent.includes('变更套餐')).click()",false],
 ['team-kick','teams/7e4a0000-0000-4000-8000-000000000001',"document.querySelector('.drawer [data-act=kick-device]').click()",false],
];

async function main(){
 mkdirSync(out,{recursive:true});
 const port=9300+Math.floor(Math.random()*500),profile=mkdtempSync(join(tmpdir(),'yike-shots-'));
 const chrome=spawn(CHROME,['--headless=new','--remote-debugging-port='+port,'--user-data-dir='+profile,'--hide-scrollbars','--no-first-run','--no-default-browser-check','about:blank'],{stdio:'ignore'});
 let ws;
 try{
  let list;for(let i=0;i<50;i++){try{list=await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();break;}catch{await sleep(200);}}
  const target=list.find(t=>t.type==='page');
  ws=new WebSocket(target.webSocketDebuggerUrl);await new Promise(r=>ws.onopen=r);
  let id=0;const pending=new Map(),logs=[];
  ws.onmessage=e=>{const m=JSON.parse(e.data);if(m.id&&pending.has(m.id)){pending.get(m.id)(m);pending.delete(m.id);}
   if(m.method==='Runtime.exceptionThrown')logs.push('异常 '+m.params.exceptionDetails.exception?.description?.split('\n')[0]);
   if(m.method==='Log.entryAdded'&&m.params.entry.level==='error')logs.push('日志 '+m.params.entry.text);
   if(m.method==='Network.responseReceived'&&m.params.response.status>=400)logs.push('请求 '+m.params.response.status+' '+m.params.response.url.replace(/^https?:\/\/[^/]+/,''));
   if(m.method==='Runtime.consoleAPICalled'&&m.params.type==='error')logs.push('console '+m.params.args.map(a=>a.value??a.description).join(' '));};
  const send=(method,params={})=>new Promise(r=>{const i=++id;pending.set(i,r);ws.send(JSON.stringify({id:i,method,params}));});
  const evaluate=async expr=>(await send('Runtime.evaluate',{expression:expr,awaitPromise:true,returnByValue:true})).result?.result?.value;
  await send('Runtime.enable');await send('Log.enable');await send('Network.enable');await send('Page.enable');
  await send('Emulation.setDeviceMetricsOverride',{width:W,height:H,deviceScaleFactor:1,mobile:W<768});
  const r=await fetch(base+'/v1/login',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({username:'boss.admin',password:'demo-password-2026'})});
  const {token}=await r.json();
  await send('Page.navigate',{url:base+'/admin/'});await sleep(800);
  // 登录页（深浅色）
  const only=process.env.SHOTS?process.env.SHOTS.split(','):null;
  for(const theme of ['light','dark']){
   await send('Emulation.setEmulatedMedia',{features:[{name:'prefers-color-scheme',value:theme},{name:'prefers-reduced-motion',value:'reduce'}]});
   if(!only||only.includes('login')){
    await evaluate("sessionStorage.clear();localStorage.setItem('yike_admin_prefs',JSON.stringify({theme:'system'}));location.hash='';location.reload()");await sleep(900);
    await shot(send,join(out,`login-${theme}.png`),false);
   }
   await evaluate(`sessionStorage.setItem('yike_admin_token',${JSON.stringify(token)});localStorage.setItem('yike_admin_prefs',JSON.stringify({theme:'system'}))`);
   for(const [name,hash,action,full] of PAGES){
    if(only&&!only.includes(name))continue;
    await evaluate(`localStorage.setItem('yike_admin_prefs',JSON.stringify({theme:'system',seenAt:Date.now()-2*86400000}));location.hash='${hash}';location.reload()`);
    await sleep(1600);
    if(action){await evaluate(action);await sleep(700);}
    await shot(send,join(out,`${name}-${theme}.png`),full);
    await sleep(PACE);
   }
  }
  writeFileSync(join(out,'console.txt'),logs.join('\n')+'\n');
  console.log('截图完成：'+out+(logs.length?'（控制台 '+logs.length+' 条错误，见 console.txt）':'（无控制台错误）'));
 }finally{ws?.close();chrome.kill();}
}
async function shot(send,file,full){
 let clip;
 if(full){
  const {result}=await send('Runtime.evaluate',{expression:'Math.max(document.documentElement.scrollHeight,document.body.scrollHeight)',returnByValue:true});
  const height=Math.min(6000,Math.max(H,result.result.value));
  await send('Emulation.setDeviceMetricsOverride',{width:W,height,deviceScaleFactor:1,mobile:W<768});await sleep(500);
  clip={x:0,y:0,width:W,height,scale:1};
 }
 const {result}=await send('Page.captureScreenshot',{format:'png',...(clip?{clip,captureBeyondViewport:true}:{})});
 writeFileSync(file,Buffer.from(result.data,'base64'));
 if(full)await send('Emulation.setDeviceMetricsOverride',{width:W,height:H,deviceScaleFactor:1,mobile:W<768});
}
main().catch(e=>{console.error(e);process.exit(1);});

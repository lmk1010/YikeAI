'use strict';
// 渠道分区的登录 Cookie 必须跨进程重启保留。
//
// 用 Electron 自带的离线协议搭一个不联网的站点，走两轮**独立进程**：
//   第一轮：用 secureSession 配好渠道会话 → 站点写入登录 Cookie → 正常退出（走真实退出路径）
//   第二轮：新进程只靠磁盘上的分区，读 qa_login。
// 第二轮读得到才算通过——这证明的是「登录态跨重启还在」，不是「库里有个 Cookie 文件」。
//
// 用法：npm run test:cookies   （需要 node_modules/electron）
const {spawn}=require('node:child_process');
const os=require('node:os'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');

const HOST='merchant.test.invalid';
const root=path.resolve(__dirname,'..');
const MODE=process.env.YIKE_COOKIE_PROBE;

if(MODE){
 // ---- 子进程：只在 Electron 里跑 ----
 const {app,session}=require('electron');
 const {secureSession}=require(path.join(root,'src/main/channel-view.js'));
 const done=o=>{try{process.stdout.write(JSON.stringify(o))}catch{}app.exit(0)};
 app.whenReady().then(async()=>{
  try{
   const ses=session.fromPartition('persist:yike-cookie-probe');
   secureSession(ses,false); // 与渠道页共用同一份会话加固逻辑
   if(MODE==='write'){
    await ses.cookies.set({url:'https://'+HOST+'/',name:'qa_login',value:'yes',expirationDate:Math.floor(Date.now()/1000)+2592000});
    await ses.cookies.flushStore();
    return done({ok:true,step:'write'});
   }
   const got=await ses.cookies.get({name:'qa_login'});
   return done({ok:true,step:'read',value:got[0]?.value??null});
  }catch(e){done({ok:false,error:String(e?.message||e)})}
 });
 return; // 关键：子进程不要落到下面的编排代码
}

const profile=fs.mkdtempSync(path.join(os.tmpdir(),'yike-cookie-'));
const electron=require('electron');
const run=mode=>new Promise((resolve,reject)=>{
 // 必须清掉 ELECTRON_RUN_AS_NODE：DSH/IDE 的 shell 常带着它，否则 Electron 会退化成纯 Node。
 const env={...process.env,YIKE_COOKIE_PROBE:mode,YIKE_USER_DATA:profile};
 delete env.ELECTRON_RUN_AS_NODE;
 const child=spawn(electron,[__filename],{env,stdio:['ignore','pipe','pipe']});
 let out='',err='';
 child.stdout.on('data',d=>{out+=d});
 child.stderr.on('data',d=>{err+=d});
 const timer=setTimeout(()=>{child.kill('SIGKILL');reject(Error('超时：'+mode))},60000);
 child.on('exit',code=>{
  clearTimeout(timer);
  const line=out.trim().split('\n').filter(Boolean).pop();
  if(!line){reject(Error(mode+' 没有输出（exit '+code+'）：'+err.slice(0,400)));return}
  try{resolve(JSON.parse(line))}catch{reject(Error(mode+' 输出不是 JSON：'+line.slice(0,400)))}
 });
 child.on('error',reject);
});

(async()=>{
 try{
  assert.equal((await run('write')).ok,true,'第一轮写入失败');
  const second=await run('read');
  assert.equal(second.ok,true,second.error);
  assert.equal(second.value,'yes','登录 Cookie 重启后不在了：渠道分区没有真正落盘');
  const third=await run('read');
  assert.equal(third.value,'yes','第二次重启后 Cookie 丢失');
  console.log('全部通过：渠道分区登录 Cookie 跨重启保留');
 }catch(e){
  console.error('失败：'+e.message);process.exitCode=1;
 }finally{
  fs.rmSync(profile,{recursive:true,force:true});
 }
})();

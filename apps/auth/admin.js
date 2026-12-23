'use strict';
const readline=require('node:readline/promises');
const {Writable}=require('node:stream');
const {validName,validPassword,normalize}=require('./store');
const {openConfiguredStore}=require('./configured-store');
function usage(){return '用法：node admin.js create <用户名> [operator|admin]；或 node admin.js <revoke|disable|enable> <用户名>';}
async function main(args=process.argv.slice(2)){
 const [action,raw,role='operator']=args,username=normalize(raw);
 if(!['create','revoke','disable','enable'].includes(action)||!validName(username)||args.length>(action==='create'?3:2)||!['operator','admin'].includes(role))throw Error(usage());
 process.umask(0o077);
 if(action==='create'&&(!process.stdin.isTTY||!process.stderr.isTTY))throw Error('创建账号必须在交互终端输入密码；不接受管道、环境变量或命令行密码。');
 const store=openConfiguredStore();
 try{
  await store.ready();
  if(action!=='create'){await store.manage(username,action);process.stderr.write('账号设置已更新。\n');return;}
  const mute=new Writable({write(_chunk,_encoding,done){done();}});
  const rl=readline.createInterface({input:process.stdin,output:mute,terminal:true,historySize:0});
  const ctrl=new AbortController();rl.once('SIGINT',()=>ctrl.abort());
  async function read(prompt){process.stderr.write(prompt);try{return await rl.question('',{signal:ctrl.signal})}finally{process.stderr.write('\n');}}
  try{
   const a=await read('设置密码（12–128 字符，不回显）：');
   if(!validPassword(a))throw Error('密码长度不符合要求');
   const b=await read('再次输入密码（不回显）：');
   if(a!==b)throw Error('两次密码不一致');
   await store.create(username,a,role);process.stderr.write('账号已创建。\n');
  }finally{rl.close();mute.end();}
 }finally{await store.close();}
}
if(require.main===module)main().catch(e=>{const safe=['账号已存在','账号不存在','两次密码不一致','密码长度不符合要求',usage(),'创建账号必须在交互终端输入密码；不接受管道、环境变量或命令行密码。'];process.stderr.write((safe.includes(e.message)?e.message:'操作未完成，请检查数据目录权限或重试。')+'\n');process.exitCode=1});

'use strict';
// Source checkout launcher for the cloud account endpoint. Does not store or accept credentials.
const {spawn}=require('node:child_process');
const {createHash}=require('node:crypto');
const {homedir}=require('node:os');
const path=require('node:path');
const fs=require('node:fs');
const ROOT=path.resolve(__dirname,'../..');
function origin(input){
  if(!input||input!==input.trim())throw new Error('请传入完整 HTTPS 服务地址，例如 https://203.0.113.10。');
  const u=new URL(input);
  if(u.protocol!=='https:'||!u.hostname||u.username||u.password||u.pathname!=='/'||u.search||u.hash)throw new Error('只接受 HTTPS 主机和可选端口，不接受账号、路径或查询参数。');
  return u.origin;
}
function cleanEnv(source){
  return Object.fromEntries(Object.entries(source).filter(([k])=>!/^(?:YIKE_|SHOP_PILOT_|AUTH_|ELECTRON_(?:RUN_AS_NODE|OVERRIDE_DIST_PATH)$|NODE_(?:OPTIONS|TLS_REJECT_UNAUTHORIZED)$)/i.test(k)));
}
function run(input){
  const endpoint=origin(input);
  const key=createHash('sha256').update(endpoint).digest('hex').slice(0,24);
  const env=cleanEnv(process.env);
  const base=process.platform==='win32'?env.LOCALAPPDATA:process.platform==='darwin'?path.join(homedir(),'Library','Application Support'):env.XDG_CONFIG_HOME||path.join(homedir(),'.config');
  if(!base||!path.isAbsolute(base))throw new Error('找不到当前用户的配置目录。');
  env.YIKE_AUTH_ORIGIN=endpoint;
  env.YIKE_USER_DATA=path.join(base,'YikeAI','Cloud',key);
  const exe=require(path.join(ROOT,'node_modules','electron'));
  if(typeof exe!=='string'||!fs.existsSync(exe))throw new Error('请先在项目根目录使用当前系统的 Node.js 运行 npm ci。');
  console.log('易客云端账号：'+endpoint+'（系统证书验证开启）');
  const child=spawn(exe,[ROOT],{cwd:ROOT,env,stdio:'inherit',shell:false});
  child.once('error',e=>{console.error('启动失败：'+e.message);process.exitCode=1;});
  child.once('exit',code=>{process.exitCode=code??1;});
}
if(require.main===module){
  try{if(process.argv.length>3)throw new Error('用法：node deploy/cloud/start-client.cjs [https://服务地址]，不传则连 prod');run(process.argv[2]||require('../../src/main/account-session').PROD_ORIGIN);}
  catch(e){console.error(e.message);process.exitCode=1;}
}
module.exports={origin,cleanEnv};

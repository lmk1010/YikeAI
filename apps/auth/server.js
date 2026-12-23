'use strict';
const http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const {createHash,timingSafeEqual}=require('node:crypto');
const {validName,normalize,validPassword}=require('./store');
const {openConfiguredStore}=require('./configured-store');
function throttle({now=Date.now,period=60000,globalCap=600,cap=180,peers=1024}={}){
 let global={until:0,count:0};const table=new Map();
 return key=>{const t=now();
  if(t>=global.until)global={until:t+period,count:0};
  if(global.count>=globalCap)return Math.max(1,Math.ceil((global.until-t)/1000));
  global.count++;
  let row=table.get(key);
  if(!row||row.until<=t){
   if(!row&&table.size>=peers){
    for(const [k,v] of table){if(v.until<=t)table.delete(k);}
    if(table.size>=peers)return Math.ceil(period/1000);
   }
   row={until:t+period,count:0};table.set(key,row);
  }
  if(row.count>=cap)return Math.max(1,Math.ceil((row.until-t)/1000));
  row.count++;return 0;
 };
}
function problem(status,code,message){const e=Error(message);return Object.assign(e,{status,code});}
async function body(req){
 if(!/^application\/json(?:\s*;|$)/i.test(req.headers['content-type']||''))throw problem(415,'invalid_type','需要 JSON 请求');
 if(Number(req.headers['content-length']||0)>4096)throw problem(413,'too_large','请求过大');
 let size=0;const data=[];
 for await(const chunk of req){size+=chunk.length;if(size>4096)throw problem(413,'too_large','请求过大');data.push(chunk);}
 let obj;try{obj=JSON.parse(Buffer.concat(data).toString('utf8'));}catch{throw problem(400,'invalid_request','请求格式无效');}
 if(!obj||Array.isArray(obj)||typeof obj!=='object')throw problem(400,'invalid_request','需要 JSON 对象');
 return obj;
}
function createApp({store,now=Date.now,limits={},loginLimits={},maxHashes=2}){
 const limit=throttle({now,...limits}),loginLimit=throttle({now,period:60000,globalCap:60,cap:10,...loginLimits});let hashing=0;
 const server=http.createServer({requestTimeout:10000,headersTimeout:8000,keepAliveTimeout:3000,maxHeaderSize:8192},async(req,res)=>{
  const send=(status,obj,other={})=>{res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff',...other});res.end(JSON.stringify(obj));};
  const busy=seconds=>send(429,{error:{code:'rate_limited',message:'请求过多，请稍后重试'}},{'Retry-After':String(seconds)});
  try{
   const peer=req.socket.remoteAddress||'unknown';const wait=limit(peer);if(wait)return busy(wait);
   if(req.method==='GET'&&req.url==='/healthz'){
    try{await store.ready();return send(200,{ok:true,service:'yike-auth'});}
    catch{return send(503,{ok:false,service:'yike-auth'});}
   }
   if(req.method==='POST'&&req.url==='/v1/login'){
    const wait=loginLimit(peer);if(wait)return busy(wait);
    const obj=await body(req);
    if(!validName(normalize(obj.username))||!validPassword(obj.password))throw problem(401,'invalid_credentials','用户名或密码不正确');
    if(hashing>=maxHashes)return busy(1);hashing++;
    let session;try{session=await store.login(obj.username,obj.password)}finally{hashing--;}
    if(!session)throw problem(401,'invalid_credentials','用户名或密码不正确');
    return send(200,session);
   }
   // 用户自助改密：Bearer + {oldPassword,newPassword}；成功后撤销该账号其他会话，当前令牌保留。
   if(req.method==='POST'&&req.url==='/v1/password'){
    const wait=loginLimit(peer);if(wait)return busy(wait);
    const match=/^Bearer ([A-Za-z0-9_-]{43})$/i.exec(req.headers.authorization||'');
    if(!match||!await store.current(match[1]))throw problem(401,'invalid_session','请重新登录');
    const obj=await body(req);
    if(!validPassword(obj.newPassword))throw problem(400,'invalid_request','新密码需为 12–128 个字符');
    if(typeof obj.oldPassword!=='string')throw problem(400,'invalid_request','请填写旧密码');
    if(obj.oldPassword===obj.newPassword)throw problem(400,'invalid_request','新密码不能与旧密码相同');
    if(hashing>=maxHashes)return busy(1);hashing++;
    let result;try{result=await store.changePassword(match[1],obj.oldPassword,obj.newPassword);}finally{hashing--;}
    if(result==='invalid_session')throw problem(401,'invalid_session','请重新登录');
    if(result!=='ok')throw problem(403,'wrong_password','旧密码不正确');
    return send(200,{ok:true});
   }
   if((req.method==='GET'&&req.url==='/v1/me')||(req.method==='POST'&&req.url==='/v1/logout')){
    const match=/^Bearer ([A-Za-z0-9_-]{43})$/i.exec(req.headers.authorization||'');
    const session=match?await store.current(match[1]):null;
    if(!session)throw problem(401,'invalid_session','请重新登录');
    if(req.url==='/v1/logout'){if(!await store.logout(match[1]))throw problem(401,'invalid_session','请重新登录');return send(200,{ok:true});}
    // 滑动续期：验证通过的会话顺延到期时间，正在使用的账号重启后不必重新登录。
    if(!store.renew)return send(200,session);
    const renewed=await store.renew(match[1]);
    if(!renewed)throw problem(401,'invalid_session','请重新登录');
    return send(200,{...session,expiresAt:renewed});
   }
   return send(404,{error:{code:'not_found',message:'接口不存在'}});
  }catch(e){if(res.destroyed||res.headersSent)return;
   const status=e.status||500;send(status,{error:{code:e.code&&e.status?e.code:'server_error',message:e.status?e.message:'请求暂时无法完成'}});
  }
 });
 server.maxConnections=64;
 return server;
}
// ---- 内网管理接口：只给 brain（易客后台）调用 ----
// 独立端口（默认 4817），不与公网路由共用监听器；gateway 不代理 /internal/。
// 每个请求必须携带 X-Yike-Internal-Token（与 /etc/yike-cloud/secrets/internal_admin_token 相同）。
// 带反向代理痕迹（Forwarded / X-Forwarded-*）的请求一律拒绝，防止误配代理后被公网触达。
const INTERNAL_USER=/^\/internal\/admin\/users\/([a-z0-9][a-z0-9._-]{2,47})\/(enable|disable|revoke|password)$/;
function createInternalApp({store,token,maxHashes=2}){
 if(typeof token!=='string'||token.length<32)throw Error('内网管理密钥无效（至少 32 字符）');
 const expected=createHash('sha256').update(token).digest();let hashing=0;
 const allowed=v=>typeof v==='string'&&v.length<=512&&timingSafeEqual(createHash('sha256').update(v).digest(),expected);
 const server=http.createServer({requestTimeout:10000,headersTimeout:8000,keepAliveTimeout:3000,maxHeaderSize:8192},async(req,res)=>{
  const send=(status,obj)=>{res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});res.end(JSON.stringify(obj));};
  try{
   if(req.headers.forwarded||req.headers['x-forwarded-for']||req.headers['x-forwarded-proto']||req.headers['x-real-ip'])throw problem(403,'forbidden','拒绝访问');
   if(!allowed(req.headers['x-yike-internal-token']))throw problem(403,'forbidden','拒绝访问');
   const url=req.url||'';
   const withHash=async fn=>{if(hashing>=maxHashes)throw problem(429,'rate_limited','请求过多，请稍后重试');hashing++;try{return await fn();}finally{hashing--;}};
   if(req.method==='GET'&&url==='/internal/admin/users')return send(200,{users:await store.listUsers()});
   if(req.method==='POST'&&url==='/internal/admin/users'){
    const obj=await body(req),username=normalize(obj.username),role=obj.role??'operator';
    if(!validName(username))throw problem(400,'invalid_request','用户名需为 3–48 位字母、数字、点、下划线或短横线，首字符为字母或数字');
    if(!validPassword(obj.password))throw problem(400,'invalid_request','密码需为 12–128 个字符');
    if(!['operator','admin'].includes(role))throw problem(400,'invalid_request','角色无效');
    try{return send(201,{user:await withHash(()=>store.create(username,obj.password,role))});}
    catch(e){if(e.message==='账号已存在')throw problem(409,'user_exists','账号已存在');throw e;}
   }
   const m=req.method==='POST'&&INTERNAL_USER.exec(url);
   if(m){
    const [,username,action]=m;
    try{
     if(action==='password'){
      const obj=await body(req);
      if(!validPassword(obj.password))throw problem(400,'invalid_request','密码需为 12–128 个字符');
      await withHash(()=>store.resetPassword(username,obj.password));
     }else await store.manage(username,action);
    }catch(e){if(e.message==='账号不存在')throw problem(404,'user_not_found','账号不存在');throw e;}
    return send(200,{ok:true});
   }
   return send(404,{error:{code:'not_found',message:'接口不存在'}});
  }catch(e){if(res.destroyed||res.headersSent)return;
   if(!e.status)console.error('[auth] 内网管理接口错误',e?.code||e?.name||'error');
   send(e.status||500,{error:{code:e.code&&e.status?e.code:'server_error',message:e.status?e.message:'请求暂时无法完成'}});
  }
 });
 server.maxConnections=16;
 return server;
}
function readInternalToken(file){
 if(!path.isAbsolute(file))throw Error('AUTH_INTERNAL_TOKEN_FILE 须为绝对路径');
 const raw=fs.readFileSync(file);if(raw.length>4096)throw Error('内网管理密钥文件过大');
 const token=raw.toString('utf8').trim();
 if(token.length<32||/\s/.test(token))throw Error('内网管理密钥文件内容无效（至少 32 字符）');
 return token;
}
if(require.main===module){
 process.umask(0o077);
 const port=Number(process.env.AUTH_PORT||4815),host=process.env.AUTH_HOST||'127.0.0.1';
 if(!Number.isInteger(port)||port<1||port>65535||!['127.0.0.1','::1','0.0.0.0'].includes(host))throw Error('AUTH_HOST 或 AUTH_PORT 无效');
 const store=openConfiguredStore(),server=createApp({store});
 let internal=null;
 if(process.env.AUTH_INTERNAL_TOKEN_FILE){
  const iport=Number(process.env.AUTH_INTERNAL_PORT||4817);
  if(!Number.isInteger(iport)||iport<1||iport>65535||iport===port)throw Error('AUTH_INTERNAL_PORT 无效');
  internal=createInternalApp({store,token:readInternalToken(process.env.AUTH_INTERNAL_TOKEN_FILE)});
  internal.listen(iport,host,()=>console.log('易客账号内网管理接口已启动'));
 }
 for(const sig of ['SIGINT','SIGTERM'])process.once(sig,()=>{internal?.close();server.close(async()=>{await store.close();process.exitCode=0;});});
 server.listen(port,host,()=>console.log('易客账号服务已启动'));
}
module.exports={createApp,createInternalApp,throttle};

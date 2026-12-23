'use strict';
// 易客云端「大脑」：对话 AI 代理（DeepSeek，OpenAI 兼容）、每用户额度、调用记录。
// 原则：密钥只在本进程内存里；不记录、不返回对话内容；上游错误只给出中文概述。
const http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const {createHash}=require('node:crypto');
const {openConfiguredStore}=require('./configured-store');
const {createAdmin,createAuthAdminClient}=require('./admin');
const {createBilling}=require('./billing');

// maxBody：带图片时整个请求体上限 6 MiB（与网关一致）；不带图片时仍按 256 KiB（maxTextBody）。
// 图片只接受 data URL（不接受外链，防 SSRF），单张解码后 ≤1.5 MiB，每次请求 ≤3 张；图片字节不计入 maxChars。
const LIMITS=Object.freeze({maxMessages:40,maxChars:24000,maxTools:12,maxToolsJson:24000,maxTemperature:0.7,defaultTemperature:0.3,maxTokens:600,upstreamMs:25000,
 maxBody:6*1024*1024,maxTextBody:256*1024,maxImages:3,maxImageBytes:1.5*1024*1024,maxParts:16});
const PURPOSES=new Set(['reply','triage','summary','welcome']); // welcome：欢迎语走模型（按次计费，受「欢迎语计费」开关控制）
const ROLES=new Set(['system','user','assistant','tool']);
const TOOL_NAME=/^[A-Za-z0-9_-]{1,64}$/;
const DAY=86400000,TZ_OFFSET=8*3600000; // 额度按北京时间自然日重置

function problem(status,code,message,headers){const e=Error(message);return Object.assign(e,{status,code,headers});}
const isObj=v=>!!v&&typeof v==='object'&&!Array.isArray(v);
function dayWindow(t){const start=Math.floor((t+TZ_OFFSET)/DAY)*DAY-TZ_OFFSET;return {start,resetAt:start+DAY};}

async function readJson(req,max,meta={}){
 if(!/^application\/json(?:\s*;|$)/i.test(req.headers['content-type']||''))throw problem(415,'invalid_type','需要 JSON 请求');
 if(Number(req.headers['content-length']||0)>max)throw problem(413,'too_large','请求过大');
 let size=0;const data=[];
 for await(const chunk of req){size+=chunk.length;if(size>max)throw problem(413,'too_large','请求过大');data.push(chunk);}
 meta.size=size;
 let obj;try{obj=JSON.parse(Buffer.concat(data).toString('utf8'));}catch{throw problem(400,'invalid_request','请求格式无效');}
 if(!isObj(obj))throw problem(400,'invalid_request','需要 JSON 对象');
 return obj;
}

// ---- 图片：只收 data:image/(jpeg|png|webp);base64,...，并核对文件头与声明类型一致 ----
const DATA_URL=/^data:image\/(jpeg|png|webp);base64,/;
const MAGIC={jpeg:b=>b[0]===0xff&&b[1]===0xd8&&b[2]===0xff,
 png:b=>b.subarray(0,8).equals(Buffer.from([0x89,0x50,0x4e,0x47,0x0d,0x0a,0x1a,0x0a])),
 webp:b=>b.subarray(0,4).toString('latin1')==='RIFF'&&b.subarray(8,12).toString('latin1')==='WEBP'};
function cleanImageUrl(url){
 const bad=()=>problem(400,'invalid_image','图片只支持 data:image/jpeg、png、webp 的 base64 数据，不支持网络链接');
 if(typeof url!=='string')throw bad();
 const m=DATA_URL.exec(url);if(!m)throw bad();
 const b64=url.slice(m[0].length);
 // 先按长度估算解码后字节数，超限直接拒绝，避免对超大字符串做正则
 const pad=b64.endsWith('==')?2:b64.endsWith('=')?1:0,bytes=b64.length/4*3-pad;
 if(b64.length%4===0&&bytes>LIMITS.maxImageBytes)throw problem(400,'limit_exceeded','单张图片超过 1.5MB，请压缩后再发');
 if(!b64.length||b64.length%4||!/^[A-Za-z0-9+/]+={0,2}$/.test(b64))throw bad();
 if(!MAGIC[m[1]](Buffer.from(b64.slice(0,16),'base64')))throw problem(400,'invalid_image','图片内容与声明的格式不符');
 return url;
}
// user 消息的多段内容：[{type:'text',text},{type:'image_url',image_url:{url}}]。返回清洗后的数组与文本字符数、图片数。
function cleanParts(parts){
 if(!parts.length||parts.length>LIMITS.maxParts)throw problem(400,'invalid_request','消息内容分段数量无效');
 let chars=0,images=0;
 const out=parts.map(p=>{
  if(isObj(p)&&p.type==='text'&&typeof p.text==='string'){chars+=p.text.length;return {type:'text',text:p.text};}
  if(isObj(p)&&p.type==='image_url'&&isObj(p.image_url)){images++;return {type:'image_url',image_url:{url:cleanImageUrl(p.image_url.url)}};}
  throw problem(400,'invalid_request','消息内容分段仅支持 text 与 image_url');
 });
 return {parts:out,chars,images};
}

// ---- 参数校验：只转发白名单字段 ----
function cleanToolCalls(list){
 if(!Array.isArray(list)||!list.length||list.length>LIMITS.maxTools)throw problem(400,'invalid_request','tool_calls 格式无效');
 return list.map(c=>{
  const fn=c?.function;
  if(!isObj(c)||typeof c.id!=='string'||!c.id||c.id.length>128||!isObj(fn)||typeof fn.name!=='string'||!TOOL_NAME.test(fn.name)||typeof fn.arguments!=='string')
   throw problem(400,'invalid_request','tool_calls 格式无效');
  return {id:c.id,type:'function',function:{name:fn.name,arguments:fn.arguments}};
 });
}
function cleanMessages(list){
 if(!Array.isArray(list)||!list.length)throw problem(400,'invalid_request','messages 不能为空');
 if(list.length>LIMITS.maxMessages)throw problem(400,'limit_exceeded','消息条数超过上限（'+LIMITS.maxMessages+' 条）');
 let chars=0,images=0;
 const out=list.map(m=>{
  if(!isObj(m)||!ROLES.has(m.role))throw problem(400,'invalid_request','消息角色无效');
  const msg={role:m.role};
  if(m.role==='assistant'&&m.tool_calls!=null){
   msg.tool_calls=cleanToolCalls(m.tool_calls);
   for(const c of msg.tool_calls)chars+=c.function.arguments.length;
   if(m.content!=null&&typeof m.content!=='string')throw problem(400,'invalid_request','消息内容需为文本');
   msg.content=m.content??null;
  }else if(m.role==='user'&&Array.isArray(m.content)){
   const c=cleanParts(m.content);
   images+=c.images;if(images>LIMITS.maxImages)throw problem(400,'limit_exceeded','每次最多发送 '+LIMITS.maxImages+' 张图片');
   msg.content=c.parts;chars+=c.chars;
  }else{
   if(typeof m.content!=='string')throw problem(400,'invalid_request','消息内容需为文本');
   msg.content=m.content;
  }
  if(m.role==='tool'){
   if(typeof m.tool_call_id!=='string'||!m.tool_call_id||m.tool_call_id.length>128)throw problem(400,'invalid_request','工具结果缺少 tool_call_id');
   msg.tool_call_id=m.tool_call_id;
  }
  if(typeof msg.content==='string')chars+=msg.content.length;
  return msg;
 });
 if(chars>LIMITS.maxChars)throw problem(400,'limit_exceeded','对话内容超过上限（'+LIMITS.maxChars+' 字符）');
 return {messages:out,images};
}
function cleanTools(list){
 if(list==null)return undefined;
 if(!Array.isArray(list))throw problem(400,'invalid_request','tools 格式无效');
 if(list.length>LIMITS.maxTools)throw problem(400,'limit_exceeded','工具数量超过上限（'+LIMITS.maxTools+' 个）');
 if(!list.length)return undefined;
 const names=new Set();
 const out=list.map(t=>{
  const fn=t?.function;
  if(!isObj(t)||t.type!=='function'||!isObj(fn)||typeof fn.name!=='string'||!TOOL_NAME.test(fn.name)||names.has(fn.name))throw problem(400,'invalid_request','工具定义无效');
  if(fn.description!=null&&(typeof fn.description!=='string'||fn.description.length>1024))throw problem(400,'invalid_request','工具说明无效');
  if(fn.parameters!=null&&!isObj(fn.parameters))throw problem(400,'invalid_request','工具参数定义无效');
  names.add(fn.name);
  const f={name:fn.name};if(fn.description!=null)f.description=fn.description;if(fn.parameters!=null)f.parameters=fn.parameters;
  return {type:'function',function:f};
 });
 if(JSON.stringify(out).length>LIMITS.maxToolsJson)throw problem(400,'limit_exceeded','工具定义过大');
 return out;
}
function cleanShopId(v){
 if(v==null||v==='')return null;
 if(typeof v!=='string'||v.length>64||/[\u0000-\u001f\u007f]/.test(v))throw problem(400,'invalid_request','shopId 无效');
 return v;
}
function clamp(v,lo,hi,dflt){return typeof v==='number'&&Number.isFinite(v)?Math.min(hi,Math.max(lo,v)):dflt;}
function validateChat(obj){
 if(!PURPOSES.has(obj.purpose))throw problem(400,'invalid_request','purpose 需为 reply、triage、summary 或 welcome');
 if(obj.auto!=null&&typeof obj.auto!=='boolean')throw problem(400,'invalid_request','auto 需为布尔值');
 const {messages,images}=cleanMessages(obj.messages);
 return {messages,images,tools:cleanTools(obj.tools),purpose:obj.purpose,shopId:cleanShopId(obj.shopId),auto:obj.auto===true,
  temperature:clamp(obj.temperature,0,LIMITS.maxTemperature,LIMITS.defaultTemperature),max_tokens:Math.round(clamp(obj.max_tokens,1,LIMITS.maxTokens,LIMITS.maxTokens))};
}

// ---- 鉴权：调账号服务 /v1/me，按令牌摘要缓存（≤60 秒，且不超过会话到期） ----
function createAuthVerifier({origin,fetch,now,ttlMs=60000,max=5000}){
 const cache=new Map();
 function remember(key,user,until){
  if(cache.size>=max){const t=now();for(const [k,v] of cache)if(v.until<=t)cache.delete(k);}
  if(cache.size>=max)cache.delete(cache.keys().next().value);
  cache.set(key,{user,until});
 }
 // fresh=true：跳过缓存直接问 auth（后台管理每次都实时校验角色与会话）
 return async function verify(token,{fresh=false}={}){
  const key=createHash('sha256').update(token).digest('hex'),t=now(),hit=cache.get(key);
  if(!fresh&&hit&&hit.until>t)return hit.user;
  if(hit)cache.delete(key);
  let res,data;
  try{
   res=await fetch(origin+'/v1/me',{headers:{authorization:'Bearer '+token},redirect:'error',signal:AbortSignal.timeout(4000)});
   if(res.status===401){remember(key,null,t+ttlMs);return null;}
   if(!res.ok)throw Error('auth-status');
   data=await res.json();
  }catch{throw problem(503,'auth_unavailable','账号服务暂时不可用，请稍后重试');}
  const u=data?.user;
  if(!isObj(u)||typeof u.id!=='string'||!u.id||u.id.length>36)throw problem(503,'auth_unavailable','账号服务暂时不可用，请稍后重试');
  const user={id:u.id,username:String(u.username??''),role:String(u.role??'')};
  const exp=Number(data.expiresAt);
  remember(key,user,Math.min(t+ttlMs,Number.isFinite(exp)&&exp>t?exp:t+ttlMs));
  return user;
 };
}

// ---- 每用户每分钟请求数（固定窗口，表大小有界） ----
function perMinute({now,cap,period=60000,peers=10000}){
 const table=new Map();
 return key=>{
  const t=now();let row=table.get(key);
  if(!row||row.until<=t){
   if(!row&&table.size>=peers){for(const [k,v] of table)if(v.until<=t)table.delete(k);if(table.size>=peers)return Math.ceil(period/1000);}
   row={until:t+period,count:0};table.set(key,row);
  }
  if(row.count>=cap)return Math.max(1,Math.ceil((row.until-t)/1000));
  row.count++;return 0;
 };
}

// ---- 上游调用 ----
function cleanUpstream(data,model){
 const msg=data?.choices?.[0]?.message;
 if(!isObj(msg))throw problem(502,'upstream_invalid','模型服务返回异常，请稍后重试');
 const content=typeof msg.content==='string'?msg.content:null;
 let toolCalls;
 if(Array.isArray(msg.tool_calls)&&msg.tool_calls.length){
  toolCalls=msg.tool_calls.filter(c=>isObj(c?.function)&&typeof c.function.name==='string').slice(0,LIMITS.maxTools)
   .map(c=>({id:String(c.id??''),type:'function',function:{name:c.function.name,arguments:typeof c.function.arguments==='string'?c.function.arguments:'{}'}}));
 }
 if(content==null&&!toolCalls?.length)throw problem(502,'upstream_invalid','模型服务返回异常，请稍后重试');
 const n=v=>Number.isSafeInteger(v)&&v>=0?v:0;
 const message={role:'assistant',content};if(toolCalls?.length)message.tool_calls=toolCalls;
 return {message,usage:{prompt_tokens:n(data.usage?.prompt_tokens),completion_tokens:n(data.usage?.completion_tokens)},model};
}

function createApp({store,authOrigin='http://auth:4815',deepseekBase='https://api.deepseek.com/v1',deepseekKey='',model='deepseek-chat',
 dailyTokens=200000,perMinuteCap=30,rechargeUrl,internalAdminOrigin='',internalAdminToken='',adminPerMinute=120,uiDir=path.join(__dirname,'admin-ui'),perUserConcurrent=4,globalConcurrent=32,upstreamMs=LIMITS.upstreamMs,fetch=globalThis.fetch,now=Date.now,log=console}){
 const base=String(deepseekBase).replace(/\/+$/,'');
 const verify=createAuthVerifier({origin:String(authOrigin).replace(/\/+$/,''),fetch,now});
 const minute=perMinute({now,cap:perMinuteCap});
 const inflight=new Map();let active=0;

 async function upstream(payload){
  let res;
  try{
   res=await fetch(base+'/chat/completions',{method:'POST',redirect:'error',signal:AbortSignal.timeout(upstreamMs),
    headers:{'content-type':'application/json',accept:'application/json',authorization:'Bearer '+deepseekKey},body:JSON.stringify(payload)});
   if(res.status===429)throw problem(503,'upstream_busy','模型服务繁忙，请稍后重试',{'Retry-After':'5'});
   if(!res.ok)throw problem(502,'upstream_error','模型服务暂时不可用，请稍后重试');
   return cleanUpstream(await res.json(),model);
  }catch(e){
   if(e.status)throw e;
   if(e.name==='TimeoutError'||e.name==='AbortError')throw problem(504,'upstream_timeout','模型服务响应超时，请稍后重试');
   throw problem(502,'upstream_error','模型服务暂时不可用，请稍后重试');
  }finally{
   // 未读完的响应体要释放连接；不读取其内容
   if(res&&!res.bodyUsed)res.body?.cancel().catch(()=>{});
  }
 }

 async function authenticate(req,opts){
  const m=/^Bearer ([A-Za-z0-9_-]{43})$/.exec(req.headers.authorization||'');
  const user=m?await verify(m[1],opts):null;
  if(!user)throw problem(401,'invalid_session','请重新登录');
  return user;
 }

 async function quota(user){
  const t=now(),{start,resetAt}=dayWindow(t);
  // 后台可为单个用户覆盖每日上限（yike_ai_quota）；没有覆盖时用 BRAIN_DAILY_TOKENS
  let used,override;try{[used,override]=await Promise.all([store.usedTokens(user.id,start),store.quotaFor(user.id)]);}catch(e){log.error('[brain] 读取用量失败',e?.code||e?.name||'error');throw problem(503,'store_unavailable','用量服务暂时不可用，请稍后重试');}
  return {usedTokens:used,limitTokens:override??dailyTokens,resetAt,retryAfter:Math.max(1,Math.ceil((resetAt-t)/1000))};
 }

 async function chat(req,user){
  const wait=minute(user.id);
  if(wait)throw problem(429,'rate_limited','请求过于频繁，请稍后重试',{'Retry-After':String(wait)});
  const meta={},input=validateChat(await readJson(req,LIMITS.maxBody,meta));
  // 不带图片的请求维持原 256 KiB 上限；只有带图片的请求能用到 6 MiB
  if(!input.images&&meta.size>LIMITS.maxTextBody)throw problem(413,'too_large','请求过大');
  if(!deepseekKey)throw problem(503,'ai_unavailable','AI 服务尚未配置，请联系管理员');
  const q=await quota(user);
  if(q.usedTokens>=q.limitTokens)throw problem(429,'quota_exceeded','今日 AI 额度已用完，将于次日 0 点（北京时间）重置',{'Retry-After':String(q.retryAfter)});
  // 算力计费：团队状态、电脑登记（X-Yike-Device）、套餐能力开关、余额 ≥ 预估（不足 402 points_insufficient）。每日 token 上限仍作为安全阈值保留在上面。
  const bill=await billing.authorize(user,input,{deviceKey:deviceOf(req)});
  const mine=inflight.get(user.id)||0;
  if(mine>=perUserConcurrent)throw problem(429,'rate_limited','同时进行的请求过多，请稍后重试',{'Retry-After':'2'});
  if(active>=globalConcurrent)throw problem(503,'busy','AI 服务繁忙，请稍后重试',{'Retry-After':'3'});
  inflight.set(user.id,mine+1);active++;
  const started=now();let result,error;
  try{
   const payload={model,messages:input.messages,temperature:input.temperature,max_tokens:input.max_tokens,stream:false};
   if(input.tools)payload.tools=input.tools;
   result=await upstream(payload);
  }catch(e){error=e;}
  finally{
   active--;const left=(inflight.get(user.id)||1)-1;if(left)inflight.set(user.id,left);else inflight.delete(user.id);
  }
  try{
   await store.record({user_id:user.id,at:started,purpose:input.purpose,shop_id:input.shopId,
    prompt_tokens:result?.usage.prompt_tokens||0,completion_tokens:result?.usage.completion_tokens||0,
    images:input.images,ok:!error,error_code:error?String(error.code||'server_error').slice(0,32):null,latency_ms:Math.min(4294967295,Math.max(0,now()-started))});
  }catch(e){log.error('[brain] 写入用量失败',e?.code||e?.name||'error');}
  if(error){log.error('[brain] 模型调用失败',error.code||'error');throw error;}
  // 只有成功的调用扣次数。points 为兼容字段（单位：次），与 cost 相同
  const b=await billing.chargeCall(bill,user,input,result.usage);
  return {...result,billing:{callId:b.callId,cost:b.points,points:b.points,balance:b.balance}};
 }

 const authAdmin=createAuthAdminClient({origin:String(internalAdminOrigin||'').replace(/\/+$/,''),token:internalAdminToken,fetch,problem});
 // 坐席占用要知道账号是否启用（在 auth），这里缓存 30 秒，避免每次 /v1/billing/me 都拉全量账号
 let usersCache=null;
 const cachedUsers=async()=>{if(usersCache&&usersCache.until>now())return usersCache.users;const users=await authAdmin.listUsers();usersCache={users,until:now()+30000};return users;};
 const billing=createBilling({store,now,log,problem,listUsers:cachedUsers,...(rechargeUrl?{rechargeUrl}:{})});
 const deviceOf=req=>{const v=req.headers['x-yike-device'];return typeof v==='string'&&v?v:null;};
 const admin=createAdmin({store,now,log,dailyTokens,authenticate,readJson,problem,perMinute,uiDir,model,perMinuteCap,
  authAdmin,billing,adminPerMinute});
 const server=http.createServer({requestTimeout:40000,headersTimeout:8000,keepAliveTimeout:3000,maxHeaderSize:8192},async(req,res)=>{
  // raw=true：obj 已是字符串（如 CSV），原样输出
  const send=(status,obj,other={},raw=false)=>{res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff',...other});res.end(raw?obj:JSON.stringify(obj));};
  try{
   const url=(req.url||'').split('?')[0];
   if(req.method==='GET'&&url==='/healthz'){
    try{await store.ready();return send(200,{ok:true,service:'yike-brain'});}
    catch{return send(503,{ok:false,service:'yike-brain'});}
   }
   if(url.startsWith('/v1/ai/')){
    if(url==='/v1/ai/chat'&&req.method==='POST'){const user=await authenticate(req);return send(200,await chat(req,user));}
    if(url==='/v1/ai/quota'&&req.method==='GET'){const user=await authenticate(req);const {usedTokens,limitTokens,resetAt}=await quota(user);return send(200,{usedTokens,limitTokens,resetAt});}
   }
   // 用户侧计费：本团队套餐 / 算力 / 占用，以及店铺、电脑、学习数登记
   if(url.startsWith('/v1/billing/')){
    if(url==='/v1/billing/me'&&req.method==='GET'){const user=await authenticate(req);return send(200,await billing.me(user,{deviceKey:deviceOf(req)}));}
    if(url==='/v1/billing/devices'&&req.method==='GET'){const user=await authenticate(req);return send(200,await billing.devicesOf(user,{deviceKey:deviceOf(req)}));}
    if(url==='/v1/billing/devices'&&req.method==='POST'){const user=await authenticate(req);const r=await billing.registerDevice(user,await readJson(req,4096));return send(r.created?201:200,r);}
    const dm=/^\/v1\/billing\/devices\/([^/]{1,80})$/.exec(url);
    if(dm&&req.method==='DELETE'){const user=await authenticate(req);return send(200,await billing.releaseDevice(user,decodeURIComponent(dm[1])));}
    if(url==='/v1/billing/learning'&&req.method==='GET'){const user=await authenticate(req);return send(200,await billing.learningOf(user));}
    if(url==='/v1/billing/learning'&&req.method==='POST'){const user=await authenticate(req);return send(200,await billing.learn(user,await readJson(req,32768)));}
    if(url==='/v1/billing/learning/remove'&&req.method==='POST'){const user=await authenticate(req);return send(200,await billing.forget(user,await readJson(req,32768)));}
    if(url==='/v1/billing/shops'&&req.method==='GET'){const user=await authenticate(req);return send(200,await billing.shopsOf(user));}
    if(url==='/v1/billing/shops'&&req.method==='POST'){const user=await authenticate(req);const r=await billing.bindShop(user,await readJson(req,4096));return send(r.created?201:200,r);}
    const sm=/^\/v1\/billing\/shops\/([^/]{1,80})$/.exec(url);
    if(sm&&req.method==='DELETE'){const user=await authenticate(req);return send(200,await billing.unbindShop(user,decodeURIComponent(sm[1])));}
   }
   if(url==='/admin'||url.startsWith('/admin/'))return admin.serveStatic(req,res,url);
   if(url.startsWith('/v1/admin/'))return await admin.handle(req,url,send);
   return send(404,{error:{code:'not_found',message:'接口不存在'}});
  }catch(e){
   if(res.destroyed||res.headersSent)return;
   if(!e.status)log.error('[brain] 未处理错误',e?.name||'error');
   send(e.status||500,{error:{code:e.status&&e.code?e.code:'server_error',message:e.status?e.message:'请求暂时无法完成',...(e.status&&e.extra?e.extra:{})}},e.headers||{});
  }
 });
 server.maxConnections=256;
 return server;
}

function readKey(env){
 const file=env.DEEPSEEK_API_KEY_FILE;
 if(!file){console.warn('[brain] 未设置 DEEPSEEK_API_KEY_FILE，/v1/ai/chat 将返回 503');return '';}
 if(!path.isAbsolute(file))throw Error('DEEPSEEK_API_KEY_FILE 须为绝对路径');
 const raw=fs.readFileSync(file);
 if(raw.length>4096)throw Error('密钥文件过大');
 const key=raw.toString('utf8').trim();
 if(!key||/\s/.test(key))throw Error('密钥文件内容无效');
 return key;
}
// 与 auth 共享的内网管理密钥；未配置时后台写操作与账号列表返回 503，AI 接口不受影响。
function readInternalToken(env){
 const file=env.INTERNAL_ADMIN_TOKEN_FILE;
 if(!file){console.warn('[brain] 未设置 INTERNAL_ADMIN_TOKEN_FILE，易客后台不可用');return '';}
 if(!path.isAbsolute(file))throw Error('INTERNAL_ADMIN_TOKEN_FILE 须为绝对路径');
 const raw=fs.readFileSync(file);if(raw.length>4096)throw Error('内网管理密钥文件过大');
 const token=raw.toString('utf8').trim();
 if(token.length<32||/\s/.test(token))throw Error('内网管理密钥文件内容无效（至少 32 字符）');
 return token;
}
function checkBase(value){
 const u=new URL(value);
 const local=['127.0.0.1','localhost','[::1]'].includes(u.hostname);
 if(u.username||u.password||(u.protocol!=='https:'&&!(local&&u.protocol==='http:')))throw Error('DEEPSEEK_BASE 须为 HTTPS 地址（本机测试可用 http://127.0.0.1）');
 return value;
}
function checkRecharge(value){const u=new URL(value);if(u.protocol!=='https:'||u.username||u.password)throw Error('BRAIN_RECHARGE_URL 须为 HTTPS 地址');return u.href;}
function positiveInt(v,dflt,name){if(v==null||v==='')return dflt;const n=Number(v);if(!Number.isSafeInteger(n)||n<1)throw Error(name+' 无效');return n;}

if(require.main===module){
 process.umask(0o077);
 const env=process.env;
 const port=Number(env.BRAIN_PORT||4816),host=env.BRAIN_HOST||'127.0.0.1';
 if(!Number.isInteger(port)||port<1||port>65535||!['127.0.0.1','::1','0.0.0.0'].includes(host))throw Error('BRAIN_HOST 或 BRAIN_PORT 无效');
 const store=openConfiguredStore(env);
 const server=createApp({store,
  authOrigin:env.AUTH_INTERNAL_ORIGIN||'http://auth:4815',
  deepseekBase:checkBase(env.DEEPSEEK_BASE||'https://api.deepseek.com/v1'),
  deepseekKey:readKey(env),
  dailyTokens:positiveInt(env.BRAIN_DAILY_TOKENS,200000,'BRAIN_DAILY_TOKENS'),
  perMinuteCap:positiveInt(env.BRAIN_PER_MINUTE,30,'BRAIN_PER_MINUTE'),
  internalAdminOrigin:env.AUTH_INTERNAL_ADMIN_ORIGIN||'http://auth:4817',
  internalAdminToken:readInternalToken(env),
  rechargeUrl:env.BRAIN_RECHARGE_URL?checkRecharge(env.BRAIN_RECHARGE_URL):undefined});
 for(const sig of ['SIGINT','SIGTERM'])process.once(sig,()=>{server.close(async()=>{await store.close();process.exitCode=0;});});
 server.listen(port,host,()=>console.log('易客大脑服务已启动（用量存储：'+store.kind+'）'));
}
module.exports={createApp,validateChat,dayWindow,LIMITS,DAY,TZ_OFFSET};

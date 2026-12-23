'use strict';
// 易客后台管理：/v1/admin/*（JSON 接口）与 /admin/（静态单页）。
// 鉴权：每个请求都用 Bearer 令牌实时调 auth /v1/me（不走 60 秒缓存），且必须 role=admin。
// 账号写操作经 auth 的内网管理接口（独立端口 + 共享密钥）完成；额度、审计、用量统计在本服务的表里。
const fs=require('node:fs'),path=require('node:path');

const DAY=86400000,TZ_OFFSET=8*3600000; // 与 server.js 相同：按北京时间自然日
const dayIndex=t=>Math.floor((t+TZ_OFFSET)/DAY);
const dateOf=d=>new Date(d*DAY).toISOString().slice(0,10);
const USER_PATH=/^\/v1\/admin\/users\/([a-z0-9][a-z0-9._-]{2,47})\/(enable|disable|revoke|password|quota)$/;
const USER_STATS_PATH=/^\/v1\/admin\/users\/([a-z0-9][a-z0-9._-]{2,47})\/stats$/;
const {LATENCY_EDGES}=require('./store');
const {createBillingAdmin}=require('./admin-billing');
const {ROLES:TEAM_ROLES}=require('./billing');
const PURPOSES=['reply','triage','summary','welcome'];
const validName=s=>typeof s==='string'&&/^[a-z0-9][a-z0-9._-]{2,47}$/.test(s);
const validPassword=s=>typeof s==='string'&&s.length>=12&&s.length<=128&&Buffer.byteLength(s)<=512;
const MAX_DAILY_TOKENS=100000000;
const isObj=v=>!!v&&typeof v==='object'&&!Array.isArray(v);

// ---- 调 auth 内网管理接口 ----
function createAuthAdminClient({origin,token,fetch,problem}){
 const unavailable=()=>problem(503,'auth_unavailable','账号服务暂时不可用，请稍后重试');
 async function call(method,url,json){
  if(!origin||!token)throw problem(503,'admin_unavailable','后台管理未配置内网密钥，请联系运维');
  let res,data;
  try{
   res=await fetch(origin+url,{method,redirect:'error',signal:AbortSignal.timeout(8000),
    headers:{'x-yike-internal-token':token,...(json?{'content-type':'application/json'}:{})},body:json?JSON.stringify(json):undefined});
   data=await res.json().catch(()=>null);
  }catch{throw unavailable();}
  if(res.ok)return data;
  const code=data?.error?.code,message=data?.error?.message;
  // 只透传 auth 的业务错误（参数、账号不存在、重名）；其他一律视为不可用，不暴露内部细节
  if([400,404,409].includes(res.status)&&typeof code==='string'&&/^[a-z_]{1,32}$/.test(code))
   throw problem(res.status,code,typeof message==='string'?message.slice(0,200):'请求无效');
  if(res.status===429)throw problem(429,'rate_limited','账号服务繁忙，请稍后重试',{'Retry-After':'2'});
  throw unavailable();
 }
 return {
  async listUsers(){
   const d=await call('GET','/internal/admin/users');
   if(!Array.isArray(d?.users))throw unavailable();
   return d.users.filter(u=>isObj(u)&&typeof u.id==='string'&&typeof u.username==='string').map(u=>({
    id:u.id,username:u.username,role:u.role==='admin'?'admin':'operator',enabled:u.enabled===true,
    createdAt:Number.isFinite(u.createdAt)?u.createdAt:null,lastLoginAt:Number.isFinite(u.lastLoginAt)?u.lastLoginAt:null,
    activeSessions:Number.isSafeInteger(u.activeSessions)?u.activeSessions:0}));
  },
  async createUser(username,password,role){const d=await call('POST','/internal/admin/users',{username,password,role});if(!isObj(d?.user))throw unavailable();return d.user;},
  async manage(username,action){await call('POST','/internal/admin/users/'+username+'/'+action);},
  async resetPassword(username,password){await call('POST','/internal/admin/users/'+username+'/password',{password});},
 };
}

// ---- 用量聚合 ----
function emptyStat(){return {calls:0,tokens:0,failed:0,latencyMs:0,images:0};}
function addStat(a,r){a.calls+=r.calls;a.tokens+=r.tokens;a.failed+=r.failed;a.latencyMs+=r.latency_ms;a.images+=r.images;return a;}
function finish(a){
 return {calls:a.calls,tokens:a.tokens,failed:a.failed,images:a.images,
  failureRate:a.calls?Math.round(a.failed/a.calls*10000)/10000:0,avgLatencyMs:a.calls?Math.round(a.latencyMs/a.calls):0};
}

// 由延迟分桶计数估算分位数（桶内线性插值；最后一个桶无上界，取其下界）。两种存储分桶一致，结果一致。
function bucketCounts(buckets){
 const counts=new Array(LATENCY_EDGES.length+1).fill(0);
 for(const b of buckets)if(Number.isInteger(b.bucket)&&b.bucket>=0&&b.bucket<counts.length)counts[b.bucket]+=b.calls;
 return counts;
}
function percentile(buckets,p){
 const counts=bucketCounts(buckets),n=counts.reduce((a,b)=>a+b,0);if(!n)return 0;
 const rank=p*n;let cum=0;
 for(let i=0;i<counts.length;i++){
  if(counts[i]&&cum+counts[i]>=rank){
   const lo=i?LATENCY_EDGES[i-1]:0;if(i===LATENCY_EDGES.length)return lo;
   return Math.round(lo+(LATENCY_EDGES[i]-lo)*(rank-cum)/counts[i]);
  }
  cum+=counts[i];
 }
 return LATENCY_EDGES.at(-1);
}
function latencySummary(buckets){
 return {p50:percentile(buckets,0.5),p95:percentile(buckets,0.95),p99:percentile(buckets,0.99),
  buckets:bucketCounts(buckets).map((count,i)=>({from:i?LATENCY_EDGES[i-1]:0,to:i<LATENCY_EDGES.length?LATENCY_EDGES[i]:null,count}))};
}
// 查询参数：只接受白名单内的键；整数参数严格校验
function queryOf(req,allowed,problem){
 const q=new URL(req.url,'http://x').searchParams;
 for(const k of q.keys())if(!allowed.includes(k))throw problem(400,'invalid_request','不支持的参数');
 return q;
}
function intParam(q,name,dflt,lo,hi,problem){
 const raw=q.get(name);if(raw==null)return dflt;
 const n=/^\d{1,4}$/.test(raw)?Number(raw):NaN;
 if(!Number.isSafeInteger(n)||n<lo||n>hi)throw problem(400,'invalid_request',name+' 需为 '+lo+'–'+hi+' 的整数');
 return n;
}
// 静态文件白名单：启动时递归读入 admin-ui（跳过 assets-src 素材源目录与隐藏文件），只服务已知扩展名
const STATIC_TYPES={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8',
 '.svg':'image/svg+xml','.webp':'image/webp','.png':'image/png','.txt':'text/plain; charset=utf-8'};
function loadStatic(dir){
 const files=new Map();
 const walk=(abs,rel,depth)=>{
  let list;try{list=fs.readdirSync(abs,{withFileTypes:true});}catch{return;}
  for(const e of list){
   if(e.name.startsWith('.')||!/^[A-Za-z0-9._-]+$/.test(e.name))continue;
   const r=rel?rel+'/'+e.name:e.name;
   if(e.isDirectory()){if(depth<3&&e.name!=='assets-src'&&e.name!=='node_modules')walk(path.join(abs,e.name),r,depth+1);continue;}
   const type=e.isFile()&&STATIC_TYPES[path.extname(e.name).toLowerCase()];
   if(type)files.set(r,{type,body:fs.readFileSync(path.join(abs,e.name))});
  }
 };
 walk(dir,'',0);
 return files;
}

const VERSION=(()=>{try{return require('./package.json').version;}catch{return null;}})();
function createAdmin({store,now,log,dailyTokens,authenticate,readJson,problem,perMinute,authAdmin,billing,adminPerMinute=120,uiDir,model=null,perMinuteCap=null}){
 const minute=perMinute({now,cap:adminPerMinute});

 // 静态文件启动时读入内存，按相对路径精确匹配（不拼接路径，天然防穿越）
 const files=loadStatic(uiDir);
 const CSP="default-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'; object-src 'none'";
 function serveStatic(req,res,url){
  const headers={'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Content-Security-Policy':CSP,'X-Frame-Options':'DENY','Referrer-Policy':'no-referrer'};
  if(req.method!=='GET'&&req.method!=='HEAD'){res.writeHead(405,{...headers,Allow:'GET, HEAD'});return res.end();}
  if(url==='/admin'){res.writeHead(308,{...headers,Location:'/admin/'});return res.end();}
  const f=files.get(url==='/admin/'?'index.html':url.slice('/admin/'.length));
  if(!f){res.writeHead(404,{...headers,'Content-Type':'text/plain; charset=utf-8'});return res.end('Not found');}
  // 图片与图标可缓存一小时；页面、脚本与样式不缓存，保证升级立即生效
  const cache=f.type.startsWith('image/')?'public, max-age=3600':'no-store';
  res.writeHead(200,{...headers,'Cache-Control':cache,'Content-Type':f.type,'Content-Length':f.body.length});
  return res.end(req.method==='HEAD'?undefined:f.body);
 }

 async function requireAdmin(req){
  const user=await authenticate(req,{fresh:true});
  if(user.role!=='admin')throw problem(403,'forbidden','需要管理员账号');
  const wait=minute('admin:'+user.id);
  if(wait)throw problem(429,'rate_limited','操作过于频繁，请稍后重试',{'Retry-After':String(wait)});
  return user;
 }
 const storeErr=e=>{log.error('[brain] 后台读写失败',e?.code||e?.name||'error');return problem(503,'store_unavailable','数据服务暂时不可用，请稍后重试');};
 async function safe(fn){try{return await fn();}catch(e){if(e.status)throw e;throw storeErr(e);}}

 // 审计：写操作成功后记录；不写密码。审计写失败只记日志，不回滚已完成的操作（跨服务无法原子）。
 async function audit(admin,action,targetUserId,detail){
  try{await store.audit({at:now(),admin_user_id:admin.id,action,target_user_id:targetUserId??null,detail:detail?JSON.stringify(detail).slice(0,1024):null});}
  catch(e){log.error('[brain] 写入审计失败',action,e?.code||e?.name||'error');}
 }
 const biz=createBillingAdmin({store,billing,authAdmin,now,problem,readJson,audit});

 async function findUser(username){
  const users=await authAdmin.listUsers();
  const u=users.find(x=>x.username===username);
  if(!u)throw problem(404,'user_not_found','账号不存在');
  return u;
 }

 async function listUsers(){
  const t=now(),today=dayIndex(t),since=(today-6)*DAY-TZ_OFFSET;
  const [users,rows,quotas,teams]=await Promise.all([authAdmin.listUsers(),safe(()=>store.usageByUserDay(since)),safe(()=>store.listQuotas()),biz.membershipMap()]);
  const q=new Map(quotas.map(x=>[x.user_id,x.daily_tokens]));
  const day=new Map(),week=new Map();
  for(const r of rows){
   addStat(week.get(r.user_id)||week.set(r.user_id,emptyStat()).get(r.user_id),r);
   if(r.day===today)addStat(day.get(r.user_id)||day.set(r.user_id,emptyStat()).get(r.user_id),r);
  }
  return {defaultDailyTokens:dailyTokens,users:users.map(u=>{
   const d=day.get(u.id)||emptyStat(),w=week.get(u.id)||emptyStat(),o=q.has(u.id)?q.get(u.id):null;
   const tm=teams.get(u.id);
   return {...u,todayTokens:d.tokens,todayCalls:d.calls,weekTokens:w.tokens,weekCalls:w.calls,quotaOverride:o,dailyTokens:o??dailyTokens,
    team:tm?{id:tm.teamId,name:tm.teamName,role:tm.role}:null};
  })};
 }

 async function usage(days){
  const t=now(),today=dayIndex(t),first=today-days+1,since=first*DAY-TZ_OFFSET;
  const [users,rows]=await Promise.all([authAdmin.listUsers(),safe(()=>store.usageByUserDay(since))]);
  const names=new Map(users.map(u=>[u.id,u.username]));
  const daily=new Map(),byUser=new Map(),total=emptyStat();
  for(let d=first;d<=today;d++)daily.set(d,emptyStat());
  for(const r of rows){
   if(r.day<first||r.day>today)continue;
   addStat(daily.get(r.day),r);addStat(byUser.get(r.user_id)||byUser.set(r.user_id,emptyStat()).get(r.user_id),r);addStat(total,r);
  }
  const name=id=>names.get(id)??null;
  return {
   days,from:dateOf(first),to:dateOf(today),
   totals:finish(total),
   daily:[...daily].map(([d,a])=>({date:dateOf(d),...finish(a)})),
   byUser:[...byUser].map(([id,a])=>({userId:id,username:name(id),...finish(a)})).sort((a,b)=>b.tokens-a.tokens||b.calls-a.calls),
   byUserDay:rows.filter(r=>r.day>=first&&r.day<=today).map(r=>({date:dateOf(r.day),userId:r.user_id,username:name(r.user_id),...finish(addStat(emptyStat(),r))}))
    .sort((a,b)=>b.date.localeCompare(a.date)||b.tokens-a.tokens),
  };
 }

 function auditEntries(rows,users){
  const names=new Map(users.map(u=>[u.id,u.username]));
  return rows.map(r=>{let detail=null;try{detail=r.detail?JSON.parse(r.detail):null;}catch{}
   return {id:r.id,at:r.at,adminUserId:r.admin_user_id,adminUsername:names.get(r.admin_user_id)??null,action:r.action,
    targetUserId:r.target_user_id,targetUsername:r.target_user_id?names.get(r.target_user_id)??detail?.username??null:null,detail};});
 }
 async function auditList(limit){
  const [rows,users]=await Promise.all([safe(()=>store.listAudit(limit)),authAdmin.listUsers().catch(()=>[])]);
  return {entries:auditEntries(rows,users)};
 }

 // 多维统计：本期（最近 days 个自然日，含今天）与上期（之前同样长度）对比 + 各维度分布。userId 可选。
 async function stats(days,userId,names){
  const t=now(),today=dayIndex(t),first=today-days+1,prevFirst=first-days;
  const since=first*DAY-TZ_OFFSET,prevSince=prevFirst*DAY-TZ_OFFSET;
  const [rows,bd]=await Promise.all([safe(()=>store.usageByUserDay(prevSince,userId)),safe(()=>store.usageBreakdown(since,userId))]);
  const daily=new Map(),cur=emptyStat(),prev=emptyStat(),curUsers=new Set(),prevUsers=new Set(),dayUsers=new Map(),byUser=new Map();
  for(let d=first;d<=today;d++){daily.set(d,emptyStat());dayUsers.set(d,new Set());}
  for(const r of rows){
   if(r.day>=first&&r.day<=today){
    addStat(daily.get(r.day),r);addStat(cur,r);curUsers.add(r.user_id);dayUsers.get(r.day).add(r.user_id);
    addStat(byUser.get(r.user_id)||byUser.set(r.user_id,emptyStat()).get(r.user_id),r);
   }else if(r.day>=prevFirst&&r.day<first){addStat(prev,r);prevUsers.add(r.user_id);}
  }
  const purposes=new Map(PURPOSES.map(p=>[p,{purpose:p,calls:0,tokens:0,failed:0}]));
  for(const r of bd.byPurpose)if(purposes.has(r.purpose))Object.assign(purposes.get(r.purpose),{calls:r.calls,tokens:r.tokens,failed:r.failed});
  const hours=Array.from({length:24},(_,hour)=>({hour,calls:0,tokens:0,failed:0}));
  for(const r of bd.byHour)if(r.hour>=0&&r.hour<24)Object.assign(hours[r.hour],{calls:r.calls,tokens:r.tokens,failed:r.failed});
  return {
   days,from:dateOf(first),to:dateOf(today),
   totals:{...finish(cur),activeUsers:curUsers.size},
   previous:{from:dateOf(prevFirst),to:dateOf(first-1),...finish(prev),activeUsers:prevUsers.size},
   daily:[...daily].map(([d,a])=>({date:dateOf(d),...finish(a),activeUsers:dayUsers.get(d).size})),
   byPurpose:[...purposes.values()],
   byShop:bd.byShop.map(r=>({shopId:r.shop_id,calls:r.calls,tokens:r.tokens,failed:r.failed})),
   byHour:hours,
   byError:bd.byError.map(r=>({code:r.error_code,count:r.calls})),
   latency:latencySummary(bd.latency),
   byUser:[...byUser].map(([id,a])=>({userId:id,username:names.get(id)??null,...finish(a)})).sort((a,b)=>b.tokens-a.tokens||b.calls-a.calls),
  };
 }
 async function globalStats(days){
  const users=await authAdmin.listUsers();
  return stats(days,null,new Map(users.map(u=>[u.id,u.username])));
 }
 // 单账号：账号信息 + 该账号的多维统计 + 针对该账号的最近 50 条审计
 async function userStats(username,days){
  const list=await listUsers();
  const u=list.users.find(x=>x.username===username);
  if(!u)throw problem(404,'user_not_found','账号不存在');
  const [s,rows]=await Promise.all([stats(days,u.id,new Map(list.users.map(x=>[x.id,x.username]))),safe(()=>store.listAudit(50,{targetUserId:u.id}))]);
  delete s.byUser;
  return {user:u,defaultDailyTokens:list.defaultDailyTokens,...s,audit:auditEntries(rows,list.users)};
 }
 // 额度使用率：今日已用 / 每日上限，及最近 7 天单日峰值；按今日使用率从高到低
 async function quotaUsage(){
  const t=now(),today=dayIndex(t),since=(today-6)*DAY-TZ_OFFSET;
  const [users,rows,quotas]=await Promise.all([authAdmin.listUsers(),safe(()=>store.usageByUserDay(since)),safe(()=>store.listQuotas())]);
  const q=new Map(quotas.map(x=>[x.user_id,x])),names=new Map(users.map(u=>[u.id,u.username]));
  const todayUse=new Map(),perDay=new Map(),peak=new Map();
  for(const r of rows){
   if(r.day===today)todayUse.set(r.user_id,(todayUse.get(r.user_id)||0)+r.tokens);
   const k=r.user_id+'|'+r.day;perDay.set(k,(perDay.get(k)||0)+r.tokens);
   peak.set(r.user_id,Math.max(peak.get(r.user_id)||0,perDay.get(k)));
  }
  const rate=(used,limit)=>limit>0?Math.round(used/limit*10000)/10000:(used>0?1:0);
  return {defaultDailyTokens:dailyTokens,items:users.map(u=>{
   const o=q.get(u.id),limit=o?o.daily_tokens:dailyTokens,used=todayUse.get(u.id)||0,pk=peak.get(u.id)||0;
   return {userId:u.id,username:u.username,role:u.role,enabled:u.enabled,quotaOverride:o?o.daily_tokens:null,dailyTokens:limit,
    todayTokens:used,usageRate:rate(used,limit),peak7dTokens:pk,peak7dRate:rate(pk,limit),
    updatedAt:o?.updated_at??null,updatedBy:o?.updated_by?names.get(o.updated_by)??null:null};
  }).sort((a,b)=>b.usageRate-a.usageRate||b.todayTokens-a.todayTokens||a.username.localeCompare(b.username))};
 }

 async function handle(req,url,send){
  const admin=await requireAdmin(req);
  if(await biz.handle(req,url,send,admin))return;
  if(req.method==='GET'){
   if(url==='/v1/admin/me')return send(200,{user:admin});
   if(url==='/v1/admin/users')return send(200,await listUsers());
   if(url==='/v1/admin/stats'){
    const q=queryOf(req,['days'],problem);
    return send(200,await globalStats(intParam(q,'days',30,1,90,problem)));
   }
   // 系统参数（只读）：不含任何密钥、地址或内网配置
   if(url==='/v1/admin/system'){queryOf(req,[],problem);
    return send(200,{version:VERSION,model,store:store.kind??null,defaultDailyTokens:dailyTokens,maxDailyTokens:MAX_DAILY_TOKENS,
     perMinute:perMinuteCap,adminPerMinute,timezone:'Asia/Shanghai',maxRangeDays:90,latencyBuckets:LATENCY_EDGES});}
   if(url==='/v1/admin/quotas'){queryOf(req,[],problem);return send(200,await quotaUsage());}
   const sm=USER_STATS_PATH.exec(url);
   if(sm){
    const q=queryOf(req,['days'],problem);
    return send(200,await userStats(sm[1],intParam(q,'days',30,1,90,problem)));
   }
   if(url==='/v1/admin/usage'){
    const raw=new URL(req.url,'http://x').searchParams.get('days');
    const days=raw==null?30:Number(raw);
    if(!Number.isSafeInteger(days)||days<1||days>90)throw problem(400,'invalid_request','days 需为 1–90');
    return send(200,await usage(days));
   }
   if(url==='/v1/admin/audit'){
    const q=queryOf(req,['limit'],problem);
    return send(200,await auditList(intParam(q,'limit',200,1,1000,problem)));
   }
  }
  if(req.method==='POST'&&url==='/v1/admin/users'){
   const obj=await readJson(req,4096);
   const username=typeof obj.username==='string'?obj.username.trim().toLowerCase():'',role=obj.role??'operator';
   if(!validName(username))throw problem(400,'invalid_request','用户名需为 3–48 位字母、数字、点、下划线或短横线，首字符为字母或数字');
   if(!validPassword(obj.password))throw problem(400,'invalid_request','初始密码需为 12–128 个字符');
   if(!['operator','admin'].includes(role))throw problem(400,'invalid_request','角色无效');
   // 团队（可选）：新账号默认启用，占一个坐席；超出套餐坐席 + 加购坐席时拒绝
   const teamId=obj.teamId??null,teamRole=obj.teamRole??'agent';
   if(teamId!==null&&(typeof teamId!=='string'||!/^[0-9a-f-]{36}$/.test(teamId)))throw problem(400,'invalid_request','团队无效');
   if(!TEAM_ROLES.includes(teamRole))throw problem(400,'invalid_request','团队角色无效');
   const create=async()=>{
    if(teamId){await biz.requireTeam(teamId);await biz.beforeCreateUser(teamId);}
    const user=await authAdmin.createUser(username,obj.password,role);
    if(teamId){try{await biz.setMember(user.id,teamId,teamRole);}catch(e){log.error('[brain] 新账号加入团队失败',e?.code||e?.name||'error');throw problem(503,'store_unavailable','账号已创建，但加入团队失败，请在团队里手动添加');}}
    await audit(admin,'user.create',user.id,{username,role,...(teamId?{teamId,teamRole}:{})});
    return user;
   };
   const user=teamId?await biz.lockTeam(teamId,create):await create();
   return send(201,{user});
  }
  const m=req.method==='POST'&&USER_PATH.exec(url);
  if(m){
   const [,username,action]=m;
   const obj=action==='password'||action==='quota'?await readJson(req,4096):null;
   const target=await findUser(username);
   if(target.id===admin.id&&['disable','revoke','password'].includes(action))
    throw problem(400,'self_action','不能对当前登录的管理员账号执行此操作（修改自己的密码请用「修改密码」）');
   if(action==='quota'){
    const v=obj.dailyTokens;
    if(v!==null&&!(Number.isSafeInteger(v)&&v>=0&&v<=MAX_DAILY_TOKENS))throw problem(400,'invalid_request','每日额度需为 0–'+MAX_DAILY_TOKENS+' 的整数，或 null 恢复默认');
    const previous=await safe(()=>store.setQuota(target.id,v,{at:now(),by:admin.id}));
    await audit(admin,v===null?'quota.clear':'quota.set',target.id,{username,dailyTokens:v,previous});
    return send(200,{ok:true,quotaOverride:v,dailyTokens:v??dailyTokens});
   }
   if(action==='password'){
    if(!validPassword(obj.password))throw problem(400,'invalid_request','新密码需为 12–128 个字符');
    await authAdmin.resetPassword(username,obj.password);
   }else if(action==='enable'){
    // 启用占坐席：所在团队已满时拒绝
    const m=await safe(()=>store.memberOf(target.id));
    const run=async()=>{if(!target.enabled)await biz.beforeEnable(target.id);await authAdmin.manage(username,action);};
    if(m)await biz.lockTeam(m.team_id,run);else await run();
   }else await authAdmin.manage(username,action);
   await audit(admin,'user.'+(action==='password'?'reset_password':action),target.id,{username});
   return send(200,{ok:true});
  }
  throw problem(404,'not_found','接口不存在');
 }
 return {handle,serveStatic};
}
module.exports={createAdmin,createAuthAdminClient,dayIndex,dateOf,percentile};

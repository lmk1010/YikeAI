'use strict';
// 后台管理：用真实的 apps/auth（SQLite + 内网管理监听器）+ 假 DeepSeek 驱动 brain，
// 覆盖非 admin 403、账号管理全流程、额度覆盖生效、用量统计、审计写入、静态页面与 CSP。
const {test}=require('node:test'),assert=require('node:assert/strict'),http=require('node:http');
const {mkdtemp,rm}=require('node:fs/promises'),{tmpdir}=require('node:os'),{join}=require('node:path'),{randomBytes}=require('node:crypto');
const {createApp}=require('../server'),{openMemoryStore,LATENCY_EDGES}=require('../store'),{dayIndex,dateOf,percentile}=require('../admin');
const fs=require('node:fs'),path=require('node:path');
const auth=require('../../auth/server'),{openStore:openAuthStore}=require('../../auth/store');
const {INTERNAL_TEAM_ID}=require('../billing-seed');

const INTERNAL=randomBytes(32).toString('hex'),KEY='sk-test-admin-secret';
const pass=()=>randomBytes(18).toString('base64url');
const listen=s=>new Promise((ok,no)=>{s.once('error',no);s.listen(0,'127.0.0.1',()=>ok('http://127.0.0.1:'+s.address().port));});
const close=s=>new Promise(r=>{s.closeAllConnections?.();s.close(r);});

async function fixture(t,{now=Date.now,dailyTokens=1000,internalToken=INTERNAL}={}){
 const dir=await mkdtemp(join(tmpdir(),'yike-brain-admin-')),authStore=openAuthStore({dir});
 const pub=auth.createApp({store:authStore,loginLimits:{cap:200,globalCap:2000}}),internal=auth.createInternalApp({store:authStore,token:INTERNAL});
 const authOrigin=await listen(pub),internalOrigin=await listen(internal);
 const ds=http.createServer(async(req,res)=>{for await(const _ of req);res.writeHead(200,{'content-type':'application/json'});
  res.end(JSON.stringify({choices:[{message:{role:'assistant',content:'好的'}}],usage:{prompt_tokens:300,completion_tokens:100}}));});
 const dsOrigin=await listen(ds);
 const store=openMemoryStore({now}),logs=[];
 const app=createApp({store,authOrigin,deepseekBase:dsOrigin+'/v1',deepseekKey:KEY,dailyTokens,now,perMinuteCap:1000,
  internalAdminOrigin:internalOrigin,internalAdminToken:internalToken,log:{error:(...a)=>logs.push(a.join(' ')),warn(){}}});
 const base=await listen(app);
 t.after(async()=>{await close(app);await close(pub);await close(internal);await close(ds);authStore.close();await rm(dir,{recursive:true,force:true});});
 async function call(path,{json,token,method}={}){
  const r=await fetch(base+path,{method:method||(json!==undefined?'POST':'GET'),redirect:'manual',
   headers:{...(json!==undefined?{'content-type':'application/json'}:{}),...(token?{authorization:'Bearer '+token}:{})},body:json!==undefined?JSON.stringify(json):undefined});
  const text=await r.text();let body;try{body=JSON.parse(text);}catch{body=text;}
  return {status:r.status,body,headers:r.headers};
 }
 async function login(username,password){
  const r=await fetch(authOrigin+'/v1/login',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({username,password})});
  return r.status===200?(await r.json()).token:null;
 }
 // 种子账号：一个管理员、一个普通操作员
 const adminPw=pass(),opPw=pass();
 const adminUser=await authStore.create('boss.admin',adminPw,'admin'),opUser=await authStore.create('shop.ops',opPw,'operator');
 // 计费：种子账号放进默认团队（内部无限套餐）
 for(const u of [adminUser,opUser])await store.setMember(u.id,INTERNAL_TEAM_ID,u===adminUser?'admin':'agent',Date.now());
 return {call,login,store,authStore,logs,adminPw,opPw,adminUser,opUser,
  adminToken:await login('boss.admin',adminPw),opToken:await login('shop.ops',opPw)};
}
const chat={purpose:'reply',messages:[{role:'user',content:'在吗'}]};

test('鉴权：未登录 401、非 admin 403、admin 可访问；角色实时校验不走缓存',async t=>{
 const f=await fixture(t);
 const READS=['/v1/admin/me','/v1/admin/users','/v1/admin/usage','/v1/admin/audit','/v1/admin/stats','/v1/admin/stats?days=7','/v1/admin/quotas','/v1/admin/system','/v1/admin/users/shop.ops/stats','/v1/admin/users/boss.admin/stats?days=30'];
 for(const p of READS)assert.equal((await f.call(p)).status,401,p);
 for(const p of READS){
  const r=await f.call(p,{token:f.opToken});assert.equal(r.status,403,p);assert.equal(r.body.error.code,'forbidden');
 }
 const w=await f.call('/v1/admin/users',{token:f.opToken,json:{username:'evil.01',password:pass()}});
 assert.equal(w.status,403);
 assert.equal((await f.call('/v1/admin/users/shop.ops/quota',{token:f.opToken,json:{dailyTokens:999999}})).status,403);
 assert.equal((await f.call('/v1/admin/users/boss.admin/disable',{token:f.opToken,method:'POST'})).status,403);
 const me=await f.call('/v1/admin/me',{token:f.adminToken});
 assert.equal(me.status,200);assert.deepEqual(me.body.user,{id:f.adminUser.id,username:'boss.admin',role:'admin'});
 // 管理员会话被撤销后立刻失效（不受 60 秒缓存影响）
 f.authStore.manage('boss.admin','revoke');
 assert.equal((await f.call('/v1/admin/me',{token:f.adminToken})).status,401);
 assert.equal((await f.call('/v1/admin/nothing',{token:await f.login('boss.admin',f.adminPw)})).status,404);
});

test('账号管理：建号、停用/启用、强制下线、重置密码，并写审计（不含密码）',async t=>{
 const f=await fixture(t),A=f.adminToken;
 const pw=pass();
 const bad=[[{username:'ab',password:pw},400],[{username:'new.one',password:'short'},400],[{username:'new.one',password:pw,role:'root'},400]];
 for(const [json,st] of bad)assert.equal((await f.call('/v1/admin/users',{token:A,json})).status,st);
 const c=await f.call('/v1/admin/users',{token:A,json:{username:'New.One',password:pw,role:'operator'}});
 assert.equal(c.status,201);assert.equal(c.body.user.username,'new.one');
 const dup=await f.call('/v1/admin/users',{token:A,json:{username:'new.one',password:pw}});assert.equal(dup.status,409);assert.equal(dup.body.error.code,'user_exists');
 const tok=await f.login('new.one',pw);assert.ok(tok);
 let list=(await f.call('/v1/admin/users',{token:A})).body;
 assert.equal(list.defaultDailyTokens,1000);
 const row=list.users.find(u=>u.username==='new.one');
 assert.equal(row.enabled,true);assert.equal(row.activeSessions,1);assert.ok(row.createdAt>0);assert.ok(row.lastLoginAt>0);
 assert.equal(row.quotaOverride,null);assert.equal(row.dailyTokens,1000);assert.equal(row.todayTokens,0);
 // 强制下线
 assert.equal((await f.call('/v1/admin/users/new.one/revoke',{token:A,method:'POST'})).status,200);
 assert.equal((await f.call('/v1/ai/quota',{token:tok})).status,401);
 // 停用/启用
 assert.equal((await f.call('/v1/admin/users/new.one/disable',{token:A,method:'POST'})).status,200);
 assert.equal(await f.login('new.one',pw),null);
 assert.equal((await f.call('/v1/admin/users',{token:A})).body.users.find(u=>u.username==='new.one').enabled,false);
 assert.equal((await f.call('/v1/admin/users/new.one/enable',{token:A,method:'POST'})).status,200);
 const tok2=await f.login('new.one',pw);assert.ok(tok2);
 // 重置密码：旧密码失效、旧会话失效
 const pw2=pass();
 assert.equal((await f.call('/v1/admin/users/new.one/password',{token:A,json:{password:'short'}})).status,400);
 assert.equal((await f.call('/v1/admin/users/new.one/password',{token:A,json:{password:pw2}})).status,200);
 assert.equal((await f.call('/v1/ai/quota',{token:tok2})).status,401);
 assert.equal(await f.login('new.one',pw),null);assert.ok(await f.login('new.one',pw2));
 // 不存在的账号、对自己危险操作
 assert.equal((await f.call('/v1/admin/users/nobody.x/disable',{token:A,method:'POST'})).status,404);
 for(const a of ['disable','revoke']){const r=await f.call('/v1/admin/users/boss.admin/'+a,{token:A,method:'POST'});assert.equal(r.status,400);assert.equal(r.body.error.code,'self_action');}
 assert.equal((await f.call('/v1/admin/users/boss.admin/password',{token:A,json:{password:pass()}})).status,400);
 // 审计
 const audit=(await f.call('/v1/admin/audit',{token:A})).body.entries;
 assert.deepEqual(audit.map(e=>e.action),['user.reset_password','user.enable','user.disable','user.revoke','user.create']);
 for(const e of audit){assert.equal(e.adminUserId,f.adminUser.id);assert.equal(e.adminUsername,'boss.admin');assert.equal(e.targetUsername,'new.one');assert.ok(e.at>0);}
 assert.deepEqual(audit[4].detail,{username:'new.one',role:'operator'});
 const text=JSON.stringify(audit);assert.ok(!text.includes(pw)&&!text.includes(pw2),'审计不得包含密码');
});

test('额度覆盖：后台设置后 /v1/ai/chat 按覆盖值执行，清除后恢复默认',async t=>{
 const f=await fixture(t,{dailyTokens:1000}),A=f.adminToken,O=f.opToken;
 // 默认 1000：第 1~3 次各用 400 token，第 3 次前已用 800 < 1000 放行，第 4 次 1200 ≥ 1000 拒绝
 for(let i=0;i<3;i++)assert.equal((await f.call('/v1/ai/chat',{token:O,json:chat})).status,200);
 assert.equal((await f.call('/v1/ai/chat',{token:O,json:chat})).body.error.code,'quota_exceeded');
 for(const v of [-1,1.5,'100',100000001])assert.equal((await f.call('/v1/admin/users/shop.ops/quota',{token:A,json:{dailyTokens:v}})).status,400,String(v));
 const set=await f.call('/v1/admin/users/shop.ops/quota',{token:A,json:{dailyTokens:5000}});
 assert.equal(set.status,200);assert.deepEqual(set.body,{ok:true,quotaOverride:5000,dailyTokens:5000});
 assert.deepEqual((await f.call('/v1/ai/quota',{token:O})).body.limitTokens,5000);
 assert.equal((await f.call('/v1/ai/chat',{token:O,json:chat})).status,200);
 // 其他用户（管理员本人）仍是默认值
 assert.equal((await f.call('/v1/ai/quota',{token:A})).body.limitTokens,1000);
 // 设为 0：立即禁用
 await f.call('/v1/admin/users/shop.ops/quota',{token:A,json:{dailyTokens:0}});
 assert.equal((await f.call('/v1/ai/chat',{token:O,json:chat})).body.error.code,'quota_exceeded');
 const u=(await f.call('/v1/admin/users',{token:A})).body.users.find(x=>x.username==='shop.ops');
 assert.equal(u.quotaOverride,0);assert.equal(u.dailyTokens,0);assert.equal(u.todayTokens,1600);assert.equal(u.todayCalls,4);
 // 清除覆盖
 const clr=await f.call('/v1/admin/users/shop.ops/quota',{token:A,json:{dailyTokens:null}});
 assert.deepEqual(clr.body,{ok:true,quotaOverride:null,dailyTokens:1000});
 assert.equal((await f.call('/v1/ai/quota',{token:O})).body.limitTokens,1000);
 const audit=(await f.call('/v1/admin/audit',{token:A})).body.entries;
 assert.deepEqual(audit.map(e=>[e.action,e.detail.dailyTokens,e.detail.previous]),[['quota.clear',null,0],['quota.set',0,5000],['quota.set',5000,null]]);
 assert.equal(audit[0].targetUserId,f.opUser.id);
});

test('用量统计：按天 × 用户的次数、token、失败率、平均延迟与图片数，30 天窗口与全局汇总',async t=>{
 let now=Date.UTC(2026,11,9,4,0,0);// 北京时间 12:00
 const f=await fixture(t,{now:()=>now,dailyTokens:1e7}),A=f.adminToken;
 const today=dayIndex(now);
 const rec=(user,daysAgo,{tokens=100,ok=true,latency=200,images=0}={})=>f.store.record({user_id:user.id,at:now-daysAgo*86400000,purpose:'reply',shop_id:null,
  prompt_tokens:tokens,completion_tokens:0,ok,error_code:ok?null:'upstream_error',latency_ms:latency,images});
 await rec(f.opUser,0,{tokens:100,latency:100,images:2});
 await rec(f.opUser,0,{tokens:0,ok:false,latency:300});
 await rec(f.adminUser,0,{tokens:50,latency:50});
 await rec(f.opUser,3,{tokens:500,latency:1000});
 await rec(f.opUser,29,{tokens:7});
 await rec(f.opUser,30,{tokens:9999});// 窗口外（第 31 天）
 const r=await f.call('/v1/admin/usage',{token:A});
 assert.equal(r.status,200);
 const u=r.body;
 assert.equal(u.days,30);assert.equal(u.to,dateOf(today));assert.equal(u.from,dateOf(today-29));assert.equal(u.daily.length,30);
 assert.deepEqual(u.totals,{calls:5,tokens:657,failed:1,images:2,failureRate:0.2,avgLatencyMs:Math.round((100+300+50+1000+200)/5)});
 assert.deepEqual(u.daily.at(-1),{date:dateOf(today),calls:3,tokens:150,failed:1,images:2,failureRate:0.3333,avgLatencyMs:150});
 assert.equal(u.daily.at(-4).tokens,500);assert.equal(u.daily[0].tokens,7);
 assert.deepEqual(u.byUser.map(x=>[x.username,x.calls,x.tokens]),[['shop.ops',4,607],['boss.admin',1,50]]);
 const opToday=u.byUserDay.find(x=>x.username==='shop.ops'&&x.date===dateOf(today));
 assert.deepEqual(opToday,{date:dateOf(today),userId:f.opUser.id,username:'shop.ops',calls:2,tokens:100,failed:1,images:2,failureRate:0.5,avgLatencyMs:200});
 assert.equal(u.byUserDay[0].date,dateOf(today));
 // 7 天窗口
 const w=(await f.call('/v1/admin/usage?days=7',{token:A})).body;assert.equal(w.daily.length,7);assert.equal(w.totals.tokens,650);
 assert.equal((await f.call('/v1/admin/usage?days=0',{token:A})).status,400);
 assert.equal((await f.call('/v1/admin/usage?days=abc',{token:A})).status,400);
 // 账号列表里的今日 / 7 日用量
 const list=(await f.call('/v1/admin/users',{token:A})).body.users.find(x=>x.username==='shop.ops');
 assert.equal(list.todayTokens,100);assert.equal(list.todayCalls,2);assert.equal(list.weekTokens,600);assert.equal(list.weekCalls,3);
});

test('内网密钥错误或未配置：后台接口 503，不放行；AI 接口不受影响',async t=>{
 const f=await fixture(t,{internalToken:'w'.repeat(64)});
 const r=await f.call('/v1/admin/users',{token:f.adminToken});
 assert.equal(r.status,503);assert.equal(r.body.error.code,'auth_unavailable');
 assert.equal((await f.call('/v1/admin/users',{token:f.adminToken,json:{username:'x.y.z',password:pass()}})).status,503);
 assert.equal((await f.call('/v1/ai/chat',{token:f.opToken,json:chat})).status,200);
 const g=await fixture(t,{internalToken:''});
 assert.equal((await g.call('/v1/admin/users',{token:g.adminToken})).body.error.code,'admin_unavailable');
});

test('管理页面：静态文件、严格 CSP、禁止框架嵌入、无外部资源、路径穿越 404',async t=>{
 const f=await fixture(t);
 const redirect=await f.call('/admin');assert.equal(redirect.status,308);assert.equal(redirect.headers.get('location'),'/admin/');
 const page=await f.call('/admin/');
 assert.equal(page.status,200);assert.match(page.headers.get('content-type'),/text\/html/);
 assert.match(page.headers.get('content-security-policy'),/default-src 'self'/);
 assert.match(page.headers.get('content-security-policy'),/frame-ancestors 'none'/);
 assert.equal(page.headers.get('x-frame-options'),'DENY');
 assert.match(page.body,/易客后台/);
 // 页面里不能有内联脚本/样式、外部资源或 innerHTML
 assert.ok(!/<script(?![^>]*\bsrc=)/i.test(page.body),'不得有内联脚本');
 assert.ok(!/\sstyle=|<style/i.test(page.body),'不得有内联样式');
 assert.ok(!/(src|href)=["']?(https?:)?\/\//i.test(page.body),'不得引用外部资源');
 // 所有脚本模块：不得拼接 HTML、eval、设置 style 属性或访问外部地址；令牌只进 sessionStorage，localStorage 只在 prefs.js 存界面偏好
 const ui=path.join(__dirname,'..','admin-ui'),jsFiles=[];
 const walk=d=>{for(const e of fs.readdirSync(path.join(ui,d),{withFileTypes:true})){const r=d?d+'/'+e.name:e.name;if(e.isDirectory()){if(e.name!=='assets-src')walk(r);}else if(r.endsWith('.js'))jsFiles.push(r);}};
 walk('');
 assert.ok(jsFiles.includes('app.js')&&jsFiles.includes('js/prefs.js')&&jsFiles.includes('js/pages/overview.js'),jsFiles.join());
 for(const file of jsFiles){
  const js=await f.call('/admin/'+file);assert.equal(js.status,200,file);assert.match(js.headers.get('content-type'),/javascript/);
  assert.equal(js.headers.get('cache-control'),'no-store');assert.match(js.headers.get('content-security-policy'),/default-src 'self'/);
  assert.ok(!/innerHTML|outerHTML|insertAdjacentHTML|document\.write|eval\(|new Function|setAttribute\(\s*['"]style/.test(js.body),file+' 不得使用 HTML 拼接、eval 或 style 属性');
  assert.ok(!/https?:\/\//.test(js.body.replace(/http:\/\/www\.w3\.org\/2000\/svg/g,'')),file+' 不得访问外部地址');
  if(file!=='js/prefs.js')assert.ok(!/localStorage\./.test(js.body),file+' 不得使用 localStorage');
  if(file!=='js/api.js')assert.ok(!/sessionStorage\./.test(js.body),file+' 令牌只由 api.js 读写');
 }
 const prefsJs=(await f.call('/admin/js/prefs.js')).body,apiJs=(await f.call('/admin/js/api.js')).body;
 assert.ok(!/TOKEN_KEY|yike_admin_token|sessionStorage|authorization/i.test(prefsJs),'prefs.js 不得接触令牌');
 assert.match(apiJs,/sessionStorage\.setItem\(TOKEN_KEY/);
 const css=await f.call('/admin/app.css');assert.equal(css.status,200);assert.ok(!/@import|url\(\s*['"]?(https?:)?\/\//i.test(css.body),'样式不得引用外部资源');
 // 本地化的图标 sprite（Lucide，ISC）与许可证、生成的头像与空状态插画
 const sprite=await f.call('/admin/icons.svg');assert.equal(sprite.status,200);assert.match(sprite.headers.get('content-type'),/image\/svg\+xml/);assert.match(sprite.body,/<symbol id="users"/);
 assert.match((await f.call('/admin/LICENSE-lucide.txt')).body,/ISC License/);
 for(let i=1;i<=12;i++){const a=await f.call('/admin/assets/avatars/a'+String(i).padStart(2,'0')+'.webp');assert.equal(a.status,200);assert.equal(a.headers.get('content-type'),'image/webp');}
 for(const n of ['data','search','clear'])assert.equal((await f.call('/admin/assets/empty/empty-'+n+'.webp')).status,200,n);
 // 素材源目录（jobs.json、原图）不对外提供
 for(const p of ['/admin/assets-src/jobs.json','/admin/assets-src/preview.png'])assert.equal((await f.call(p)).status,404,p);
 for(const p of ['/admin/../server.js','/admin/%2e%2e/server.js','/admin/x/app.js','/admin/package.json','/admin/js/../../server.js','/admin/js/..%2fapp.js','/admin/js%2fapi.js','/admin/assets/avatars/','/admin/js'])assert.equal((await f.call(p)).status,404,p);
 assert.equal((await f.call('/admin/',{method:'POST',json:{}})).status,405);
});

test('多维统计 /v1/admin/stats：本期 / 上期、用途、店铺、小时、错误码、延迟分位数；参数严格校验',async t=>{
 const now=Date.UTC(2026,11,9,4,0,0);// 北京时间 12:00
 const f=await fixture(t,{now:()=>now,dailyTokens:1e7}),A=f.adminToken,today=dayIndex(now);
 const rec=(user,msAgo,{purpose='reply',shop=null,tokens=0,ok=true,code=null,latency=200}={})=>f.store.record({user_id:user.id,at:now-msAgo,purpose,shop_id:shop,
  prompt_tokens:tokens,completion_tokens:0,ok,error_code:code,latency_ms:latency,images:0});
 const H=3600000,D=86400000;
 await rec(f.opUser,0,{shop:'dy-a',tokens:100,latency:100});
 await rec(f.opUser,3*H,{purpose:'triage',ok:false,code:'upstream_timeout',latency:31000});
 await rec(f.adminUser,0,{purpose:'summary',shop:'dy-a',tokens:50,latency:60});
 await rec(f.opUser,3*D,{shop:'dy-b',tokens:500,latency:1000});
 await rec(f.opUser,8*D,{tokens:300});// 上期（7 天窗口时）
 await rec(f.opUser,20*D,{tokens:7});// 两期之外
 const r=await f.call('/v1/admin/stats?days=7',{token:A});
 assert.equal(r.status,200);const s=r.body;
 assert.equal(s.days,7);assert.equal(s.to,dateOf(today));assert.equal(s.from,dateOf(today-6));assert.equal(s.daily.length,7);
 assert.deepEqual({calls:s.totals.calls,tokens:s.totals.tokens,failed:s.totals.failed,activeUsers:s.totals.activeUsers},{calls:4,tokens:650,failed:1,activeUsers:2});
 assert.deepEqual({from:s.previous.from,to:s.previous.to,calls:s.previous.calls,tokens:s.previous.tokens,activeUsers:s.previous.activeUsers},
  {from:dateOf(today-13),to:dateOf(today-7),calls:1,tokens:300,activeUsers:1});
 assert.deepEqual(s.byPurpose,[{purpose:'reply',calls:2,tokens:600,failed:0},{purpose:'triage',calls:1,tokens:0,failed:1},{purpose:'summary',calls:1,tokens:50,failed:0},{purpose:'welcome',calls:0,tokens:0,failed:0}]);
 assert.deepEqual(s.byShop.map(x=>[x.shopId,x.calls,x.tokens]),[['dy-b',1,500],['dy-a',2,150],[null,1,0]]);
 assert.equal(s.byHour.length,24);assert.equal(s.byHour[12].calls,3);assert.equal(s.byHour[9].calls,1);assert.equal(s.byHour[9].failed,1);
 assert.deepEqual(s.byError,[{code:'upstream_timeout',count:1}]);
 // 桶 i 覆盖 [上界i-1, 上界i)：60→1，100→2，1000→6，31000→14（无上界）；P50 落在 [100,200) 桶插值为 200，P95 落在最后一桶取其下界 30000
 assert.equal(s.latency.buckets.length,LATENCY_EDGES.length+1);
 assert.deepEqual(s.latency.buckets.map(b=>b.count).flatMap((c,i)=>c?[[i,c]]:[]),[[1,1],[2,1],[6,1],[14,1]]);
 assert.equal(s.latency.p50,200);assert.equal(s.latency.p95,30000);
 assert.deepEqual(s.latency.buckets.at(-1),{from:30000,to:null,count:1});
 assert.deepEqual(s.byUser.map(x=>[x.username,x.tokens]),[['shop.ops',600],['boss.admin',50]]);
 assert.equal(s.daily.at(-1).activeUsers,2);
 // 默认 30 天
 const d30=(await f.call('/v1/admin/stats',{token:A})).body;assert.equal(d30.days,30);assert.equal(d30.totals.calls,6);assert.equal(d30.previous.calls,0);
 for(const q of ['days=0','days=91','days=abc','days=7.5','days=-1','days=','foo=1','days=7&x=1'])
  assert.equal((await f.call('/v1/admin/stats?'+q,{token:A})).status,400,q);
 assert.equal(percentile([{bucket:0,calls:10}],0.5),25);assert.equal(percentile([],0.5),0);
});

test('额度使用率 /v1/admin/quotas 与单账号详情 /v1/admin/users/{u}/stats（含该账号审计）',async t=>{
 const now=Date.UTC(2026,11,9,4,0,0);
 const f=await fixture(t,{now:()=>now,dailyTokens:1000}),A=f.adminToken;
 const rec=(user,msAgo,tokens)=>f.store.record({user_id:user.id,at:now-msAgo,purpose:'reply',shop_id:'dy-x',prompt_tokens:tokens,completion_tokens:0,ok:true,error_code:null,latency_ms:300,images:0});
 await rec(f.opUser,0,100);await rec(f.opUser,3*86400000,500);await rec(f.adminUser,0,50);
 assert.equal((await f.call('/v1/admin/users/shop.ops/quota',{token:A,json:{dailyTokens:500}})).status,200);
 const q=(await f.call('/v1/admin/quotas',{token:A})).body;
 assert.equal(q.defaultDailyTokens,1000);
 assert.deepEqual(q.items.map(x=>[x.username,x.dailyTokens,x.quotaOverride,x.todayTokens,x.usageRate,x.peak7dTokens,x.peak7dRate]),
  [['shop.ops',500,500,100,0.2,500,1],['boss.admin',1000,null,50,0.05,50,0.05]]);
 assert.equal(q.items[0].updatedBy,'boss.admin');assert.equal(q.items[0].updatedAt,now);assert.equal(q.items[1].updatedAt,null);
 assert.equal((await f.call('/v1/admin/quotas?x=1',{token:A})).status,400);

 const u=(await f.call('/v1/admin/users/shop.ops/stats?days=7',{token:A})).body;
 assert.equal(u.user.username,'shop.ops');assert.equal(u.user.quotaOverride,500);assert.equal(u.defaultDailyTokens,1000);
 assert.equal(u.totals.calls,2);assert.equal(u.totals.tokens,600);assert.equal(u.daily.length,7);assert.equal(u.byShop[0].shopId,'dy-x');
 assert.ok(!('byUser' in u),'单账号详情不含其他账号');
 assert.deepEqual(u.audit.map(e=>[e.action,e.targetUsername]),[['quota.set','shop.ops']]);
 const me=(await f.call('/v1/admin/users/boss.admin/stats',{token:A})).body;
 assert.equal(me.days,30);assert.equal(me.totals.tokens,50);assert.deepEqual(me.audit,[]);
 assert.equal((await f.call('/v1/admin/users/nobody.x/stats',{token:A})).status,404);
 assert.equal((await f.call('/v1/admin/users/shop.ops/stats?days=0',{token:A})).status,400);
 assert.equal((await f.call('/v1/admin/users/shop.ops/stats',{token:A,method:'POST'})).status,404);
 // 审计条数参数
 assert.equal((await f.call('/v1/admin/audit?limit=1',{token:A})).body.entries.length,1);
 for(const v of ['0','1001','x'])assert.equal((await f.call('/v1/admin/audit?limit='+v,{token:A})).status,400,v);
 // 非 admin 一律 403
 for(const p of ['/v1/admin/quotas','/v1/admin/users/shop.ops/stats','/v1/admin/stats?days=7','/v1/admin/system'])
  assert.equal((await f.call(p,{token:f.opToken})).status,403,p);
});

test('系统参数 /v1/admin/system：只读、不含任何密钥',async t=>{
 const f=await fixture(t,{dailyTokens:1234});
 const r=await f.call('/v1/admin/system',{token:f.adminToken});
 assert.equal(r.status,200);
 assert.equal(r.body.defaultDailyTokens,1234);assert.equal(r.body.model,'deepseek-chat');assert.equal(r.body.store,'memory');
 assert.equal(r.body.version,require('../package.json').version);assert.equal(r.body.perMinute,1000);assert.equal(r.body.maxRangeDays,90);
 const text=JSON.stringify(r.body);
 assert.ok(!text.includes(KEY)&&!text.includes(INTERNAL)&&!/127\.0\.0\.1|http/.test(text),'不得泄露密钥或内网地址');
});

test('MySQL 存储：分布查询只用占位符传值，延迟分桶与内存存储一致，可按用户过滤',async()=>{
 const calls=[],id=require.resolve('mysql2/promise'),saved=require.cache[id];
 require.cache[id]={id,filename:id,loaded:true,exports:{createPool:()=>({execute:async(q,v)=>{calls.push([q.sql,v]);return [[]];},end:async()=>{}})}};
 try{
  const {openMySQLStore}=require('../mysql-store');
  const st=openMySQLStore({});
  const r=await st.usageBreakdown(1000,'u-1');
  assert.deepEqual(r,{byPurpose:[],byShop:[],byHour:[],byError:[],latency:[]});
  assert.equal(calls.length,5);
  for(const [sql,v] of calls){assert.match(sql,/WHERE at>=\? AND user_id=\?/);assert.deepEqual(v,[1000,'u-1']);assert.ok(!sql.includes('u-1'));}
  assert.ok(calls.some(([sql])=>sql.includes('INTERVAL(latency_ms,'+LATENCY_EDGES.join(',')+')')));
  calls.length=0;await st.usageBreakdown(5);assert.ok(calls.every(([sql,v])=>!sql.includes('user_id')&&v.length===1));
  calls.length=0;await st.usageByUserDay(5,'u-2');assert.match(calls[0][0],/AND user_id=\?/);assert.deepEqual(calls[0][1],[5,'u-2']);
  calls.length=0;await st.listAudit(50,{targetUserId:'u-3'});assert.match(calls[0][0],/WHERE target_user_id=\? ORDER BY id DESC LIMIT 50/);assert.deepEqual(calls[0][1],['u-3']);
 }finally{if(saved)require.cache[id]=saved;else delete require.cache[id];delete require.cache[require.resolve('../mysql-store')];}
});

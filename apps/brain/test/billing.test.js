'use strict';
// AI 算力（次）计费：真实 apps/auth（SQLite + 内网管理接口）+ 假 DeepSeek + 内存存储 + 可拨动的时钟。
// 覆盖：按次扣费、欢迎语计费开关、并发不超扣、余额不足 402（中文文案 + 充值地址）、失败不扣、月付按月发放 / 年付整年次数池、
// 加购后扣、坐席 / 店铺 / 电脑（含 30 天心跳释放与后台踢下线）/ 商品学习上限、能力开关、非 admin 403、流水与审计、CSV、规则修改与预估。
const {test}=require('node:test'),assert=require('node:assert/strict'),http=require('node:http');
const {mkdtemp,rm}=require('node:fs/promises'),{tmpdir}=require('node:os'),{join}=require('node:path'),{randomBytes}=require('node:crypto');
const {createApp}=require('../server'),{openMemoryStore}=require('../store');
const core=require('../billing-core'),{INTERNAL_TEAM_ID}=require('../billing-seed');
const auth=require('../../auth/server'),{openStore:openAuthStore}=require('../../auth/store');

const INTERNAL=randomBytes(32).toString('hex'),DAY=86400000;
const pass=()=>randomBytes(18).toString('base64url');
const listen=s=>new Promise((ok,no)=>{s.once('error',no);s.listen(0,'127.0.0.1',()=>ok('http://127.0.0.1:'+s.address().port));});
const close=s=>new Promise(r=>{s.closeAllConnections?.();s.close(r);});
const PNG='data:image/png;base64,'+Buffer.concat([Buffer.from([0x89,0x50,0x4e,0x47,0x0d,0x0a,0x1a,0x0a]),Buffer.alloc(16)]).toString('base64');
const reply={purpose:'reply',messages:[{role:'user',content:'在吗'}]};
const withImage={purpose:'reply',messages:[{role:'user',content:[{type:'text',text:'看图'},{type:'image_url',image_url:{url:PNG}}]}]};

async function fixture(t,{app:appOpts={}}={}){
 const clock={t:Date.UTC(2026,0,15,2,0,0)}; // 北京时间 2026-01-15 10:00
 const now=()=>clock.t;
 const dir=await mkdtemp(join(tmpdir(),'yike-billing-')),authStore=openAuthStore({dir});
 const pub=auth.createApp({store:authStore,loginLimits:{cap:500,globalCap:5000}}),internal=auth.createInternalApp({store:authStore,token:INTERNAL});
 const authOrigin=await listen(pub),internalOrigin=await listen(internal);
 // 假上游：可切换失败 / 延迟 / token 数
 const ds={fail:false,delay:0,usage:{prompt_tokens:300,completion_tokens:100},calls:0};
 const dsServer=http.createServer(async(req,res)=>{for await(const _ of req);ds.calls++;
  if(ds.delay)await new Promise(r=>setTimeout(r,ds.delay));
  if(ds.fail){res.writeHead(500);return res.end('{}');}
  res.writeHead(200,{'content-type':'application/json'});res.end(JSON.stringify({choices:[{message:{role:'assistant',content:'好的'}}],usage:ds.usage}));});
 const dsOrigin=await listen(dsServer);
 const store=openMemoryStore({now,implicitTeam:false}),logs=[];
 const app=createApp({store,authOrigin,deepseekBase:dsOrigin+'/v1',deepseekKey:'sk-test',dailyTokens:100000000,now,perMinuteCap:100000,adminPerMinute:100000,
  perUserConcurrent:100,globalConcurrent:100,internalAdminOrigin:internalOrigin,internalAdminToken:INTERNAL,log:{error:(...a)=>logs.push(a.join(' ')),warn:(...a)=>logs.push(a.join(' '))},...appOpts});
 const base=await listen(app);
 t.after(async()=>{await close(app);await close(pub);await close(internal);await close(dsServer);authStore.close();await rm(dir,{recursive:true,force:true});});
 async function call(path,{json,token,method,device}={}){
  const r=await fetch(base+path,{method:method||(json!==undefined?'POST':'GET'),headers:{...(json!==undefined?{'content-type':'application/json'}:{}),...(token?{authorization:'Bearer '+token}:{}),...(device?{'x-yike-device':device}:{})},body:json!==undefined?JSON.stringify(json):undefined});
  const text=await r.text();let body;try{body=JSON.parse(text);}catch{body=text;}
  return {status:r.status,body,headers:r.headers};
 }
 const login=async(username,password)=>{const r=await fetch(authOrigin+'/v1/login',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({username,password})});return r.status===200?(await r.json()).token:null;};
 const adminPw=pass(),opPw=pass();
 const adminUser=await authStore.create('boss.admin',adminPw,'admin'),opUser=await authStore.create('shop.ops',opPw,'operator');
 await store.setMember(adminUser.id,INTERNAL_TEAM_ID,'admin',now());
 const A=await login('boss.admin',adminPw),O=await login('shop.ops',opPw);
 // 测试用月付套餐（电脑数不限，便于不带设备头的旧用例）：每月 6000 次、3 店、2 个账号
 const std=await call('/v1/admin/plans',{token:A,json:{id:'std',name:'标准版（测试）',priceCents:19900,cycle:'month',quota:6000,maxShops:3,maxSeats:2,maxDevices:null,features:['vision','autoReply','agentTools'],listed:false,sort:15}});
 assert.equal(std.status,201,JSON.stringify(std.body));
 // 建团队 + 成员（经后台接口，走坐席检查）
 async function team(name,planId='std',extra={}){
  const r=await call('/v1/admin/teams',{token:A,json:{name,planId,...(planId==='free'?{}:{months:extra.months??12}),...extra}});
  assert.equal(r.status,201,JSON.stringify(r.body));return r.body.team;
 }
 async function member(teamId,username,teamRole='agent'){
  const pw=pass();const r=await call('/v1/admin/users',{token:A,json:{username,password:pw,role:'operator',teamId,teamRole}});
  assert.equal(r.status,201,JSON.stringify(r.body));
  return {id:r.body.user.id,token:await login(username,pw),pw};
 }
 const detail=async id=>(await call('/v1/admin/teams/'+id,{token:A})).body;
 const me=async(token,device)=>(await call('/v1/billing/me',{token,device})).body;
 return {call,login,store,authStore,logs,clock,ds,A,O,adminUser,opUser,team,member,detail,me};
}

test('按次扣费：回复 1、带图 2、分拣 0、摘要 1，不按 token 加档；流水记录调用 id、账号与变动后余额',async t=>{
 const f=await fixture(t);
 const tm=await f.team('华东女装');
 const u=await f.member(tm.id,'hd.agent1');
 let b=await f.me(u.token);
 assert.equal(b.team.name,'华东女装');assert.equal(b.team.role,'agent');assert.equal(b.plan.id,'std');
 assert.deepEqual(b.points,{unlimited:false,monthly:6000,addon:0,total:6000,monthlyGrant:6000,usedThisPeriod:0});
 assert.deepEqual(b.shops,{used:0,limit:3,percent:0});assert.deepEqual(b.seats,{used:1,limit:2,percent:50});
 assert.deepEqual(b.quota,{unit:'次',unlimited:false,remaining:6000,total:6000,used:0,percent:100,periodGrant:6000,low:false,cycle:'month',periodEnd:b.subscription.periodEnd,expiresAt:b.subscription.expiresAt});
 assert.equal(b.features.vision,true);assert.equal(b.features.export,false);
 let r=await f.call('/v1/ai/chat',{token:u.token,json:reply});
 assert.equal(r.status,200);assert.equal(r.body.billing.points,1);assert.equal(r.body.billing.balance,5999);
 const callId=r.body.billing.callId;
 r=await f.call('/v1/ai/chat',{token:u.token,json:withImage});assert.equal(r.body.billing.points,2);assert.equal(r.body.billing.cost,2);assert.equal(r.body.billing.balance,5997);
 r=await f.call('/v1/ai/chat',{token:u.token,json:{...reply,purpose:'triage'}});assert.equal(r.body.billing.points,0);
 r=await f.call('/v1/ai/chat',{token:u.token,json:{...reply,purpose:'summary'}});assert.equal(r.body.billing.points,1);
 f.ds.usage={prompt_tokens:60000,completion_tokens:600}; // 没有 token 计量：长对话也是 1 次
 r=await f.call('/v1/ai/chat',{token:u.token,json:reply});assert.equal(r.body.billing.points,1);
 b=await f.me(u.token);assert.equal(b.points.total,5995);assert.equal(b.points.usedThisPeriod,5);
 assert.equal(b.quota.remaining,5995);assert.equal(b.quota.percent,99.9);
 const L=(await f.call('/v1/admin/ledger?teamId='+tm.id+'&type=consume',{token:f.A})).body;
 assert.equal(L.total,4,'分拣 0 分不写流水');
 const first=L.entries.at(-1);
 assert.equal(first.ref,callId);assert.equal(first.userId,u.id);assert.equal(first.username,'hd.agent1');assert.equal(first.delta,-1);assert.equal(first.balanceAfter,5999);assert.equal(first.bucket,'monthly');assert.equal(first.teamName,'华东女装');
 // 内部无限团队：不扣分、不写流水
 r=await f.call('/v1/ai/chat',{token:f.A,json:reply});assert.equal(r.status,200);assert.equal(r.body.billing.points,0);assert.equal(r.body.billing.balance,null);
 assert.equal((await f.call('/v1/admin/ledger?teamId='+INTERNAL_TEAM_ID,{token:f.A})).body.total,0);
});

test('并发 50 次：余额只够 30 次时不超扣、不为负，流水与余额一致',async t=>{
 const f=await fixture(t);
 const tm=await f.team('并发店');
 const u=await f.member(tm.id,'cc.agent');
 assert.equal((await f.call('/v1/admin/teams/'+tm.id+'/points',{token:f.A,json:{delta:-5970,reason:'测试：只留 30 分'}})).status,200);
 f.ds.delay=30;
 const res=await Promise.all(Array.from({length:50},()=>f.call('/v1/ai/chat',{token:u.token,json:reply})));
 const ok=res.filter(r=>r.status===200),no=res.filter(r=>r.status===402);
 assert.equal(ok.length+no.length,50);
 for(const r of no)assert.equal(r.body.error.code,'points_insufficient');
 const charged=ok.reduce((s,r)=>s+(r.body.billing.points||0),0);
 assert.equal(charged,30,'合计实扣恰好等于余额');
 const b=await f.me(u.token);assert.equal(b.points.total,0);assert.equal(b.points.monthly,0);
 const L=(await f.call('/v1/admin/ledger?teamId='+tm.id+'&type=consume&limit=500',{token:f.A})).body.entries;
 assert.equal(L.reduce((s,e)=>s+e.delta,0),-30);
 assert.ok(L.every(e=>e.balanceAfter>=0&&e.delta<0));
 // 余额为 0 后：再调用 402，不调用上游
 const calls=f.ds.calls;
 const r=await f.call('/v1/ai/chat',{token:u.token,json:reply});
 assert.equal(r.status,402);assert.equal(r.body.error.code,'points_insufficient');assert.equal(r.body.error.message,'余额不足,请及时充值,以免影响您正常使用');
 assert.equal(r.body.error.rechargeUrl,'https://203.0.113.10/pricing/?from=client');
 assert.equal((await f.me(u.token)).quota.percent,0);
 assert.equal(f.ds.calls,calls);
 // 0 分的分拣仍可用
 assert.equal((await f.call('/v1/ai/chat',{token:u.token,json:{...reply,purpose:'triage'}})).status,200);
});

test('失败的调用不扣次数；未加入团队 403 no_team；暂停 403 team_paused',async t=>{
 const f=await fixture(t);
 const tm=await f.team('失败店');
 const u=await f.member(tm.id,'fail.agent');
 f.ds.fail=true;
 const r=await f.call('/v1/ai/chat',{token:u.token,json:reply});
 assert.equal(r.status,502);
 assert.equal((await f.me(u.token)).points.total,6000);
 assert.equal((await f.call('/v1/admin/ledger?teamId='+tm.id+'&type=consume',{token:f.A})).body.total,0);
 f.ds.fail=false;
 // shop.ops 没有团队
 const n=await f.call('/v1/ai/chat',{token:f.O,json:reply});assert.equal(n.status,403);assert.equal(n.body.error.code,'no_team');
 assert.equal((await f.call('/v1/billing/me',{token:f.O})).body.error.code,'no_team');
 // 暂停需要原因
 assert.equal((await f.call('/v1/admin/teams/'+tm.id+'/status',{token:f.A,json:{status:'paused'}})).status,400);
 assert.equal((await f.call('/v1/admin/teams/'+tm.id+'/status',{token:f.A,json:{status:'paused',reason:'欠费催缴'}})).status,200);
 const p=await f.call('/v1/ai/chat',{token:u.token,json:reply});assert.equal(p.status,403);assert.equal(p.body.error.code,'team_paused');
 assert.equal((await f.call('/v1/admin/teams/'+tm.id+'/status',{token:f.A,json:{status:'active',reason:'已缴费'}})).status,200);
 assert.equal((await f.call('/v1/ai/chat',{token:u.token,json:reply})).status,200);
});

test('月付周期滚动：月末本期次数清零（expire 流水）并发放新月次数；订阅到期后 402 subscription_expired，加购次数保留',async t=>{
 const f=await fixture(t);
 const tm=await f.team('滚动店','std',{months:2});
 const u=await f.member(tm.id,'roll.agent');
 for(let i=0;i<10;i++)await f.call('/v1/ai/chat',{token:u.token,json:reply});
 assert.equal((await f.call('/v1/admin/teams/'+tm.id+'/addons',{token:f.A,json:{addonId:'points-5k',orderNo:'PO-1001'}})).status,200);
 let b=await f.me(u.token);assert.equal(b.points.monthly,5990);assert.equal(b.points.addon,5000);
 const start=b.subscription.periodStart;
 assert.equal(b.subscription.periodEnd,core.addMonths(start,1));assert.equal(b.subscription.expiresAt,core.addMonths(start,2));
 // 拨到下一周期
 f.clock.t=core.addMonths(start,1)+3600000;
 b=await f.me(u.token);
 assert.equal(b.points.monthly,6000);assert.equal(b.points.addon,5000);assert.equal(b.points.usedThisPeriod,0);
 assert.equal(b.subscription.periodStart,core.addMonths(start,1));
 const L=(await f.call('/v1/admin/ledger?teamId='+tm.id,{token:f.A})).body.entries;
 const exp=L.find(e=>e.type==='expire'),gr=L.filter(e=>e.type==='grant');
 assert.equal(exp.delta,-5990);assert.equal(exp.bucket,'monthly');assert.equal(gr.length,2);assert.equal(gr[0].delta,6000);
 // 再拨过订阅到期：状态过期，月度清零，加购保留，调用 402
 f.clock.t=core.addMonths(start,2)+3600000;
 b=await f.me(u.token);
 assert.equal(b.subscription.status,'expired');assert.equal(b.points.monthly,0);assert.equal(b.points.addon,5000);
 const r=await f.call('/v1/ai/chat',{token:u.token,json:reply});assert.equal(r.status,402);assert.equal(r.body.error.code,'subscription_expired');
 // 续费：从现在起重新开通并发放
 assert.equal((await f.call('/v1/admin/teams/'+tm.id+'/renew',{token:f.A,json:{months:1,orderNo:'PO-1002'}})).status,200);
 b=await f.me(u.token);assert.equal(b.subscription.status,'active');assert.equal(b.points.monthly,6000);
 assert.equal((await f.call('/v1/ai/chat',{token:u.token,json:reply})).status,200);
 // 加购批次 365 天到期也会清零
 f.clock.t+=366*DAY;
 b=await f.me(u.token);assert.equal(b.points.addon,0);
 const L2=(await f.call('/v1/admin/ledger?teamId='+tm.id+'&type=expire',{token:f.A})).body.entries;
 assert.ok(L2.some(e=>e.bucket==='addon'&&e.delta===-5000));
});

test('加购次数后扣：先扣本期，本期不够时跨两边（both），再扣加购；先到期的批次先扣',async t=>{
 const f=await fixture(t);
 const tm=await f.team('加购店');
 const u=await f.member(tm.id,'addon.agent');
 await f.call('/v1/admin/teams/'+tm.id+'/addons',{token:f.A,json:{addonId:'points-5k',count:1}});
 await f.call('/v1/admin/teams/'+tm.id+'/points',{token:f.A,json:{delta:100,reason:'补偿：上周故障'}}); // 永不过期的批次
 assert.equal((await f.call('/v1/admin/teams/'+tm.id+'/points',{token:f.A,json:{delta:-5999,reason:'测试：月度只留 1'}})).status,200);
 let b=await f.me(u.token);assert.equal(b.points.monthly,1);assert.equal(b.points.addon,5100);
 let r=await f.call('/v1/ai/chat',{token:u.token,json:withImage});assert.equal(r.body.billing.points,2);
 b=await f.me(u.token);assert.equal(b.points.monthly,0);assert.equal(b.points.addon,5099);
 r=await f.call('/v1/ai/chat',{token:u.token,json:reply});
 const L=(await f.call('/v1/admin/ledger?teamId='+tm.id+'&type=consume',{token:f.A})).body.entries;
 assert.equal(L[0].bucket,'addon');assert.equal(L[1].bucket,'both');
 const d=await f.detail(tm.id);
 // 先到期（365 天）的算力包先扣，永不过期的 100 次没动
 assert.deepEqual(d.lots.map(l=>[l.points,l.remaining,l.expiresAt==null]),[[5000,4998,false],[100,100,true]]);
 // 扣减超过余额：409，不扣成负数
 const over=await f.call('/v1/admin/teams/'+tm.id+'/points',{token:f.A,json:{delta:-999999,reason:'测试超扣'}});
 assert.equal(over.status,409);assert.equal(over.body.error.code,'points_insufficient');
 assert.equal((await f.me(u.token)).points.total,5098);
});

test('坐席上限：新建 / 启用账号超过套餐坐席 + 加购坐席时拒绝；加购坐席后放行',async t=>{
 const f=await fixture(t);
 const tm=await f.team('坐席店'); // 标准版 2 坐席
 await f.member(tm.id,'seat.a','owner');await f.member(tm.id,'seat.b');
 let r=await f.call('/v1/admin/users',{token:f.A,json:{username:'seat.c',password:pass(),role:'operator',teamId:tm.id}});
 assert.equal(r.status,403);assert.equal(r.body.error.code,'seat_limit');assert.match(r.body.error.message,/坐席已满（2 \/ 2）/);
 assert.equal((await f.call('/v1/admin/users',{token:f.A})).body.users.some(u=>u.username==='seat.c'),false,'超限时不建号');
 // 停用一个后可以建；被停用的再启用则超限
 assert.equal((await f.call('/v1/admin/users/seat.b/disable',{token:f.A,method:'POST'})).status,200);
 assert.equal((await f.call('/v1/admin/users',{token:f.A,json:{username:'seat.c',password:pass(),role:'operator',teamId:tm.id}})).status,201);
 r=await f.call('/v1/admin/users/seat.b/enable',{token:f.A,method:'POST'});assert.equal(r.status,403);assert.equal(r.body.error.code,'seat_limit');
 // 把已启用账号挪进满员团队也拒绝
 r=await f.call('/v1/admin/teams/'+tm.id+'/members',{token:f.A,json:{username:'shop.ops',role:'agent'}});assert.equal(r.body.error.code,'seat_limit');
 // 加购 1 坐席
 assert.equal((await f.call('/v1/admin/teams/'+tm.id+'/addons',{token:f.A,json:{addonId:'seat-1',orderNo:'PO-2001'}})).status,200);
 assert.equal((await f.call('/v1/admin/users/seat.b/enable',{token:f.A,method:'POST'})).status,200);
 const d=await f.detail(tm.id);
 assert.deepEqual(d.team.seats,{used:3,limit:3,members:3});assert.equal(d.team.extraSeats,1);
 assert.deepEqual(d.members.map(m=>[m.username,m.role]),[['seat.a','owner'],['seat.b','agent'],['seat.c','agent']]);
 // 账号列表显示团队与角色
 const users=(await f.call('/v1/admin/users',{token:f.A})).body.users;
 assert.deepEqual(users.find(u=>u.username==='seat.a').team,{id:tm.id,name:'坐席店',role:'owner'});
 assert.equal(users.find(u=>u.username==='shop.ops').team,null);
 // 移出团队
 assert.equal((await f.call('/v1/admin/teams/'+tm.id+'/members/seat.c',{token:f.A,method:'DELETE'})).status,200);
 assert.equal((await f.detail(tm.id)).members.length,2);
});

test('店铺：登记、重复登记幂等、超上限 403 shop_limit、客服不能解绑、后台解绑',async t=>{
 const f=await fixture(t);
 const tm=await f.team('店铺店'); // 3 家
 const owner=await f.member(tm.id,'shop.owner','owner'),agent=await f.member(tm.id,'shop.agent');
 const key=i=>'k'+String(i).repeat(20);
 for(let i=1;i<=3;i++){const r=await f.call('/v1/billing/shops',{token:agent.token,json:{shopKey:key(i),platform:'douyin',name:'店 '+i}});assert.equal(r.status,201);assert.equal(r.body.created,true);}
 let r=await f.call('/v1/billing/shops',{token:owner.token,json:{shopKey:key(2),platform:'douyin',name:'店 2 改名'}});
 assert.equal(r.status,200);assert.equal(r.body.created,false);assert.equal(r.body.shop.name,'店 2 改名');
 r=await f.call('/v1/billing/shops',{token:owner.token,json:{shopKey:key(4),platform:'pdd'}});
 assert.equal(r.status,403);assert.equal(r.body.error.code,'shop_limit');
 for(const bad of [{shopKey:'short',platform:'douyin'},{shopKey:key(5),platform:'抖音'},{shopKey:key(5),platform:'douyin',name:'x'.repeat(65)}])
  assert.equal((await f.call('/v1/billing/shops',{token:owner.token,json:bad})).status,400);
 const list=(await f.call('/v1/billing/shops',{token:agent.token})).body;
 assert.equal(list.used,3);assert.equal(list.limit,3);assert.deepEqual(list.shops.map(s=>s.platform),['douyin','douyin','douyin']);
 assert.equal((await f.call('/v1/billing/shops/'+key(1),{token:agent.token,method:'DELETE'})).body.error.code,'forbidden');
 assert.equal((await f.call('/v1/billing/shops/'+key(1),{token:owner.token,method:'DELETE'})).status,200);
 assert.equal((await f.call('/v1/billing/shops/'+key(1),{token:owner.token,method:'DELETE'})).status,404);
 assert.equal((await f.call('/v1/billing/shops',{token:owner.token,json:{shopKey:key(4),platform:'pdd'}})).status,201);
 const d=await f.detail(tm.id);assert.equal(d.shops.length,3);
 assert.equal((await f.call('/v1/admin/teams/'+tm.id+'/shops/'+d.shops[0].id,{token:f.A,method:'DELETE'})).status,200);
 assert.equal((await f.me(owner.token)).shops.used,2);
 // 加购店铺后上限 +1
 await f.call('/v1/admin/teams/'+tm.id+'/addons',{token:f.A,json:{addonId:'shop-1',count:2}});
 assert.equal((await f.me(owner.token)).shops.limit,5);
});

test('能力开关：套餐不含识图 / Agent 工具 / 自动接待时 403 feature_disabled',async t=>{
 const f=await fixture(t);
 const p=await f.call('/v1/admin/plans',{token:f.A,json:{id:'lite-t',name:'轻量版',priceCents:9900,monthlyPoints:1000,maxShops:1,maxSeats:1,features:[],listed:false,sort:5}});
 assert.equal(p.status,201);assert.deepEqual(p.body.plan.features,[]);
 const tm=await f.team('轻量店','lite-t');
 const u=await f.member(tm.id,'lite.agent');
 const tools=[{type:'function',function:{name:'search_knowledge',parameters:{type:'object'}}}];
 for(const body of [withImage,{...reply,tools},{...reply,auto:true}]){
  const r=await f.call('/v1/ai/chat',{token:u.token,json:body});assert.equal(r.status,403);assert.equal(r.body.error.code,'feature_disabled');
 }
 assert.equal((await f.call('/v1/ai/chat',{token:u.token,json:reply})).status,200);
 const fs=(await f.me(u.token)).features;
 assert.deepEqual(Object.keys(fs),core.FEATURE_KEYS);assert.ok(Object.values(fs).every(v=>v===false));
 const fd=await f.call('/v1/ai/chat',{token:u.token,json:withImage});assert.equal(fd.body.error.message,'当前版本未开通图片识别，请升级');assert.equal(fd.body.error.feature,'vision');assert.ok(fd.body.error.rechargeUrl);
 // 打开识图后立即生效
 assert.equal((await f.call('/v1/admin/plans/lite-t',{token:f.A,json:{name:'轻量版',priceCents:9900,monthlyPoints:1000,maxShops:1,maxSeats:1,features:['vision'],listed:false,sort:5}})).status,200);
 assert.equal((await f.call('/v1/ai/chat',{token:u.token,json:withImage})).status,200);
 // 有团队在用的套餐不能删
 assert.equal((await f.call('/v1/admin/plans/lite-t',{token:f.A,method:'DELETE'})).body.error.code,'plan_in_use');
});

test('非 admin 访问商业接口一律 403；未登录 401',async t=>{
 const f=await fixture(t);
 const tm=await f.team('权限店');
 const GETS=['/v1/admin/teams','/v1/admin/teams/'+tm.id,'/v1/admin/plans','/v1/admin/billing/rules','/v1/admin/billing/summary','/v1/admin/ledger','/v1/admin/ledger/stats','/v1/admin/ledger.csv'];
 const POSTS=[['/v1/admin/teams',{name:'x',planId:'std'}],['/v1/admin/teams/'+tm.id+'/points',{delta:100,reason:'偷加'}],['/v1/admin/teams/'+tm.id+'/subscription',{planId:'ent'}],
  ['/v1/admin/plans',{name:'x'}],['/v1/admin/addons',{name:'x'}],['/v1/admin/billing/rules',{rules:{}}],['/v1/admin/billing/rules/preview',{rules:{}}],['/v1/admin/teams/'+tm.id+'/members',{username:'shop.ops',role:'owner'}]];
 for(const p of GETS){assert.equal((await f.call(p)).status,401,p);const r=await f.call(p,{token:f.O});assert.equal(r.status,403,p);assert.equal(r.body.error.code,'forbidden');}
 for(const [p,json] of POSTS)assert.equal((await f.call(p,{token:f.O,json})).status,403,p);
 assert.equal((await f.call('/v1/admin/plans/std',{token:f.O,method:'DELETE'})).status,403);
 assert.equal((await f.me((await f.member(tm.id,'perm.agent')).token)).points.total,6000,'越权请求没有改动余额');
});

test('流水与审计：人工调整必须填原因，写入操作人；筛选、统计、CSV 导出（防公式注入）',async t=>{
 const f=await fixture(t);
 const tm=await f.team('审计店','pro-y',{orderNo:'PO-3001'});
 let r=await f.call('/v1/admin/teams/'+tm.id+'/points',{token:f.A,json:{delta:500}});
 assert.equal(r.status,400);
 r=await f.call('/v1/admin/teams/'+tm.id+'/points',{token:f.A,json:{delta:500,reason:'=HYPERLINK("x") 活动赠送',orderNo:'PO-3002'}});
 assert.equal(r.status,200);
 const L=(await f.call('/v1/admin/ledger?teamId='+tm.id+'&type=adjust',{token:f.A})).body.entries;
 assert.equal(L.length,1);assert.equal(L[0].delta,500);assert.equal(L[0].operator,'boss.admin');assert.equal(L[0].orderNo,'PO-3002');assert.match(L[0].note,/活动赠送/);
 const grant=(await f.call('/v1/admin/ledger?teamId='+tm.id+'&type=grant',{token:f.A})).body.entries[0];
 assert.equal(grant.delta,190000,'年付一次发放一整年的次数池');assert.equal(grant.orderNo,'PO-3001');assert.equal(grant.operator,'boss.admin');
 const audit=(await f.call('/v1/admin/audit?limit=50',{token:f.A})).body.entries;
 const adj=audit.find(e=>e.action==='points.adjust');
 assert.equal(adj.adminUsername,'boss.admin');assert.equal(adj.detail.teamId,tm.id);assert.equal(adj.detail.delta,500);assert.match(adj.detail.reason,/活动赠送/);
 assert.ok(audit.some(e=>e.action==='team.create'&&e.detail.teamName==='审计店'));
 // 时间筛选
 const today=new Date(f.clock.t+8*3600000).toISOString().slice(0,10),tomorrow=new Date(f.clock.t+8*3600000+DAY).toISOString().slice(0,10);
 assert.equal((await f.call('/v1/admin/ledger?teamId='+tm.id+'&from='+today+'&to='+today,{token:f.A})).body.total,2);
 assert.equal((await f.call('/v1/admin/ledger?teamId='+tm.id+'&from='+tomorrow,{token:f.A})).body.total,0);
 for(const q of ['?type=bogus','?teamId=x','?from=2026-13-40','?limit=0','?evil=1'])assert.equal((await f.call('/v1/admin/ledger'+q,{token:f.A})).status,400,q);
 // 统计
 const s=(await f.call('/v1/admin/ledger/stats?days=7',{token:f.A})).body;
 assert.equal(s.daily.length,7);assert.equal(s.totals.granted,190500);assert.equal(s.daily.at(-1).grant,190000);
 // CSV
 const csv=await f.call('/v1/admin/ledger.csv?teamId='+tm.id,{token:f.A});
 assert.equal(csv.status,200);assert.match(csv.headers.get('content-type'),/text\/csv/);
 assert.match(csv.body,/^\uFEFF?时间（北京）,团队/); // fetch.text() 会去掉 BOMassert.match(csv.body,/"'=HYPERLINK\(""x""\) 活动赠送"/);
 assert.ok((await f.call('/v1/admin/audit?limit=5',{token:f.A})).body.entries.some(e=>e.action==='ledger.export'));
});

test('计费规则：后台修改立即生效（需原因、写审计），预估每 1 万次调用扣多少次',async t=>{
 const f=await fixture(t);
 const tm=await f.team('规则店');
 const u=await f.member(tm.id,'rule.agent');
 const g=(await f.call('/v1/admin/billing/rules',{token:f.A})).body;
 assert.deepEqual(g.rules.purposes,{reply:1,summary:1,triage:0,welcome:1});assert.deepEqual(g.rules.image,{mode:'call',add:1});assert.equal(g.rules.welcomeBilling,true);
 assert.deepEqual(g.rules.tiers,[]);assert.equal(g.custom,false);assert.equal(g.unit,'次');
 const rules={...g.rules,purposes:{reply:2,summary:1,triage:0,welcome:1},image:{mode:'image',add:1}};
 assert.equal((await f.call('/v1/admin/billing/rules',{token:f.A,json:{rules}})).status,400,'缺原因');
 assert.equal((await f.call('/v1/admin/billing/rules',{token:f.A,json:{rules:{...rules,tiers:[{overTokens:9000,add:1},{overTokens:8000,add:2}]},reason:'调价'}})).status,400,'档位须递增');
 assert.equal((await f.call('/v1/admin/billing/rules',{token:f.A,json:{rules,reason:'旺季调价'}})).status,200);
 const two={purpose:'reply',messages:[{role:'user',content:[{type:'image_url',image_url:{url:PNG}},{type:'image_url',image_url:{url:PNG}}]}]};
 assert.equal((await f.call('/v1/ai/chat',{token:u.token,json:two})).body.billing.points,4);
 assert.equal((await f.call('/v1/billing/me',{token:u.token})).body.pricing.purposes.reply,2);
 assert.ok((await f.call('/v1/admin/audit',{token:f.A})).body.entries.some(e=>e.action==='rules.update'&&e.detail.reason==='旺季调价'));
 // 预估：样本是刚才那 1 次（reply、2 张图）→ 每次 4 次，每 1 万次调用扣 4 万次
 const p=(await f.call('/v1/admin/billing/rules/preview',{token:f.A,json:{rules}})).body;
 assert.equal(p.sampleCalls,1);assert.equal(p.perCall,4);assert.equal(p.perTenK,40000);assert.deepEqual(p.parts,{base:20000,image:20000,long:0});
 assert.equal(p.plans.find(x=>x.id==='std').callsPerMonth,1500);
});

test('套餐与附加项：智客档位种子、增删改，变更套餐重置周期并按新套餐发放；自定义额度；免费体验天数可设',async t=>{
 const f=await fixture(t);
 const list=(await f.call('/v1/admin/plans',{token:f.A})).body;
 // [id, 价格（分）, 周期, 每期次数, 店铺, 电脑, 子账号, 商品学习, 详情页学习]
 assert.deepEqual(list.plans.filter(p=>p.listed).map(p=>[p.id,p.priceCents,p.cycle,p.quota,p.maxShops,p.maxDevices,p.maxSubAccounts,p.maxProducts,p.maxDetailPages]),
  [['free',0,'month',300,1,1,0,100,100],['lite',36800,'month',6000,8,1,0,1000,1000],['pro-y',379000,'year',190000,null,5,5,10000,10000],
   ['ent-y',899000,'year',600000,null,null,30,null,null],['vip-y',1499000,'year',1200000,null,null,200,null,null],['custom-y',3999000,'year',4000000,null,null,null,null,null]]);
 const byId=new Map(list.plans.map(p=>[p.id,p]));
 assert.deepEqual(byId.get('lite').features,['autoReply','agentTools','offlineAlert','autoRelogin']);
 assert.ok(byId.get('pro-y').features.includes('vision')&&byId.get('pro-y').features.includes('refundIntercept'));
 assert.deepEqual(byId.get('ent-y').services,['fingerprint','proxyIp','specialist','seniorConfig']);
 assert.deepEqual(byId.get('custom-y').services,core.SERVICE_KEYS);
 assert.deepEqual(list.services.map(s=>[s.key,s.kind]),[['fingerprint','soon'],['proxyIp','soon'],['specialist','service'],['seniorConfig','service'],['hosting','service'],['onsite','service']]);
 assert.equal(byId.get('internal').teams,1);assert.equal(byId.get('internal').quota,null);
 assert.deepEqual(list.addons.map(a=>[a.id,a.name,a.priceCents,a.quantity]),[['shop-1','加店铺',2900,1],['seat-1','加子账号',4900,1],['points-5k','算力包 · 5,000 次',11900,5000],['points-20k','算力包 · 20,000 次',42900,20000],['points-100k','算力包 · 100,000 次',199000,100000]]);
 // 套餐编辑：周期、子账号、服务项校验
 assert.equal((await f.call('/v1/admin/plans',{token:f.A,json:{name:'x',cycle:'week',quota:1,features:[],listed:false}})).status,400);
 assert.equal((await f.call('/v1/admin/plans',{token:f.A,json:{name:'x',quota:1,features:[],services:['teleport'],listed:false}})).status,400);
 const np=await f.call('/v1/admin/plans',{token:f.A,json:{id:'year-t',name:'年付测试',cycle:'year',quota:12000,maxSubAccounts:3,maxDevices:2,maxProducts:50,maxDetailPages:20,features:['autoReply'],services:['hosting'],listed:false}});
 assert.equal(np.status,201);assert.equal(np.body.plan.maxSeats,4);assert.equal(np.body.plan.maxSubAccounts,3);assert.deepEqual(np.body.plan.services,['hosting']);
 const a=await f.call('/v1/admin/addons',{token:f.A,json:{name:'算力包 · 永久 1,000 次',kind:'points',priceCents:3900,quantity:1000,validityDays:null,listed:true,sort:60}});
 assert.equal(a.status,201);
 // 免费体验：销售开通时可设天数；非体验套餐不能设
 assert.equal((await f.call('/v1/admin/teams',{token:f.A,json:{name:'错误体验',planId:'lite',trialDays:3}})).status,400);
 const tm=await f.team('企业客户','free',{trialDays:15});
 let d=await f.detail(tm.id);
 assert.equal(d.team.status,'trial');assert.equal(d.team.points.total,300);assert.equal(d.team.expiresAt-d.team.periodStart,15*DAY);
 await f.call('/v1/admin/teams/'+tm.id+'/addons',{token:f.A,json:{addonId:a.body.addon.id}});
 // 年付套餐只能按整年开通
 assert.equal((await f.call('/v1/admin/teams/'+tm.id+'/subscription',{token:f.A,json:{planId:'ent-y',months:6}})).status,400);
 assert.equal((await f.call('/v1/admin/teams/'+tm.id+'/subscription',{token:f.A,json:{planId:'ent-y',months:24,orderNo:'CT-2026-001'}})).status,200);
 assert.equal((await f.call('/v1/admin/teams/'+tm.id+'/limits',{token:f.A,json:{customPoints:250000,customSeats:60,customShops:null,customDevices:12,customProducts:500,extraSeats:0,extraShops:5,reason:'合同 CT-2026-001'}})).status,200);
 d=await f.detail(tm.id);
 assert.equal(d.team.status,'active');assert.equal(d.team.cycle,'year');assert.equal(d.team.planId,'ent-y');
 assert.equal(d.team.points.monthly,600000,'变更时按当时额度发放');assert.equal(d.team.points.addon,1000,'加购次数保留');
 assert.equal(d.team.seats.limit,60);assert.equal(d.team.shops.limit,null,'不限店铺 + 加购仍是不限');assert.equal(d.team.points.monthlyGrant,250000);
 assert.equal(d.team.devices.limit,12);assert.equal(d.team.products.limit,500);assert.equal(d.team.detailPages.limit,null);
 assert.deepEqual(d.team.services.map(s=>s.key),['fingerprint','proxyIp','specialist','seniorConfig']);
 assert.ok(d.ledger.some(e=>e.type==='expire'&&e.delta===-300),'体验剩余次数清零');
 // 年付：一个月后不发放（仍是同一个次数池）；满一年进入下一期，按自定义额度发放
 f.clock.t=core.addMonths(d.team.periodStart,1)+1000;
 assert.equal((await f.detail(tm.id)).team.points.monthly,600000);
 f.clock.t=core.addMonths(d.team.periodStart,12)+1000;
 assert.equal((await f.detail(tm.id)).team.points.monthly,250000);
 // 删除
 assert.equal((await f.call('/v1/admin/addons/'+a.body.addon.id,{token:f.A,method:'DELETE'})).status,200);
 const lst=(await f.call('/v1/admin/teams',{token:f.A})).body;
 assert.ok(lst.teams.some(x=>x.name==='企业客户'));assert.equal(lst.summary.activeTeams,2);
 assert.equal(lst.teams.find(x=>x.name==='企业客户').quota.periodGrant,250000);
 assert.equal((await f.call('/v1/admin/teams',{token:f.A,json:{name:'企业客户',planId:'std'}})).status,409);
});

test('billing-core：按北京时间加月、月末对齐，跨多个周期只发放一次',()=>{
 const t=Date.UTC(2026,0,30,16,0,0)-8*3600000+8*3600000; // 北京 2026-01-31 00:00
 const bj=x=>new Date(x+8*3600000).toISOString().slice(0,10);
 assert.equal(bj(t),'2026-01-31');assert.equal(bj(core.addMonths(t,1)),'2026-02-28');assert.equal(bj(core.addMonths(t,2)),'2026-03-31');
 const plan={id:'std',name:'标准版',monthly_points:100,features:[]};
 const st={team:{id:'x',status:'active',monthly_balance:0,addon_balance:0,period_used:0},plan:null,lots:[],ledger:[],newLots:[]};
 core.subscribe(st,plan,{months:12},t,{});
 assert.equal(st.team.monthly_balance,100);
 core.charge(st,30,t+1,{});
 core.settle(st,core.addMonths(t,3)+5);   // 空转了两个月
 assert.equal(st.team.monthly_balance,100);assert.equal(bj(st.team.period_start),'2026-04-30'.replace('30','30'));
 assert.equal(st.ledger.filter(e=>e.type==='grant').length,2);assert.equal(st.ledger.filter(e=>e.type==='expire').length,1);
 assert.equal(core.cost(core.DEFAULT_RULES,{purpose:'reply',images:2,tokens:20000}),2); // 带图 = 回复 1 + 识图 1，不按 token 加档
 assert.equal(core.cost(core.DEFAULT_RULES,{purpose:'welcome'}),1);
 assert.equal(core.cost({...core.DEFAULT_RULES,welcomeBilling:false},{purpose:'welcome'}),0);
 assert.equal(core.cost({...core.DEFAULT_RULES,tiers:[{overTokens:16000,add:1}]},{purpose:'reply',images:2,tokens:20000}),3); // 兼容：配置长对话档后加扣
 // 旧版存储里的规则（没有 welcome 与开关）读出时补默认值，不丢掉后台改过的其它值
 const old=core.withDefaults({purposes:{reply:2,summary:1,triage:0},image:{mode:'call',add:2},tiers:[],lowBalanceRatio:0.2,lowBalanceMin:100,expiringDays:7,yearlyDiscount:0.83});
 assert.deepEqual(old.purposes,{reply:2,summary:1,triage:0,welcome:1});assert.equal(old.welcomeBilling,true);assert.equal(old.lowBalanceRatio,0.2);
 assert.ok(core.cleanRules({...core.DEFAULT_RULES,purposes:{reply:-1,summary:1,triage:0}}).error);
});

test('欢迎语：走模型时用途 welcome 扣 1 次，后台关闭「欢迎语计费」后不扣；带图仍按识图扣',async t=>{
 const f=await fixture(t);
 const tm=await f.team('欢迎店');
 const u=await f.member(tm.id,'welcome.agent');
 let r=await f.call('/v1/ai/chat',{token:u.token,json:{...reply,purpose:'welcome'}});
 assert.equal(r.status,200);assert.equal(r.body.billing.cost,1);assert.equal(r.body.billing.balance,5999);
 const g=(await f.call('/v1/admin/billing/rules',{token:f.A})).body;
 assert.ok(g.purposes.some(p=>p.key==='welcome'));
 assert.equal((await f.call('/v1/admin/billing/rules',{token:f.A,json:{rules:{...g.rules,welcomeBilling:'no'},reason:'测试'}})).status,400);
 assert.equal((await f.call('/v1/admin/billing/rules',{token:f.A,json:{rules:{...g.rules,welcomeBilling:false},reason:'欢迎语不计费活动'}})).status,200);
 r=await f.call('/v1/ai/chat',{token:u.token,json:{...reply,purpose:'welcome'}});assert.equal(r.body.billing.cost,0);
 r=await f.call('/v1/ai/chat',{token:u.token,json:{...withImage,purpose:'welcome'}});assert.equal(r.body.billing.cost,1,'欢迎语不计费，但识图仍扣 1');
 r=await f.call('/v1/ai/chat',{token:u.token,json:reply});assert.equal(r.body.billing.cost,1,'普通回复不受影响');
 const b=await f.me(u.token);assert.equal(b.pricing.welcomeBilling,false);assert.equal(b.quota.remaining,5997);
 // 未知用途拒绝
 assert.equal((await f.call('/v1/ai/chat',{token:u.token,json:{...reply,purpose:'greet'}})).status,400);
});

test('月付与年付：轻享版每月发放 6000、月末清零；专业版一次发放 19 万次全年池，不按月发放，满一年清零再发',async t=>{
 const f=await fixture(t);
 const lite=await f.team('轻享店','lite',{months:3});
 const pro=await f.team('专业店','pro-y',{months:24});
 let dl=await f.detail(lite.id),dp=await f.detail(pro.id);
 assert.equal(dl.team.cycle,'month');assert.equal(dl.team.points.monthly,6000);assert.equal(dl.team.periodEnd,core.addMonths(dl.team.periodStart,1));
 assert.equal(dp.team.cycle,'year');assert.equal(dp.team.points.monthly,190000);assert.equal(dp.team.periodEnd,core.addMonths(dp.team.periodStart,12));
 assert.equal(dp.team.expiresAt,core.addMonths(dp.team.periodStart,24));
 // 用掉一些
 await f.call('/v1/admin/teams/'+lite.id+'/points',{token:f.A,json:{delta:-1000,reason:'模拟已用'}});
 await f.call('/v1/admin/teams/'+pro.id+'/points',{token:f.A,json:{delta:-50000,reason:'模拟已用'}});
 const start=dl.team.periodStart;
 // 一个月后：轻享版清零重发 6000；专业版不发放、余额不变
 f.clock.t=core.addMonths(start,1)+60000;
 dl=await f.detail(lite.id);dp=await f.detail(pro.id);
 assert.equal(dl.team.points.monthly,6000);assert.equal(dp.team.points.monthly,140000);
 assert.equal(dl.ledger.filter(e=>e.type==='grant').length,2);assert.equal(dp.ledger.filter(e=>e.type==='grant').length,1);
 assert.equal(dl.ledger.find(e=>e.type==='expire').delta,-5000);
 // 11 个月后专业版仍是同一个池
 f.clock.t=core.addMonths(start,11)+60000;
 assert.equal((await f.detail(pro.id)).team.points.monthly,140000);
 assert.equal((await f.detail(lite.id)).team.status,'expired','轻享版 3 个月到期');
 // 满一年：剩余 14 万清零，发放新一年 19 万
 f.clock.t=core.addMonths(start,12)+60000;
 dp=await f.detail(pro.id);
 assert.equal(dp.team.points.monthly,190000);assert.equal(dp.team.quota.percent,100);
 assert.ok(dp.ledger.some(e=>e.type==='expire'&&e.delta===-140000&&e.note==='本期算力到期清零'));
 // 续费年付需整年
 assert.equal((await f.call('/v1/admin/teams/'+pro.id+'/renew',{token:f.A,json:{months:6}})).status,400);
 assert.equal((await f.call('/v1/admin/teams/'+pro.id+'/renew',{token:f.A,json:{months:12}})).status,200);
 assert.equal((await f.detail(pro.id)).team.expiresAt,core.addMonths(start,36));
});

test('电脑登录数：登记 / 超限 403 device_limit 中文提示、/v1/ai/chat 校验 X-Yike-Device、30 天无心跳自动释放、后台踢下线',async t=>{
 const f=await fixture(t);
 const tm=await f.team('电脑店','lite',{months:3}); // 轻享版：1 台电脑
 const owner=await f.member(tm.id,'pc.owner','owner');
 const K=c=>c.repeat(64);
 // 有电脑上限的团队：不带设备头的 AI 调用要求升级客户端
 let r=await f.call('/v1/ai/chat',{token:owner.token,json:reply});
 assert.equal(r.status,403);assert.equal(r.body.error.code,'device_required');
 // 参数校验
 for(const bad of [{},{deviceKey:'short'},{deviceKey:K('a'),name:'x'.repeat(65)}])assert.equal((await f.call('/v1/billing/devices',{token:owner.token,json:bad})).status,400);
 r=await f.call('/v1/billing/devices',{token:owner.token,json:{deviceKey:K('a'),name:'前台 MacBook'}});
 assert.equal(r.status,201);assert.equal(r.body.used,1);assert.equal(r.body.limit,1);
 r=await f.call('/v1/billing/devices',{token:owner.token,json:{deviceKey:K('a'),name:'前台 MacBook'}});
 assert.equal(r.status,200,'同一台重复登记幂等');assert.equal(r.body.created,false);
 r=await f.call('/v1/billing/devices',{token:owner.token,json:{deviceKey:K('b'),name:'仓库电脑'}});
 assert.equal(r.status,403);assert.equal(r.body.error.code,'device_limit');
 assert.equal(r.body.error.message,'当前版本最多允许 1 台电脑登录，请升级');assert.ok(r.body.error.rechargeUrl);
 // AI 调用：已登记的可用，未登记的拒绝
 r=await f.call('/v1/ai/chat',{token:owner.token,json:reply,device:K('a')});assert.equal(r.status,200);assert.equal(r.body.billing.cost,1);
 r=await f.call('/v1/ai/chat',{token:owner.token,json:reply,device:K('b')});assert.equal(r.status,403);assert.equal(r.body.error.code,'device_not_registered');
 assert.equal((await f.call('/v1/ai/chat',{token:owner.token,json:reply,device:'bad key!'})).status,400);
 let b=await f.me(owner.token,K('a'));
 assert.deepEqual(b.devices,{used:1,limit:1,percent:100,current:{registered:true}});
 assert.equal((await f.me(owner.token,K('b'))).devices.current.registered,false);
 const list=(await f.call('/v1/billing/devices',{token:owner.token,device:K('a')})).body;
 assert.equal(list.devices.length,1);assert.equal(list.devices[0].name,'前台 MacBook');assert.equal(list.devices[0].current,true);
 // 29 天后有心跳（me 带设备头）→ 仍占用；再过 31 天没心跳 → 自动释放，别的电脑可以登记
 f.clock.t+=29*DAY;await f.me(owner.token,K('a'));
 f.clock.t+=29*DAY;
 assert.equal((await f.call('/v1/billing/devices',{token:owner.token,json:{deviceKey:K('b')}})).status,403,'有心跳的不释放');
 f.clock.t+=2*DAY;
 r=await f.call('/v1/billing/devices',{token:owner.token,json:{deviceKey:K('b'),name:'仓库电脑'}});
 assert.equal(r.status,201,'30 天无心跳自动释放');
 r=await f.call('/v1/ai/chat',{token:owner.token,json:reply,device:K('a')});assert.equal(r.body.error.code,'device_not_registered');
 // 后台：团队详情看到设备，踢下线后该电脑的 AI 调用被拒、名额释放
 let d=await f.detail(tm.id);
 assert.deepEqual(d.devices.map(x=>[x.name,x.username]),[['仓库电脑','pc.owner']]);assert.equal(d.team.devices.used,1);assert.equal(d.team.devices.limit,1);
 assert.equal((await f.call('/v1/admin/teams/'+tm.id+'/devices/'+d.devices[0].id,{token:f.O,method:'DELETE'})).status,403);
 assert.equal((await f.call('/v1/admin/teams/'+tm.id+'/devices/'+d.devices[0].id,{token:f.A,method:'DELETE'})).status,200);
 assert.equal((await f.call('/v1/admin/teams/'+tm.id+'/devices/'+d.devices[0].id,{token:f.A,method:'DELETE'})).status,404);
 assert.ok((await f.call('/v1/admin/audit?limit=5',{token:f.A})).body.entries.some(e=>e.action==='device.kick'&&e.detail.deviceName==='仓库电脑'));
 assert.equal((await f.me(owner.token,K('b'))).devices.current.registered,false);
 assert.equal((await f.call('/v1/ai/chat',{token:owner.token,json:reply,device:K('b')})).body.error.code,'device_not_registered');
 // 本机退出释放自己的占用
 assert.equal((await f.call('/v1/billing/devices',{token:owner.token,json:{deviceKey:K('c')}})).status,201);
 assert.equal((await f.call('/v1/billing/devices/'+K('c'),{token:owner.token,method:'DELETE'})).status,200);
 assert.equal((await f.call('/v1/billing/devices/'+K('c'),{token:owner.token,method:'DELETE'})).status,404);
 // 自定义电脑数后放行第二台
 assert.equal((await f.call('/v1/admin/teams/'+tm.id+'/limits',{token:f.A,json:{customDevices:2,reason:'客户加购电脑'}})).status,200);
 assert.equal((await f.call('/v1/billing/devices',{token:owner.token,json:{deviceKey:K('d')}})).status,201);
 assert.equal((await f.call('/v1/billing/devices',{token:owner.token,json:{deviceKey:K('e')}})).status,201);
 assert.equal((await f.call('/v1/billing/devices',{token:owner.token,json:{deviceKey:K('f')}})).body.error.message,'当前版本最多允许 2 台电脑登录，请升级');
 // 电脑数不限的团队（内部）：不带设备头也可调用
 assert.equal((await f.call('/v1/ai/chat',{token:f.A,json:reply})).status,200);
});

test('商品学习 / 详情页学习：按摘要去重计数，超上限整批拒绝 403 learning_limit，可移除后再学',async t=>{
 const f=await fixture(t);
 const tm=await f.team('学习店','lite',{months:1});
 const u=await f.member(tm.id,'learn.owner','owner');
 const k=i=>'p'+String(i).padStart(20,'0');
 assert.equal((await f.call('/v1/admin/teams/'+tm.id+'/limits',{token:f.A,json:{customProducts:3,customDetailPages:1,reason:'测试上限'}})).status,200);
 for(const bad of [{kind:'video',keys:[k(1)]},{kind:'product',keys:[]},{kind:'product',keys:['短']},{kind:'product',keys:Array.from({length:201},(_,i)=>k(i))}])
  assert.equal((await f.call('/v1/billing/learning',{token:u.token,json:bad})).status,400);
 let r=await f.call('/v1/billing/learning',{token:u.token,json:{kind:'product',keys:[k(1),k(2),k(2)]}});
 assert.equal(r.status,200);assert.deepEqual(r.body,{kind:'product',added:2,used:2,limit:3});
 r=await f.call('/v1/billing/learning',{token:u.token,json:{kind:'product',keys:[k(2),k(3)]}});assert.deepEqual([r.body.added,r.body.used],[1,3]);
 r=await f.call('/v1/billing/learning',{token:u.token,json:{kind:'product',keys:[k(3),k(4)]}});
 assert.equal(r.status,403);assert.equal(r.body.error.code,'learning_limit');assert.equal(r.body.error.message,'当前版本商品学习最多 3 个（已用 3），请升级');
 r=await f.call('/v1/billing/learning',{token:u.token,json:{kind:'product',keys:[k(1)]}});assert.equal(r.status,200,'已学过的不占新名额');assert.equal(r.body.added,0);
 // 详情页单独计数
 assert.equal((await f.call('/v1/billing/learning',{token:u.token,json:{kind:'detail',keys:[k(9)]}})).status,200);
 assert.equal((await f.call('/v1/billing/learning',{token:u.token,json:{kind:'detail',keys:[k(8)]}})).status,403);
 let b=await f.me(u.token);
 assert.deepEqual(b.products,{used:3,limit:3,percent:100});assert.deepEqual(b.detailPages,{used:1,limit:1,percent:100});
 r=await f.call('/v1/billing/learning/remove',{token:u.token,json:{kind:'product',keys:[k(1),k(7)]}});assert.deepEqual(r.body,{kind:'product',removed:1,used:2});
 assert.equal((await f.call('/v1/billing/learning',{token:u.token,json:{kind:'product',keys:[k(4)]}})).status,200);
 assert.deepEqual((await f.call('/v1/billing/learning',{token:u.token})).body,{products:{used:3,limit:3,percent:100},detailPages:{used:1,limit:1,percent:100}});
 const d=await f.detail(tm.id);assert.deepEqual([d.team.products.used,d.team.detailPages.used],[3,1]);
});

test('/v1/billing/me：档位名、周期、到期、剩余百分比、各项占用与上限、功能开关与服务项',async t=>{
 const f=await fixture(t);
 const tm=await f.team('全景店','ent-y',{months:12});
 const u=await f.member(tm.id,'me.owner','owner');await f.member(tm.id,'me.agent');
 await f.call('/v1/billing/shops',{token:u.token,json:{shopKey:'s'.repeat(32),platform:'douyin',name:'抖店 1'}});
 await f.call('/v1/billing/devices',{token:u.token,json:{deviceKey:'d'.repeat(64),name:'办公室'}});
 await f.call('/v1/admin/teams/'+tm.id+'/points',{token:f.A,json:{delta:-450000,reason:'模拟已用'}});
 const b=await f.me(u.token,'d'.repeat(64));
 assert.deepEqual(b.plan,{id:'ent-y',name:'企业版',cycle:'year',priceCents:899000,priceText:null});
 assert.equal(b.subscription.status,'active');assert.equal(b.subscription.expiresAt,core.addMonths(b.subscription.periodStart,12));
 assert.equal(b.quota.remaining,150000);assert.equal(b.quota.total,600000);assert.equal(b.quota.percent,25);assert.equal(b.quota.unit,'次');assert.equal(b.quota.cycle,'year');
 assert.deepEqual(b.shops,{used:1,limit:null,percent:null});assert.deepEqual(b.devices,{used:1,limit:null,percent:null,current:{registered:true}});
 assert.deepEqual(b.subAccounts,{used:1,limit:30,percent:3.3});assert.deepEqual(b.products,{used:0,limit:null,percent:null});
 assert.equal(b.features.vision,true);assert.equal(b.features.refundIntercept,true);
 assert.deepEqual(b.services.map(s=>[s.name,s.kindName]),[['指纹防关联','即将支持'],['代理 IP','即将支持'],['专员 1V1 配置','服务项'],['高级配置师','服务项']]);
 assert.equal(b.rechargeUrl,'https://203.0.113.10/pricing/?from=client');
 // 内部无限团队
 const i=await f.me(f.A);assert.equal(i.quota.unlimited,true);assert.equal(i.quota.percent,100);assert.equal(i.quota.remaining,null);
});

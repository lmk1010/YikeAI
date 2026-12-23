'use strict';
// 本机演示 / 截图用：真实 apps/auth（临时 SQLite）+ brain（内存存储）+ 一个同源网关，并造足量演示数据。
// 用法：node test/demo-server.js [端口，默认 4900]   → 打开 http://127.0.0.1:4900/admin/
// 管理员：boss.admin / demo-password-2026（仅本机演示，进程退出即销毁）。不调用任何外部服务。
const http=require('node:http'),{mkdtemp,rm}=require('node:fs/promises'),{tmpdir}=require('node:os'),{join}=require('node:path'),{randomBytes,createHash}=require('node:crypto');
const {createApp}=require('../server'),{openMemoryStore}=require('../store');
const core=require('../billing-core'),{INTERNAL_TEAM_ID}=require('../billing-seed');
const auth=require('../../auth/server'),{openStore:openAuthStore}=require('../../auth/store');

const PORT=Number(process.argv[2]||process.env.DEMO_PORT||4900),INTERNAL=randomBytes(32).toString('hex');
const ADMIN_PW='demo-password-2026',DAY=86400000,TZ=8*3600000;
const listen=(s,port=0)=>new Promise((ok,no)=>{s.once('error',no);s.listen(port,'127.0.0.1',()=>ok('http://127.0.0.1:'+s.address().port));});

// 可复现的伪随机
let seed=20261209;const rnd=()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296;};
const pick=(arr,w)=>{let x=rnd()*w.reduce((a,b)=>a+b,0);for(let i=0;i<arr.length;i++){x-=w[i];if(x<=0)return arr[i];}return arr.at(-1);};
const gauss=()=>{let u=0,v=0;while(!u)u=rnd();while(!v)v=rnd();return Math.sqrt(-2*Math.log(u))*Math.cos(2*Math.PI*v);};

const USERS=[
 ['boss.admin','admin',1.0],['lin.yue','admin',0.4],['chen.xiaomei','operator',1.6],['wang.hao','operator',1.3],['zhao.lei','operator',1.1],
 ['sun.ting','operator',0.9],['zhou.jie','operator',0.8],['wu.fang','operator',0.7],['zheng.kai','operator',0.6],['he.qing','operator',0.5],
 ['ma.lili','operator',0.35],['guo.peng','operator',0.25],['tang.yu','operator',0.15],['xu.nan','operator',0],
];
const SHOPS=['dy-qimu-home','dy-xiaoman-beauty','dy-beifang-food','dy-lanshan-tea','dy-mumu-baby','dy-jiangnan-silk',null];
const HOUR_W=[1,0.5,0.3,0.2,0.2,0.3,0.8,2,4,7,9,9,6,5,7,8,8,7,6,6,8,9,6,3];
const ERRORS=['upstream_timeout','upstream_error','upstream_busy','rate_limited','quota_exceeded','upstream_invalid'];

async function main(){
 const dir=await mkdtemp(join(tmpdir(),'yike-brain-demo-')),authStore=openAuthStore({dir});
 const pub=auth.createApp({store:authStore,loginLimits:{cap:500,globalCap:5000}}),internal=auth.createInternalApp({store:authStore,token:INTERNAL});
 const authOrigin=await listen(pub),internalOrigin=await listen(internal);
 const store=openMemoryStore({maxRows:400000,implicitTeam:false});
 const brain=createApp({store,authOrigin,deepseekBase:'http://127.0.0.1:9/v1',deepseekKey:'',dailyTokens:200000,perMinuteCap:1000,adminPerMinute:100000,
  internalAdminOrigin:internalOrigin,internalAdminToken:INTERNAL,log:{error(){},warn(){}}});
 const brainOrigin=await listen(brain);

 // 账号
 const ids={},pw={};
 for(const [name,role] of USERS){pw[name]=name==='boss.admin'?ADMIN_PW:randomBytes(12).toString('base64url');ids[name]=(await authStore.create(name,pw[name],role)).id;}
 // 部分账号登录过（产生最近登录时间与会话）
 for(const [name] of USERS.slice(0,10))for(let i=0;i<1+Math.floor(rnd()*3);i++)
  await fetch(authOrigin+'/v1/login',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({username:name,password:pw[name]})});
 authStore.manage('guo.peng','disable');authStore.manage('tang.yu','disable');

 // 90 天用量：逐日增长 + 周末回落 + 用户活跃度差异
 const now=Date.now(),today=Math.floor((now+TZ)/DAY),nowHour=Math.floor(((now+TZ)%DAY)/3600000);
 let rows=0;
 for(let d=today-89;d<=today;d++){
  const dow=new Date(d*DAY).getUTCDay(),growth=0.55+0.45*(d-(today-89))/89,weekend=dow===0||dow===6?0.72:1;
  for(const [name,,act] of USERS){
   if(!act)continue;
   const n=Math.max(0,Math.round((26*act*growth*weekend)*(0.8+rnd()*0.4)));
   const shops=SHOPS.filter((_,i)=>(name.length+i)%3!==0);
   for(let i=0;i<n;i++){
    let hour=pick([...Array(24).keys()],HOUR_W);
    if(d===today&&hour>nowHour)hour=Math.floor(rnd()*(nowHour+1));
    const at=d*DAY-TZ+hour*3600000+Math.floor(rnd()*3600000);
    const purpose=pick(['reply','triage','summary'],[66,24,10]);
    const fail=rnd()<(d>today-4?0.045:0.028);
    const latency=Math.max(80,Math.round(Math.exp(7.0+0.55*gauss())*(purpose==='summary'?1.6:1)));
    const pt=fail?0:Math.round((purpose==='summary'?2600:purpose==='triage'?900:1500)*(0.6+rnd()*0.8));
    const ct=fail?0:Math.round((purpose==='summary'?380:purpose==='triage'?60:180)*(0.6+rnd()*0.8));
    await store.record({user_id:ids[name],at,purpose,shop_id:pick(shops,shops.map((_,j)=>6-j)),prompt_tokens:pt,completion_tokens:ct,
     ok:!fail,error_code:fail?pick(ERRORS,[40,22,14,10,8,6]):null,latency_ms:fail&&rnd()<0.5?Math.round(25000+rnd()*5000):latency,images:rnd()<0.12?1+Math.floor(rnd()*3):0});
    rows++;
   }
  }
 }
 // 今日把两个账号推到额度附近
 for(const [name,target] of [['chen.xiaomei',190000],['wang.hao',168000]]){
  let used=await store.usedTokens(ids[name],today*DAY-TZ);
  while(used<target){const t=Math.min(6000,target-used);await store.record({user_id:ids[name],at:now-Math.floor(rnd()*3600000*Math.max(1,nowHour)),purpose:'reply',shop_id:'dy-qimu-home',prompt_tokens:t-400,completion_tokens:400,ok:true,error_code:null,latency_ms:900+Math.floor(rnd()*800),images:0});used+=t;rows++;}
 }

 // 额度覆盖与审计
 const quotas=[['zhao.lei',60000],['sun.ting',50000],['ma.lili',30000],['wang.hao',180000],['chen.xiaomei',200000]];
 for(const [name,v] of quotas)await store.setQuota(ids[name],v,{at:now-Math.floor(rnd()*20)*DAY,by:ids['boss.admin']});
 const acts=[
  [26,'boss.admin','user.create','tang.yu',{username:'tang.yu',role:'operator'}],[24,'boss.admin','user.create','guo.peng',{username:'guo.peng',role:'operator'}],
  [20,'lin.yue','quota.set','sun.ting',{username:'sun.ting',dailyTokens:50000,previous:null}],[15,'boss.admin','user.create','xu.nan',{username:'xu.nan',role:'operator'}],
  [12,'boss.admin','quota.set','ma.lili',{username:'ma.lili',dailyTokens:30000,previous:80000}],[9,'lin.yue','user.reset_password','he.qing',{username:'he.qing'}],
  [6,'boss.admin','user.disable','guo.peng',{username:'guo.peng'}],[4.2,'boss.admin','quota.set','zhao.lei',{username:'zhao.lei',dailyTokens:60000,previous:100000}],
  [3,'lin.yue','user.revoke','zheng.kai',{username:'zheng.kai'}],[2.1,'boss.admin','user.disable','tang.yu',{username:'tang.yu'}],
  [1.3,'boss.admin','quota.set','wang.hao',{username:'wang.hao',dailyTokens:180000,previous:null}],[0.6,'lin.yue','user.enable','zheng.kai',{username:'zheng.kai'}],
  [0.25,'boss.admin','quota.set','chen.xiaomei',{username:'chen.xiaomei',dailyTokens:200000,previous:150000}],[0.04,'boss.admin','user.revoke','wu.fang',{username:'wu.fang'}],
 ];
 for(const [daysAgo,admin,action,target,detail] of acts)
  await store.audit({at:Math.round(now-daysAgo*DAY),admin_user_id:ids[admin],action,target_user_id:ids[target],detail:JSON.stringify(detail)});

 // ---- 商业：团队、订阅、店铺、电脑、按历史用量回放的算力流水 ----
 const ledgerRows=await seedBilling({store,ids,now,today});

 // 同源网关：账号接口转 auth，其余转 brain（与线上 gateway 一致）
 const AUTH_PATHS=new Set(['/v1/login','/v1/logout','/v1/me','/v1/password']);
 const gw=http.createServer((req,res)=>{
  const target=new URL(AUTH_PATHS.has(req.url.split('?')[0])?authOrigin:brainOrigin);
  const p=http.request({host:target.hostname,port:target.port,path:req.url,method:req.method,headers:req.headers},r=>{res.writeHead(r.statusCode,r.headers);r.pipe(res);});
  p.on('error',()=>{res.writeHead(502);res.end();});req.pipe(p);
 });
 const origin=await listen(gw,PORT);
 console.log('易客后台演示：'+origin+'/admin/  账号 boss.admin / '+ADMIN_PW+'  （'+USERS.length+' 个账号，'+rows+' 条用量，'+ledgerRows+' 条算力流水）');
 const stop=async()=>{gw.close();brain.close();pub.close();internal.close();authStore.close();await rm(dir,{recursive:true,force:true});process.exit(0);};
 process.once('SIGINT',stop);process.once('SIGTERM',stop);
}

// 团队：[名称, 套餐, 开通于几天前, 时长（月）, 成员 [账号, 角色], 店铺数, 结束状态, 年付]
const TEAMS=[
 ['杭州木木母婴','pro-y',88,12,[['chen.xiaomei','owner'],['wang.hao','admin'],['zhao.lei','agent'],['sun.ting','agent']],6,null,true],
 ['北方食品旗舰店','lite',75,6,[['zhou.jie','owner']],3,null,false],
 ['兰山茶叶','lite',27,1,[['zheng.kai','owner']],2,'low',false],
 ['江南丝绸坊','free',6,1,[['he.qing','owner']],1,null,false],
 ['小满美妆集团','ent-y',62,12,[['ma.lili','owner'],['guo.peng','agent'],['tang.yu','agent'],['xu.nan','admin']],14,'ent',true],
 ['七木家居','pro-y',40,12,[['wu.fang','owner']],4,'paused',true],
 ['星河数码','lite',52,1,[],1,null,false],
 ['青禾生鲜','lite',3,1,[],0,null,false],
];
async function seedBilling({store,ids,now,today}){
 const rules=core.DEFAULT_RULES,t0=today*DAY-TZ;
 for(const [name] of [['boss.admin'],['lin.yue']])await store.setMember(ids[name],INTERNAL_TEAM_ID,'admin',now-90*DAY);
 const teamOf=new Map(),plans=new Map((await store.listPlans()).map(p=>[p.id,p]));
 let k=0;
 for(const [name,planId,ago,months,members,shopCount,end,yearly] of TEAMS){
  const id='7e4a0000-0000-4000-8000-'+String(++k).padStart(12,'0'),at=t0-ago*DAY+10*3600000;
  await store.createTeam({id,name,plan_id:planId,status:'active',cycle:yearly?'year':'month',anchor_at:at,period_start:at,period_end:null,expires_at:null,monthly_balance:0,addon_balance:0,period_used:0,
   extra_seats:0,extra_shops:0,custom_points:null,custom_seats:null,custom_shops:null,note:end==='ent'?'合同 CT-2026-018，客户经理 林悦':null,created_at:at,updated_at:at});
  await store.withTeam(id,st=>core.subscribe(st,plans.get(planId),{months,cycle:yearly?'year':'month'},at,{operatorId:ids['boss.admin'],orderNo:'PO-'+(202600+k*7)}));
  if(end==='ent')await store.withTeam(id,st=>{Object.assign(st.team,{custom_points:240000,custom_seats:60,extra_shops:5});});
  for(const [u,role] of members){await store.setMember(ids[u],id,role,at);teamOf.set(ids[u],id);}
  for(let i=0;i<shopCount;i++){const plat=['douyin','pdd','douyin','taobao','jd','xhs'][i%6];
   await store.bindShop(id,{shop_key:createHash('sha256').update(name+i).digest('hex').slice(0,32),platform:plat,name:name.slice(0,4)+['旗舰店','官方店','专营店','二店','折扣店','直播间'][i%6],bound_by:ids[members[0]?.[0]]??null,bound_at:at+i*3*3600000});}
  // 电脑登录：每个成员一台（最后心跳分布在最近几天），超出套餐的不会登记成功
  for(const [i,[u]] of members.entries()){const seen=Math.max(at,now-(i*29+3)*3600000);
   await store.registerDevice(id,{device_key:createHash('sha256').update('pc'+name+u).digest('hex'),name:['前台 MacBook','客服 1 号机','仓库 Windows','运营 iMac'][i%4],user_id:ids[u],at:seen},{staleBefore:now-30*DAY});}
  // 商品学习：按店铺数模拟
  if(shopCount)await store.learnItems(id,'product',Array.from({length:Math.min(120,shopCount*17)},(_,i)=>createHash('sha256').update(name+'p'+i).digest('hex')),at+DAY);
  await store.audit({at,admin_user_id:ids['boss.admin'],action:'team.create',target_user_id:null,detail:JSON.stringify({teamId:id,teamName:name,planId,months})});
  TEAMS[k-1].id=id;
 }
 // 加购与调整（按时间点插入回放）
 const T=n=>TEAMS[n].id,events=[
  [T(0),t0-41*DAY+15*3600000,st=>core.topup(st,20000,365,t0-41*DAY+15*3600000,{operatorId:ids['lin.yue'],orderNo:'PO-203118',ref:'points-20k',note:'算力包 · 20,000 次 × 1'})],
  [T(4),t0-30*DAY+11*3600000,st=>core.topup(st,100000,365,t0-30*DAY+11*3600000,{operatorId:ids['boss.admin'],orderNo:'CT-2026-018',ref:'points-100k',note:'算力包 · 100,000 次 × 1'})],
  [T(1),t0-12*DAY+16*3600000,st=>core.adjust(st,300,t0-12*DAY+16*3600000,{operatorId:ids['lin.yue'],note:'11 月 28 日模型故障补偿'})],
  [T(1),t0-9*DAY+10*3600000,st=>{st.team.extra_seats+=0;core.topup(st,5000,365,t0-9*DAY+10*3600000,{operatorId:ids['boss.admin'],orderNo:'PO-203377',ref:'points-5k',note:'算力包 · 5,000 次 × 1'});}],
 ];
 // 按时间回放成功调用的扣费
 const usage=store.rows().filter(r=>r.ok&&teamOf.has(r.user_id)).sort((a,b)=>a.at-b.at);
 let ei=0;events.sort((a,b)=>a[1]-b[1]);
 for(const r of usage){
  while(ei<events.length&&events[ei][1]<=r.at){const [tid,at,fn]=events[ei++];await store.withTeam(tid,st=>{core.settle(st,at);fn(st);});}
  const tid=teamOf.get(r.user_id),team=await store.getTeam(tid);
  if(team.created_at>r.at)continue;
  await store.withTeam(tid,st=>{core.settle(st,r.at);if(core.denial(st,{})?.code==='subscription_expired')return;
   core.charge(st,core.cost(rules,{purpose:r.purpose,images:r.images,tokens:r.prompt_tokens+r.completion_tokens}),r.at,{userId:r.user_id,ref:'call-'+r.id});});
 }
 while(ei<events.length){const [tid,at,fn]=events[ei++];await store.withTeam(tid,st=>{core.settle(st,at);fn(st);});}
 // 收尾：兰山茶叶余额压低；七木家居暂停；所有团队结算到现在
 await store.withTeam(T(2),st=>{core.settle(st,now);const left=st.team.monthly_balance+st.team.addon_balance;core.adjust(st,-(left-180),now-5*3600000,{operatorId:ids['lin.yue'],note:'核对上月超用，补扣'});});
 await store.withTeam(T(5),st=>{core.settle(st,now);st.team.status='paused';});
 for(const t of TEAMS)await store.withTeam(t.id,st=>core.settle(st,now));
 const acts=[[T(5),3.2,'team.status',{status:'paused',previous:'active',reason:'客户申请暂停，春节后恢复'}],[T(0),41,'addon.grant',{addonName:'算力包 · 20,000 次',count:1,orderNo:'PO-203118'}],
  [T(4),30,'addon.grant',{addonName:'算力包 · 100,000 次',count:1,orderNo:'CT-2026-018'}],[T(4),29.5,'team.limits',{custom_points:240000,custom_seats:60,extra_shops:5,reason:'合同 CT-2026-018'}],
  [T(1),12,'points.adjust',{delta:300,reason:'11 月 28 日模型故障补偿'}],[T(2),0.2,'points.adjust',{delta:-1,reason:'核对上月超用，补扣'}],[null,8,'rules.update',{reason:'对齐智客：按次计费，欢迎语计费开启'}]];
 for(const [tid,d,action,detail] of acts)await store.audit({at:Math.round(now-d*DAY),admin_user_id:ids[d>20?'boss.admin':'lin.yue'],action,target_user_id:null,detail:JSON.stringify({...(tid?{teamId:tid,teamName:TEAMS.find(x=>x.id===tid)[0]}:{}),...detail})});
 return (await store.listLedger({limit:1})).total;
}
main().catch(e=>{console.error(e);process.exit(1);});

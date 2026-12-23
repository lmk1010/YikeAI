'use strict';
// 易客后台 · 商业：团队（订阅、AI 算力、附加项、成员、店铺、电脑）、套餐与附加项、计费规则、算力流水。
// 计量单位为「次」；历史字段名 points / monthly* 保留兼容（见 billing-core.js）。
// 所有接口由 admin.js 在 requireAdmin 之后分发进来；写操作成功后写审计（操作人、团队、原因）。
const {randomUUID,randomBytes}=require('node:crypto');
const core=require('./billing-core');
const {ROLES}=require('./billing');
const {INTERNAL_TEAM_ID}=require('./billing-seed');

const DAY=core.DAY,TZ=core.TZ;
const dayIndex=t=>Math.floor((t+TZ)/DAY),dateOf=d=>new Date(d*DAY).toISOString().slice(0,10);
const isObj=v=>!!v&&typeof v==='object'&&!Array.isArray(v);
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const SLUG=/^[a-z0-9][a-z0-9-]{1,31}$/;
const TEAM_PATH=/^\/v1\/admin\/teams\/([0-9a-f-]{36})(?:\/(profile|limits|subscription|renew|status|points|addons|members|shops|devices)(?:\/([^/]{1,80}))?)?$/;
const PLAN_PATH=/^\/v1\/admin\/plans\/([a-z0-9][a-z0-9-]{1,31})$/,ADDON_PATH=/^\/v1\/admin\/addons\/([a-z0-9][a-z0-9-]{1,31})$/;
const LEDGER_TYPE_NAME={grant:'周期发放',consume:'调用消费',topup:'加购算力',adjust:'人工调整',expire:'过期清零'};
const STATUS_NAME={trial:'试用',active:'有效',expired:'已过期',paused:'已暂停'};
const ROLE_NAME={owner:'所有者',admin:'管理员',agent:'客服'};

function createBillingAdmin({store,billing,authAdmin,now,problem,readJson,audit}){
 const safe=billing.guard;
 // 坐席检查与成员变更按团队串行（进程内），避免并发建号 / 启用突破坐席上限
 const locks=new Map();
 async function withLock(key,fn){
  const prev=locks.get(key)||Promise.resolve();let release;
  const mine=new Promise(r=>release=r),chain=prev.then(()=>mine);locks.set(key,chain);
  await prev;try{return await fn();}finally{release();if(locks.get(key)===chain)locks.delete(key);}
 }

 // ---------- 参数校验 ----------
 const bad=msg=>problem(400,'invalid_request',msg);
 const intOrNull=(v,lo,hi,name)=>{if(v===null||v===undefined||v==='')return null;if(!Number.isSafeInteger(v)||v<lo||v>hi)throw bad(name+' 需为 '+lo+'–'+hi+' 的整数，或留空');return v;};
 const intReq=(v,lo,hi,name)=>{if(!Number.isSafeInteger(v)||v<lo||v>hi)throw bad(name+' 需为 '+lo+'–'+hi+' 的整数');return v;};
 const text=(v,max,name,{required=false,min=0}={})=>{
  if(v==null||v===''){if(required)throw bad('请填写'+name);return null;}
  if(typeof v!=='string')throw bad(name+'需为文本');
  const s=v.trim();if(required&&!s)throw bad('请填写'+name);
  if(s.length<min||s.length>max||/[\u0000-\u001f\u007f]/.test(s))throw bad(name+(min?'需为 '+min+'–':'最多 ')+max+' 个字符');
  return s||null;
 };
 const reasonOf=obj=>text(obj.reason,200,'原因',{required:true,min:2});
 const orderNo=obj=>{const v=text(obj.orderNo,64,'订单号');if(v&&!/^[\w.:#\/-]+$/.test(v))throw bad('订单号只能包含字母、数字与 . _ - : # /');return v;};
 // 套餐：quota（每期算力次数，兼容旧字段 monthlyPoints）、cycle 计费周期、各项上限（null 不限）、能力开关、服务项。
 // 员工子账号可用 maxSubAccounts 传（存为 max_seats = 子账号 + 1 个主账号），也可直接传 maxSeats。
 function cleanPlan(o,id){
  const features=Array.isArray(o.features)?[...new Set(o.features)]:null;
  if(!features||features.some(f=>!core.FEATURE_KEYS.includes(f)))throw bad('能力开关无效');
  const services=o.services==null?[]:Array.isArray(o.services)?[...new Set(o.services)]:null;
  if(!services||services.some(f=>!core.SERVICE_KEYS.includes(f)))throw bad('服务项无效');
  if(typeof o.listed!=='boolean')throw bad('是否上架需为布尔值');
  const cycle=o.cycle??'month';if(!core.CYCLES.includes(cycle))throw bad('计费周期需为 month 或 year');
  const quota=o.quota!==undefined?o.quota:o.monthlyPoints;
  let seats;
  if(o.maxSubAccounts!==undefined){const sub=intOrNull(o.maxSubAccounts,0,100000,'员工子账号上限');seats=sub==null?null:sub+1;}
  else seats=intOrNull(o.maxSeats,1,100000,'账号上限');
  return {id,name:text(o.name,32,'套餐名称',{required:true}),description:text(o.description,64,'适用说明'),
   price_cents:intOrNull(o.priceCents,0,100000000,'价格（分）'),price_text:text(o.priceText,16,'价格说明'),cycle,
   monthly_points:intOrNull(quota,0,100000000,cycle==='year'?'每年算力（次）':'每月算力（次）'),max_shops:intOrNull(o.maxShops,0,100000,'店铺上限'),
   max_devices:intOrNull(o.maxDevices,0,100000,'电脑登录上限'),max_seats:seats,
   max_products:intOrNull(o.maxProducts,0,10000000,'商品学习上限'),max_detail_pages:intOrNull(o.maxDetailPages,0,10000000,'详情页学习上限'),
   features:core.FEATURE_KEYS.filter(f=>features.includes(f)),services:core.SERVICE_KEYS.filter(f=>services.includes(f)),
   trial_days:intOrNull(o.trialDays,1,365,'体验天数'),listed:o.listed,sort:intReq(o.sort??0,-1000,100000,'排序'),updated_at:now()};
 }
 function cleanAddon(o,id){
  if(!['points','shops','seats'].includes(o.kind))throw bad('附加项类型无效');
  if(typeof o.listed!=='boolean')throw bad('是否上架需为布尔值');
  return {id,kind:o.kind,name:text(o.name,32,'名称',{required:true}),price_cents:intOrNull(o.priceCents,0,100000000,'价格（分）'),unit:text(o.unit,16,'单位'),
   quantity:intReq(o.quantity,1,10000000,'数量'),validity_days:o.kind==='points'?intOrNull(o.validityDays,1,3650,'有效天数'):null,listed:o.listed,sort:intReq(o.sort??0,-1000,100000,'排序'),updated_at:now()};
 }
 const newSlug=prefix=>prefix+'-'+randomBytes(4).toString('hex');

 // ---------- 视图 ----------
 const planView=p=>billing.publicPlan(p);
 const addonView=a=>({id:a.id,kind:a.kind,name:a.name,priceCents:a.price_cents,unit:a.unit??null,quantity:a.quantity,validityDays:a.validity_days??null,listed:!!a.listed,sort:a.sort});
 function flags(team,plan,r,t){
  const e=core.effective(team,plan),total=team.monthly_balance+team.addon_balance;
  const live=team.status==='active'||team.status==='trial';
  const threshold=e.monthlyPoints>0?Math.ceil(e.monthlyPoints*r.lowBalanceRatio):r.lowBalanceMin;
  return {expiring:live&&team.expires_at!=null&&team.expires_at-t<=r.expiringDays*DAY,lowBalance:live&&!e.unlimited&&total<threshold,lowBalanceThreshold:e.unlimited?null:threshold};
 }
 function teamView(team,plan,{members=[],enabled,shops=[],devices=null,learned=null,trend,r,t}){
  const e=core.effective(team,plan),f=flags(team,plan,r,t),u=billing.usage;
  const seatsUsed=enabled?members.filter(m=>enabled.has(m.user_id)).length:members.length;
  const live=devices?devices.filter(d=>d.last_seen_at>=billing.staleBefore()).length:null;
  return {id:team.id,name:team.name,note:team.note??null,planId:team.plan_id,planName:plan?.name??null,status:team.status,cycle:team.cycle,
   periodStart:team.period_start,periodEnd:team.period_end,expiresAt:team.expires_at,createdAt:team.created_at,
   quota:core.quotaView(team,plan,r),
   points:{unlimited:e.unlimited,monthly:team.monthly_balance,addon:team.addon_balance,total:team.monthly_balance+team.addon_balance,monthlyGrant:e.monthlyPoints,usedThisPeriod:team.period_used},
   seats:{used:seatsUsed,limit:e.seats,members:members.length},subAccounts:u(Math.max(0,seatsUsed-1),e.seats==null?null:Math.max(0,e.seats-1)),shops:{used:shops.length,limit:e.shops},
   devices:{used:live,limit:e.devices},products:{used:learned?learned.product:null,limit:e.products},detailPages:{used:learned?learned.detail:null,limit:e.detailPages},
   extraSeats:team.extra_seats,extraShops:team.extra_shops,
   custom:{points:team.custom_points,seats:team.custom_seats,shops:team.custom_shops,devices:team.custom_devices??null,products:team.custom_products??null,detailPages:team.custom_detail_pages??null},
   features:billing.features(plan),services:billing.services(plan),...f,overSeats:e.seats!=null&&seatsUsed>e.seats,overDevices:e.devices!=null&&live!=null&&live>e.devices,trend:trend??null};
 }
 async function context(){
  const [teams,plans,members,shops,devices,users,r]=await Promise.all([safe(()=>store.listTeams()),safe(()=>store.listPlans()),safe(()=>store.listMembers()),safe(()=>store.listShops()),
   safe(()=>store.listDevices()),authAdmin.listUsers().catch(()=>null),billing.rules()]);
  return {teams,plans:new Map(plans.map(p=>[p.id,p])),planList:plans,members,shops,devices,users,r};
 }
 // 列表前对需要的团队做惰性结算（到了周期末 / 加购批次到期）
 async function settleAll(teams){
  const t=now(),out=[];
  for(const team of teams){if(await safe(()=>store.needsSettle(team.id,t))){const s=await billing.mutate(team.id);out.push(s?.team||team);}else out.push(team);}
  return out;
 }
 async function teamsList(days=30){
  const c=await context(),t=now(),today=dayIndex(t),first=today-days+1;
  const teams=await settleAll(c.teams);
  const agg=await safe(()=>store.ledgerAgg(first*DAY-TZ));
  const enabled=c.users?new Set(c.users.filter(u=>u.enabled).map(u=>u.id)):null;
  const trend=new Map();
  for(const a of agg){if(a.type!=='consume'||a.day<first)continue;const arr=trend.get(a.team_id)||trend.set(a.team_id,new Array(days).fill(0)).get(a.team_id);arr[a.day-first]+=a.outflow;}
  const views=teams.map(team=>teamView(team,c.plans.get(team.plan_id),{members:c.members.filter(m=>m.team_id===team.id),enabled,shops:c.shops.filter(s=>s.team_id===team.id),
   devices:c.devices.filter(d=>d.team_id===team.id),trend:trend.get(team.id)||new Array(days).fill(0),r:c.r,t}));
  return {teams:views,plans:c.planList.map(planView),summary:await summary(views,t),days,from:dateOf(first),to:dateOf(today)};
 }
 async function summary(views,t){
  const ms=core.monthStart(t),agg=await safe(()=>store.ledgerAgg(ms)),r=await billing.rules();
  let consumed=0,granted=0;for(const a of agg){if(a.type==='consume')consumed+=a.outflow;if(a.type==='grant'||a.type==='topup')granted+=a.inflow;}
  const live=views.filter(v=>v.status==='active'||v.status==='trial');
  return {teams:views.length,activeTeams:live.length,trialTeams:views.filter(v=>v.status==='trial').length,expiredTeams:views.filter(v=>v.status==='expired').length,
   pausedTeams:views.filter(v=>v.status==='paused').length,expiringTeams:views.filter(v=>v.expiring).length,lowBalanceTeams:views.filter(v=>v.lowBalance).length,
   monthConsumed:consumed,monthGranted:granted,monthFrom:ms,lowBalanceRatio:r.lowBalanceRatio,expiringDays:r.expiringDays,
   alerts:views.filter(v=>v.expiring||v.lowBalance||v.status==='expired').map(v=>({teamId:v.id,name:v.name,planName:v.planName,status:v.status,expiresAt:v.expiresAt,
    expiring:v.expiring,lowBalance:v.lowBalance,total:v.points.total,monthlyGrant:v.points.monthlyGrant}))};
 }
 async function teamDetail(id){
  const s=await billing.teamState(id);if(!s)throw problem(404,'team_not_found','团队不存在');
  const t=now(),today=dayIndex(t),first=today-29;
  const [members,shops,lots,users,ledger,agg,r,plans,addons,devices,learned]=await Promise.all([safe(()=>store.listMembers(id)),safe(()=>store.listShops(id)),safe(()=>store.listLots(id)),
   authAdmin.listUsers().catch(()=>null),safe(()=>store.listLedger({teamId:id,limit:30})),safe(()=>store.ledgerAgg(first*DAY-TZ,id)),billing.rules(),safe(()=>store.listPlans()),safe(()=>store.listAddons()),
   safe(()=>store.listDevices(id)),safe(()=>store.learnedCounts(id))]);
  const byId=new Map((users||[]).map(u=>[u.id,u]));
  const enabled=users?new Set(users.filter(u=>u.enabled).map(u=>u.id)):null;
  const daily=Array.from({length:30},(_,i)=>({date:dateOf(first+i),consume:0,grant:0,topup:0}));
  for(const a of agg){const i=a.day-first;if(i<0||i>=30)continue;if(a.type==='consume')daily[i].consume+=a.outflow;if(a.type==='grant')daily[i].grant+=a.inflow;if(a.type==='topup')daily[i].topup+=a.inflow;}
  const stale=billing.staleBefore();
  return {team:teamView(s.team,s.plan,{members,enabled,shops,devices,learned,r,t}),
   devices:devices.map(d=>({id:d.id,name:d.name??null,userId:d.user_id??null,username:byId.get(d.user_id)?.username??null,firstAt:d.first_at,lastSeenAt:d.last_seen_at,stale:d.last_seen_at<stale}))
    .sort((a,b)=>b.lastSeenAt-a.lastSeenAt),
   members:members.map(m=>{const u=byId.get(m.user_id);return {userId:m.user_id,username:u?.username??null,accountRole:u?.role??null,enabled:u?u.enabled:null,lastLoginAt:u?.lastLoginAt??null,role:m.role,joinedAt:m.joined_at};})
    .sort((a,b)=>ROLES.indexOf(a.role)-ROLES.indexOf(b.role)||String(a.username).localeCompare(String(b.username))),
   shops:shops.map(x=>({id:x.id,shopKey:x.shop_key,platform:x.platform,name:x.name??null,boundAt:x.bound_at,boundBy:byId.get(x.bound_by)?.username??null})),
   lots:lots.map(l=>({id:l.id,points:l.points,remaining:l.remaining,expiresAt:l.expires_at,createdAt:l.created_at})),
   ledger:ledgerEntries(ledger.rows,{users,teams:new Map([[id,s.team.name]])}),daily,
   plans:plans.map(planView),addons:addons.map(addonView),yearlyDiscount:r.yearlyDiscount};
 }
 function ledgerEntries(rows,{users,teams}){
  const names=new Map((users||[]).map(u=>[u.id,u.username]));
  return rows.map(e=>({id:e.id,at:e.at,teamId:e.team_id,teamName:teams.get(e.team_id)??null,userId:e.user_id,username:e.user_id?names.get(e.user_id)??null:null,
   type:e.type,delta:e.delta,balanceAfter:e.balance_after,bucket:e.bucket,ref:e.ref,note:e.note,operatorId:e.operator_id,operator:e.operator_id?names.get(e.operator_id)??null:null,orderNo:e.order_no}));
 }

 // ---------- 流水查询 ----------
 function ledgerQuery(req){
  const q=new URL(req.url,'http://x').searchParams;
  for(const k of q.keys())if(!['teamId','type','from','to','limit','offset'].includes(k))throw bad('不支持的参数');
  const teamId=q.get('teamId')||null;if(teamId&&!UUID.test(teamId))throw bad('teamId 无效');
  const type=q.get('type')||null;if(type&&!core.LEDGER_TYPES.includes(type))throw bad('type 无效');
  const date=(name,end)=>{const v=q.get(name);if(!v)return null;if(!/^\d{4}-\d{2}-\d{2}$/.test(v)||Number.isNaN(Date.parse(v)))throw bad(name+' 需为 YYYY-MM-DD');return Date.parse(v)-TZ+(end?DAY:0);};
  const num=(name,dflt,lo,hi)=>{const v=q.get(name);if(v==null)return dflt;if(!/^\d{1,6}$/.test(v)||Number(v)<lo||Number(v)>hi)throw bad(name+' 需为 '+lo+'–'+hi);return Number(v);};
  return {teamId,type,from:date('from',false),to:date('to',true),limit:num('limit',50,1,500),offset:num('offset',0,0,1000000)};
 }
 async function ledgerList(req){
  const f=ledgerQuery(req);
  const [r,teams,users]=await Promise.all([safe(()=>store.listLedger(f)),safe(()=>store.listTeams()),authAdmin.listUsers().catch(()=>null)]);
  return {total:r.total,offset:f.offset,limit:f.limit,entries:ledgerEntries(r.rows,{users,teams:new Map(teams.map(x=>[x.id,x.name]))})};
 }
 // CSV：最多 10000 行；防公式注入（= + - @ 开头的文本前加单引号）；UTF-8 BOM 便于 Excel 打开中文
 async function ledgerCsv(req){
  const f={...ledgerQuery(req),limit:10000,offset:0};
  const [r,teams,users]=await Promise.all([safe(()=>store.listLedger(f)),safe(()=>store.listTeams()),authAdmin.listUsers().catch(()=>null)]);
  const rows=ledgerEntries(r.rows,{users,teams:new Map(teams.map(x=>[x.id,x.name]))});
  const cell=v=>{if(v==null)return '';let s=String(v);if(typeof v==='string'&&/^[=+\-@\t\r]/.test(s))s="'"+s;return /[",\r\n]/.test(s)?'"'+s.replace(/"/g,'""')+'"':s;};
  const fmtAt=t=>new Date(t+TZ).toISOString().replace('T',' ').slice(0,19);
  const lines=[['时间（北京）','团队','账号','类型','变动（次）','变动后余额（次）','算力来源','关联调用 / 引用','订单号','备注','操作人'].join(',')];
  for(const e of rows)lines.push([fmtAt(e.at),e.teamName??e.teamId,e.username??'',LEDGER_TYPE_NAME[e.type]||e.type,e.delta,e.balanceAfter,{monthly:'本期',addon:'加购',both:'本期+加购'}[e.bucket]||e.bucket,e.ref??'',e.orderNo??'',e.note??'',e.operator??''].map(cell).join(','));
  return {body:'﻿'+lines.join('\r\n')+'\r\n',count:rows.length,truncated:r.total>rows.length};
 }
 async function ledgerStats(req){
  const q=new URL(req.url,'http://x').searchParams;
  for(const k of q.keys())if(!['days','teamId'].includes(k))throw bad('不支持的参数');
  const raw=q.get('days')??'30',days=/^\d{1,2}$/.test(raw)?Number(raw):NaN;if(!(days>=1&&days<=90))throw bad('days 需为 1–90');
  const teamId=q.get('teamId')||null;if(teamId&&!UUID.test(teamId))throw bad('teamId 无效');
  const t=now(),today=dayIndex(t),first=today-days+1;
  const [agg,teams]=await Promise.all([safe(()=>store.ledgerAgg(first*DAY-TZ,teamId)),safe(()=>store.listTeams())]);
  const names=new Map(teams.map(x=>[x.id,x.name]));
  const daily=Array.from({length:days},(_,i)=>({date:dateOf(first+i),grant:0,topup:0,consume:0,adjustIn:0,adjustOut:0,expire:0}));
  const byTeam=new Map(),byType=new Map(core.LEDGER_TYPES.map(k=>[k,{type:k,inflow:0,outflow:0,count:0}]));
  for(const a of agg){
   const i=a.day-first;if(i<0||i>=days)continue;const d=daily[i];
   if(a.type==='grant')d.grant+=a.inflow;else if(a.type==='topup')d.topup+=a.inflow;else if(a.type==='consume')d.consume+=a.outflow;
   else if(a.type==='adjust'){d.adjustIn+=a.inflow;d.adjustOut+=a.outflow;}else if(a.type==='expire')d.expire+=a.outflow;
   const ty=byType.get(a.type);if(ty){ty.inflow+=a.inflow;ty.outflow+=a.outflow;ty.count+=a.count;}
   if(a.type==='consume'){const b=byTeam.get(a.team_id)||byTeam.set(a.team_id,{teamId:a.team_id,name:names.get(a.team_id)??null,consume:0,calls:0}).get(a.team_id);b.consume+=a.outflow;b.calls+=a.count;}
  }
  const sum=k=>daily.reduce((s,d)=>s+d[k],0);
  return {days,from:dateOf(first),to:dateOf(today),daily,byType:[...byType.values()],
   byTeam:[...byTeam.values()].sort((a,b)=>b.consume-a.consume).slice(0,20),
   totals:{granted:sum('grant')+sum('topup')+sum('adjustIn'),consumed:sum('consume'),expired:sum('expire'),adjustedOut:sum('adjustOut')}};
 }

 // ---------- 计费规则预估：用最近 30 天成功调用按新规则重算（单位：次） ----------
 async function preview(rules){
  const t=now(),since=t-30*DAY;
  const sample=await safe(()=>store.usageCostSample(since,rules.tiers.map(x=>x.overTokens)));
  const per=p=>p==='welcome'&&rules.welcomeBilling===false?0:(rules.purposes[p]||0);
  let calls=0,base=0,image=0,long=0;
  for(const p of sample.byPurpose){
   calls+=p.calls;base+=p.calls*per(p.purpose);
   image+=rules.image.mode==='image'?p.images*rules.image.add:p.imageCalls*rules.image.add;
  }
  // over[i] 为 token 超过第 i 档阈值的调用数；命中最高一档的调用数 = over[i] - over[i+1]
  rules.tiers.forEach((x,i)=>{long+=((sample.over[i]||0)-(sample.over[i+1]||0))*x.add;});
  const synthetic=!calls;
  if(synthetic){ // 没有历史数据时按典型构成估算：回复 65% / 分拣 20% / 摘要 10% / 欢迎语 5%，带图 12%，不计长对话
   calls=10000;base=6500*per('reply')+2000*per('triage')+1000*per('summary')+500*per('welcome');image=1200*rules.image.add;long=0;
  }
  const total=base+image+long,perCall=calls?total/calls:0;
  const plans=(await safe(()=>store.listPlans())).filter(p=>p.monthly_points>0).map(p=>({id:p.id,name:p.name,cycle:p.cycle==='year'?'year':'month',quota:p.monthly_points,monthlyPoints:p.monthly_points,
   callsPerPeriod:perCall>0?Math.floor(p.monthly_points/perCall):null,callsPerMonth:perCall>0?Math.floor(p.monthly_points/perCall/(p.cycle==='year'?12:1)):null}));
  const k=calls?10000/calls:0;
  return {sampleDays:30,sampleCalls:synthetic?0:calls,synthetic,perCall:Math.round(perCall*1000)/1000,perTenK:Math.round(total*k),
   parts:{base:Math.round(base*k),image:Math.round(image*k),long:Math.round(long*k)},plans};
 }

 // ---------- 坐席 ----------
 async function seatCheck(teamId,{adding=1,excludeUserId}={}){
  const s=await billing.teamState(teamId);if(!s)throw problem(404,'team_not_found','团队不存在');
  const limit=core.effective(s.team,s.plan).seats;if(limit==null)return;
  const [members,users]=await Promise.all([safe(()=>store.listMembers(teamId)),authAdmin.listUsers()]);
  const on=new Set(users.filter(u=>u.enabled).map(u=>u.id));
  const used=members.filter(m=>on.has(m.user_id)&&m.user_id!==excludeUserId).length;
  if(used+adding>limit)throw problem(403,'seat_limit','「'+s.team.name+'」坐席已满（'+used+' / '+limit+'），请先停用其他账号或为团队加购坐席');
 }
 // admin.js 建号 / 启用前调用
 async function beforeCreateUser(teamId){if(teamId)await seatCheck(teamId);}
 async function beforeEnable(userId){const m=await safe(()=>store.memberOf(userId));if(m)await seatCheck(m.team_id,{excludeUserId:userId});}
 async function membershipMap(){const list=await safe(()=>store.listMembers()),teams=await safe(()=>store.listTeams());const names=new Map(teams.map(t=>[t.id,t.name]));
  return new Map(list.map(m=>[m.user_id,{teamId:m.team_id,teamName:names.get(m.team_id)??null,role:m.role}]));}
 const lockTeam=(teamId,fn)=>withLock('team:'+teamId,fn);

 // ---------- 写操作 ----------
 async function requireTeam(id){const t=await safe(()=>store.getTeam(id));if(!t)throw problem(404,'team_not_found','团队不存在');return t;}
 async function requirePlan(id){if(typeof id!=='string'||!SLUG.test(id))throw bad('套餐无效');const p=await safe(()=>store.getPlan(id));if(!p)throw problem(404,'plan_not_found','套餐不存在');return p;}
 const months=(v,allowNull)=>{if(v===null&&allowNull)return null;return intReq(v,1,60,'月数');};
 // 年付套餐按整年开通 / 续费（一整年一个次数池），月数需为 12 的倍数
 const yearCheck=(plan,m)=>{if(plan?.cycle==='year'&&!plan.trial_days&&m!=null&&m%12)throw bad('「'+plan.name+'」为年付套餐，月数需为 12 的倍数');return m;};
 const trialDaysOf=(plan,v)=>{if(v==null||v==='')return null;if(!plan.trial_days)throw bad('只有体验套餐可以设置体验天数');return intReq(v,1,365,'体验天数');};
 const teamNameTaken=async(name,except)=>(await safe(()=>store.listTeams())).some(t=>t.name===name&&t.id!==except);

 async function createTeam(admin,obj){
  const name=text(obj.name,48,'团队名称',{required:true,min:2}),note=text(obj.note,255,'备注');
  const plan=await requirePlan(obj.planId),m=yearCheck(plan,months(obj.months??(plan.cycle==='year'?12:1))),cycle=plan.cycle==='year'?'year':'month',order=orderNo(obj),trialDays=trialDaysOf(plan,obj.trialDays);
  if(await teamNameTaken(name))throw problem(409,'team_exists','已有同名团队');
  const t=now(),id=randomUUID();
  try{await safe(()=>store.createTeam({id,name,plan_id:plan.id,status:'active',cycle,anchor_at:t,period_start:t,period_end:null,expires_at:null,monthly_balance:0,addon_balance:0,period_used:0,
   extra_seats:0,extra_shops:0,custom_points:null,custom_seats:null,custom_shops:null,note,created_at:t,updated_at:t}));}
  catch(e){if(/已存在/.test(e.message))throw problem(409,'team_exists','已有同名团队');throw e;}
  await billing.mutate(id,st=>core.subscribe(st,plan,{months:m,cycle,trialDays},now(),{operatorId:admin.id,orderNo:order}));
  await audit(admin,'team.create',null,{teamId:id,teamName:name,planId:plan.id,months:m,cycle,trialDays,orderNo:order});
  return (await teamDetail(id)).team;
 }

 async function teamAction(admin,id,action,sub,req,method){
  const team=await requireTeam(id);
  const base={teamId:id,teamName:team.name};
  if(action==='members'&&method==='DELETE'){
   const username=decodeURIComponent(sub||'');
   const users=await authAdmin.listUsers(),u=users.find(x=>x.username===username);
   if(!u)throw problem(404,'user_not_found','账号不存在');
   const m=await safe(()=>store.memberOf(u.id));if(!m||m.team_id!==id)throw problem(404,'member_not_found','该账号不在此团队');
   await safe(()=>store.removeMember(u.id));
   await audit(admin,'member.remove',u.id,{...base,username,role:m.role});
   return {ok:true};
  }
  if(action==='devices'&&method==='DELETE'){
   const deviceId=/^\d{1,18}$/.test(sub||'')?Number(sub):NaN;if(!Number.isSafeInteger(deviceId))throw bad('电脑 id 无效');
   const d=await safe(()=>store.removeDevice(id,deviceId));if(!d)throw problem(404,'device_not_found','电脑不存在或已下线');
   await audit(admin,'device.kick',d.user_id??null,{...base,deviceId,deviceName:d.name,lastSeenAt:d.last_seen_at});
   return {ok:true};
  }
  if(action==='shops'&&method==='DELETE'){
   const shopId=/^\d{1,18}$/.test(sub||'')?Number(sub):NaN;if(!Number.isSafeInteger(shopId))throw bad('店铺 id 无效');
   const s=await safe(()=>store.unbindShop(id,shopId));if(!s)throw problem(404,'shop_not_found','店铺不存在');
   await audit(admin,'shop.unbind',null,{...base,shopId,shopName:s.name,platform:s.platform});
   return {ok:true};
  }
  if(method!=='POST'||sub)throw problem(404,'not_found','接口不存在');
  const obj=await readJson(req,4096);
  if(action==='profile'){
   const name=text(obj.name,48,'团队名称',{required:true,min:2}),note=text(obj.note,255,'备注');
   if(await teamNameTaken(name,id))throw problem(409,'team_exists','已有同名团队');
   await billing.mutate(id,st=>{st.team.name=name;st.team.note=note;});
   await audit(admin,'team.profile',null,{...base,name,note,previous:team.name});
   return {ok:true};
  }
  if(action==='limits'){
   const v={custom_points:intOrNull(obj.customPoints,0,100000000,'自定义每期算力'),custom_seats:intOrNull(obj.customSeats,0,100000,'自定义账号数'),custom_shops:intOrNull(obj.customShops,0,100000,'自定义店铺'),
    custom_devices:intOrNull(obj.customDevices,0,100000,'自定义电脑数'),custom_products:intOrNull(obj.customProducts,0,10000000,'自定义商品学习数'),custom_detail_pages:intOrNull(obj.customDetailPages,0,10000000,'自定义详情页学习数'),
    extra_seats:intReq(obj.extraSeats??0,0,100000,'加购子账号'),extra_shops:intReq(obj.extraShops??0,0,100000,'加购店铺')};
   const reason=reasonOf(obj);
   await billing.mutate(id,st=>Object.assign(st.team,v));
   await audit(admin,'team.limits',null,{...base,...v,reason,previous:{custom_points:team.custom_points,custom_seats:team.custom_seats,custom_shops:team.custom_shops,custom_devices:team.custom_devices??null,
    custom_products:team.custom_products??null,custom_detail_pages:team.custom_detail_pages??null,extra_seats:team.extra_seats,extra_shops:team.extra_shops}});
   return {ok:true};
  }
  if(action==='subscription'){
   const plan=await requirePlan(obj.planId),m=yearCheck(plan,months(obj.months??(plan.cycle==='year'?12:1),id===INTERNAL_TEAM_ID||plan.monthly_points==null)),cycle=plan.cycle==='year'?'year':'month',order=orderNo(obj),note=text(obj.note,200,'备注');
   if(obj.trial!=null&&typeof obj.trial!=='boolean')throw bad('trial 需为布尔值');
   const trialDays=trialDaysOf(plan,obj.trialDays);
   await billing.mutate(id,st=>core.subscribe(st,plan,{months:m,cycle,trial:obj.trial===true,trialDays},now(),{operatorId:admin.id,orderNo:order,note}));
   await audit(admin,'team.subscribe',null,{...base,planId:plan.id,previousPlanId:team.plan_id,months:m,cycle,trialDays,orderNo:order,note});
   return {ok:true};
  }
  if(action==='renew'){
   const plan=await safe(()=>store.getPlan(team.plan_id));
   const m=yearCheck(plan,months(obj.months)),order=orderNo(obj),note=text(obj.note,200,'备注');
   const before=team.expires_at;
   await billing.mutate(id,st=>core.renew(st,m,now(),{operatorId:admin.id,orderNo:order,note}));
   await audit(admin,'team.renew',null,{...base,months:m,orderNo:order,note,previousExpiresAt:before});
   return {ok:true};
  }
  if(action==='status'){
   if(!['active','paused'].includes(obj.status))throw bad('状态只能设为 active 或 paused');
   const reason=reasonOf(obj);
   const r=await billing.mutate(id,st=>{
    if(st.team.status==='expired')return 'expired';
    if(obj.status==='paused'){st.team.status='paused';return 'ok';}
    if(st.team.status==='paused')st.team.status=st.plan?.trial_days?'trial':'active';
    return 'ok';
   });
   if(r==='expired')throw problem(409,'team_expired','团队已过期，请先续费或变更套餐');
   await audit(admin,'team.status',null,{...base,status:obj.status,previous:team.status,reason});
   return {ok:true};
  }
  if(action==='points'){
   const delta=obj.delta;if(!Number.isSafeInteger(delta)||delta===0||Math.abs(delta)>10000000)throw bad('调整算力（次）需为非 0 整数，绝对值不超过 10,000,000');
   const reason=reasonOf(obj),order=orderNo(obj);
   const r=await billing.mutate(id,st=>core.adjust(st,delta,now(),{operatorId:admin.id,note:reason,orderNo:order}));
   if(!r?.ok)throw problem(409,'points_insufficient','团队余额不足，不能扣减这么多');
   await audit(admin,'points.adjust',null,{...base,delta,reason,orderNo:order});
   return {ok:true};
  }
  if(action==='addons'){
   const a=await safe(()=>store.getAddon(typeof obj.addonId==='string'&&SLUG.test(obj.addonId)?obj.addonId:''));
   if(!a)throw problem(404,'addon_not_found','附加项不存在');
   const count=intReq(obj.count??1,1,100,'份数'),order=orderNo(obj),note=text(obj.note,200,'备注');
   const amount=a.quantity*count;
   await billing.mutate(id,st=>{
    const meta={operatorId:admin.id,orderNo:order,ref:a.id,note:note||a.name+' × '+count};
    if(a.kind==='points'){for(let i=0;i<count;i++)core.topup(st,a.quantity,a.validity_days,now(),meta);}
    else if(a.kind==='shops')st.team.extra_shops+=amount;
    else st.team.extra_seats+=amount;
   });
   await audit(admin,'addon.grant',null,{...base,addonId:a.id,addonName:a.name,kind:a.kind,count,amount,orderNo:order,note,priceCents:a.price_cents==null?null:a.price_cents*count});
   return {ok:true};
  }
  if(action==='members'){
   const username=typeof obj.username==='string'?obj.username.trim().toLowerCase():'';
   if(!ROLES.includes(obj.role))throw bad('成员角色无效');
   return lockTeam(id,async()=>{
    const users=await authAdmin.listUsers(),u=users.find(x=>x.username===username);
    if(!u)throw problem(404,'user_not_found','账号不存在');
    const cur=await safe(()=>store.memberOf(u.id));
    if(u.enabled&&cur?.team_id!==id)await seatCheck(id);
    const prev=await safe(()=>store.setMember(u.id,id,obj.role,now()));
    await audit(admin,'member.set',u.id,{...base,username,role:obj.role,previousTeamId:prev?.team_id??null,previousRole:prev?.role??null});
    return {ok:true};
   });
  }
  throw problem(404,'not_found','接口不存在');
 }

 async function plansPayload(){
  const [plans,addons,teams]=await Promise.all([safe(()=>store.listPlans()),safe(()=>store.listAddons()),safe(()=>store.listTeams())]);
  const count=new Map();for(const t of teams)count.set(t.plan_id,(count.get(t.plan_id)||0)+1);
  const r=await billing.rules();
  return {plans:plans.map(p=>({...planView(p),teams:count.get(p.id)||0})),addons:addons.map(addonView),features:core.FEATURES.map(([key,name])=>({key,name})),
   services:core.SERVICES.map(([key,name,kind])=>({key,name,kind,kindName:core.SERVICE_KIND_NAME[kind]})),cycles:[{key:'month',name:'月付'},{key:'year',name:'年付'}],yearlyDiscount:r.yearlyDiscount};
 }

 // 分发：返回 true 表示已处理
 async function handle(req,url,send,admin){
  const m=req.method;
  if(m==='GET'){
   if(url==='/v1/admin/teams'){const q=new URL(req.url,'http://x').searchParams;for(const k of q.keys())if(k!=='days')throw bad('不支持的参数');
    const raw=q.get('days')??'30',days=/^\d{1,2}$/.test(raw)?Number(raw):NaN;if(!(days>=7&&days<=90))throw bad('days 需为 7–90');
    send(200,await teamsList(days));return true;}
   if(url==='/v1/admin/billing/summary'){const c=await context(),t=now(),teams=await settleAll(c.teams);
    const enabled=c.users?new Set(c.users.filter(u=>u.enabled).map(u=>u.id)):null;
    const views=teams.map(team=>teamView(team,c.plans.get(team.plan_id),{members:c.members.filter(x=>x.team_id===team.id),enabled,shops:c.shops.filter(s=>s.team_id===team.id),devices:c.devices.filter(d=>d.team_id===team.id),r:c.r,t}));
    send(200,await summary(views,t));return true;}
   if(url==='/v1/admin/plans'){send(200,await plansPayload());return true;}
   if(url==='/v1/admin/billing/rules'){const raw=await safe(()=>store.getRules());
    send(200,{rules:await billing.rules(),defaults:core.DEFAULT_RULES,custom:!!raw,updatedAt:raw?.updated_at??null,updatedBy:raw?.updated_by??null,unit:'次',
     purposes:[{key:'reply',name:'AI 回复'},{key:'summary',name:'会话摘要'},{key:'triage',name:'会话分拣'},{key:'welcome',name:'欢迎语（走模型时）'}],features:core.FEATURES.map(([key,name])=>({key,name}))});return true;}
   if(url==='/v1/admin/ledger'){send(200,await ledgerList(req));return true;}
   if(url==='/v1/admin/ledger/stats'){send(200,await ledgerStats(req));return true;}
   if(url==='/v1/admin/ledger.csv'){
    const c=await ledgerCsv(req);
    await audit(admin,'ledger.export',null,{rows:c.count,truncated:c.truncated});
    send(200,c.body,{'Content-Type':'text/csv; charset=utf-8','Content-Disposition':'attachment; filename="yike-ledger.csv"','X-Yike-Truncated':c.truncated?'1':'0'},true);return true;
   }
   const tm=TEAM_PATH.exec(url);
   if(tm&&!tm[2]){if(!UUID.test(tm[1]))throw bad('团队 id 无效');send(200,await teamDetail(tm[1]));return true;}
  }
  if(m==='POST'||m==='DELETE'){
   if(m==='POST'&&url==='/v1/admin/teams'){send(201,{team:await createTeam(admin,await readJson(req,4096))});return true;}
   const tm=TEAM_PATH.exec(url);
   if(tm&&tm[2]){if(!UUID.test(tm[1]))throw bad('团队 id 无效');send(200,await teamAction(admin,tm[1],tm[2],tm[3],req,m));return true;}
   if(m==='POST'&&url==='/v1/admin/plans'){
    const obj=await readJson(req,4096);
    const id=obj.id==null||obj.id===''?newSlug('plan'):(typeof obj.id==='string'&&SLUG.test(obj.id)?obj.id:null);if(!id)throw bad('套餐编号需为 2–32 位小写字母、数字或短横线');
    if(await safe(()=>store.getPlan(id)))throw problem(409,'plan_exists','套餐编号已存在');
    const p=cleanPlan(obj,id);await safe(()=>store.savePlan(p));
    await audit(admin,'plan.create',null,{planId:id,name:p.name});
    send(201,{plan:planView(await safe(()=>store.getPlan(id)))});return true;
   }
   const pm=PLAN_PATH.exec(url);
   if(pm){
    const id=pm[1],cur=await safe(()=>store.getPlan(id));if(!cur)throw problem(404,'plan_not_found','套餐不存在');
    if(m==='DELETE'){
     const r=await safe(()=>store.deletePlan(id));
     if(r==='in_use')throw problem(409,'plan_in_use','还有团队在用这个套餐，不能删除（可改为下架）');
     await audit(admin,'plan.delete',null,{planId:id,name:cur.name});send(200,{ok:true});return true;
    }
    const p=cleanPlan(await readJson(req,4096),id);await safe(()=>store.savePlan(p));
    await audit(admin,'plan.update',null,{planId:id,name:p.name,changes:diff(planView(cur),planView(p))});
    send(200,{plan:planView(await safe(()=>store.getPlan(id)))});return true;
   }
   if(m==='POST'&&url==='/v1/admin/addons'){
    const obj=await readJson(req,4096);
    const id=obj.id==null||obj.id===''?newSlug('addon'):(typeof obj.id==='string'&&SLUG.test(obj.id)?obj.id:null);if(!id)throw bad('附加项编号需为 2–32 位小写字母、数字或短横线');
    if(await safe(()=>store.getAddon(id)))throw problem(409,'addon_exists','附加项编号已存在');
    const a=cleanAddon(obj,id);await safe(()=>store.saveAddon(a));
    await audit(admin,'addon.create',null,{addonId:id,name:a.name});
    send(201,{addon:addonView(a)});return true;
   }
   const am=ADDON_PATH.exec(url);
   if(am){
    const id=am[1],cur=await safe(()=>store.getAddon(id));if(!cur)throw problem(404,'addon_not_found','附加项不存在');
    if(m==='DELETE'){await safe(()=>store.deleteAddon(id));await audit(admin,'addon.delete',null,{addonId:id,name:cur.name});send(200,{ok:true});return true;}
    const a=cleanAddon(await readJson(req,4096),id);await safe(()=>store.saveAddon(a));
    await audit(admin,'addon.update',null,{addonId:id,name:a.name,changes:diff(addonView(cur),addonView(a))});
    send(200,{addon:addonView(a)});return true;
   }
   if(m==='POST'&&url==='/v1/admin/billing/rules'){
    const obj=await readJson(req,8192),c=core.cleanRules(obj.rules);if(c.error)throw bad(c.error);
    const reason=reasonOf(obj),before=await billing.rules();
    await safe(()=>store.saveRules(c.rules,{at:now(),by:admin.id}));billing.invalidateRules();
    await audit(admin,'rules.update',null,{reason,changes:diff(before,c.rules)});
    send(200,{rules:c.rules});return true;
   }
   if(m==='POST'&&url==='/v1/admin/billing/rules/preview'){
    const obj=await readJson(req,8192),c=core.cleanRules(obj.rules);if(c.error)throw bad(c.error);
    send(200,await preview(c.rules));return true;
   }
  }
  return false;
 }
 return {handle,beforeCreateUser,beforeEnable,membershipMap,lockTeam,setMember:(userId,teamId,role)=>safe(()=>store.setMember(userId,teamId,role,now())),requireTeam};
}
// 审计里只记变化的字段（截断由 admin.audit 负责）
function diff(a,b){const out={};for(const k of Object.keys(b)){if(JSON.stringify(a[k])!==JSON.stringify(b[k]))out[k]=[a[k]??null,b[k]??null];}return out;}
module.exports={createBillingAdmin,LEDGER_TYPE_NAME,STATUS_NAME,ROLE_NAME};

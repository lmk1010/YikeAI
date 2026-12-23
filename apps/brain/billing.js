'use strict';
// 计费服务：把 billing-core 的纯逻辑接到存储上。计量单位是 AI 算力「次」（见 billing-core.js）。
// 周期滚动用「惰性结算」：任何读写团队前先看是否到了周期末 / 有加购批次到期，到了就在团队行锁内结算（见 README）。
// /v1/ai/chat：调用前 authorize（团队状态、电脑登记、能力开关、余额 ≥ 预估），成功后 chargeCall（失败不扣）。
const {randomUUID}=require('node:crypto');
const core=require('./billing-core');

const ROLES=['owner','admin','agent'];
const ROLE_NAME={owner:'所有者',admin:'管理员',agent:'客服'};
const SHOP_KEY=/^[A-Za-z0-9_-]{16,64}$/,PLATFORM=/^[a-z][a-z0-9_-]{1,15}$/;
const DEVICE_KEY=SHOP_KEY,ITEM_KEY=SHOP_KEY;
const DEVICE_STALE_MS=30*86400000;   // 30 天无心跳自动释放
const DEVICE_TOUCH_GAP=60000;        // 心跳最多每分钟写一次
const LEARN_KINDS={product:'商品学习',detail:'详情页学习'};
const RECHARGE_URL='https://203.0.113.10/pricing/?from=client';
const CONTROL=/[\u0000-\u001f\u007f]/;

function createBilling({store,now,log,problem,listUsers,rechargeUrl=RECHARGE_URL}){
 // 余额不足 / 到期 / 设备超限 / 功能未开通：错误体里带 rechargeUrl，客户端据此显示「去充值」
 const upgrade=(status,code,message,extra={})=>Object.assign(problem(status,code,message),{extra:{rechargeUrl,...extra}});
 // 规则缓存 10 秒；后台保存后立即失效
 let rulesCache=null;
 const storeErr=e=>{if(e?.status)return e;log.error('[brain] 计费读写失败',e?.code||e?.name||'error');return problem(503,'store_unavailable','计费服务暂时不可用，请稍后重试');};
 const guard=async fn=>{try{return await fn();}catch(e){throw storeErr(e);}};
 async function rules(){
  if(rulesCache&&rulesCache.until>now())return rulesCache.value;
  const value=core.withDefaults(await guard(()=>store.getRules()));
  rulesCache={value,until:now()+10000};return value;
 }
 const invalidateRules=()=>{rulesCache=null;};

 // 在团队行锁内先结算再执行 fn(st)
 const mutate=(teamId,fn)=>guard(()=>store.withTeam(teamId,st=>{core.settle(st,now());return fn?fn(st):snapshotOf(st);}));
 const snapshotOf=st=>({team:{...st.team},plan:st.plan?{...st.plan}:null});
 // 读团队：需要结算时走一次加锁结算，否则直接读
 async function teamState(teamId){
  if(await guard(()=>store.needsSettle(teamId,now())))return mutate(teamId);
  const team=await guard(()=>store.getTeam(teamId));if(!team)return null;
  return {team,plan:await guard(()=>store.getPlan(team.plan_id))};
 }
 const staleBefore=()=>now()-DEVICE_STALE_MS;

 async function membership(user){
  const m=await guard(()=>store.memberOf(user.id));
  if(!m)throw problem(403,'no_team','账号未加入任何团队，请联系管理员');
  return m;
 }

 // 电脑登记校验：带 X-Yike-Device 时必须是本团队已登记且未过期的设备（顺带记心跳）；
 // 不带时只有「电脑数不限」的团队放行（兼容旧客户端与内部账号），有上限的团队要求升级客户端后重新登录。
 async function checkDevice(teamId,limit,deviceKey){
  if(deviceKey==null||deviceKey===''){
   if(limit==null)return null;
   throw upgrade(403,'device_required','请升级易客客户端并重新登录（当前版本限制电脑登录数）');
  }
  if(typeof deviceKey!=='string'||!DEVICE_KEY.test(deviceKey))throw problem(400,'invalid_request','X-Yike-Device 无效');
  const d=await guard(()=>store.touchDevice(teamId,deviceKey,now(),{staleBefore:staleBefore(),minGap:DEVICE_TOUCH_GAP}));
  if(!d)throw problem(403,'device_not_registered','本机登录已失效或已被管理员下线，请重新登录易客账号');
  return d;
 }
 // 调用前检查。返回本次调用的计费上下文
 async function authorize(user,input,{deviceKey}={}){
  const m=await membership(user),r=await rules();
  const s=await teamState(m.team_id);
  if(!s)throw problem(403,'no_team','账号未加入任何团队，请联系管理员');
  const estimate=core.estimate(r,{purpose:input.purpose,images:input.images});
  const st={team:s.team,plan:s.plan};
  const no=core.denial({...st,lots:[]},{images:input.images,tools:!!input.tools,auto:!!input.auto,estimate});
  if(no){
   if(['points_insufficient','subscription_expired','feature_disabled'].includes(no.code))throw upgrade(no.status,no.code,no.message,no.feature?{feature:no.feature}:{});
   throw problem(no.status,no.code,no.message);
  }
  if(s.plan)await checkDevice(m.team_id,core.effective(s.team,s.plan).devices,deviceKey);
  return {teamId:m.team_id,role:m.role,rules:r,estimate};
 }
 // 成功调用后扣费；扣费本身失败只记日志（模型已经调用成功，不能让用户拿不到结果）
 async function chargeCall(ctx,user,input,usage){
  const callId=randomUUID();
  const tokens=(usage?.prompt_tokens||0)+(usage?.completion_tokens||0);
  const points=core.cost(ctx.rules,{purpose:input.purpose,images:input.images,tokens});
  try{
   const out=await store.withTeam(ctx.teamId,st=>{core.settle(st,now());return core.charge(st,points,now(),{userId:user.id,ref:callId});});
   if(!out)return {callId,points:0,balance:null};
   if(out.short)log.warn?.('[brain] 算力不足以支付本次调用（并发预检通过），已扣至 0');
   return {callId,points:out.charged,balance:out.balance,unlimited:out.unlimited};
  }catch(e){log.error('[brain] 扣费失败',e?.code||e?.name||'error');return {callId,points:null,balance:null};}
 }

 // 坐席占用：团队里启用的账号数（账号启停状态在 auth，取不到时退回成员数）
 async function seatUsage(teamId,members){
  let users=null;try{users=await listUsers();}catch{}
  if(!users)return members.length;
  const on=new Set(users.filter(u=>u.enabled).map(u=>u.id));
  return members.filter(m=>on.has(m.user_id)).length;
 }

 // monthlyPoints 为兼容字段，等于 quota（每期发放次数）；maxSubAccounts = maxSeats - 1（主账号不算子账号）
 function publicPlan(p){
  if(!p)return null;
  const cycle=p.cycle==='year'?'year':'month';
  return {id:p.id,name:p.name,description:p.description??null,priceCents:p.price_cents,priceText:p.price_text??null,cycle,quota:p.monthly_points,monthlyPoints:p.monthly_points,
   maxShops:p.max_shops,maxDevices:p.max_devices??null,maxSeats:p.max_seats,maxSubAccounts:p.max_seats==null?null:Math.max(0,p.max_seats-1),
   maxProducts:p.max_products??null,maxDetailPages:p.max_detail_pages??null,features:p.features||[],services:p.services||[],trialDays:p.trial_days??null,listed:!!p.listed,sort:p.sort};
 }
 function features(plan){const set=new Set(plan?.features||[]);return Object.fromEntries(core.FEATURE_KEYS.map(k=>[k,set.has(k)]));}
 function services(plan){const set=new Set(plan?.services||[]);return core.SERVICES.filter(([k])=>set.has(k)).map(([key,name,kind])=>({key,name,kind,kindName:core.SERVICE_KIND_NAME[kind]}));}
 const usage=(used,limit)=>({used,limit,percent:limit==null||limit===0?null:Math.min(100,Math.round(used*1000/limit)/10)});

 // GET /v1/billing/me。带 X-Yike-Device 时顺带记心跳，并在 device 里返回本机是否仍在登记中（被后台踢下线则 registered=false）。
 async function me(user,{deviceKey}={}){
  const m=await membership(user);
  const s=await teamState(m.team_id);if(!s)throw problem(403,'no_team','账号未加入任何团队，请联系管理员');
  const validKey=typeof deviceKey==='string'&&DEVICE_KEY.test(deviceKey)?deviceKey:null;
  const [members,shops,devices,learned,mine]=await Promise.all([guard(()=>store.listMembers(m.team_id)),guard(()=>store.listShops(m.team_id)),
   guard(()=>store.listDevices(m.team_id)),guard(()=>store.learnedCounts(m.team_id)),
   validKey?guard(()=>store.touchDevice(m.team_id,validKey,now(),{staleBefore:staleBefore(),minGap:DEVICE_TOUCH_GAP})):Promise.resolve(null)]);
  const t=s.team,e=core.effective(t,s.plan),r=await rules(),q=core.quotaView(t,s.plan,r);
  const seatsUsed=await seatUsage(m.team_id,members),live=devices.filter(d=>d.last_seen_at>=staleBefore());
  return {
   team:{id:t.id,name:t.name,role:m.role},
   plan:s.plan?{id:s.plan.id,name:s.plan.name,cycle:s.plan.cycle==='year'?'year':'month',priceCents:s.plan.price_cents,priceText:s.plan.price_text??null}:null,
   subscription:{status:t.status,cycle:t.cycle,periodStart:t.period_start,periodEnd:t.period_end,expiresAt:t.expires_at},
   // AI 算力（次）：客户端只展示 percent 与到期时间；remaining/total 供明细
   quota:{unit:'次',...q,cycle:t.cycle,periodEnd:t.period_end,expiresAt:t.expires_at},
   // 兼容旧客户端：与 quota 同源（单位同为「次」）
   points:{unlimited:e.unlimited,monthly:t.monthly_balance,addon:t.addon_balance,total:t.monthly_balance+t.addon_balance,monthlyGrant:e.monthlyPoints,usedThisPeriod:t.period_used},
   shops:usage(shops.length,e.shops),
   devices:{...usage(live.length,e.devices),current:validKey?{registered:!!mine}:null},
   seats:usage(seatsUsed,e.seats),
   subAccounts:usage(Math.max(0,seatsUsed-1),e.seats==null?null:Math.max(0,e.seats-1)),
   products:usage(learned.product,e.products),
   detailPages:usage(learned.detail,e.detailPages),
   features:features(s.plan),
   services:services(s.plan),
   pricing:{unit:'次',purposes:r.purposes,image:r.image,welcomeBilling:r.welcomeBilling,tiers:r.tiers},
   rechargeUrl,
  };
 }

 // 电脑登录：登记 / 列表 / 本机退出
 const deviceView=(d,users)=>({id:d.id,name:d.name??null,userId:d.user_id??null,username:users?.get(d.user_id)??null,firstAt:d.first_at,lastSeenAt:d.last_seen_at});
 async function devicesOf(user,{deviceKey}={}){
  const m=await membership(user),s=await teamState(m.team_id);
  const list=(await guard(()=>store.listDevices(m.team_id))).filter(d=>d.last_seen_at>=staleBefore());
  return {devices:list.map(d=>({...deviceView(d),current:!!deviceKey&&d.device_key===deviceKey})),used:list.length,limit:s?core.effective(s.team,s.plan).devices:null};
 }
 async function registerDevice(user,obj){
  const deviceKey=obj.deviceKey,name=obj.name==null||obj.name===''?null:obj.name;
  if(typeof deviceKey!=='string'||!DEVICE_KEY.test(deviceKey))throw problem(400,'invalid_request','deviceKey 需为 16–64 位字母、数字、下划线或短横线（客户端随机 ID 的摘要）');
  if(name!=null&&(typeof name!=='string'||name.length>64||CONTROL.test(name)))throw problem(400,'invalid_request','电脑名称最多 64 个字符');
  const m=await membership(user);
  const s=await teamState(m.team_id);if(!s)throw problem(403,'no_team','账号未加入任何团队，请联系管理员');
  if(s.team.status==='paused')throw problem(403,'team_paused','团队已暂停使用，请联系管理员');
  const r=await guard(()=>store.registerDevice(m.team_id,{device_key:deviceKey,name,user_id:user.id,at:now()},{staleBefore:staleBefore()}));
  if(r.error==='device_limit')throw upgrade(403,'device_limit','当前版本最多允许 '+r.limit+' 台电脑登录，请升级',{limit:r.limit,used:r.used});
  if(r.error)throw problem(403,'no_team','账号未加入任何团队，请联系管理员');
  return {created:r.created,device:deviceView(r.device),used:r.used,limit:core.effective(s.team,s.plan).devices};
 }
 // 本机退出登录时释放自己的占用（任何成员都可以释放自己这台；踢别的电脑走后台）
 async function releaseDevice(user,deviceKey){
  if(typeof deviceKey!=='string'||!DEVICE_KEY.test(deviceKey))throw problem(400,'invalid_request','deviceKey 无效');
  const m=await membership(user);
  const hit=(await guard(()=>store.listDevices(m.team_id))).find(d=>d.device_key===deviceKey);
  if(!hit)throw problem(404,'device_not_found','本机未登记');
  if(hit.user_id&&hit.user_id!==user.id&&m.role==='agent')throw problem(403,'forbidden','只能释放自己登录的电脑');
  await guard(()=>store.removeDevice(m.team_id,hit.id));
  return {ok:true};
 }

 // 商品学习 / 详情页学习：客户端学习时上报摘要（去重计数），超过套餐上限整批拒绝
 function cleanLearn(obj){
  const kind=obj.kind;
  if(!Object.hasOwn(LEARN_KINDS,kind))throw problem(400,'invalid_request','kind 需为 product 或 detail');
  if(!Array.isArray(obj.keys)||!obj.keys.length||obj.keys.length>200)throw problem(400,'invalid_request','keys 需为 1–200 个摘要');
  for(const k of obj.keys)if(typeof k!=='string'||!ITEM_KEY.test(k))throw problem(400,'invalid_request','keys 里的摘要需为 16–64 位字母、数字、下划线或短横线');
  return {kind,keys:obj.keys};
 }
 async function learningOf(user){
  const m=await membership(user),s=await teamState(m.team_id);
  const c=await guard(()=>store.learnedCounts(m.team_id)),e=s?core.effective(s.team,s.plan):{};
  return {products:usage(c.product,e.products??null),detailPages:usage(c.detail,e.detailPages??null)};
 }
 async function learn(user,obj){
  const {kind,keys}=cleanLearn(obj);
  const m=await membership(user);
  const s=await teamState(m.team_id);if(!s)throw problem(403,'no_team','账号未加入任何团队，请联系管理员');
  if(s.team.status==='paused')throw problem(403,'team_paused','团队已暂停使用，请联系管理员');
  if(s.team.status==='expired')throw upgrade(402,'subscription_expired','套餐已到期，请及时续费，以免影响您正常使用');
  const r=await guard(()=>store.learnItems(m.team_id,kind,keys,now()));
  if(r.error==='learning_limit')throw upgrade(403,'learning_limit','当前版本'+LEARN_KINDS[kind]+'最多 '+r.limit+' 个（已用 '+r.used+'），请升级',{kind,limit:r.limit,used:r.used});
  if(r.error)throw problem(403,'no_team','账号未加入任何团队，请联系管理员');
  return {kind,added:r.added,used:r.used,limit:r.limit};
 }
 async function forget(user,obj){
  const {kind,keys}=cleanLearn(obj);
  const m=await membership(user);
  const removed=await guard(()=>store.forgetItems(m.team_id,kind,keys));
  const c=await guard(()=>store.learnedCounts(m.team_id));
  return {kind,removed,used:kind==='detail'?c.detail:c.product};
 }

 // 店铺登记 / 列表 / 解绑
 const shopView=s=>({id:s.id,shopKey:s.shop_key,platform:s.platform,name:s.name??null,boundAt:s.bound_at});
 async function shopsOf(user){
  const m=await membership(user),s=await teamState(m.team_id);
  const list=await guard(()=>store.listShops(m.team_id));
  return {shops:list.map(shopView),used:list.length,limit:s?core.effective(s.team,s.plan).shops:null};
 }
 async function bindShop(user,obj){
  const shopKey=obj.shopKey,platform=obj.platform,name=obj.name==null||obj.name===''?null:obj.name;
  if(typeof shopKey!=='string'||!SHOP_KEY.test(shopKey))throw problem(400,'invalid_request','shopKey 需为 16–64 位字母、数字、下划线或短横线（客户端生成的摘要）');
  if(typeof platform!=='string'||!PLATFORM.test(platform))throw problem(400,'invalid_request','platform 无效');
  if(name!=null&&(typeof name!=='string'||name.length>64||CONTROL.test(name)))throw problem(400,'invalid_request','店铺名称最多 64 个字符');
  const m=await membership(user);
  if(await guard(()=>store.needsSettle(m.team_id,now())))await mutate(m.team_id);
  const r=await guard(()=>store.bindShop(m.team_id,{shop_key:shopKey,platform,name,bound_by:user.id,bound_at:now()}));
  if(r.error==='shop_limit')throw upgrade(403,'shop_limit','当前版本最多允许 '+r.limit+' 家店铺，请升级或加购店铺',{limit:r.limit,used:r.used});
  if(r.error)throw problem(403,'no_team','账号未加入任何团队，请联系管理员');
  return {created:r.created,shop:shopView(r.shop)};
 }
 async function unbindShop(user,shopKey){
  if(!SHOP_KEY.test(shopKey))throw problem(400,'invalid_request','shopKey 无效');
  const m=await membership(user);
  if(m.role==='agent')throw problem(403,'forbidden','只有团队所有者或管理员可以解绑店铺');
  const list=await guard(()=>store.listShops(m.team_id)),hit=list.find(s=>s.shop_key===shopKey);
  if(!hit)throw problem(404,'shop_not_found','店铺未登记');
  await guard(()=>store.unbindShop(m.team_id,hit.id));
  return {ok:true};
 }

 return {rules,invalidateRules,mutate,teamState,authorize,chargeCall,me,shopsOf,bindShop,unbindShop,devicesOf,registerDevice,releaseDevice,learningOf,learn,forget,
  seatUsage,publicPlan,features,services,usage,guard,staleBefore,rechargeUrl};
}
module.exports={createBilling,ROLES,ROLE_NAME,SHOP_KEY,PLATFORM,DEVICE_KEY,DEVICE_STALE_MS,LEARN_KINDS,RECHARGE_URL};

'use strict';
// AI 算力（次）计费的纯逻辑：不碰数据库、不读时钟。内存存储与 MySQL 存储都在「锁住团队行」之后调用这里，
// 所以两种存储的扣费、滚动、过期语义完全一致。
//
// 计量单位是「次」（与智客一致）：每次调用模型扣 1 次，带图另扣 1 次，欢迎语走模型也扣 1 次（可关），分拣不扣；没有 token 计量。
// 历史原因，库表与部分接口字段仍叫 points / monthly_*：monthly_balance = 本期（月付为一个月、年付为一整年）发放的次数余额，
// monthly_points = 每期发放次数。
//
// 状态 st = {team, plan, lots, ledger:[], newLots:[]}
//   team：团队行（含 monthly_balance 本期次数余额、addon_balance 加购次数合计、period_used 本期已用）
//   plan：团队当前套餐；lots：该团队 remaining>0 的加购次数批次（每批有自己的到期时间）
// 所有函数只改 st 并往 st.ledger / st.newLots 里追加，由存储层在同一事务里落库。
const DAY=86400000,TZ=8*3600000;
const LEDGER_TYPES=['grant','consume','topup','adjust','expire'];
const STATUSES=['trial','active','expired','paused'];
// 能力开关：都是易客已实现的能力。vision / agentTools / autoReply 在 /v1/ai/chat 服务端校验，其余由客户端按 /v1/billing/me 控制。
const FEATURES=[
 ['autoReply','AI 自动接待'],['agentTools','Agent 工具（商品 / 订单查询）'],['vision','图片识别'],
 ['offlineAlert','掉线提醒'],['autoRelogin','掉线自动登录（自动重连一次）'],['refundIntercept','仅退款拦截（售后监控）'],
 ['pddAfterSales','拼多多售后动作'],['export','后台与数据导出'],
];
const FEATURE_KEYS=FEATURES.map(f=>f[0]);
// 服务项：作为套餐属性保存与展示，易客目前**没有**对应的软件能力。soon = 即将支持（软件能力，尚未实现）；service = 人工服务项。
const SERVICES=[
 ['fingerprint','指纹防关联','soon'],['proxyIp','代理 IP','soon'],
 ['specialist','专员 1V1 配置','service'],['seniorConfig','高级配置师','service'],['hosting','服务器托管','service'],['onsite','深度驻场','service'],
];
const SERVICE_KEYS=SERVICES.map(s=>s[0]);
const SERVICE_KIND_NAME={soon:'即将支持',service:'服务项'};
const PURPOSES=['reply','summary','triage','welcome'];
const CYCLES=['month','year'];
const INSUFFICIENT='余额不足,请及时充值,以免影响您正常使用';

// 默认计费规则（后台可改，存 yike_billing_rules）。与智客一致：每次 AI 回复 1 次；带图（图片识别）另算 1 次，即 2 次；
// 摘要 1 次；会话分拣不扣；欢迎语走模型 1 次，受 welcomeBilling 开关控制（关掉则欢迎语不扣）。
const DEFAULT_RULES=Object.freeze({
 purposes:{reply:1,summary:1,triage:0,welcome:1},
 image:{mode:'call',add:1},          // mode: call = 每次带图调用加扣一次；image = 按图片张数加扣
 welcomeBilling:true,                // 欢迎语计费开关（默认开）
 tiers:[],                           // 兼容旧版的长对话加扣档位，默认空（不按 token 计量）；示例 [{overTokens:16000,add:1}]
 lowBalanceRatio:0.1,                // 余额 < 每期发放次数 × 此比例 视为「余额不足」
 lowBalanceMin:100,                  // 无限 / 无周期发放的团队用此绝对值判断
 expiringDays:7,                     // 到期前 N 天视为「即将到期」
 yearlyDiscount:0.83,                // 兼容旧版字段：套餐现在按自身周期定价，此值不再参与计算
});

function bjParts(t){const d=new Date(t+TZ);return {y:d.getUTCFullYear(),m:d.getUTCMonth(),d:d.getUTCDate(),ms:t-(Date.UTC(d.getUTCFullYear(),d.getUTCMonth(),d.getUTCDate())-TZ)};}
// 按北京时间加 n 个自然月，月末对齐（1 月 31 日 + 1 月 = 2 月 28/29 日），时分秒不变
function addMonths(t,n){
 const p=bjParts(t),last=new Date(Date.UTC(p.y,p.m+n+1,0)).getUTCDate();
 return Date.UTC(p.y,p.m+n,Math.min(p.d,last))-TZ+p.ms;
}
const monthStart=t=>{const p=bjParts(t);return Date.UTC(p.y,p.m,1)-TZ;};
// 每期长度（月）：年付套餐一整年一个次数池，月付每月一期
const stepOf=team=>team?.cycle==='year'?12:1;

// 生效额度：团队自定义（销售按客户设置） > 套餐；null 表示不限
function effective(team,plan){
 const pick=(custom,base)=>custom!=null?custom:(base??null);
 const points=pick(team.custom_points,plan?.monthly_points);
 const seats=pick(team.custom_seats,plan?.max_seats),shops=pick(team.custom_shops,plan?.max_shops);
 return {monthlyPoints:points,unlimited:points==null,
  seats:seats==null?null:seats+(team.extra_seats||0),shops:shops==null?null:shops+(team.extra_shops||0),
  devices:pick(team.custom_devices,plan?.max_devices),products:pick(team.custom_products,plan?.max_products),detailPages:pick(team.custom_detail_pages,plan?.max_detail_pages),
  features:new Set(plan?.features||[])};
}
// 剩余百分比等给客户端看的额度视图。total = max(本期发放, 剩余 + 本期已用)，所以加购后不会超过 100%，人工扣减后会下降。
function quotaView(team,plan,rules){
 const e=effective(team,plan),remaining=team.monthly_balance+team.addon_balance;
 if(e.unlimited)return {unlimited:true,remaining:null,total:null,used:team.period_used,percent:100,periodGrant:null,low:false};
 const total=Math.max(e.monthlyPoints||0,remaining+team.period_used);
 const percent=total>0?Math.floor(remaining*1000/total)/10:0;
 const threshold=e.monthlyPoints>0?Math.ceil(e.monthlyPoints*(rules?.lowBalanceRatio??DEFAULT_RULES.lowBalanceRatio)):(rules?.lowBalanceMin??DEFAULT_RULES.lowBalanceMin);
 return {unlimited:false,remaining,total,used:team.period_used,percent,periodGrant:e.monthlyPoints,low:remaining<threshold};
}
const balance=st=>st.team.monthly_balance+st.team.addon_balance;
function entry(st,at,type,delta,bucket,meta={}){
 st.ledger.push({team_id:st.team.id,user_id:meta.userId??null,at,type,delta,balance_after:balance(st),bucket,
  ref:meta.ref??null,note:meta.note?String(meta.note).slice(0,255):null,operator_id:meta.operatorId??null,order_no:meta.orderNo??null});
}
const lotOrder=(a,b)=>(a.expires_at??Infinity)-(b.expires_at??Infinity)||a.created_at-b.created_at||String(a.id).localeCompare(String(b.id));

// 从 monthly 再从加购批次（先到期的先扣）扣 n，返回实际扣掉的数量与来源
function take(st,n){
 let left=n,fromMonthly=0,fromAddon=0;
 const m=Math.min(left,st.team.monthly_balance);st.team.monthly_balance-=m;fromMonthly=m;left-=m;
 for(const lot of [...st.lots].sort(lotOrder)){
  if(!left)break;
  const k=Math.min(left,lot.remaining);if(!k)continue;
  lot.remaining-=k;lot.changed=true;st.team.addon_balance-=k;fromAddon+=k;left-=k;
 }
 return {taken:n-left,bucket:fromMonthly&&fromAddon?'both':fromAddon?'addon':'monthly'};
}

// 惰性结算：过期加购批次清零；本期结束则本期次数清零（expire 流水），订阅未到期就进入新周期并发放（月付每月、年付每年）。
function settle(st,now){
 const t=st.team;
 for(const lot of st.lots){
  if(lot.remaining>0&&lot.expires_at!=null&&lot.expires_at<=now){
   const k=lot.remaining;lot.remaining=0;lot.changed=true;t.addon_balance-=k;
   entry(st,lot.expires_at,'expire',-k,'addon',{note:'加购次数到期',ref:lot.ref??null});
  }
 }
 if(t.status==='expired'||t.period_end==null||now<t.period_end)return;
 const end=t.period_end;
 if(t.monthly_balance>0){const k=t.monthly_balance;t.monthly_balance=0;entry(st,end,'expire',-k,'monthly',{note:'本期算力到期清零'});}
 if(t.expires_at!=null&&now>=t.expires_at){
  t.period_used=0;t.status='expired';t.period_start=t.expires_at;t.period_end=t.expires_at;return;
 }
 // 跳到包含 now 的周期（中间空转的周期不补发）。月付每期 1 个月，年付每期 12 个月。
 const step=stepOf(t);let k=0,start;
 do{k++;start=addMonths(t.anchor_at,k*step);}while(addMonths(t.anchor_at,(k+1)*step)<=now&&k<1200);
 t.period_start=start;t.period_end=Math.min(addMonths(t.anchor_at,(k+1)*step),t.expires_at??Infinity);t.period_used=0;
 grant(st,start,{note:'新周期发放'});
}
function grant(st,at,meta){
 const e=effective(st.team,st.plan);
 if(e.unlimited||!(e.monthlyPoints>0))return;
 st.team.monthly_balance=e.monthlyPoints;
 entry(st,at,'grant',e.monthlyPoints,'monthly',meta);
}

// 调用前检查：返回 null 或 {status,code,message}
function denial(st,{images=0,tools=false,auto=false,estimate=0}={}){
 const t=st.team,e=effective(t,st.plan);
 if(!st.plan)return {status:403,code:'no_plan',message:'团队未开通套餐，请联系管理员'};
 if(t.status==='expired')return {status:402,code:'subscription_expired',message:'套餐已到期，请及时续费，以免影响您正常使用'};
 if(t.status==='paused')return {status:403,code:'team_paused',message:'团队已暂停使用，请联系管理员'};
 if(images&&!e.features.has('vision'))return {status:403,code:'feature_disabled',feature:'vision',message:'当前版本未开通图片识别，请升级'};
 if(tools&&!e.features.has('agentTools'))return {status:403,code:'feature_disabled',feature:'agentTools',message:'当前版本未开通 Agent 工具，请升级'};
 if(auto&&!e.features.has('autoReply'))return {status:403,code:'feature_disabled',feature:'autoReply',message:'当前版本未开通 AI 自动接待，请升级'};
 if(!e.unlimited&&estimate>0&&balance(st)<estimate)return {status:402,code:'points_insufficient',message:INSUFFICIENT};
 return null;
}

// 成功调用后扣费。余额不够时只扣到 0（并发下两个请求都通过了预检），流水备注里写明应扣与实扣，绝不为负。
function charge(st,cost,now,meta={}){
 const e=effective(st.team,st.plan);
 st.team.period_used+=cost;
 if(e.unlimited||cost<=0)return {charged:0,unlimited:e.unlimited,balance:e.unlimited?null:balance(st)};
 const {taken,bucket}=take(st,cost);
 if(taken)entry(st,now,'consume',-taken,bucket,{...meta,note:taken<cost?'余额不足：应扣 '+cost+'，实扣 '+taken:meta.note});
 return {charged:taken,unlimited:false,balance:balance(st),short:cost-taken};
}

// 加购次数包：单独一批，validityDays 为 null 表示永不过期
function topup(st,points,validityDays,now,meta={}){
 const lot={id:null,team_id:st.team.id,points,remaining:points,expires_at:validityDays?now+validityDays*DAY:null,created_at:now,ref:meta.ref??null};
 st.newLots.push(lot);st.lots.push(lot);st.team.addon_balance+=points;
 entry(st,now,'topup',points,'addon',meta);
 return lot;
}
// 管理员调整：加 = 永不过期的加购批次；减 = 先月度后加购，余额不够时报错（不扣成负数）
function adjust(st,delta,now,meta={}){
 if(delta>0){
  const lot={id:null,team_id:st.team.id,points:delta,remaining:delta,expires_at:null,created_at:now,ref:meta.ref??null};
  st.newLots.push(lot);st.lots.push(lot);st.team.addon_balance+=delta;
  entry(st,now,'adjust',delta,'addon',meta);return {ok:true};
 }
 if(balance(st)<-delta)return {ok:false};
 const {bucket}=take(st,-delta);
 entry(st,now,'adjust',delta,bucket,meta);return {ok:true};
}
// 开通 / 变更套餐：从 now 开始新周期，旧的本期次数清零，按新套餐发放。
// 周期跟套餐走（plan.cycle）：月付每月发放、月末清零；年付一次发放一整年的次数池、到期清零。
// 免费体验（trial_days）只有一个周期，天数可由 trialDays 覆盖（销售开通时设置）。
function subscribe(st,plan,{months=1,cycle='month',trial=false,trialDays=null}={},now,meta={}){
 const t=st.team;
 if(t.monthly_balance>0){const k=t.monthly_balance;t.monthly_balance=0;entry(st,now,'expire',-k,'monthly',{...meta,note:'变更套餐，原本期算力清零'});}
 st.plan=plan;t.plan_id=plan.id;t.anchor_at=now;t.period_start=now;t.period_used=0;t.cycle=CYCLES.includes(plan.cycle)?plan.cycle:cycle;
 const days=trialDays||plan.trial_days;
 if(days){t.expires_at=now+days*DAY;t.period_end=t.expires_at;t.status='trial';}
 else{t.expires_at=months==null?null:addMonths(now,months);t.period_end=Math.min(addMonths(now,stepOf(t)),t.expires_at??Infinity);t.status=trial?'trial':'active';}
 grant(st,now,{...meta,note:meta.note||'开通 '+plan.name});
}
// 续费：未到期则顺延到期时间，已到期则从现在起按当前套餐重新开通
function renew(st,months,now,meta={}){
 const t=st.team;
 if(t.expires_at==null&&t.status!=='expired')return; // 长期有效（如内部套餐），无需续费
 if(t.status==='expired'||t.expires_at==null||t.expires_at<=now){subscribe(st,st.plan,{months,cycle:t.cycle||'month'},now,{...meta,note:meta.note||'续费 '+months+' 个月'});return;}
 const wasTrial=t.status==='trial';
 t.expires_at=addMonths(t.expires_at,months);
 if(wasTrial&&!st.plan.trial_days)t.status='active';
 // 当前周期若被到期时间截断（不足一整期），续费后恢复完整周期
 const step=stepOf(t);let k=0;while(addMonths(t.anchor_at,(k+1)*step)<=t.period_start&&k<1200)k++;
 t.period_end=Math.min(addMonths(t.anchor_at,(k+1)*step),t.expires_at);
 void meta;
}

// 计费规则：校验并规范化（后台保存时调用）。返回 {rules} 或 {error}
function cleanRules(input){
 const r=input&&typeof input==='object'?input:{};
 const int=(v,lo,hi)=>Number.isSafeInteger(v)&&v>=lo&&v<=hi;
 const out={purposes:{},image:{},welcomeBilling:true,tiers:[]};
 for(const p of PURPOSES){if(!int(r.purposes?.[p],0,1000))return {error:'每次调用扣次需为 0–1000 的整数（'+p+'）'};out.purposes[p]=r.purposes[p];}
 if(!['call','image'].includes(r.image?.mode))return {error:'识图加扣方式无效'};
 if(!int(r.image.add,0,1000))return {error:'识图加扣需为 0–1000 的整数'};
 out.image={mode:r.image.mode,add:r.image.add};
 if(typeof r.welcomeBilling!=='boolean')return {error:'欢迎语计费开关需为布尔值'};
 out.welcomeBilling=r.welcomeBilling;
 if(!Array.isArray(r.tiers)||r.tiers.length>5)return {error:'长对话档位最多 5 档'};
 let last=0;
 for(const x of r.tiers){
  if(!int(x?.overTokens,1000,1000000)||!int(x?.add,0,1000))return {error:'长对话档位：token 阈值 1000–1000000，加扣 0–1000'};
  if(x.overTokens<=last)return {error:'长对话档位的 token 阈值需从小到大且不重复'};
  last=x.overTokens;out.tiers.push({overTokens:x.overTokens,add:x.add});
 }
 if(typeof r.lowBalanceRatio!=='number'||!(r.lowBalanceRatio>=0&&r.lowBalanceRatio<=1))return {error:'余额不足比例需为 0–1'};
 out.lowBalanceRatio=Math.round(r.lowBalanceRatio*1000)/1000;
 if(!int(r.lowBalanceMin,0,10000000))return {error:'余额不足阈值需为整数'};out.lowBalanceMin=r.lowBalanceMin;
 if(!int(r.expiringDays,1,90))return {error:'即将到期天数需为 1–90'};out.expiringDays=r.expiringDays;
 if(typeof r.yearlyDiscount!=='number'||!(r.yearlyDiscount>0&&r.yearlyDiscount<=1))return {error:'年付折扣需为 0–1'};
 out.yearlyDiscount=Math.round(r.yearlyDiscount*1000)/1000;
 return {rules:out};
}
// 存储里读出的规则可能缺字段（旧版本，如没有 welcome 用途与欢迎语开关），缺的用默认值补
function withDefaults(r){
 const src=r&&typeof r==='object'?r:{};
 const c=cleanRules({...DEFAULT_RULES,...src,purposes:{...DEFAULT_RULES.purposes,...(src.purposes||{})},image:{...DEFAULT_RULES.image,...(src.image||{})}});
 return c.rules||structuredClone(DEFAULT_RULES);
}
function tierAdd(rules,tokens){let add=0;for(const x of rules.tiers)if(tokens>x.overTokens)add=x.add;return add;}
const imageAdd=(rules,images)=>images>0?(rules.image.mode==='image'?rules.image.add*images:rules.image.add):0;
// 调用前预估（不含长对话档，token 要等调用结束才知道）。欢迎语计费关闭时，欢迎语本身不扣（带图仍按识图扣）。
const baseCost=(rules,purpose)=>purpose==='welcome'&&rules.welcomeBilling===false?0:(rules.purposes[purpose]||0);
const estimate=(rules,{purpose,images=0})=>baseCost(rules,purpose)+imageAdd(rules,images);
// 调用后实扣
const cost=(rules,{purpose,images=0,tokens=0})=>estimate(rules,{purpose,images})+tierAdd(rules,tokens);

module.exports={DAY,TZ,LEDGER_TYPES,STATUSES,FEATURES,FEATURE_KEYS,SERVICES,SERVICE_KEYS,SERVICE_KIND_NAME,PURPOSES,CYCLES,INSUFFICIENT,DEFAULT_RULES,
 addMonths,monthStart,stepOf,effective,quotaView,balance,settle,denial,charge,topup,adjust,subscribe,renew,cleanRules,withDefaults,estimate,cost,tierAdd,imageAdd,lotOrder};

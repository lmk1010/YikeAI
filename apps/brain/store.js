'use strict';
// 内存存储：本机开发与测试用，进程重启即清空。接口与 mysql-store.js 一致。
// 用量（record/usedTokens/usageByUserDay）、额度覆盖（quotaFor/listQuotas/setQuota）、后台审计（audit/listAudit）、
// AI 算力计费（套餐、附加项、规则、团队、成员、店铺、电脑、学习数、加购批次、流水；见 billing-core.js 与 sql/004、005）。
const {PLANS,ADDONS,internalTeam,INTERNAL_TEAM_ID}=require('./billing-seed');
const core=require('./billing-core');
const DAY=86400000,TZ_OFFSET=8*3600000,HOUR=3600000;
// 延迟分桶上界（毫秒，升序）。桶号 = 不大于 latency 的上界个数，与 MySQL INTERVAL(latency_ms, ...) 语义一致。
const LATENCY_EDGES=[50,100,200,300,500,800,1200,2000,3000,5000,8000,12000,20000,30000];
const bucketOf=ms=>{let i=0;while(i<LATENCY_EDGES.length&&ms>=LATENCY_EDGES[i])i++;return i;};
// implicitTeam：仅内存存储（本机开发 / 测试）——未加入任何团队的账号按「易客内部」成员处理，省去每次重启后手工分配。
// MySQL 存储没有这个回退：线上未加入团队的账号一律 403 no_team。
function openMemoryStore({now=Date.now,keepMs=91*DAY,maxRows=200000,seed=true,implicitTeam=true}={}){
 const rows=[],quotas=new Map(),audits=[];let seq=0,auditSeq=0;
 const billing=openMemoryBilling({now,seed,implicitTeam:seed&&implicitTeam});
 function prune(){
  const cutoff=now()-keepMs;
  while(rows.length&&(rows[0].at<cutoff||rows.length>maxRows))rows.shift();
 }
 return {
  kind:'memory',
  ready:async()=>true,
  async record(row){rows.push({id:++seq,images:0,...row});prune();},
  async usedTokens(userId,since){
   let sum=0;for(const r of rows)if(r.user_id===userId&&r.at>=since)sum+=r.prompt_tokens+r.completion_tokens;
   return sum;
  },
  // 按（北京时间自然日 × 用户）汇总：day 为 floor((at+8h)/1 天) 的整数
  // userId 可选：只统计该用户
  async usageByUserDay(since,userId){
   const m=new Map();
   for(const r of rows){
    if(r.at<since||(userId&&r.user_id!==userId))continue;
    const day=Math.floor((r.at+TZ_OFFSET)/DAY),k=day+'|'+r.user_id;
    const a=m.get(k)||m.set(k,{day,user_id:r.user_id,calls:0,tokens:0,failed:0,latency_ms:0,images:0}).get(k);
    a.calls++;a.tokens+=r.prompt_tokens+r.completion_tokens;a.failed+=r.ok?0:1;a.latency_ms+=r.latency_ms;a.images+=r.images||0;
   }
   return [...m.values()];
  },
  // 分布：按用途、店铺、北京时间小时、错误码、延迟分桶。userId 可选。
  async usageBreakdown(since,userId){
   const purpose=new Map(),shop=new Map(),hour=new Map(),error=new Map(),latency=new Map();
   const bump=(m,k,r)=>{const a=m.get(k)||m.set(k,{calls:0,tokens:0,failed:0}).get(k);a.calls++;a.tokens+=r.prompt_tokens+r.completion_tokens;a.failed+=r.ok?0:1;};
   for(const r of rows){
    if(r.at<since||(userId&&r.user_id!==userId))continue;
    bump(purpose,r.purpose,r);bump(shop,r.shop_id??null,r);bump(hour,Math.floor(((r.at+TZ_OFFSET)%DAY+DAY)%DAY/HOUR),r);
    if(!r.ok)error.set(r.error_code||null,(error.get(r.error_code||null)||0)+1);
    const b=bucketOf(r.latency_ms);latency.set(b,(latency.get(b)||0)+1);
   }
   const list=(m,key)=>[...m].map(([k,a])=>({[key]:k,...a}));
   return {byPurpose:list(purpose,'purpose'),byShop:list(shop,'shop_id').sort((a,b)=>b.tokens-a.tokens).slice(0,50),byHour:list(hour,'hour'),
    byError:[...error].map(([error_code,calls])=>({error_code,calls})).sort((a,b)=>b.calls-a.calls).slice(0,50),
    latency:[...latency].map(([bucket,calls])=>({bucket,calls}))};
  },
  async quotaFor(userId){return quotas.has(userId)?quotas.get(userId).daily_tokens:null;},
  async listQuotas(){return [...quotas].map(([user_id,q])=>({user_id,...q}));},
  // dailyTokens 为 null 表示删除覆盖、恢复默认；返回之前的覆盖值（无则 null）
  async setQuota(userId,dailyTokens,{at,by}){
   const prev=quotas.has(userId)?quotas.get(userId).daily_tokens:null;
   if(dailyTokens===null)quotas.delete(userId);else quotas.set(userId,{daily_tokens:dailyTokens,updated_at:at,updated_by:by});
   return prev;
  },
  async audit(row){audits.push({id:++auditSeq,...row});if(audits.length>10000)audits.shift();},
  // targetUserId 可选：只看针对该账号的记录
  async listAudit(limit,{targetUserId}={}){
   const src=targetUserId?audits.filter(r=>r.target_user_id===targetUserId):audits;
   return src.slice(-limit).reverse().map(r=>({...r}));
  },
  // 计费规则预估用：最近一段时间成功调用的用途、带图次数、图片张数，以及 token 超过各阈值的次数
  async usageCostSample(since,thresholds){
   const by=new Map(),over=thresholds.map(()=>0);
   for(const r of rows){
    if(r.at<since||!r.ok)continue;
    const a=by.get(r.purpose)||by.set(r.purpose,{purpose:r.purpose,calls:0,imageCalls:0,images:0}).get(r.purpose);
    a.calls++;if(r.images){a.imageCalls++;a.images+=r.images;}
    const tok=r.prompt_tokens+r.completion_tokens;thresholds.forEach((t,i)=>{if(tok>t)over[i]++;});
   }
   return {byPurpose:[...by.values()],over};
  },
  ...billing,
  rows:()=>rows.map(r=>({...r})),
  close:async()=>{},
 };
}

// ---- 算力计费（内存）。withTeam 在同步代码里完成「读状态 → 纯函数计算 → 写回」，JS 单线程即等价于行锁。 ----
function openMemoryBilling({now,seed,implicitTeam}){
 const plans=new Map(),addons=new Map(),teams=new Map(),members=new Map(),shops=new Map(),lots=new Map(),ledger=[],devices=new Map(),learned=new Map();
 let rules=null,lotSeq=0,ledgerSeq=0,shopSeq=0,deviceSeq=0;
 const learnedKey=(teamId,kind,key)=>teamId+'|'+kind+'|'+key;
 const learnedCount=(teamId,kind)=>{let n=0;for(const v of learned.values())if(v.team_id===teamId&&v.kind===kind)n++;return n;};
 const copy=o=>o&&structuredClone(o);
 if(seed){
  const t=now();
  for(const p of PLANS)plans.set(p.id,{...copy(p),created_at:t,updated_at:t});
  for(const a of ADDONS)addons.set(a.id,{...copy(a),created_at:t,updated_at:t});
  const team=internalTeam(t);teams.set(team.id,team);
 }
 const sortBy=(a,b)=>a.sort-b.sort||a.id.localeCompare(b.id);
 function persist(st){
  st.team.updated_at=now();
  teams.set(st.team.id,copy(st.team));
  for(const l of st.lots)if(l.changed&&l.id!=null){const cur=lots.get(l.id);if(cur)cur.remaining=l.remaining;}
  for(const l of st.newLots){l.id=++lotSeq;const {changed,...row}=l;void changed;lots.set(l.id,{...row});}
  for(const e of st.ledger)ledger.push({id:++ledgerSeq,...e});
  if(ledger.length>500000)ledger.splice(0,ledger.length-500000);
 }
 return {
  async listPlans(){return [...plans.values()].map(copy).sort(sortBy);},
  async getPlan(id){return copy(plans.get(id))||null;},
  async savePlan(p){const cur=plans.get(p.id);plans.set(p.id,{...copy(p),created_at:cur?.created_at??p.updated_at});return !cur;},
  async deletePlan(id){
   if([...teams.values()].some(t=>t.plan_id===id))return 'in_use';
   return plans.delete(id)?'ok':'not_found';
  },
  async listAddons(){return [...addons.values()].map(copy).sort(sortBy);},
  async getAddon(id){return copy(addons.get(id))||null;},
  async saveAddon(a){const cur=addons.get(a.id);addons.set(a.id,{...copy(a),created_at:cur?.created_at??a.updated_at});return !cur;},
  async deleteAddon(id){return addons.delete(id)?'ok':'not_found';},
  async getRules(){return rules?copy(rules):null;},
  async saveRules(r,{at,by}){rules={...copy(r),updated_at:at,updated_by:by};},
  async listTeams(){return [...teams.values()].map(copy);},
  async getTeam(id){return copy(teams.get(id))||null;},
  async createTeam(row){if(teams.has(row.id))throw Error('团队已存在');teams.set(row.id,copy(row));},
  // fn(st) 同步执行；抛错则什么都不写
  async withTeam(id,fn){
   const team=teams.get(id);if(!team)return null;
   const st={team:copy(team),plan:copy(plans.get(team.plan_id))||null,lots:[...lots.values()].filter(l=>l.team_id===id&&l.remaining>0).map(copy),ledger:[],newLots:[]};
   const result=fn(st);persist(st);return result;
  },
  // 不加锁的快速判断：是否需要结算（周期结束或有加购批次到期）
  async needsSettle(id,t){
   const team=teams.get(id);if(!team)return false;
   if(team.status!=='expired'&&team.period_end!=null&&t>=team.period_end)return true;
   for(const l of lots.values())if(l.team_id===id&&l.remaining>0&&l.expires_at!=null&&l.expires_at<=t)return true;
   return false;
  },
  async memberOf(userId){const m=members.get(userId);if(m)return {user_id:userId,...m};
   return implicitTeam?{user_id:userId,team_id:INTERNAL_TEAM_ID,role:'agent',joined_at:0,implicit:true}:null;},
  async listMembers(teamId){return [...members].filter(([,m])=>!teamId||m.team_id===teamId).map(([user_id,m])=>({user_id,...m}));},
  async setMember(userId,teamId,role,at){const cur=members.get(userId);members.set(userId,{team_id:teamId,role,joined_at:cur?.team_id===teamId?cur.joined_at:at});return cur?{...cur}:null;},
  async removeMember(userId){const cur=members.get(userId);members.delete(userId);return cur?{...cur}:null;},
  async listShops(teamId){return [...shops.values()].filter(s=>!teamId||s.team_id===teamId).map(copy).sort((a,b)=>a.bound_at-b.bound_at);},
  // 登记店铺：已登记返回原记录；超过上限返回 {limit}
  async bindShop(teamId,s){
   const team=teams.get(teamId);if(!team)return {error:'no_team'};
   const mine=[...shops.values()].filter(x=>x.team_id===teamId);
   const hit=mine.find(x=>x.shop_key===s.shop_key);
   if(hit){if(s.name&&hit.name!==s.name)hit.name=s.name;return {shop:copy(hit),created:false};}
   const limit=core.effective(team,plans.get(team.plan_id)).shops;
   if(limit!=null&&mine.length>=limit)return {error:'shop_limit',limit,used:mine.length};
   const row={id:++shopSeq,team_id:teamId,...s};shops.set(row.id,row);
   return {shop:copy(row),created:true};
  },
  async unbindShop(teamId,shopId){const s=shops.get(shopId);if(!s||s.team_id!==teamId)return null;shops.delete(shopId);return copy(s);},
  // ---- 电脑登录（设备）：staleBefore 之前没有心跳的设备视为已释放，登记时顺带删除 ----
  async listDevices(teamId){return [...devices.values()].filter(d=>!teamId||d.team_id===teamId).map(copy).sort((a,b)=>a.first_at-b.first_at);},
  async registerDevice(teamId,d,{staleBefore}){
   const team=teams.get(teamId);if(!team)return {error:'no_team'};
   for(const [id,x] of devices)if(x.team_id===teamId&&x.last_seen_at<staleBefore)devices.delete(id);
   const mine=[...devices.values()].filter(x=>x.team_id===teamId),hit=mine.find(x=>x.device_key===d.device_key);
   if(hit){Object.assign(hit,{name:d.name??hit.name,user_id:d.user_id,last_seen_at:d.at});return {device:copy(hit),created:false,used:mine.length};}
   const limit=core.effective(team,plans.get(team.plan_id)).devices;
   if(limit!=null&&mine.length>=limit)return {error:'device_limit',limit,used:mine.length};
   const row={id:++deviceSeq,team_id:teamId,device_key:d.device_key,name:d.name??null,user_id:d.user_id,first_at:d.at,last_seen_at:d.at};devices.set(row.id,row);
   return {device:copy(row),created:true,used:mine.length+1};
  },
  // 心跳：已登记且未过期则刷新 last_seen_at（minGap 内不重复写），返回设备行；否则 null
  async touchDevice(teamId,key,at,{staleBefore,minGap=0}){
   const hit=[...devices.values()].find(x=>x.team_id===teamId&&x.device_key===key);
   if(!hit||hit.last_seen_at<staleBefore)return null;
   if(at-hit.last_seen_at>=minGap)hit.last_seen_at=at;
   return copy(hit);
  },
  async removeDevice(teamId,id){const d=devices.get(id);if(!d||d.team_id!==teamId)return null;devices.delete(id);return copy(d);},
  // ---- 商品学习 / 详情页学习：按客户端上报的不可逆摘要去重计数，超过套餐上限整批拒绝 ----
  async learnItems(teamId,kind,keys,at){
   const team=teams.get(teamId);if(!team)return {error:'no_team'};
   const used=learnedCount(teamId,kind),fresh=[...new Set(keys)].filter(k=>!learned.has(learnedKey(teamId,kind,k)));
   const e=core.effective(team,plans.get(team.plan_id)),limit=kind==='detail'?e.detailPages:e.products;
   if(limit!=null&&used+fresh.length>limit)return {error:'learning_limit',limit,used};
   for(const k of fresh)learned.set(learnedKey(teamId,kind,k),{team_id:teamId,kind,item_key:k,learned_at:at});
   return {added:fresh.length,used:used+fresh.length,limit};
  },
  async forgetItems(teamId,kind,keys){let n=0;for(const k of new Set(keys))if(learned.delete(learnedKey(teamId,kind,k)))n++;return n;},
  async learnedCounts(teamId){return {product:learnedCount(teamId,'product'),detail:learnedCount(teamId,'detail')};},
  async listLots(teamId){return [...lots.values()].filter(l=>l.team_id===teamId).map(copy).sort(core.lotOrder);},
  // 流水查询：按团队 / 类型 / 时间筛选，新的在前
  async listLedger({teamId,type,from,to,limit=50,offset=0}={}){
   const list=ledger.filter(e=>(!teamId||e.team_id===teamId)&&(!type||e.type===type)&&(from==null||e.at>=from)&&(to==null||e.at<to));
   list.sort((a,b)=>b.at-a.at||b.id-a.id);
   return {total:list.length,rows:list.slice(offset,offset+limit).map(copy)};
  },
  // 汇总：按（北京时间自然日 × 团队 × 类型），points 为变动绝对值之和
  async ledgerAgg(since,teamId){
   const m=new Map();
   for(const e of ledger){
    if(e.at<since||(teamId&&e.team_id!==teamId))continue;
    const day=Math.floor((e.at+TZ_OFFSET)/DAY),k=day+'|'+e.team_id+'|'+e.type;
    const a=m.get(k)||m.set(k,{day,team_id:e.team_id,type:e.type,points:0,count:0,inflow:0,outflow:0}).get(k);
    a.points+=Math.abs(e.delta);a.count++;if(e.delta>0)a.inflow+=e.delta;else a.outflow-=e.delta;
   }
   return [...m.values()];
  },
 };
}
module.exports={openMemoryStore,LATENCY_EDGES};

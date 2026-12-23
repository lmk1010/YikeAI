'use strict';
// MySQL 用量存储：与 apps/auth/mysql-store.js 相同的连接约束（本机 unix socket 或 TLS，不用 root）。
const fs=require('node:fs'),path=require('node:path'),net=require('node:net');
const {LATENCY_EDGES}=require('./store');
const core=require('./billing-core');

function fileSecret(location){
 if(!path.isAbsolute(location))throw Error('大脑服务配置文件须用绝对路径');
 const b=fs.readFileSync(location);
 if(b.length>65536)throw Error('大脑服务配置文件过大');
 return b.toString('utf8');
}
function connectionConfig(env){
 const {MYSQL_HOST:host,MYSQL_DATABASE:database,MYSQL_USER:user}=env;
 const port=Number(env.MYSQL_PORT||3306);
 if(!host||!database||!user||user.toLowerCase()==='root'||!Number.isInteger(port)||port<1||port>65535)
  throw Error('缺少有效的 MySQL 地址、端口、目标库或专用运行账号（不可使用 root）。');
 const password=env.MYSQL_PASSWORD_FILE?fileSecret(env.MYSQL_PASSWORD_FILE).replace(/\r?\n$/,''):env.MYSQL_PASSWORD;
 if(!password)throw Error('须设置 MySQL 运行账号密码文件或密码');
 let ssl,serverPublicKey,socketPath;
 if(env.MYSQL_SOCKET_PATH){
  socketPath=env.MYSQL_SOCKET_PATH;
  if(!path.isAbsolute(socketPath)||env.MYSQL_TLS_CA_FILE)throw Error('MySQL 本机套接字须为绝对路径，不能同时指定远程 TLS 配置。');
 }else if(env.MYSQL_TLS_CA_FILE||env.MYSQL_PRIVATE_NETWORK!=='1'){
  if(net.isIP(host))throw Error('访问外部数据库请使用匹配 TLS 证书的 DNS 主机名。');
  ssl={minVersion:'TLSv1.2',rejectUnauthorized:true,verifyIdentity:true};
  if(env.MYSQL_TLS_CA_FILE)ssl.ca=fileSecret(env.MYSQL_TLS_CA_FILE);
 }else{
  if(!env.MYSQL_SERVER_PUBLIC_KEY_FILE)throw Error('私网明文 TCP 须固定经核验的服务器 RSA 公钥；建议使用本机套接字或 TLS。');
  serverPublicKey=fileSecret(env.MYSQL_SERVER_PUBLIC_KEY_FILE);
 }
 return {host,port,database,user,password,ssl,socketPath,serverPublicKey,allowPublicKeyRetrieval:false,connectTimeout:2200,connectionLimit:6,queueLimit:64,waitForConnections:true,
  supportBigNumbers:true,bigNumberStrings:true,multipleStatements:false,charset:'utf8mb4',timezone:'Z',flags:'-LOCAL_FILES'};
}
function openMySQLStore(options){
 const pool=require('mysql2/promise').createPool(options);
 const execute=async(sql,values=[])=>(await pool.execute({sql,timeout:3500},values))[0];
 const num=v=>Number(v)||0;
 // 校验用量表（含 002 迁移的 images 列）与 003 迁移的额度、审计表存在且有权限；不读取任何行。
 // 迁移未执行时 /healthz 返回 503，提醒运维先跑 SQL（见 README）。
 const ready=async()=>{
  await execute('SELECT id,user_id,at,purpose,shop_id,prompt_tokens,completion_tokens,ok,error_code,latency_ms,images FROM yike_ai_usage LIMIT 0');
  await execute('SELECT user_id,daily_tokens,updated_at,updated_by FROM yike_ai_quota LIMIT 0');
  await execute('SELECT id,at,admin_user_id,action,target_user_id,detail FROM yike_admin_audit LIMIT 0');
  // 004 迁移：计费（团队、套餐、流水）
  await execute('SELECT '+PLAN_COLS+' FROM yike_plans LIMIT 0');
  await execute('SELECT '+ADDON_COLS+' FROM yike_addons LIMIT 0');
  await execute('SELECT id,rules,updated_at,updated_by FROM yike_billing_rules LIMIT 0');
  await execute('SELECT '+TEAM_COLS+' FROM yike_teams LIMIT 0');
  await execute('SELECT user_id,team_id,role,joined_at FROM yike_team_members LIMIT 0');
  await execute('SELECT '+SHOP_COLS+' FROM yike_team_shops LIMIT 0');
  await execute('SELECT '+LOT_COLS+' FROM yike_point_lots LIMIT 0');
  await execute('SELECT '+LEDGER_COLS+' FROM yike_point_ledger LIMIT 0');
  // 005 迁移：按次计费（套餐周期、电脑 / 学习数上限、服务项）、设备登记、学习计数
  await execute('SELECT '+DEVICE_COLS+' FROM yike_team_devices LIMIT 0');
  await execute('SELECT team_id,kind,item_key,learned_at FROM yike_team_learned LIMIT 0');
  return true;
 };
 async function record(r){
  await execute('INSERT INTO yike_ai_usage(user_id,at,purpose,shop_id,prompt_tokens,completion_tokens,ok,error_code,latency_ms,images) VALUES(?,?,?,?,?,?,?,?,?,?)',
   [r.user_id,r.at,r.purpose,r.shop_id??null,r.prompt_tokens,r.completion_tokens,r.ok?1:0,r.error_code??null,r.latency_ms,r.images||0]);
 }
 async function usedTokens(userId,since){
  const row=(await execute('SELECT COALESCE(SUM(prompt_tokens+completion_tokens),0) AS used FROM yike_ai_usage WHERE user_id=? AND at>=?',[userId,since]))[0];
  return Number(row?.used)||0;
 }
 // 按（北京时间自然日 × 用户）汇总。28800000 = 8 小时，86400000 = 1 天；走 yike_ai_usage_at 索引。
 // userId 可选：只统计该用户（走 yike_ai_usage_user_at 索引）
 async function usageByUserDay(since,userId){
  const rows=await execute('SELECT FLOOR((at+28800000)/86400000) AS d,user_id,COUNT(*) AS calls,COALESCE(SUM(prompt_tokens+completion_tokens),0) AS tokens,'+
   'COALESCE(SUM(ok=0),0) AS failed,COALESCE(SUM(latency_ms),0) AS latency_ms,COALESCE(SUM(images),0) AS images FROM yike_ai_usage WHERE at>=?'+(userId?' AND user_id=?':'')+' GROUP BY d,user_id',userId?[since,userId]:[since]);
  return rows.map(r=>({day:num(r.d),user_id:r.user_id,calls:num(r.calls),tokens:num(r.tokens),failed:num(r.failed),latency_ms:num(r.latency_ms),images:num(r.images)}));
 }
 // 分布：按用途、店铺、北京时间小时、错误码、延迟分桶（INTERVAL 返回不大于 latency 的上界个数，与内存存储一致）。
 // SQL 只拼常量片段，值全部走占位符。
 async function usageBreakdown(since,userId){
  const where=' FROM yike_ai_usage WHERE at>=?'+(userId?' AND user_id=?':''),args=userId?[since,userId]:[since];
  const agg='COUNT(*) AS calls,COALESCE(SUM(prompt_tokens+completion_tokens),0) AS tokens,COALESCE(SUM(ok=0),0) AS failed';
  const stat=r=>({calls:num(r.calls),tokens:num(r.tokens),failed:num(r.failed)});
  const [p,s,h,e,l]=await Promise.all([
   execute('SELECT purpose AS k,'+agg+where+' GROUP BY purpose',args),
   execute('SELECT shop_id AS k,'+agg+where+' GROUP BY shop_id ORDER BY tokens DESC LIMIT 50',args),
   execute('SELECT MOD(at+28800000,86400000) DIV 3600000 AS k,'+agg+where+' GROUP BY k',args),
   execute('SELECT error_code AS k,COUNT(*) AS calls'+where+' AND ok=0 GROUP BY error_code ORDER BY calls DESC LIMIT 50',args),
   execute('SELECT INTERVAL(latency_ms,'+LATENCY_EDGES.join(',')+') AS k,COUNT(*) AS calls'+where+' GROUP BY k',args)]);
  return {byPurpose:p.map(r=>({purpose:r.k,...stat(r)})),byShop:s.map(r=>({shop_id:r.k??null,...stat(r)})),byHour:h.map(r=>({hour:num(r.k),...stat(r)})),
   byError:e.map(r=>({error_code:r.k??null,calls:num(r.calls)})),latency:l.map(r=>({bucket:num(r.k),calls:num(r.calls)}))};
 }
 async function quotaFor(userId){
  const row=(await execute('SELECT daily_tokens FROM yike_ai_quota WHERE user_id=?',[userId]))[0];
  return row?num(row.daily_tokens):null;
 }
 async function listQuotas(){
  return (await execute('SELECT user_id,daily_tokens,updated_at,updated_by FROM yike_ai_quota LIMIT 10000')).map(r=>({user_id:r.user_id,daily_tokens:num(r.daily_tokens),updated_at:num(r.updated_at),updated_by:r.updated_by}));
 }
 async function setQuota(userId,dailyTokens,{at,by}){
  const prev=await quotaFor(userId);
  if(dailyTokens===null)await execute('DELETE FROM yike_ai_quota WHERE user_id=?',[userId]);
  else await execute('INSERT INTO yike_ai_quota(user_id,daily_tokens,updated_at,updated_by) VALUES(?,?,?,?) AS n ON DUPLICATE KEY UPDATE daily_tokens=n.daily_tokens,updated_at=n.updated_at,updated_by=n.updated_by',[userId,dailyTokens,at,by]);
  return prev;
 }
 async function audit(r){
  await execute('INSERT INTO yike_admin_audit(at,admin_user_id,action,target_user_id,detail) VALUES(?,?,?,?,?)',[r.at,r.admin_user_id,r.action,r.target_user_id??null,r.detail??null]);
 }
 // targetUserId 可选：只看针对该账号的记录
 async function listAudit(limit,{targetUserId}={}){
  const n=Math.max(1,Math.min(1000,Math.floor(limit)||200));
  const cols='SELECT id,at,admin_user_id,action,target_user_id,detail FROM yike_admin_audit';
  const rows=targetUserId?await execute(cols+' WHERE target_user_id=? ORDER BY id DESC LIMIT '+n,[targetUserId]):await execute(cols+' ORDER BY id DESC LIMIT '+n);
  return rows.map(r=>({...r,id:num(r.id),at:num(r.at)}));
 }
 async function usageCostSample(since,thresholds){
  const over=thresholds.map(()=> 'COALESCE(SUM(prompt_tokens+completion_tokens>?),0)').join(',');
  const [p,o]=await Promise.all([
   execute('SELECT purpose,COUNT(*) AS calls,COALESCE(SUM(images>0),0) AS imageCalls,COALESCE(SUM(images),0) AS images FROM yike_ai_usage WHERE at>=? AND ok=1 GROUP BY purpose',[since]),
   thresholds.length?execute('SELECT '+over+' FROM yike_ai_usage WHERE at>=? AND ok=1',[...thresholds,since]):Promise.resolve([{}])]);
  const row=o[0]||{};
  return {byPurpose:p.map(r=>({purpose:r.purpose,calls:num(r.calls),imageCalls:num(r.imageCalls),images:num(r.images)})),over:Object.values(row).map(num)};
 }
 return {kind:'mysql',ready,record,usedTokens,usageByUserDay,usageBreakdown,quotaFor,listQuotas,setQuota,audit,listAudit,usageCostSample,
  ...mysqlBilling(pool,execute),close:()=>pool.end()};
}

// ---- 算力计费（MySQL）。写操作都在事务里先 SELECT … FOR UPDATE 锁住团队行，再调 billing-core 的纯函数，最后同事务写回。
// 同一团队的扣费、充值、结算因此串行，余额不会被并发扣成负数；表上另有 CHECK 约束兜底。
const PLAN_COLS='id,name,description,price_cents,price_text,cycle,monthly_points,max_shops,max_devices,max_seats,max_products,max_detail_pages,features,services,trial_days,listed,sort,created_at,updated_at';
const ADDON_COLS='id,kind,name,price_cents,unit,quantity,validity_days,listed,sort,created_at,updated_at';
const TEAM_COLS='id,name,plan_id,status,cycle,anchor_at,period_start,period_end,expires_at,monthly_balance,addon_balance,period_used,extra_seats,extra_shops,custom_points,custom_seats,custom_shops,custom_devices,custom_products,custom_detail_pages,note,created_at,updated_at';
const TEAM_MUTABLE=['name','plan_id','status','cycle','anchor_at','period_start','period_end','expires_at','monthly_balance','addon_balance','period_used','extra_seats','extra_shops','custom_points','custom_seats','custom_shops','custom_devices','custom_products','custom_detail_pages','note','updated_at'];
const DEVICE_COLS='id,team_id,device_key,name,user_id,first_at,last_seen_at';
const SHOP_COLS='id,team_id,shop_key,platform,name,bound_by,bound_at';
const LOT_COLS='id,team_id,points,remaining,expires_at,created_at,ref';
const LEDGER_COLS='id,team_id,user_id,at,type,delta,balance_after,bucket,ref,note,operator_id,order_no';
const n0=v=>Number(v)||0,nn=v=>v==null?null:Number(v);
const list=v=>v?String(v).split(',').filter(Boolean):[];
const planRow=r=>({id:r.id,name:r.name,description:r.description??null,price_cents:nn(r.price_cents),price_text:r.price_text??null,cycle:r.cycle==='year'?'year':'month',monthly_points:nn(r.monthly_points),
 max_shops:nn(r.max_shops),max_devices:nn(r.max_devices),max_seats:nn(r.max_seats),max_products:nn(r.max_products),max_detail_pages:nn(r.max_detail_pages),
 features:list(r.features),services:list(r.services),trial_days:nn(r.trial_days),listed:!!Number(r.listed),sort:n0(r.sort),
 created_at:n0(r.created_at),updated_at:n0(r.updated_at)});
const addonRow=r=>({id:r.id,kind:r.kind,name:r.name,price_cents:nn(r.price_cents),unit:r.unit??null,quantity:n0(r.quantity),validity_days:nn(r.validity_days),listed:!!Number(r.listed),sort:n0(r.sort),
 created_at:n0(r.created_at),updated_at:n0(r.updated_at)});
const teamRow=r=>({id:r.id,name:r.name,plan_id:r.plan_id,status:r.status,cycle:r.cycle,anchor_at:n0(r.anchor_at),period_start:n0(r.period_start),period_end:nn(r.period_end),expires_at:nn(r.expires_at),
 monthly_balance:n0(r.monthly_balance),addon_balance:n0(r.addon_balance),period_used:n0(r.period_used),extra_seats:n0(r.extra_seats),extra_shops:n0(r.extra_shops),
 custom_points:nn(r.custom_points),custom_seats:nn(r.custom_seats),custom_shops:nn(r.custom_shops),
 custom_devices:nn(r.custom_devices),custom_products:nn(r.custom_products),custom_detail_pages:nn(r.custom_detail_pages),note:r.note??null,created_at:n0(r.created_at),updated_at:n0(r.updated_at)});
const shopRow=r=>({id:n0(r.id),team_id:r.team_id,shop_key:r.shop_key,platform:r.platform,name:r.name??null,bound_by:r.bound_by??null,bound_at:n0(r.bound_at)});
const deviceRow=r=>({id:n0(r.id),team_id:r.team_id,device_key:r.device_key,name:r.name??null,user_id:r.user_id??null,first_at:n0(r.first_at),last_seen_at:n0(r.last_seen_at)});
const lotRow=r=>({id:n0(r.id),team_id:r.team_id,points:n0(r.points),remaining:n0(r.remaining),expires_at:nn(r.expires_at),created_at:n0(r.created_at),ref:r.ref??null});
const ledgerRow=r=>({id:n0(r.id),team_id:r.team_id,user_id:r.user_id??null,at:n0(r.at),type:r.type,delta:n0(r.delta),balance_after:n0(r.balance_after),bucket:r.bucket,
 ref:r.ref??null,note:r.note??null,operator_id:r.operator_id??null,order_no:r.order_no??null});

function mysqlBilling(pool,execute){
 const q=async(conn,sql,values=[])=>(await conn.execute({sql,timeout:3500},values))[0];
 async function tx(fn){
  const conn=await pool.getConnection();let reuse=true;
  try{
   await q(conn,'SET TRANSACTION ISOLATION LEVEL READ COMMITTED');
   await conn.beginTransaction();
   const out=await fn(conn);await conn.commit();return out;
  }catch(e){try{await conn.rollback();}catch{reuse=false;conn.destroy();}throw e;}
  finally{if(reuse)conn.release();}
 }
 const insertLedger=(conn,e)=>q(conn,'INSERT INTO yike_point_ledger(team_id,user_id,at,type,delta,balance_after,bucket,ref,note,operator_id,order_no) VALUES(?,?,?,?,?,?,?,?,?,?,?)',
  [e.team_id,e.user_id,e.at,e.type,e.delta,e.balance_after,e.bucket,e.ref,e.note,e.operator_id,e.order_no]);
 async function savePlan(p){
  const r=await execute('INSERT INTO yike_plans('+PLAN_COLS+') VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?) AS n ON DUPLICATE KEY UPDATE name=n.name,description=n.description,price_cents=n.price_cents,price_text=n.price_text,cycle=n.cycle,'+
   'monthly_points=n.monthly_points,max_shops=n.max_shops,max_devices=n.max_devices,max_seats=n.max_seats,max_products=n.max_products,max_detail_pages=n.max_detail_pages,'+
   'features=n.features,services=n.services,trial_days=n.trial_days,listed=n.listed,sort=n.sort,updated_at=n.updated_at',
   [p.id,p.name,p.description??null,p.price_cents,p.price_text??null,p.cycle==='year'?'year':'month',p.monthly_points,p.max_shops,p.max_devices??null,p.max_seats,p.max_products??null,p.max_detail_pages??null,
    (p.features||[]).join(','),(p.services||[]).join(','),p.trial_days??null,p.listed?1:0,p.sort,p.updated_at,p.updated_at]);
  return r.affectedRows===1;
 }
 async function saveAddon(a){
  const r=await execute('INSERT INTO yike_addons('+ADDON_COLS+') VALUES(?,?,?,?,?,?,?,?,?,?,?) AS n ON DUPLICATE KEY UPDATE kind=n.kind,name=n.name,price_cents=n.price_cents,unit=n.unit,quantity=n.quantity,'+
   'validity_days=n.validity_days,listed=n.listed,sort=n.sort,updated_at=n.updated_at',
   [a.id,a.kind,a.name,a.price_cents,a.unit??null,a.quantity,a.validity_days??null,a.listed?1:0,a.sort,a.updated_at,a.updated_at]);
  return r.affectedRows===1;
 }
 return {
  async listPlans(){return (await execute('SELECT '+PLAN_COLS+' FROM yike_plans ORDER BY sort,id LIMIT 200')).map(planRow);},
  async getPlan(id){const r=(await execute('SELECT '+PLAN_COLS+' FROM yike_plans WHERE id=?',[id]))[0];return r?planRow(r):null;},
  savePlan,
  async deletePlan(id){
   try{return (await execute('DELETE FROM yike_plans WHERE id=?',[id])).affectedRows?'ok':'not_found';}
   catch(e){if(e.code==='ER_ROW_IS_REFERENCED_2')return 'in_use';throw e;}
  },
  async listAddons(){return (await execute('SELECT '+ADDON_COLS+' FROM yike_addons ORDER BY sort,id LIMIT 200')).map(addonRow);},
  async getAddon(id){const r=(await execute('SELECT '+ADDON_COLS+' FROM yike_addons WHERE id=?',[id]))[0];return r?addonRow(r):null;},
  saveAddon,
  async deleteAddon(id){return (await execute('DELETE FROM yike_addons WHERE id=?',[id])).affectedRows?'ok':'not_found';},
  async getRules(){
   const r=(await execute('SELECT rules,updated_at,updated_by FROM yike_billing_rules WHERE id=1'))[0];
   if(!r)return null;let v=null;try{v=JSON.parse(r.rules);}catch{}
   return v?{...v,updated_at:n0(r.updated_at),updated_by:r.updated_by??null}:null;
  },
  async saveRules(rules,{at,by}){
   await execute('INSERT INTO yike_billing_rules(id,rules,updated_at,updated_by) VALUES(1,?,?,?) AS n ON DUPLICATE KEY UPDATE rules=n.rules,updated_at=n.updated_at,updated_by=n.updated_by',[JSON.stringify(rules),at,by]);
  },
  async listTeams(){return (await execute('SELECT '+TEAM_COLS+' FROM yike_teams ORDER BY created_at LIMIT 5000')).map(teamRow);},
  async getTeam(id){const r=(await execute('SELECT '+TEAM_COLS+' FROM yike_teams WHERE id=?',[id]))[0];return r?teamRow(r):null;},
  async createTeam(t){
   try{await execute('INSERT INTO yike_teams('+TEAM_COLS+') VALUES('+TEAM_COLS.split(',').map(()=>'?').join(',')+')',TEAM_COLS.split(',').map(k=>t[k]??(k.startsWith('custom_')||['period_end','expires_at','note'].includes(k)?null:0)));}
   catch(e){if(e.code==='ER_DUP_ENTRY')throw Error('团队已存在');throw e;}
  },
  async withTeam(id,fn){
   return tx(async conn=>{
    const r=(await q(conn,'SELECT '+TEAM_COLS+' FROM yike_teams WHERE id=? FOR UPDATE',[id]))[0];
    if(!r)return null;
    const team=teamRow(r);
    const p=(await q(conn,'SELECT '+PLAN_COLS+' FROM yike_plans WHERE id=?',[team.plan_id]))[0];
    const lots=(await q(conn,'SELECT '+LOT_COLS+' FROM yike_point_lots WHERE team_id=? AND remaining>0 FOR UPDATE',[id])).map(lotRow);
    const st={team,plan:p?planRow(p):null,lots,ledger:[],newLots:[]};
    const result=fn(st);
    st.team.updated_at=Date.now();
    await q(conn,'UPDATE yike_teams SET '+TEAM_MUTABLE.map(k=>k+'=?').join(',')+' WHERE id=?',[...TEAM_MUTABLE.map(k=>st.team[k]??null),id]);
    for(const l of st.lots)if(l.changed&&l.id!=null)await q(conn,'UPDATE yike_point_lots SET remaining=? WHERE id=?',[l.remaining,l.id]);
    for(const l of st.newLots){
     const ins=await q(conn,'INSERT INTO yike_point_lots(team_id,points,remaining,expires_at,created_at,ref) VALUES(?,?,?,?,?,?)',[id,l.points,l.remaining,l.expires_at,l.created_at,l.ref]);
     l.id=Number(ins.insertId);
    }
    for(const e of st.ledger)await insertLedger(conn,e);
    return result;
   });
  },
  async needsSettle(id,t){
   const r=(await execute('SELECT (status<>\'expired\' AND period_end IS NOT NULL AND period_end<=?) AS due,'+
    '(SELECT COUNT(*) FROM yike_point_lots l WHERE l.team_id=yike_teams.id AND l.remaining>0 AND l.expires_at<=?) AS lots FROM yike_teams WHERE id=?',[t,t,id]))[0];
   return !!r&&(n0(r.due)>0||n0(r.lots)>0);
  },
  async memberOf(userId){const r=(await execute('SELECT user_id,team_id,role,joined_at FROM yike_team_members WHERE user_id=?',[userId]))[0];return r?{user_id:r.user_id,team_id:r.team_id,role:r.role,joined_at:n0(r.joined_at)}:null;},
  async listMembers(teamId){
   const rows=teamId?await execute('SELECT user_id,team_id,role,joined_at FROM yike_team_members WHERE team_id=? LIMIT 5000',[teamId]):await execute('SELECT user_id,team_id,role,joined_at FROM yike_team_members LIMIT 20000');
   return rows.map(r=>({user_id:r.user_id,team_id:r.team_id,role:r.role,joined_at:n0(r.joined_at)}));
  },
  async setMember(userId,teamId,role,at){
   return tx(async conn=>{
    const cur=(await q(conn,'SELECT team_id,role,joined_at FROM yike_team_members WHERE user_id=? FOR UPDATE',[userId]))[0];
    await q(conn,'INSERT INTO yike_team_members(user_id,team_id,role,joined_at) VALUES(?,?,?,?) AS n ON DUPLICATE KEY UPDATE joined_at=IF(yike_team_members.team_id=n.team_id,yike_team_members.joined_at,n.joined_at),team_id=n.team_id,role=n.role',[userId,teamId,role,at]);
    return cur?{team_id:cur.team_id,role:cur.role,joined_at:n0(cur.joined_at)}:null;
   });
  },
  async removeMember(userId){
   return tx(async conn=>{
    const cur=(await q(conn,'SELECT team_id,role,joined_at FROM yike_team_members WHERE user_id=? FOR UPDATE',[userId]))[0];
    if(cur)await q(conn,'DELETE FROM yike_team_members WHERE user_id=?',[userId]);
    return cur?{team_id:cur.team_id,role:cur.role,joined_at:n0(cur.joined_at)}:null;
   });
  },
  async listShops(teamId){
   const rows=teamId?await execute('SELECT '+SHOP_COLS+' FROM yike_team_shops WHERE team_id=? ORDER BY bound_at LIMIT 1000',[teamId]):await execute('SELECT '+SHOP_COLS+' FROM yike_team_shops ORDER BY bound_at LIMIT 20000');
   return rows.map(shopRow);
  },
  // 锁团队行后再数已登记店铺，避免并发登记突破上限
  async bindShop(teamId,s){
   return tx(async conn=>{
    const r=(await q(conn,'SELECT '+TEAM_COLS+' FROM yike_teams WHERE id=? FOR UPDATE',[teamId]))[0];
    if(!r)return {error:'no_team'};
    const team=teamRow(r);
    const hit=(await q(conn,'SELECT '+SHOP_COLS+' FROM yike_team_shops WHERE team_id=? AND shop_key=?',[teamId,s.shop_key]))[0];
    if(hit){
     if(s.name&&hit.name!==s.name)await q(conn,'UPDATE yike_team_shops SET name=? WHERE id=?',[s.name,hit.id]);
     return {shop:{...shopRow(hit),name:s.name||hit.name||null},created:false};
    }
    const p=(await q(conn,'SELECT '+PLAN_COLS+' FROM yike_plans WHERE id=?',[team.plan_id]))[0];
    const limit=core.effective(team,p?planRow(p):null).shops;
    const used=n0((await q(conn,'SELECT COUNT(*) AS n FROM yike_team_shops WHERE team_id=?',[teamId]))[0]?.n);
    if(limit!=null&&used>=limit)return {error:'shop_limit',limit,used};
    const ins=await q(conn,'INSERT INTO yike_team_shops(team_id,shop_key,platform,name,bound_by,bound_at) VALUES(?,?,?,?,?,?)',[teamId,s.shop_key,s.platform,s.name??null,s.bound_by??null,s.bound_at]);
    return {shop:{id:Number(ins.insertId),team_id:teamId,...s},created:true};
   });
  },
  async unbindShop(teamId,shopId){
   return tx(async conn=>{
    const r=(await q(conn,'SELECT '+SHOP_COLS+' FROM yike_team_shops WHERE id=? AND team_id=? FOR UPDATE',[shopId,teamId]))[0];
    if(!r)return null;
    await q(conn,'DELETE FROM yike_team_shops WHERE id=?',[shopId]);
    return shopRow(r);
   });
  },
  async listDevices(teamId){
   const rows=teamId?await execute('SELECT '+DEVICE_COLS+' FROM yike_team_devices WHERE team_id=? ORDER BY first_at LIMIT 2000',[teamId]):await execute('SELECT '+DEVICE_COLS+' FROM yike_team_devices ORDER BY first_at LIMIT 20000');
   return rows.map(deviceRow);
  },
  // 锁团队行后：清掉超过 30 天没心跳的设备，再判断是否已登记 / 是否超上限，避免并发登记突破电脑数
  async registerDevice(teamId,d,{staleBefore}){
   return tx(async conn=>{
    const r=(await q(conn,'SELECT '+TEAM_COLS+' FROM yike_teams WHERE id=? FOR UPDATE',[teamId]))[0];
    if(!r)return {error:'no_team'};
    const team=teamRow(r);
    await q(conn,'DELETE FROM yike_team_devices WHERE team_id=? AND last_seen_at<?',[teamId,staleBefore]);
    const used=n0((await q(conn,'SELECT COUNT(*) AS n FROM yike_team_devices WHERE team_id=?',[teamId]))[0]?.n);
    const hit=(await q(conn,'SELECT '+DEVICE_COLS+' FROM yike_team_devices WHERE team_id=? AND device_key=?',[teamId,d.device_key]))[0];
    if(hit){
     await q(conn,'UPDATE yike_team_devices SET name=COALESCE(?,name),user_id=?,last_seen_at=? WHERE id=?',[d.name??null,d.user_id,d.at,hit.id]);
     return {device:{...deviceRow(hit),name:d.name??hit.name??null,user_id:d.user_id,last_seen_at:d.at},created:false,used};
    }
    const p=(await q(conn,'SELECT '+PLAN_COLS+' FROM yike_plans WHERE id=?',[team.plan_id]))[0];
    const limit=core.effective(team,p?planRow(p):null).devices;
    if(limit!=null&&used>=limit)return {error:'device_limit',limit,used};
    const ins=await q(conn,'INSERT INTO yike_team_devices(team_id,device_key,name,user_id,first_at,last_seen_at) VALUES(?,?,?,?,?,?)',[teamId,d.device_key,d.name??null,d.user_id,d.at,d.at]);
    return {device:{id:Number(ins.insertId),team_id:teamId,device_key:d.device_key,name:d.name??null,user_id:d.user_id,first_at:d.at,last_seen_at:d.at},created:true,used:used+1};
   });
  },
  async touchDevice(teamId,key,at,{staleBefore,minGap=0}){
   const r=(await execute('SELECT '+DEVICE_COLS+' FROM yike_team_devices WHERE team_id=? AND device_key=?',[teamId,key]))[0];
   if(!r||n0(r.last_seen_at)<staleBefore)return null;
   const due=at-n0(r.last_seen_at)>=minGap;
   if(due)await execute('UPDATE yike_team_devices SET last_seen_at=GREATEST(last_seen_at,?) WHERE id=?',[at,r.id]);
   return {...deviceRow(r),last_seen_at:due?at:n0(r.last_seen_at)};
  },
  async removeDevice(teamId,id){
   return tx(async conn=>{
    const r=(await q(conn,'SELECT '+DEVICE_COLS+' FROM yike_team_devices WHERE id=? AND team_id=? FOR UPDATE',[id,teamId]))[0];
    if(!r)return null;
    await q(conn,'DELETE FROM yike_team_devices WHERE id=?',[id]);
    return deviceRow(r);
   });
  },
  // 商品 / 详情页学习：锁团队行后去重计数，超上限整批拒绝
  async learnItems(teamId,kind,keys,at){
   return tx(async conn=>{
    const r=(await q(conn,'SELECT '+TEAM_COLS+' FROM yike_teams WHERE id=? FOR UPDATE',[teamId]))[0];
    if(!r)return {error:'no_team'};
    const team=teamRow(r),uniq=[...new Set(keys)];
    const used=n0((await q(conn,'SELECT COUNT(*) AS n FROM yike_team_learned WHERE team_id=? AND kind=?',[teamId,kind]))[0]?.n);
    const have=uniq.length?new Set((await q(conn,'SELECT item_key FROM yike_team_learned WHERE team_id=? AND kind=? AND item_key IN ('+uniq.map(()=>'?').join(',')+')',[teamId,kind,...uniq])).map(x=>x.item_key)):new Set();
    const fresh=uniq.filter(k=>!have.has(k));
    const p=(await q(conn,'SELECT '+PLAN_COLS+' FROM yike_plans WHERE id=?',[team.plan_id]))[0];
    const e=core.effective(team,p?planRow(p):null),limit=kind==='detail'?e.detailPages:e.products;
    if(limit!=null&&used+fresh.length>limit)return {error:'learning_limit',limit,used};
    for(const k of fresh)await q(conn,'INSERT INTO yike_team_learned(team_id,kind,item_key,learned_at) VALUES(?,?,?,?)',[teamId,kind,k,at]);
    return {added:fresh.length,used:used+fresh.length,limit};
   });
  },
  async forgetItems(teamId,kind,keys){
   const uniq=[...new Set(keys)];if(!uniq.length)return 0;
   return n0((await execute('DELETE FROM yike_team_learned WHERE team_id=? AND kind=? AND item_key IN ('+uniq.map(()=>'?').join(',')+')',[teamId,kind,...uniq])).affectedRows);
  },
  async learnedCounts(teamId){
   const rows=await execute('SELECT kind,COUNT(*) AS n FROM yike_team_learned WHERE team_id=? GROUP BY kind',[teamId]);
   const out={product:0,detail:0};for(const x of rows)out[x.kind]=n0(x.n);return out;
  },
  async listLots(teamId){return (await execute('SELECT '+LOT_COLS+' FROM yike_point_lots WHERE team_id=? ORDER BY ISNULL(expires_at),expires_at,created_at LIMIT 500',[teamId])).map(lotRow);},
  async listLedger({teamId,type,from,to,limit=50,offset=0}={}){
   const where=[],args=[];
   if(teamId){where.push('team_id=?');args.push(teamId);}
   if(type){where.push('type=?');args.push(type);}
   if(from!=null){where.push('at>=?');args.push(from);}
   if(to!=null){where.push('at<?');args.push(to);}
   const w=where.length?' WHERE '+where.join(' AND '):'';
   const lim=Math.max(1,Math.min(10000,Math.floor(limit)||50)),off=Math.max(0,Math.floor(offset)||0);
   const [rows,cnt]=await Promise.all([execute('SELECT '+LEDGER_COLS+' FROM yike_point_ledger'+w+' ORDER BY at DESC,id DESC LIMIT '+lim+' OFFSET '+off,args),
    execute('SELECT COUNT(*) AS n FROM yike_point_ledger'+w,args)]);
   return {total:n0(cnt[0]?.n),rows:rows.map(ledgerRow)};
  },
  async ledgerAgg(since,teamId){
   const rows=await execute('SELECT FLOOR((at+28800000)/86400000) AS d,team_id,type,COALESCE(SUM(ABS(delta)),0) AS points,COUNT(*) AS cnt,'+
    'COALESCE(SUM(GREATEST(delta,0)),0) AS inflow,COALESCE(SUM(GREATEST(-delta,0)),0) AS outflow FROM yike_point_ledger WHERE at>=?'+(teamId?' AND team_id=?':'')+' GROUP BY d,team_id,type',teamId?[since,teamId]:[since]);
   return rows.map(r=>({day:n0(r.d),team_id:r.team_id,type:r.type,points:n0(r.points),count:n0(r.cnt),inflow:n0(r.inflow),outflow:n0(r.outflow)}));
  },
 };
}
module.exports={connectionConfig,openMySQLStore};

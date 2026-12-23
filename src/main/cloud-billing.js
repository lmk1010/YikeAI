'use strict';
// 易客云计费 · 客户端侧（AI 算力 / 电脑登录 / 店铺登记）。客户端零扣费：扣次、余额、上限全部在服务端（apps/brain）判定，
// 这里只做三件事：本机电脑 ID 与登记、店铺登记、把服务端的余额与错误转成给客服看的中文与「去充值」。
// 纯 Node 模块（不依赖 Electron），便于单测；workbench-main.js 负责接线。
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),{createHash,randomBytes}=require('node:crypto'),{EventEmitter}=require('node:events');

const RECHARGE_URL='https://203.0.113.10/pricing/?from=client';
const DEVICE_FILE='yike-device-id';
const sha256=v=>createHash('sha256').update(String(v)).digest('hex');
const CONTROL=/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g;

// 本机随机 ID：首次生成 32 字节随机数，存 userData/yike-device-id（0600，非敏感）；上报的是它的 SHA-256 摘要，不含任何硬件信息。
function loadDeviceKey(dir){
 const file=path.join(dir,DEVICE_FILE);
 let raw='';try{raw=fs.readFileSync(file,'utf8').trim();}catch{}
 if(!/^[0-9a-f]{64}$/.test(raw)){
  raw=randomBytes(32).toString('hex');
  fs.mkdirSync(dir,{recursive:true,mode:0o700});
  const tmp=file+'.'+process.pid;fs.writeFileSync(tmp,raw+'\n',{mode:0o600});fs.renameSync(tmp,file);
 }
 return sha256('yike-device:'+raw);
}
// 给后台看的电脑名称：主机名（去控制符，≤64 字），取不到时按系统给一个通用名
function deviceName(host=os.hostname(),platform=process.platform){
 const n=String(host||'').replace(CONTROL,'').replace(/\.local$/i,'').trim().slice(0,64);
 return n||({darwin:'Mac 电脑',win32:'Windows 电脑'}[platform]||'电脑');
}
const shopKey=id=>sha256(String(id)); // 店铺 id 的 SHA-256
// 本机开发 / 本机 SQLite 账号服务（回环地址）不调计费接口
function isLocalOrigin(origin){
 try{const h=new URL(String(origin)).hostname;return h==='127.0.0.1'||h==='localhost'||h==='[::1]'||h==='::1';}catch{return true;}
}

// 服务端错误码 → 客户端提示。lock = 需要锁定工作台（电脑数超限 / 本机被下线）；recharge = 显示「去充值 / 去升级」按钮。
const INSUFFICIENT='余额不足,请及时充值,以免影响您正常使用';
function alertFor(code,message,rechargeUrl){
 const url=typeof rechargeUrl==='string'&&/^https:\/\//.test(rechargeUrl)?rechargeUrl:RECHARGE_URL;
 const msg=typeof message==='string'&&message?message.slice(0,200):'';
 switch(code){
  case 'points_insufficient':return {code,kind:'recharge',title:'AI 算力余额不足',message:INSUFFICIENT,action:'去充值',url};
  case 'subscription_expired':return {code,kind:'recharge',title:'套餐已到期',message:msg||'套餐已到期，请及时续费，以免影响您正常使用',action:'去续费',url};
  case 'device_limit':return {code,kind:'device',title:'电脑登录数已满',message:msg||'当前版本电脑登录数已满，请升级',action:'去升级',url,lock:true};
  case 'device_not_registered':return {code,kind:'device',title:'本机已下线',message:msg||'本机登录已失效或已被管理员下线，请重新登录易客账号',action:null,url,lock:true};
  case 'device_required':return {code,kind:'device',title:'请重新登录',message:msg||'请重新登录易客账号',action:null,url,lock:true};
  case 'feature_disabled':return {code,kind:'feature',title:'功能未开通',message:msg||'当前版本未开通此功能，请升级',action:'去升级',url};
  case 'shop_limit':return {code,kind:'shop',title:'店铺数已满',message:msg||'当前版本店铺数已满，请升级或加购店铺',action:'去升级',url};
  case 'learning_limit':return {code,kind:'learning',title:'学习数已满',message:msg||'当前版本学习数已满，请升级',action:'去升级',url};
  case 'team_paused':return {code,kind:'info',title:'团队已暂停',message:msg||'团队已暂停使用，请联系管理员',action:null,url};
  case 'no_team':return {code,kind:'info',title:'账号未开通',message:msg||'账号未加入任何团队，请联系管理员',action:null,url};
  default:return null;
 }
}
const ALERT_CODES=new Set(['points_insufficient','subscription_expired','device_limit','device_not_registered','device_required','feature_disabled','shop_limit','learning_limit','team_paused','no_team']);

// AI 调用（ai.js createCloudClient）与本模块共享：当前设备头、计费类错误事件
const events=new EventEmitter();
let currentDevice='';
function setDevice(key){currentDevice=typeof key==='string'&&/^[A-Za-z0-9_-]{16,64}$/.test(key)?key:'';}
const getDevice=()=>currentDevice;
function reportError(err){
 const a=alertFor(err?.code,err?.serverMessage||err?.message,err?.rechargeUrl);
 if(a)events.emit('alert',a);
 return a;
}

class BillingError extends Error{constructor(message,{code,status=0,rechargeUrl=null,limit=null}={}){super(message);Object.assign(this,{code,status,rechargeUrl,limit,billing:true});}}

function createBillingClient({origin,getToken,deviceKey,deviceName:name='',fetch:doFetch=globalThis.fetch,timeoutMs=10000}={}){
 const url=new URL(String(origin||''));
 if(url.username||url.password||!(url.protocol==='https:'||(isLocalOrigin(url.href)&&url.protocol==='http:')))throw new Error('易客云端地址需为 HTTPS');
 if(typeof getToken!=='function')throw new Error('缺少易客登录令牌来源');
 if(typeof deviceKey!=='string'||!/^[A-Za-z0-9_-]{16,64}$/.test(deviceKey))throw new Error('本机电脑 ID 无效');
 const base=url.origin;
 async function request(method,p,body){
  const token=await getToken();
  if(typeof token!=='string'||!token)throw new BillingError('请先登录易客账号',{code:'not_signed_in',status:401});
  let res;
  try{
   res=await doFetch(base+p,{method,redirect:'error',signal:AbortSignal.timeout(timeoutMs),
    headers:{accept:'application/json',authorization:'Bearer '+token,'x-yike-device':deviceKey,...(body?{'content-type':'application/json'}:{})},body:body?JSON.stringify(body):undefined});
  }catch(e){throw new BillingError(e?.name==='TimeoutError'?'易客云端响应超时':'无法连接易客云端，请检查网络',{code:'network'});}
  let data=null;try{data=await res.json();}catch{}
  if(!res.ok){
   const e=data?.error||{};
   throw new BillingError(typeof e.message==='string'&&e.message?e.message.slice(0,200):'易客云端暂时不可用',{code:typeof e.code==='string'?e.code:'http_'+res.status,status:res.status,rechargeUrl:e.rechargeUrl??null,limit:e.limit??null});
  }
  return data;
 }
 const cleanName=v=>String(v||'').replace(CONTROL,'').trim().slice(0,64)||null;
 return {
  deviceKey,
  me:()=>request('GET','/v1/billing/me'),
  registerDevice:()=>request('POST','/v1/billing/devices',{deviceKey,name:cleanName(name)}),
  releaseDevice:()=>request('DELETE','/v1/billing/devices/'+encodeURIComponent(deviceKey)),
  shops:()=>request('GET','/v1/billing/shops'),
  // 登记店铺：shopKey = 本机店铺 id 的 SHA-256（不上报平台账号或 Cookie）
  bindShop:shop=>request('POST','/v1/billing/shops',{shopKey:shopKey(shop.id),platform:String(shop.platform),name:cleanName(shop.name)}),
  unbindShop:id=>request('DELETE','/v1/billing/shops/'+shopKey(id)),
  learn:(kind,ids)=>request('POST','/v1/billing/learning',{kind,keys:[...new Set(ids)].map(x=>sha256('yike-learn:'+x))}),
 };
}

// /v1/billing/me → 渲染端只需要的字段（白名单，数值与时间做类型校验）
function summarize(me){
 const num=v=>Number.isFinite(v)?v:null,str=(v,n=64)=>typeof v==='string'?v.slice(0,n):null;
 const use=u=>u&&typeof u==='object'?{used:num(u.used),limit:num(u.limit)}:{used:null,limit:null};
 const q=me?.quota||{};
 return {
  plan:str(me?.plan?.name)||'未开通',cycle:me?.plan?.cycle==='year'?'year':'month',status:str(me?.subscription?.status,16),
  team:str(me?.team?.name),role:str(me?.team?.role,16),
  unlimited:q.unlimited===true,percent:q.unlimited===true?100:Math.max(0,Math.min(100,num(q.percent)??0)),remaining:num(q.remaining),total:num(q.total),low:q.low===true,
  periodEnd:num(me?.subscription?.periodEnd),expiresAt:num(me?.subscription?.expiresAt),
  shops:use(me?.shops),devices:use(me?.devices),subAccounts:use(me?.subAccounts),products:use(me?.products),detailPages:use(me?.detailPages),
  features:Object.entries(me?.features||{}).filter(([,v])=>v===true).map(([k])=>str(k,32)),
  services:Array.isArray(me?.services)?me.services.slice(0,12).map(s=>({name:str(s?.name,32),kind:s?.kind==='soon'?'soon':'service'})):[],
  welcomeBilling:me?.pricing?.welcomeBilling!==false,
  at:Date.now(),
 };
}

module.exports={RECHARGE_URL,INSUFFICIENT,loadDeviceKey,deviceName,shopKey,isLocalOrigin,alertFor,ALERT_CODES,events,setDevice,getDevice,reportError,createBillingClient,summarize,BillingError};

'use strict';
// 抖店售后监控（只读，对标智客「抖店_全量售后 / 售后自动化」）。
// 每家在线抖店定时拉「待商家处理」售后单 → 按售后单号去重 → 写入本地工单 → 平台状态变化时同步工单 →
// 临近截止系统通知 + 工作台提醒卡片。只调查询接口：不同意、不拒绝、不备注、不发消息；资金动作一律由人在抖店后台完成。
// 售后接口只在 fxg 同源可用（不对飞鸽开放 CORS），由飞鸽页内隐藏的 fxg 框架执行，见 src/injected/douyin.js fxgMode。
const fs=require('node:fs'),path=require('node:path'),{randomUUID}=require('node:crypto');
const DEFAULT_MS=180000,SOON_MS=2*3600e3,PAGE_SIZE=20,MAX_PAGES=5,LOGI_MS=30*60e3,LOGI_PER_CYCLE=5,DETAIL_MS=30*60e3,DETAIL_PER_CYCLE=10,TRACK_MS=15*864e5,KEEP_MS=30*864e5;
const ID=/^\d{6,30}$/,ORDER_ID=/^[A-Za-z0-9-]{6,40}$/,SEC=/^[A-Za-z0-9_\-]{20,200}$/,SHOP=/^[a-zA-Z0-9-]{1,80}$/,CID=/^[^\s]{1,150}$/;
function formatPddOrderSn(raw){
 const s=String(raw||'').trim();
 if(/^\d{21}$/.test(s))return s.slice(0,6)+'-'+s.slice(6);
 return ORDER_ID.test(s)?s:'';
}
// after_sale_status：6 待商家处理（标定）；12 退款成功（标定）；其余按开放平台枚举，并以平台文案兜底。
const TERMINAL=new Set([12,14,27,28,29,51,53]),TERMINAL_TEXT=/成功|关闭|取消|撤销|拒绝|完成|已退款/;
const DETAIL_URL='https://fxg.jinritemai.com/ffa/maftersale/aftersale/detail-v3?aftersale_id=';
const JD_DETAIL_URL='https://shop.jd.com/jdm/trade/after-sale/independent-after-sale/list?tabCode=waitAudit&afsServiceId=';
const PDD_DETAIL_URL='https://mms.pinduoduo.com/aftersales-ssr/detail?id=';
const yuan=f=>{const n=Math.round(Number(f)||0)/100;return Number.isInteger(n)?String(n):n.toFixed(2);};
const clip=(v,n)=>typeof v==='string'?v.slice(0,n):'';
const num=v=>Number.isFinite(Number(v))?Number(v):0;
function when(ms){if(!ms)return '未知';const d=new Date(ms),p=x=>String(x).padStart(2,'0');return d.getFullYear()+'-'+p(d.getMonth()+1)+'-'+p(d.getDate())+' '+p(d.getHours())+':'+p(d.getMinutes());}
function left(ms){if(ms<=0)return '已超时';const h=Math.floor(ms/3600e3),m=Math.floor(ms%3600e3/60e3);return h?h+' 小时 '+m+' 分':m+' 分钟';}

// 主进程再做一次白名单（纵深防御）：适配器即使多返回了收件人/电话/地址，也不会落盘或进界面。
function cleanItem(x){
 if(!x||typeof x!=='object'||!ID.test(String(x.id||'')))return null;
 const oid=String(x.orderId||'').trim();
 return {id:String(x.id),orderId:ORDER_ID.test(oid)?oid:'',type:num(x.type),typeText:clip(x.typeText,30)||'售后',refundOnly:x.refundOnly===true,
  status:num(x.status),statusText:clip(x.statusText,40),reason:clip(x.reason,80),amount:Math.max(0,num(x.amount)),payAmount:Math.max(0,num(x.payAmount)),quantity:Math.max(0,num(x.quantity)),
  applyAt:Math.max(0,num(x.applyAt)),deadline:Math.max(0,num(x.deadline)),deadlineAction:clip(x.deadlineAction,30),product:clip(x.product,100),
  logisticsText:clip(x.logisticsText,40),returnLogisticsText:clip(x.returnLogisticsText,40),interceptTip:clip(x.interceptTip,60),arbitrate:clip(x.arbitrate,30),
  buyerId:SEC.test(String(x.buyerId||''))?String(x.buyerId):''};
}
function cleanLogistics(list){
 return (Array.isArray(list)?list:[]).slice(0,3).filter(l=>l&&typeof l==='object').map(l=>({company:clip(l.company,30),state:clip(l.state,20),latest:clip(l.latest,60),latestAt:Math.max(0,num(l.latestAt)),trackingTail:/^[A-Za-z0-9]{0,4}$/.test(String(l.trackingTail||''))?String(l.trackingTail||''):''}));
}
function category(type){return [0,1,2,6].includes(type)?'refund':type===7?'shipping':'other';}
function ticketText(m,platform='douyin'){
 const action=m.deadlineAction?'（到期'+m.deadlineAction+'）':'';
 const isJd=platform==='jd',isPdd=platform==='pdd';
 const srcLabel=isJd?'京东／京麦平台售后（易客自动同步，只读）':isPdd?'拼多多平台售后（易客自动同步，只读）':'抖店平台售后（易客自动同步，只读）';
 const adminLabel=isJd?'京麦后台':isPdd?'拼多多后台':'抖店后台';
 const title=((m.refundOnly?'【仅退款】':'')+m.typeText+' · ¥'+yuan(m.amount)+(m.product?' · '+m.product:'')).slice(0,100);
 const body=['来源：'+srcLabel,'售后单号：'+m.id,'订单号：'+(m.orderId||'未知'),'类型：'+m.typeText+(m.refundOnly?'（仅退款）':''),'原因：'+(m.reason||'未填写'),
  '申请金额：¥'+yuan(m.amount)+(m.payAmount?'（实付 ¥'+yuan(m.payAmount)+'）':''),'处理截止：'+when(m.deadline)+action,...(m.product?['商品：'+m.product]:[]),...(m.logisticsText?['发货物流：'+m.logisticsText]:[]),
  m.refundOnly?'提示：仅退款单，请先核实物流（是否已发货、签收、能否拦截），再到'+adminLabel+'人工处理。易客不会同意或拒绝退款。':'提示：请到'+adminLabel+'人工处理。易客不会同意或拒绝退款。'].join('\n').slice(0,3000);
 return {title,body};
}
// 渲染端可见字段：不含买家 ID。
function publicMeta(m,shopId,platform='douyin'){
 const orderId=platform==='pdd'?(formatPddOrderSn(m.orderId)||m.orderId):m.orderId;
 return {source:'platform',...(platform!=='douyin'?{platform}:{}),id:m.id,orderId,typeText:m.typeText,refundOnly:m.refundOnly,status:m.status,statusText:m.statusText,state:m.state,reason:m.reason,amount:m.amount,payAmount:m.payAmount,
  deadline:m.deadline,deadlineAction:m.deadlineAction,overdue:!!m.overdue,product:m.product,logisticsText:m.logisticsText,interceptTip:m.interceptTip,logistics:m.logistics||null,
  chatId:m.chatId||null,lastSeen:m.lastSeen||0,openUrl:officialUrl(shopId,m.id,platform,orderId)};
}
function officialUrl(shopId,id,platform='douyin',orderId=''){
 if(platform==='pdd'){
  const oid=formatPddOrderSn(orderId);
  return PDD_DETAIL_URL+id+(oid?'&orderSn='+encodeURIComponent(oid):'')+'#yike-shop='+encodeURIComponent(shopId);
 }
 return (platform==='jd'?JD_DETAIL_URL:DETAIL_URL)+id+'#yike-shop='+encodeURIComponent(shopId);
}
// 只接受本模块生成的「去官方后台处理」链接（抖店、京麦或拼多多）。
function parseOfficialLink(raw){
 try{const u=new URL(String(raw));if(u.username||u.password)return null;
  const m=/^#yike-shop=([a-zA-Z0-9-]{1,80})$/.exec(u.hash);if(!m)return null;
  if(u.origin==='https://fxg.jinritemai.com'&&u.pathname==='/ffa/maftersale/aftersale/detail-v3'){
   const id=u.searchParams.get('aftersale_id')||'';if(!ID.test(id)||[...u.searchParams.keys()].length!==1)return null;
   return {shopId:m[1],id,platform:'douyin',url:DETAIL_URL+id};
  }
  if(u.origin==='https://shop.jd.com'&&u.pathname==='/jdm/trade/after-sale/independent-after-sale/list'){
   const id=u.searchParams.get('afsServiceId')||'';if(!ID.test(id)||u.searchParams.get('tabCode')!=='waitAudit'||[...u.searchParams.keys()].length!==2)return null;
   return {shopId:m[1],id,platform:'jd',url:JD_DETAIL_URL+id};
  }
  if(u.origin==='https://mms.pinduoduo.com'&&u.pathname==='/aftersales-ssr/detail'){
   const id=u.searchParams.get('id')||'';if(!ID.test(id))return null;
   const orderSn=u.searchParams.get('orderSn');if(orderSn!==null&&!ORDER_ID.test(orderSn))return null;
   if([...u.searchParams.keys()].some(k=>k!=='id'&&k!=='orderSn'))return null;
   const fixedSn=orderSn?formatPddOrderSn(orderSn):'';
   return {shopId:m[1],id,platform:'pdd',url:PDD_DETAIL_URL+id+(fixedSn?'&orderSn='+encodeURIComponent(fixedSn):'')};
  }
  return null;}catch{return null}
}

function createStore(dir){
 const file=path.join(dir,'aftersale.json');
 function read(){
  try{const o=JSON.parse(fs.readFileSync(file,'utf8'));if(o&&typeof o.shops==='object'&&o.shops)return o;throw Error('bad');}
  catch(e){if(e.code==='ENOENT')return {shops:{}};try{fs.renameSync(file,file+'.bad-'+Date.now())}catch{}return {shops:{}};}
 }
 function write(db){fs.mkdirSync(dir,{recursive:true,mode:0o700});const temp=file+'.'+randomUUID();try{fs.writeFileSync(temp,JSON.stringify(db),{mode:0o600});fs.renameSync(temp,file)}finally{fs.rmSync(temp,{force:true})}}
 return {read,write};
}
function shopState(db,id){
 if(!SHOP.test(id)||['constructor','prototype','__proto__'].includes(id))throw Error('无效店铺');
 const s=Object.hasOwn(db.shops,id)?db.shops[id]:(db.shops[id]={items:{},sync:{}});s.items??={};s.sync??={};return s;
}

/**
 * @param {object} o
 * @param {string} o.dir 账号数据目录（aftersale.json）
 * @param {object} o.workspace createWorkspace() 实例（add/ticket/view）
 * @param {() => Array<{id,name,platform}>} o.shops 当前在线的店铺
 * @param {(shopId:string, expr:string) => Promise<any>} o.feige 在飞鸽页执行
 * @param {(shopId:string, expr:string) => Promise<any>} o.fxg 在飞鸽页内的抖店后台框架执行
 */
function createAftersaleMonitor({dir,workspace,shops,feige,fxg,jdApi=null,notifyUi=()=>{},systemNotify=()=>{},openWindow=null,now=()=>Date.now(),intervalMs=DEFAULT_MS,log=()=>{}}){
 const store=createStore(dir),next=new Map(),reloadFrame=new Set(),dropped=new Set();let busy=false;
 const every=Math.max(60000,Math.min(3600e3,Number(intervalMs)||DEFAULT_MS));
 function setSync(shopId,patch){const db=store.read(),s=shopState(db,shopId);s.sync={...s.sync,...patch};store.write(db);}
 class Stop extends Error{constructor(r){super(r?.error||'官方后台读取失败');this.code=r?.code||'';}}
 async function call(shopId,expr){const r=await fxg(shopId,expr);if(!r||r.ok!==true)throw new Stop(r);return r.data;}
 function fail(shop,err){
  const t=now(),code=err?.code||'';
  const admin=shop?.platform==='jd'?'京麦后台':shop?.platform==='pdd'?'拼多多后台':'抖店后台';
  if(code==='login'){reloadFrame.add(shop.id);setSync(shop.id,{ok:false,at:t,code:'login',error:'售后监控掉线：'+admin+'登录已失效，请在渠道页重新登录。'});
   if(!dropped.has(shop.id)){dropped.add(shop.id);systemNotify({title:'易客：售后监控掉线',body:(shop.name||admin)+' 的'+admin+'登录已失效，待审核售后暂停同步。请重新登录。'});notifyUi({type:'aftersale-drop',platform:shop?.platform||'douyin',shopId:shop.id,name:shop.name||''});}
   next.set(shop.id,t+every);return;}
  if(code==='anti_unavailable'){next.set(shop.id,t+60000);setSync(shop.id,{ok:false,at:t,code:'anti_unavailable',error:'拼多多反爬签名未就绪，将在页面活动后重试。'});return;}
  if(code==='frame'){reloadFrame.add(shop.id);next.set(shop.id,t+60000);setSync(shop.id,{ok:false,at:t,code:'frame',error:admin+'框架未就绪，稍后重试。'});return;}
  setSync(shop.id,{ok:false,at:t,code:code==='risk'?'risk':'error',error:code==='risk'?'平台风控未通过，本轮未读取，稍后再试。':'售后读取失败：'+String(err?.message||'未知错误').slice(0,120)});
  next.set(shop.id,t+every);
 }
 async function syncPddShop(shop){
  const t=now();
  let items=[],total=0,complete=true;
  try{
   for(let page=1;page<=MAX_PAGES;page++){
    const r=await feige(shop.id,'window.__sp&&window.__sp.aftersaleList?window.__sp.aftersaleList('+JSON.stringify({page,size:PAGE_SIZE})+'):null');
    if(!r||r.ok!==true)throw new Stop(r||{error:'拼多多售后接口未就绪'});
    const d=r.data||{};
    const got=(Array.isArray(d.items)?d.items:[]).map(cleanItem).filter(x=>x&&!TERMINAL_TEXT.test((x.statusText||'')+' '+(x.typeText||'')));
    items.push(...got);
    if(!d.hasMore)break;if(page===MAX_PAGES&&got.length>0)complete=false;
   }
  }catch(e){fail(shop,e);return {ok:false,error:e.message};}
  items=[...new Map(items.map(x=>[x.id,x])).values()];
  total=items.length;
  let workOrders=null;try{const wr=await feige(shop.id,'window.__sp&&window.__sp.workOrders?window.__sp.workOrders():null');if(wr?.ok&&wr.data)workOrders={pending:num(wr.data.pending),at:t};}catch{}
  const before=shopState(store.read(),shop.id),seen=new Set(items.map(x=>x.id));
  const missing=complete?Object.values(before.items).filter(m=>m.state==='audit'&&!seen.has(m.id)):[];
  const db=store.read(),s=shopState(db,shop.id),fresh=[],soon=[],overdue=[],closed=[];
  const tickets=new Map((workspace.view(shop.id).ticket||[]).map(r=>[r.id,r]));
  for(const x of items){
   let m=s.items[x.id];
   if(!m){
    const text=ticketText(x,'pdd');let row;
    try{row=workspace.add(shop.id,'ticket',{requestId:'pddas-'+x.id,title:text.title,body:text.body,category:category(x.type),...(x.buyerId?{chatId:'live:'+x.buyerId}:{})});}catch(e){log('拼多多售后工单写入失败: '+e.message);continue;}
    m=s.items[x.id]={id:x.id,ticketId:row.id,createdAt:t,alerts:{}};tickets.set(row.id,row);fresh.push(m);
   }
   const {buyerId,...pub}=x;Object.assign(m,pub,{state:'audit',lastSeen:t});
   if(buyerId&&!m.chatId)m.chatId='live:'+buyerId;
   m.alerts??={};const rest=m.deadline?m.deadline-t:Infinity;m.overdue=rest<=0;
   if(rest<=0&&!m.alerts.overdue){m.alerts.overdue=t;m.alerts.soon??=t;overdue.push(m);}
   else if(rest<=SOON_MS&&!m.alerts.soon){m.alerts.soon=t;soon.push(m);}
  }
  for(const m of missing){
   const item=s.items[m.id];if(!item)continue;
   item.state='closed';item.closedAt=t;item.statusText='平台已处理';
   const row=tickets.get(item.ticketId);
   if(row&&row.status==='pending'&&!item.autoClosed){
    try{workspace.ticket(shop.id,item.ticketId,'done',('平台状态：已处理'+(item.overdue?'（曾超过处理时限）':'')+'。易客自动同步，未在平台执行任何操作。').slice(0,300),row.version||0);item.autoClosed=t;closed.push(item);}catch(e){log('拼多多售后工单同步失败: '+e.message);}
   }
  }
  for(const [id,m] of Object.entries(s.items))if(m.state==='closed'&&t-(m.closedAt||0)>KEEP_MS)delete s.items[id];
  s.sync={ok:true,at:t,code:'',error:'',pending:total,complete,platform:'pdd',...(workOrders?{workOrders}:s.sync.workOrders?{workOrders:s.sync.workOrders}:{})};
  store.write(db);dropped.delete(shop.id);next.set(shop.id,t+every);
  const card=m=>publicMeta(m,shop.id,'pdd');
  if(fresh.length)notifyUi({type:'aftersale',platform:'pdd',kind:'new',shopId:shop.id,name:shop.name||'',total:fresh.length,items:fresh.slice(0,5).map(card)});
  for(const m of [...soon,...overdue].slice(0,5)){
   const isOver=m.overdue,body=(shop.name||'拼多多')+'：'+(m.refundOnly?'【仅退款】':'')+m.typeText+' ¥'+yuan(m.amount)+(isOver?'，已超过处理时限':'，剩余 '+left(m.deadline-t))+(m.deadlineAction?'（到期'+m.deadlineAction+'）':'')+'。请到拼多多后台人工处理。';
   systemNotify({title:isOver?'易客：售后已超时':'易客：售后即将超时',body});
   if(!fresh.includes(m))notifyUi({type:'aftersale',platform:'pdd',kind:isOver?'overdue':'soon',shopId:shop.id,name:shop.name||'',total:1,items:[card(m)]});
  }
  return {ok:true,total,fresh:fresh.length,soon:soon.length,overdue:overdue.length,closed:closed.length};
 }
 async function syncJdShop(shop){
  if(!jdApi||typeof jdApi.queryAftersale!=='function')return {ok:false};
  const t=now();
  let items=[],total=0,complete=true;
  try{
   for(let page=1;page<=MAX_PAGES;page++){
    const r=await jdApi.queryAftersale(shop.id,{page,size:PAGE_SIZE});
    if(!r||r.ok!==true)throw new Stop(r);
    const d=r.data||{};
    const got=(Array.isArray(d.items)?d.items:[]).map(cleanItem).filter(Boolean);
    items.push(...got);total=num(d.total);
    if(!d.hasMore||got.length<PAGE_SIZE)break;if(page===MAX_PAGES)complete=false;
   }
  }catch(e){fail(shop,e);return {ok:false,error:e.message};}
  items=[...new Map(items.map(x=>[x.id,x])).values()];
  const before=shopState(store.read(),shop.id),seen=new Set(items.map(x=>x.id));
  const missing=complete?Object.values(before.items).filter(m=>m.state==='audit'&&!seen.has(m.id)):[];
  const db=store.read(),s=shopState(db,shop.id),fresh=[],soon=[],overdue=[],closed=[];
  const tickets=new Map((workspace.view(shop.id).ticket||[]).map(r=>[r.id,r]));
  for(const x of items){
   let m=s.items[x.id];
   if(!m){
    const text=ticketText(x,'jd');let row;
    try{row=workspace.add(shop.id,'ticket',{requestId:'jdas-'+x.id,title:text.title,body:text.body,category:category(x.type)});}catch(e){log('京东售后工单写入失败: '+e.message);continue;}
    m=s.items[x.id]={id:x.id,ticketId:row.id,createdAt:t,alerts:{}};tickets.set(row.id,row);fresh.push(m);
   }
   const {buyerId,...pub}=x;Object.assign(m,pub,{state:'audit',lastSeen:t});
   m.alerts??={};const rest=m.deadline?m.deadline-t:Infinity;m.overdue=rest<=0;
   if(rest<=0&&!m.alerts.overdue){m.alerts.overdue=t;m.alerts.soon??=t;overdue.push(m);}
   else if(rest<=SOON_MS&&!m.alerts.soon){m.alerts.soon=t;soon.push(m);}
  }
  for(const m of missing){
   const item=s.items[m.id];if(!item)continue;
   item.state='closed';item.closedAt=t;item.statusText='平台已处理';
   const row=tickets.get(item.ticketId);
   if(row&&row.status==='pending'&&!item.autoClosed){
    try{workspace.ticket(shop.id,item.ticketId,'done',('平台状态：已处理'+(item.overdue?'（曾超过处理时限）':'')+'。易客自动同步，未在平台执行任何操作。').slice(0,300),row.version||0);item.autoClosed=t;closed.push(item);}catch(e){log('京东售后工单同步失败: '+e.message);}
   }
  }
  for(const [id,m] of Object.entries(s.items))if(m.state==='closed'&&t-(m.closedAt||0)>KEEP_MS)delete s.items[id];
  s.sync={ok:true,at:t,code:'',error:'',pending:total,complete,platform:'jd'};
  store.write(db);dropped.delete(shop.id);next.set(shop.id,t+every);
  const card=m=>publicMeta(m,shop.id,'jd');
  if(fresh.length)notifyUi({type:'aftersale',platform:'jd',kind:'new',shopId:shop.id,name:shop.name||'',total:fresh.length,items:fresh.slice(0,5).map(card)});
  for(const m of [...soon,...overdue].slice(0,5)){
   const isOver=m.overdue,body=(shop.name||'京麦')+'：'+(m.refundOnly?'【仅退款】':'')+m.typeText+' ¥'+yuan(m.amount)+(isOver?'，已超过处理时限':'，剩余 '+left(m.deadline-t))+(m.deadlineAction?'（到期'+m.deadlineAction+'）':'')+'。请到京麦后台人工处理。';
   systemNotify({title:isOver?'易客：售后已超时':'易客：售后即将超时',body});
   if(!fresh.includes(m))notifyUi({type:'aftersale',platform:'jd',kind:isOver?'overdue':'soon',shopId:shop.id,name:shop.name||'',total:1,items:[card(m)]});
  }
  return {ok:true,total,fresh:fresh.length,soon:soon.length,overdue:overdue.length,closed:closed.length};
 }
 async function syncShop(shop){
  if(shop&&shop.platform==='jd')return syncJdShop(shop);
  if(shop&&shop.platform==='pdd')return syncPddShop(shop);
  const t=now();
  const frame=await feige(shop.id,'window.__sp&&window.__sp.fxgFrame?window.__sp.fxgFrame('+(reloadFrame.has(shop.id)?'{reload:true}':'')+'):null');
  reloadFrame.delete(shop.id);
  if(!frame?.ok){next.set(shop.id,t+60000);setSync(shop.id,{ok:false,at:t,code:'feige',error:'飞鸽页面未就绪，稍后重试。'});return {ok:false};}
  if(!frame.loaded){next.set(shop.id,t+20000);setSync(shop.id,{ok:false,at:t,code:'loading',error:'正在连接抖店后台…'});return {ok:false};}
  // ---- A：只读采集（任何一步风控/掉线即整轮作废，不写入）----
  let items=[],total=0,complete=true;
  try{
   for(let page=1;page<=MAX_PAGES;page++){
    const d=await call(shop.id,'window.__sp.aftersaleList('+JSON.stringify({status:'audit',page,size:PAGE_SIZE})+')')||{};
    const got=(Array.isArray(d.items)?d.items:[]).map(cleanItem).filter(Boolean);items.push(...got);total=num(d.total);
    if(!d.hasMore||got.length<PAGE_SIZE)break;if(page===MAX_PAGES)complete=false;
   }
  }catch(e){fail(shop,e);return {ok:false,error:e.message};}
  items=[...new Map(items.map(x=>[x.id,x])).values()];
  const before=shopState(store.read(),shop.id),seen=new Set(items.map(x=>x.id));
  const tracked=Object.values(before.items);
  const missing=complete?tracked.filter(m=>m.state==='audit'&&!seen.has(m.id)):[];
  const processing=tracked.filter(m=>m.state==='processing'&&t-(m.lastDetailAt||0)>=DETAIL_MS&&t-(m.createdAt||t)<TRACK_MS);
  const details=new Map(),logi=new Map();
  try{
   for(const m of [...missing,...processing].slice(0,DETAIL_PER_CYCLE)){
    try{details.set(m.id,await call(shop.id,'window.__sp.aftersaleDetail('+JSON.stringify(m.id)+')'));}catch(e){if(e.code==='login'||e.code==='risk')throw e;}
   }
   const want=items.filter(x=>x.orderId&&(!before.items[x.id]||t-(before.items[x.id].logisticsAt||0)>=LOGI_MS)).slice(0,LOGI_PER_CYCLE);
   for(const x of want){try{logi.set(x.id,cleanLogistics(await call(shop.id,'window.__sp.logistics('+JSON.stringify(x.orderId)+')')));}catch(e){if(e.code==='login'||e.code==='risk')throw e;}}
  }catch(e){fail(shop,e);return {ok:false,error:e.message};}
  let convs={};
  const need=[...new Set(items.filter(x=>x.buyerId&&!before.items[x.id]?.chatId).map(x=>x.buyerId))];
  if(need.length){try{const r=await feige(shop.id,'window.__sp.findConversations?window.__sp.findConversations('+JSON.stringify(need)+'):null');if(r?.ok&&r.data&&typeof r.data==='object')convs=r.data;}catch{}}
    // 兜底：AQB 没有现成会话时，用订单号反查买家安全 ID 再匹配一次（智客 queryOriginUid 同款协议）。
    // 只查已有会话，不新建；每轮最多 5 单，避免对平台造成额外压力。
    const miss=items.filter(x=>x.buyerId&&x.orderId&&!before.items[x.id]?.chatId&&typeof convs[x.buyerId]!=='string').slice(0,5);
    if(miss.length){
     const pairs=[];
     for(const x of miss){try{const r=await feige(shop.id,'window.__sp.findBuyerByOrder?window.__sp.findBuyerByOrder('+JSON.stringify({aqb:x.buyerId,orderId:x.orderId})+')');if(r?.ok&&r.data?.securityUid&&SEC.test(r.data.securityUid))pairs.push([x.buyerId,r.data.securityUid]);}catch{}}
     if(pairs.length){try{const r=await feige(shop.id,'window.__sp.findConversations('+JSON.stringify([...new Set(pairs.map(p=>p[1]))])+')');if(r?.ok&&r.data&&typeof r.data==='object')for(const [bid,uid] of pairs)if(typeof r.data[uid]==='string')convs[bid]=r.data[uid];}catch{}}
    }
  let workOrders=null;try{const r=await feige(shop.id,'window.__sp.workOrders?window.__sp.workOrders():null');if(r?.ok&&r.data)workOrders={pending:num(r.data.pending),at:t};}catch{}
  // ---- B：写入（同步，单次读改写）----
  const db=store.read(),s=shopState(db,shop.id),fresh=[],soon=[],overdue=[],closed=[];
  const tickets=new Map((workspace.view(shop.id).ticket||[]).map(r=>[r.id,r]));
  for(const x of items){
   let m=s.items[x.id];
   if(!m){
    const text=ticketText(x);let row;
    try{row=workspace.add(shop.id,'ticket',{requestId:'dyas-'+x.id,title:text.title,body:text.body,category:category(x.type)});}catch(e){log('售后工单写入失败: '+e.message);continue;}
    m=s.items[x.id]={id:x.id,ticketId:row.id,createdAt:t,alerts:{}};tickets.set(row.id,row);fresh.push(m);
   }
   const {buyerId,...pub}=x;Object.assign(m,pub,{state:'audit',lastSeen:t});if(buyerId)m.buyerId=buyerId;
   if(buyerId&&typeof convs[buyerId]==='string'&&CID.test(convs[buyerId]))m.chatId='live:'+convs[buyerId];
   if(logi.has(x.id)){m.logistics=logi.get(x.id);m.logisticsAt=t;}
   m.alerts??={};const rest=m.deadline?m.deadline-t:Infinity;m.overdue=rest<=0;
   if(rest<=0&&!m.alerts.overdue){m.alerts.overdue=t;m.alerts.soon??=t;overdue.push(m);}
   else if(rest<=SOON_MS&&!m.alerts.soon){m.alerts.soon=t;soon.push(m);}
  }
  for(const [id,d] of details){
   const m=s.items[id];if(!m||!d)continue;const st=num(d.status),text=clip(d.statusText,60);m.lastDetailAt=t;
   if(st===6&&!TERMINAL_TEXT.test(text))continue; // 仍待审核（可能在第 5 页之后），下轮再看
   m.status=st;m.statusText=text||m.statusText;
   if(TERMINAL.has(st)||TERMINAL_TEXT.test(text)){
    m.state='closed';m.closedAt=t;const row=tickets.get(m.ticketId);
    if(row&&row.status==='pending'&&!m.autoClosed){
     try{workspace.ticket(shop.id,m.ticketId,'done',('平台状态：'+(text||'已结束')+(m.overdue?'（曾超过处理时限）':'')+'。易客自动同步，未在平台执行任何操作。').slice(0,300),row.version||0);m.autoClosed=t;closed.push(m);}catch(e){log('售后工单同步失败: '+e.message);}
    }
   }else m.state='processing';
  }
  for(const [id,m] of Object.entries(s.items))if(m.state==='closed'&&t-(m.closedAt||0)>KEEP_MS)delete s.items[id];
  s.sync={ok:true,at:t,code:'',error:'',pending:total,complete,...(workOrders?{workOrders}:s.sync.workOrders?{workOrders:s.sync.workOrders}:{})};
  store.write(db);dropped.delete(shop.id);next.set(shop.id,t+every);
  // ---- C：提醒 ----
  const card=m=>publicMeta(m,shop.id);
  if(fresh.length)notifyUi({type:'aftersale',platform:shop?.platform||'douyin',kind:'new',shopId:shop.id,name:shop.name||'',total:fresh.length,items:fresh.slice(0,5).map(card)});
  for(const m of [...soon,...overdue].slice(0,5)){
   const isOver=m.overdue,body=(shop.name||'抖店')+'：'+(m.refundOnly?'【仅退款】':'')+m.typeText+' ¥'+yuan(m.amount)+(isOver?'，已超过处理时限':'，剩余 '+left(m.deadline-t))+(m.deadlineAction?'（到期'+m.deadlineAction+'）':'')+'。请到抖店后台人工处理。';
   systemNotify({title:isOver?'易客：售后已超时':'易客：售后即将超时',body});
   if(!fresh.includes(m))notifyUi({type:'aftersale',platform:shop?.platform||'douyin',kind:isOver?'overdue':'soon',shopId:shop.id,name:shop.name||'',total:1,items:[card(m)]});
  }
  return {ok:true,total,fresh:fresh.length,soon:soon.length,overdue:overdue.length,closed:closed.length};
 }
 async function tick(){
  if(busy)return;busy=true;
  try{for(const shop of shops()||[]){if(!shop||!(shop.platform==='douyin'||shop.platform==='xsd'||shop.platform==='pdd'||(shop.platform==='jd'&&jdApi)))continue;if(now()<(next.get(shop.id)||0))continue;
   try{await syncShop(shop);}catch(e){log('售后监控本轮跳过: '+e.message);next.set(shop.id,now()+every);}}}
  finally{busy=false;}
 }
 function decorate(shopId,view){
  let s;try{s=store.read().shops[shopId];}catch{return view;}if(!s||!view||!Array.isArray(view.ticket))return view;
  const plat=s.sync?.platform||'douyin';
  const by=new Map(Object.values(s.items||{}).map(m=>[m.ticketId,m]));
  return {...view,ticket:view.ticket.map(r=>by.has(r.id)?{...r,aftersale:publicMeta(by.get(r.id),shopId,plat)}:r),aftersaleMonitor:{...(plat!=='douyin'?{platform:plat}:{}),ok:!!s.sync?.ok,at:s.sync?.at||0,code:s.sync?.code||'',error:s.sync?.error||'',pending:num(s.sync?.pending),workOrders:s.sync?.workOrders||null}};
 }
 // 「去官方后台处理」：只打开本模块生成、且属于该店已跟踪售后单的链接。
 function official(raw){
  const p=parseOfficialLink(raw);if(!p)return null;
  const s=store.read().shops[p.shopId],item=s?.items?.[p.id];
  if(!item)return null;
  if(p.platform==='pdd'&&!p.url.includes('&orderSn=')){
   const fixedSn=formatPddOrderSn(item.orderId);
   if(fixedSn)return {...p,url:p.url+'&orderSn='+encodeURIComponent(fixedSn)};
  }
  return p;
 }
 async function openOfficial(raw){const p=official(raw);if(!p||!openWindow)return false;await openWindow(p.shopId,p.url,p.platform);return true;}
 return {tick,syncShop,decorate,official,openOfficial,intervalMs:every,read:()=>store.read()};
}

// ---- Electron 侧：找到店铺的飞鸽页 webContents，在其中的 fxg 框架执行；打开官方售后详情窗口 ----
function createElectronBridge({channels,adapterSource}){
 const cache=new Map(),windows=new Map(),FEIGE=/^https:\/\/im\.jinritemai\.com\//,FXG=/^https:\/\/fxg\.jinritemai\.com\//,LOGIN=/\/(login|passport|sso|verify)(\/|$)/i;
 // 店铺 → webContents：在该店页面写入随机标记，再在飞鸽页中找回（不依赖分区命名）。
 async function feigeContents(shopId){
  const {webContents}=require('electron');const hit=cache.get(shopId);
  const mark=wc=>wc.executeJavaScript('window.__yikeAftersaleMark||""',true).catch(()=>'');
  if(hit){const wc=webContents.fromId(hit.id);if(wc&&!wc.isDestroyed()&&await mark(wc)===hit.token)return wc;cache.delete(shopId);}
  const token=randomUUID(),set=await channels.run(shopId,'(window.__yikeAftersaleMark='+JSON.stringify(token)+')');if(set!==token)return null;
  for(const wc of webContents.getAllWebContents()){if(wc.isDestroyed()||!FEIGE.test(wc.getURL()))continue;if(await mark(wc)===token){cache.set(shopId,{id:wc.id,token});return wc;}}
  return null;
 }
 async function fxg(shopId,expr){
  const wc=await feigeContents(shopId);if(!wc)return {ok:false,code:'frame',error:'飞鸽页面未就绪'};
  const frame=(wc.mainFrame?.frames||[]).find(f=>FXG.test(f.url||''));if(!frame)return {ok:false,code:'frame',error:'抖店后台框架未就绪'};
  try{if(LOGIN.test(new URL(frame.url).pathname))return {ok:false,code:'login',error:'抖店后台登录已失效'};}catch{return {ok:false,code:'frame',error:'抖店后台框架未就绪'};}
  try{const r=await frame.executeJavaScript(adapterSource,false);if(typeof r!=='string'||!/^(already-)?fxg:/.test(r))return {ok:false,code:'frame',error:'抖店后台框架注入失败'};
   return await frame.executeJavaScript(expr,false);}catch(e){return {ok:false,code:'frame',error:String(e?.message||e).slice(0,120)};}
 }
 async function openWindow(shopId,url,platform='douyin'){
  const {BrowserWindow}=require('electron');
  const isJd=platform==='jd'||/^https:\/\/shop\.jd\.com\//.test(String(url||''));
  const isPdd=platform==='pdd'||/^https:\/\/mms\.pinduoduo\.com\//.test(String(url||''));
  const ses=(isJd||isPdd)?channels.sessionForShop?.(shopId):null;
  const wc=(isJd||isPdd)?null:await feigeContents(shopId);
  const session=ses||wc?.session;
  if(!session)throw Error(isJd?'请先在渠道页打开并登录该京东店铺。':isPdd?'请先在渠道页打开并登录该拼多多店铺。':'请先在渠道页打开并登录该抖店。');
  let win=windows.get(shopId);
  if(!win||win.isDestroyed()){
   win=new BrowserWindow({width:1280,height:860,title:isJd?'京麦后台 · 售后处理':isPdd?'拼多多后台 · 售后详情':'抖店后台 · 售后详情',autoHideMenuBar:true,webPreferences:{session,sandbox:true,contextIsolation:true,nodeIntegration:false}});windows.set(shopId,win);
   const ok=u=>{try{const x=new URL(u);return x.protocol==='https:'&&(isJd?(x.hostname==='jd.com'||x.hostname.endsWith('.jd.com')):isPdd?(x.hostname==='pinduoduo.com'||x.hostname.endsWith('.pinduoduo.com')):(x.hostname==='jinritemai.com'||x.hostname.endsWith('.jinritemai.com')));}catch{return false}};
   win.webContents.setWindowOpenHandler(({url:u})=>{if(ok(u))setImmediate(()=>{if(!win.isDestroyed())void win.loadURL(u).catch(()=>{});});return {action:'deny'};});
   win.webContents.on('will-navigate',(e,u)=>{if(!ok(u))e.preventDefault();});
   win.on('page-title-updated',e=>e.preventDefault());win.on('closed',()=>{if(windows.get(shopId)===win)windows.delete(shopId);});
   try{await win.loadURL('about:blank');await require('./stealth').applyStealth(win.webContents);}catch{}
  }
  await win.loadURL(url);win.show();win.focus();
 }
 function dispose(){for(const w of windows.values())if(!w.isDestroyed())w.destroy();windows.clear();cache.clear();}
 return {fxg,openWindow,dispose};
}
function systemNotify({title,body}){try{const {Notification}=require('electron');if(Notification.isSupported())new Notification({title,body,silent:false}).show();}catch{}}

module.exports={createAftersaleMonitor,createElectronBridge,systemNotify,cleanItem,cleanLogistics,publicMeta,parseOfficialLink,officialUrl,ticketText,DEFAULT_MS,SOON_MS};

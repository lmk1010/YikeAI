// 团队详情抽屉：AI 算力（剩余百分比环 + 本期 / 加购）、30 天消耗、占用（店铺 / 电脑 / 子账号 / 商品学习 / 详情页学习）、订阅（变更套餐 / 续费 / 暂停）、
// 能力与服务项、电脑登录（可踢下线）、成员、店铺、加购批次、最近流水。算力单位为「次」。
// 所有写操作都要求填写原因或订单号的地方都在模态里校验；成功后刷新抽屉并通知列表页。
import {h,s,icon,avatar,fmt,compact,ago,when,shortDate,yuan,lim,daysLeft,dateOnly,TEAM_STATUS,TEAM_ROLE,LEDGER_TYPE,PLATFORM,ADDON_KIND,CYCLE,cycleUnit,planPrice,quotaText,serviceBadge} from './dom.js';
import {api,load,invalidate} from './api.js';
import {drawer,toast,modal,confirmBox,skChart,skLines,alertBar,empty,meter} from './ui.js';
import {areaChart} from './charts.js';

const teamPath=(id,action)=>'/v1/admin/teams/'+encodeURIComponent(id)+(action?'/'+action:'');
const intOrBlank=v=>{const s=String(v??'').replace(/[,\s]/g,'');if(s==='')return null;return /^\d{1,9}$/.test(s)?Number(s):NaN;};
const reasonRule=v=>v.trim().length<2?'请填写原因（至少 2 个字）':v.length>200?'不超过 200 字':'';
const orderRule=v=>v&&!/^[\w.:#/-]{1,64}$/.test(v.trim())?'只能包含字母、数字与 . _ - : # /':'';
// 时长：月付套餐按月，年付套餐只能整年（后端要求 12 的倍数）
const MONTHS_M=[['1','1 个月'],['3','3 个月'],['6','6 个月'],['12','12 个月'],['24','24 个月']];
const MONTHS_Y=[['12','1 年'],['24','2 年'],['36','3 年']];
const monthsFor=p=>p?.cycle==='year'?MONTHS_Y:MONTHS_M;
const termText=(p,m)=>p.cycle==='year'?(m/12)+' 年':m+' 个月';
// 能力开关名称（与 billing-core.js FEATURES 一致；未知键原样显示）
const FEATURE_NAME={autoReply:'AI 自动接待',agentTools:'Agent 工具',vision:'图片识别',offlineAlert:'掉线提醒',autoRelogin:'掉线自动登录',refundIntercept:'仅退款拦截',pddAfterSales:'拼多多售后',export:'数据导出'};

export function statusBadge(status){const [t,c]=TEAM_STATUS[status]||[status,''];return h('span',{class:'badge '+c},h('i',{class:'dot'}),t);}
export function cycleBadge(t){return t.status==='trial'?h('span',{class:'badge c7',text:'体验'}):h('span',{class:'badge '+(t.cycle==='year'?'admin':'outline'),text:(CYCLE[t.cycle]||CYCLE.month)[0]});}
const quotaTone=q=>q.unlimited?'accent':q.remaining<=0?'bad':q.low?'warn':'accent';
export function balanceStack(t,cls=''){
 // 本期（主色）+ 加购（绿）占本期总量的比例；不限时整条主色
 const q=t.quota,p=t.points;
 const el=h('div',{class:'stack '+cls,role:'img','aria-label':q.unlimited?'不限':'剩余 '+q.percent+'%'});
 if(q.unlimited){const i=h('i',{class:'m'});i.style.width='100%';el.append(i);return el;}
 const cap=Math.max(1,q.total);
 const m=h('i',{class:q.remaining<=0?'out':q.low?'low':'m'}),a=h('i',{class:'a'});
 m.style.width=(Math.max(0,p.monthly)/cap*100)+'%';a.style.width=(Math.max(0,p.addon)/cap*100)+'%';
 el.append(m,a);return el;
}
// 列表单元格：剩余百分比 + 剩余 / 总次数 + 进度条
export function quotaCell(t){
 const q=t.quota;
 if(q.unlimited)return h('div',{class:'bal-cell'},h('div',{class:'row'},h('b',{class:'num',text:'不限'}),h('span',{class:'muted',text:'本期已用 '+compact(q.used)+' 次'})),balanceStack(t));
 return h('div',{class:'bal-cell'},h('div',{class:'row'},h('b',{class:'num q-pct '+quotaTone(q),text:q.percent+'%'}),
  h('span',{class:'muted num q-rest',title:'剩余 '+fmt(q.remaining)+' / 共 '+fmt(q.total)+' 次'},h('b',{class:'num',text:compact(q.remaining)}),' / '+compact(q.total)+' 次')),balanceStack(t));
}
export function occ(o,label){
 const full=o.limit!=null&&o.used!=null&&o.used>=o.limit,over=o.limit!=null&&o.used!=null&&o.used>o.limit;
 return h('span',{class:'occ num'+(over?' over':full?' full':''),title:label},o.used==null?'—':String(o.used),h('small',{text:'/ '+lim(o.limit)}));
}
// 列表里的占用：店铺 / 电脑 / 子账号
export function occChips(t){
 const chip=(ic,label,o)=>h('span',{class:'occ-chip',title:label+'：'+(o.used??'—')+' / '+lim(o.limit)},icon(ic,'sm'),occ(o,label));
 return h('div',{class:'occ-chips'},chip('store','店铺',t.shops),chip('monitor','电脑登录',t.devices),chip('users','员工子账号',t.subAccounts));
}
export function expiryCell(t){
 if(t.expiresAt==null)return h('div',{class:'exp-cell'},h('b',{text:'长期'}),h('small',{text:'无到期日'}));
 const d=daysLeft(t.expiresAt);
 return h('div',{class:'exp-cell',title:when(t.expiresAt)},h('b',{class:'num',text:dateOnly(t.expiresAt)}),
  h('small',{class:t.status==='expired'||d<=0?'bad':t.expiring?'warn':'',text:t.status==='expired'||d<=0?'已过期 '+Math.abs(d)+' 天':'剩 '+d+' 天'}));
}
// 剩余百分比环（SVG，颜色走 CSS 类）
function ring(q,size=104){
 const th=10,r=(size-th)/2,c=size/2,C=2*Math.PI*r,pct=q.unlimited?1:Math.max(0,Math.min(1,q.percent/100));
 const svg=s('svg',{class:'ring',viewBox:'0 0 '+size+' '+size,width:size,height:size,role:'img','aria-label':q.unlimited?'不限':'剩余 '+q.percent+'%'},
  s('circle',{cx:c,cy:c,r,fill:'none',class:'ring-track','stroke-width':th}),
  pct>0?s('circle',{cx:c,cy:c,r,fill:'none',class:'ring-arc '+quotaTone(q),'stroke-width':th,'stroke-linecap':'round','stroke-dasharray':(C*pct).toFixed(2)+' '+C.toFixed(2),transform:'rotate(-90 '+c+' '+c+')'}):null);
 return h('div',{class:'ring-box'},svg,h('div',{class:'ring-c'},h('b',{class:'num',text:q.unlimited?'不限':q.percent+'%'}),h('small',{text:q.unlimited?'内部':'剩余'})));
}
// 套餐下拉项：名称 · 价格 · 每期算力
const planOption=p=>{const [a,b]=planPrice(p);return [p.id,p.name+(p.listed?'':'（未上架）')+' · '+a+(b?' '+b:'')+' · '+quotaText(p)];};
// 开通 / 变更套餐的「套餐 + 时长 + 体验天数」字段：时长随套餐周期变化，体验套餐改为填体验天数
export function termFields(plans,initId,onUpdate){
 const find=id=>plans.find(p=>p.id===id)||plans[0];
 const init=find(initId);
 let inputs=null;
 const read=()=>({planId:inputs.planId.value,months:inputs.months.value,trialDays:inputs.trialDays.value});
 function sync(plan,fresh){
  const m=inputs.months,cyc=plan.cycle==='year'?'year':'month';
  if(m.dataset.cycle!==cyc){const opts=monthsFor(plan);m.replaceChildren(...opts.map(([v,l])=>h('option',{value:v,text:l})));m.value=opts[0][0];m.dataset.cycle=cyc;}
  m.closest('.field').hidden=!!plan.trialDays;
  inputs.trialDays.closest('.field').hidden=!plan.trialDays;
  if(fresh&&plan.trialDays)inputs.trialDays.value=String(plan.trialDays);
 }
 const change=(v,ins)=>{inputs=inputs||ins;const before=inputs.planId.dataset.last;const p=find(inputs.planId.value);sync(p,before!==p.id);inputs.planId.dataset.last=p.id;onUpdate?.(read(),p);};
 return {
  fields:[{name:'planId',label:'套餐',type:'select',value:init.id,options:plans.map(planOption),onChange:change},
   {name:'months',label:'时长',type:'select',half:true,value:monthsFor(init)[0][0],options:monthsFor(init),onChange:change},
   {name:'trialDays',label:'体验天数',half:true,value:String(init.trialDays||7),inputmode:'numeric',hint:'体验套餐只有一个周期，可按客户调整',onChange:change,
    validate:(v,all)=>!find(all.planId).trialDays?'':/^\d{1,3}$/.test(v.trim())&&Number(v)>=1&&Number(v)<=365?'':'1–365 天'}],
  // 模态挂载后调用：初始化显隐与摘要
  wire(){const form=[...document.querySelectorAll('form.modal')].at(-1);
   inputs={planId:form.querySelector('[name=planId]'),months:form.querySelector('[name=months]'),trialDays:form.querySelector('[name=trialDays]')};
   inputs.months.dataset.cycle=init.cycle==='year'?'year':'month';inputs.planId.dataset.last=init.id;sync(init,false);onUpdate?.(read(),init);},
  body(v){const p=find(v.planId);return p.trialDays?{months:1,trialDays:Number(v.trialDays)||null}:{months:Number(v.months)};},
  find};
}
// 价格合计：月付 = 月价 × 月数；年付 = 年价 × 年数
export function termSummary(sum,v,p){
 const m=Number(v.months)||1;
 const price=p.trialDays?0:p.priceCents==null?null:Math.round(p.priceCents*(p.cycle==='year'?m/12:m));
 sum.replaceChildren(icon('package'),h('span',{text:p.name+' · '+(p.trialDays?(Number(v.trialDays)||p.trialDays)+' 天体验':termText(p,m))}),
  h('b',{class:'num',text:p.trialDays?(p.priceText||'免费'):price==null?(p.priceText||'面议'):yuan(price)}),h('span',{class:'muted',text:quotaText(p)}));
}

export function openTeamDrawer(id,{onChange}={}){
 const d=drawer({label:'团队详情',onClose:()=>{if(location.hash.startsWith('#teams/'))history.replaceState(null,'','#teams');}});
 const closeBtn=()=>h('button',{class:'icon-btn',type:'button','aria-label':'关闭',on:{click:()=>d.close()}},icon('x'));
 let data=null;
 async function refresh(fresh){
  if(!data){d.head.replaceChildren(h('div',{class:'sk avatar lg'}),h('div',{class:'grow'},h('div',{class:'sk sk-line'})),closeBtn());d.body.replaceChildren(skLines(2),skChart(160),skLines(6));}
  try{data=await load(teamPath(id),{fresh});draw();}
  catch(x){d.body.replaceChildren(alertBar(x.message,()=>refresh(true)));if(x.status===404)d.body.append(empty('search','团队不存在',''));}
 }
 const changed=()=>{invalidate();onChange?.();refresh(true);};
 const post=async(action,json,msg)=>{await api(teamPath(id,action),{json});toast(msg);changed();};

 function draw(){
  const x=data,t=x.team,p=t.points,q=t.quota;
  const plan=x.plans.find(pl=>pl.id===t.planId);
  const unit=t.status==='trial'?'体验期':cycleUnit(t.cycle);
  d.head.replaceChildren(avatar(t.id,'lg'),h('div',{class:'grow'},h('h2',{text:t.name}),h('div',{class:'meta'},
   h('span',{class:'badge admin'},icon('package','sm'),t.planName||'无套餐'),statusBadge(t.status),cycleBadge(t),
   t.lowBalance?h('span',{class:'badge warn',text:'算力不足'}):null,t.expiring&&t.status!=='expired'?h('span',{class:'badge warn',text:'即将到期'}):null,
   t.overDevices?h('span',{class:'badge bad',text:'电脑超限'}):null)),
   h('div',{class:'head-tools'},h('button',{class:'icon-btn',type:'button','aria-label':'编辑团队资料',title:'编辑团队资料',on:{click:editProfile}},icon('pencil')),closeBtn()));
  const sec=(title,tools,...kids)=>h('section',{class:'drawer-sec'},h('h4',null,...[].concat(title),h('span',{class:'spacer'}),tools||null),...kids);
  const btn=(ic,text,fn,cls='')=>h('button',{class:'btn sm '+cls,type:'button',on:{click:fn}},icon(ic,'sm'),text);

  // AI 算力
  const nextGrant=t.status==='active'?t.periodEnd:null;
  const hero=h('div',{class:'bal-hero q-hero'},ring(q),
   h('div',{class:'q-main'},
    h('div',{class:'big num'},q.unlimited?'不限':fmt(q.remaining),q.unlimited?null:h('small',{text:'次'})),
    h('div',{class:'q-sub muted'},q.unlimited?'内部无限套餐不扣次数':['共 ',h('b',{class:'num',text:fmt(q.total)}),' 次 · 本期已用 ',h('b',{class:'num',text:fmt(q.used)}),' 次']),
    h('div',{class:'legend'},h('span',null,h('i',{class:'sw m'}),'本期 ',h('b',{class:'num',text:q.unlimited?'不限':fmt(p.monthly)})),h('span',null,h('i',{class:'sw a'}),'加购 ',h('b',{class:'num',text:fmt(p.addon)})))),
   balanceStack(t,'lg'),
   h('div',{class:'foot'},h('span',null,'每期发放 ',h('b',{class:'num',text:q.unlimited?'不限':fmt(q.periodGrant)+' 次 / '+unit})),
    nextGrant&&!q.unlimited?h('span',null,'下次发放 ',h('b',{text:dateOnly(nextGrant)})):null,
    t.lowBalanceThreshold!=null?h('span',null,'预警线 ',h('b',{class:'num',text:fmt(t.lowBalanceThreshold)+' 次'})):null));
  const daily=x.daily,used30=daily.reduce((a,r)=>a+r.consume,0);
  // 占用
  const tile=(ic,tone,label,o,{unit:u='',note,bare=false}={})=>{
   const has=o.limit!=null&&o.limit>0&&o.used!=null;
   return h('div',{class:'use-tile'},h('div',{class:'u-head'},h('span',{class:'ico-chip xs-chip '+tone},icon(ic,'sm')),h('span',{text:label})),
    h('div',{class:'u-val'},bare?h('b',{class:'occ num',text:String(o.used)}):occ(o,label),u&&(bare||o.limit!=null)?h('small',{class:'muted',text:u}):null),
    has?meter(o.used/o.limit):o.limit===0?h('small',{class:'muted',text:'套餐不含'}):null,
    note?h('small',{class:'u-note',text:note}):null);
  };
  const custom=k=>t.custom[k]!=null?'自定义':null;
  const usage=h('div',{class:'use-grid'},
   tile('store','c2','店铺',t.shops,{unit:'家',note:[custom('shops'),t.extraShops?'含加购 '+t.extraShops:null].filter(Boolean).join(' · ')||null}),
   tile('monitor','c1','电脑登录',t.devices,{unit:'台',note:custom('devices')||'30 天内有心跳'}),
   tile('users','c7','员工子账号',t.subAccounts,{unit:'个',note:[custom('seats'),t.extraSeats?'含加购 '+t.extraSeats:null].filter(Boolean).join(' · ')||'不含主账号'}),
   tile('package','c3','商品学习',t.products,{unit:'个',note:custom('products')}),
   tile('layers','c5','详情页学习',t.detailPages,{unit:'页',note:custom('detailPages')}),
   tile('user-round','muted','团队成员',{used:t.seats.members,limit:null},{unit:'人',bare:true,note:'启用 '+t.seats.used+' 人占用账号名额'}));
  // 能力与服务项
  const feats=Object.entries(t.features);
  const caps=h('div',{class:'cap-list'},feats.map(([k,on])=>h('span',{class:'cap '+(on?'on':'off'),title:on?'已开通':'套餐不含'},icon(on?'check':'x','sm'),FEATURE_NAME[k]||k)));
  const svcs=t.services?.length?h('div',{class:'cap-list'},t.services.map(sv=>serviceBadge(sv,true))):h('span',{class:'muted',text:'套餐不含服务项'});
  // 成员 / 店铺 / 电脑
  const members=x.members.length?h('div',{class:'list'},x.members.map(memberRow)):h('div',{class:'list'},h('div',{class:'list-empty',text:'还没有成员'}));
  const shops=x.shops.length?h('div',{class:'list'},x.shops.map(shopRow)):h('div',{class:'list'},h('div',{class:'list-empty',text:'客户端登记店铺后显示在这里'}));
  const devs=x.devices||[];
  const devices=devs.length?h('div',{class:'list'},devs.map(deviceRow)):h('div',{class:'list'},h('div',{class:'list-empty',text:'客户端登录后会在这里登记电脑'}));
  const lots=x.lots.filter(l=>l.remaining>0||l.expiresAt==null||l.expiresAt>Date.now()-30*86400000);
  d.body.replaceChildren(
   h('div',{class:'mini-kpis'},h('div',null,h('span',{text:'剩余算力'}),h('b',{class:'num q-pct '+quotaTone(q),text:q.unlimited?'不限':q.percent+'%'})),
    h('div',null,h('span',{text:'30 天消耗'}),h('b',{class:'num'},compact(used30),h('small',{class:'muted',text:' 次'}))),
    h('div',null,h('span',{text:'计费周期'}),h('b',{text:t.status==='trial'?'体验':(CYCLE[t.cycle]||CYCLE.month)[0]})),
    h('div',null,h('span',{text:'到期'}),h('b',{class:'num',text:t.expiresAt?dateOnly(t.expiresAt):'长期'}))),
   sec('AI 算力',h('div',{class:'sec-actions'},btn('sliders-horizontal','调整算力',adjustPoints),btn('ticket','开通附加项',grantAddon,'primary')),hero),
   sec('30 天算力消耗',null,used30?areaChart({labels:daily.map(r=>r.date),series:[{name:'消耗',values:daily.map(r=>r.consume),cls:'c2'}],height:150,xLabel:shortDate,fmtTip:v=>fmt(v)+' 次'})
    :empty('data',q.unlimited?'内部无限套餐不扣次数':'30 天内没有消耗','',true)),
   sec('占用',btn('sliders-horizontal','自定义额度',editLimits),usage),
   sec('订阅',h('div',{class:'sec-actions'},btn('package','变更套餐',changePlan),btn('calendar-clock','续费',renew),
    t.status==='paused'?btn('play','恢复',()=>setStatus('active')):t.status!=='expired'?btn('pause','暂停',()=>setStatus('paused'),'danger-ghost'):null),
    h('div',{class:'kv'},
     h('div',null,h('span',{text:'套餐'}),h('b',{text:(t.planName||'—')+(plan?' · '+planPrice(plan).join(' ').trim():'')})),
     h('div',null,h('span',{text:'计费周期'}),h('b',{text:t.status==='trial'?'体验（单周期）':t.cycle==='year'?'年付 · 一年一个次数池':'月付 · 每月发放'})),
     h('div',null,h('span',{text:'当前周期'}),h('b',{class:'num',text:dateOnly(t.periodStart)+' – '+(t.periodEnd?dateOnly(t.periodEnd):'—')})),
     h('div',null,h('span',{text:'到期'}),h('b',{text:t.expiresAt?when(t.expiresAt):'长期有效'})),
     h('div',null,h('span',{text:'每期算力'}),h('b',{text:q.unlimited?'不限':fmt(q.periodGrant)+' 次'+(t.custom.points!=null?'（自定义）':'')})),
     h('div',null,h('span',{text:'开通时间'}),h('b',{text:when(t.createdAt)})))),
   sec('能力与服务项',null,h('div',{class:'cap-block'},h('span',{class:'cap-title',text:'能力开关'}),caps),h('div',{class:'cap-block'},h('span',{class:'cap-title',text:'服务项（易客暂无对应软件能力）'}),svcs)),
   sec(['电脑登录',h('span',{class:'badge '+(t.overDevices?'bad':'muted'),text:(t.devices.used??0)+' / '+lim(t.devices.limit)+' 台'})],null,devices,
    devs.some(v=>v.stale)?h('p',{class:'sec-note',text:'灰色为超过 30 天没有心跳的电脑，已不占名额，会被自动释放。'}):null),
   sec(['成员',h('span',{class:'badge muted',text:t.subAccounts.used+' / '+lim(t.subAccounts.limit)+' 子账号'})],btn('user-plus','添加成员',addMember),members),
   sec(['店铺',h('span',{class:'badge muted',text:t.shops.used+' / '+lim(t.shops.limit)})],null,shops),
   lots.length?sec('加购算力批次',null,h('div',{class:'list'},lots.map(l=>h('div',{class:'list-row'},h('span',{class:'ico-chip c3'},icon('zap','sm')),
    h('div',{class:'grow'},h('b',{class:'num',text:fmt(l.remaining)+' / '+fmt(l.points)+' 次'}),h('small',{text:'开通于 '+dateOnly(l.createdAt)})),
    h('span',{class:'muted',text:l.expiresAt==null?'永不过期':l.expiresAt<Date.now()?'已到期':dateOnly(l.expiresAt)+' 到期'}),h('span'))))):null,
   sec('最近流水',h('a',{class:'btn sm ghost',href:'#ledger/'+t.id},'全部流水',icon('chevron-right','sm')),
    x.ledger.length?h('table',{class:'mini-ledger'},h('tbody',null,x.ledger.slice(0,12).map(e=>{const [name,tone,ic]=LEDGER_TYPE[e.type]||[e.type,'','info'];
     return h('tr',null,h('td',null,h('span',{class:'ico-chip '+tone+' xs-chip'},icon(ic,'sm'))),
      h('td',null,h('b',{text:name}),h('small',{class:'muted',text:' '+(e.username||e.operator||'')})),
      h('td',{class:'muted',title:when(e.at),text:ago(e.at)}),
      h('td',null,h('span',{class:'pts num '+(e.type==='expire'?'exp':e.delta>0?'pos':'neg'),text:(e.delta>0?'+':'')+fmt(e.delta)})),
      h('td',{class:'muted num',text:fmt(e.balanceAfter)}));}))):h('p',{class:'muted',text:'还没有流水'})),
   t.note?sec('备注',null,h('p',{class:'muted',text:t.note})):null);
 }

 function memberRow(m){
  const sel=h('select',{class:'select','aria-label':'团队角色 '+(m.username||'')},Object.entries(TEAM_ROLE).map(([v,l])=>h('option',{value:v,text:l,selected:v===m.role})));
  sel.addEventListener('change',async()=>{sel.disabled=true;try{await post('members',{username:m.username,role:sel.value},m.username+' 的团队角色已改为 '+TEAM_ROLE[sel.value]);}catch(e){toast(e.message,'error');sel.value=m.role;sel.disabled=false;}});
  const rm=h('button',{class:'icon-btn sm',type:'button','aria-label':'移出团队',title:'移出团队',on:{click:()=>confirmBox({title:'把 '+m.username+' 移出「'+data.team.name+'」？',
   text:'移出后该账号不属于任何团队，无法使用 AI，直到加入其他团队。账号本身不会被停用。',okText:'移出',iconName:'user-minus',
   onSubmit:async()=>{await api(teamPath(id,'members')+'/'+encodeURIComponent(m.username),{method:'DELETE'});toast('已移出 '+m.username);changed();}})}},icon('user-minus'));
  return h('div',{class:'list-row'},avatar(m.userId,'sm'),
   h('div',{class:'grow'},h('b',{class:'ellipsis',text:m.username||'已删除账号'}),h('small',null,m.enabled===false?h('span',{class:'badge bad',text:'已停用'}):h('span',{text:m.accountRole==='admin'?'后台管理员':'操作员'}),' · 最近登录 '+ago(m.lastLoginAt))),
   sel,rm);
 }
 function shopRow(sh){
  return h('div',{class:'list-row'},h('span',{class:'plat '+sh.platform,text:PLATFORM[sh.platform]||sh.platform}),
   h('div',{class:'grow'},h('b',{class:'ellipsis',text:sh.name||'未命名店铺'}),h('small',{class:'mono',text:sh.shopKey.slice(0,12)+'…'+(sh.boundBy?' · '+sh.boundBy:'')})),
   h('small',{class:'muted',title:when(sh.boundAt),text:ago(sh.boundAt)}),
   h('button',{class:'icon-btn sm',type:'button','aria-label':'解绑店铺',title:'解绑',on:{click:()=>confirmBox({title:'解绑「'+(sh.name||'该店铺')+'」？',
    text:'解绑后会腾出一个店铺名额；该店铺在客户端重新登记时会再次占用名额。',okText:'解绑',iconName:'link-2-off',
    onSubmit:async()=>{await api(teamPath(id,'shops')+'/'+sh.id,{method:'DELETE'});toast('已解绑');changed();}})}},icon('link-2-off')));
 }
 function deviceRow(v){
  const name=v.name||'未命名电脑';
  return h('div',{class:'list-row dev-row'+(v.stale?' stale':'')},h('span',{class:'ico-chip xs-chip '+(v.stale?'muted':'c1')},icon('monitor','sm')),
   h('div',{class:'grow'},h('b',{class:'ellipsis',text:name}),h('small',null,h('span',{text:v.username||'未知账号'}),' · 首次登录 '+dateOnly(v.firstAt))),
   h('div',{class:'dev-seen'},v.stale?h('span',{class:'badge muted',text:'超过 30 天'}):null,h('small',{class:'muted',title:'最后心跳 '+when(v.lastSeenAt),text:'心跳 '+ago(v.lastSeenAt)})),
   h('button',{class:'btn sm danger-ghost',type:'button','aria-label':'踢下线 '+name,dataset:{act:'kick-device'},on:{click:()=>confirmBox({title:'把「'+name+'」踢下线？',
    text:'该电脑上的易客客户端会立即失效，需重新登录易客账号才能继续使用（电脑登录名额已满时无法登录）。操作进审计。',okText:'踢下线',iconName:'power',
    onSubmit:async()=>{await api(teamPath(id,'devices')+'/'+encodeURIComponent(v.id),{method:'DELETE'});toast('已将「'+name+'」踢下线');changed();}})}},icon('power','sm'),'踢下线'));
 }

 // ---------- 模态 ----------
 function adjustPoints(){
  const p=data.team.points,q=data.team.quota;
  modal({title:'调整 AI 算力',iconName:'wallet',okText:'确认调整',lead:'加次会作为永不过期的加购算力；扣次先扣本期、再扣加购，不能扣成负数。调整写入流水与审计。',
   extra:h('div',{class:'modal-sum'},icon('wallet'),'当前剩余 ',h('b',{class:'num',text:q.unlimited?'不限':fmt(q.remaining)+' 次'}),h('span',{class:'muted',text:'本期 '+fmt(p.monthly)+' · 加购 '+fmt(p.addon)})),
   fields:[{name:'delta',label:'变动次数（正数加、负数扣）',placeholder:'如 500 或 -200',inputmode:'numeric',validate:v=>{const s=v.replace(/[,\s]/g,'');return !/^-?\d{1,8}$/.test(s)||Number(s)===0?'请输入非 0 整数':Number(s)<0&&-Number(s)>p.total?'超过当前剩余 '+fmt(p.total)+' 次':'';}},
    {name:'reason',label:'原因（必填，进审计）',type:'textarea',maxlength:200,placeholder:'如：故障补偿 / 合同赠送 / 误充回退',validate:reasonRule},
    {name:'orderNo',label:'关联单号（可选）',placeholder:'工单号或订单号',validate:orderRule}],
   onSubmit:async v=>{const delta=Number(v.delta.replace(/[,\s]/g,''));await post('points',{delta,reason:v.reason.trim(),orderNo:v.orderNo.trim()||null},(delta>0?'已加 ':'已扣 ')+fmt(Math.abs(delta))+' 次');}});
 }
 function grantAddon(){
  const list=data.addons.filter(a=>a.listed);if(!list.length)return toast('还没有上架的附加项，请先到「套餐」页配置','error');
  const sum=h('div',{class:'modal-sum'});
  const update=v=>{const a=list.find(x=>x.id===v.addonId)||list[0],n=Math.max(1,Number(v.count)||1);
   sum.replaceChildren(icon(a.kind==='points'?'zap':a.kind==='shops'?'store':'users'),h('span',{text:ADDON_KIND[a.kind]+' · '}),
    h('b',{class:'num',text:a.kind==='points'?fmt(a.quantity*n)+' 次':'+'+fmt(a.quantity*n)+(a.kind==='shops'?' 家店铺':' 个子账号')}),
    h('span',{class:'muted',text:'合计 '+(a.priceCents==null?'面议':yuan(a.priceCents*n))+(a.kind==='points'?(a.validityDays?' · '+a.validityDays+' 天有效':' · 永不过期'):' · 随订阅周期计费')}));};
  update({addonId:list[0].id,count:1});
  modal({title:'开通附加项',iconName:'ticket',okText:'开通',extra:sum,wide:true,lead:'暂不支持在线支付：线下收款后在这里开通，并记录订单号。',
   fields:[{name:'addonId',label:'附加项',type:'select',value:list[0].id,options:list.map(a=>[a.id,a.name+'（'+(a.priceCents==null?'面议':yuan(a.priceCents))+(a.unit?' / '+a.unit:'')+'）']),onChange:update},
    {name:'count',label:'份数',value:'1',inputmode:'numeric',half:true,validate:v=>/^\d{1,3}$/.test(v)&&Number(v)>=1&&Number(v)<=100?'':'1–100',onChange:update},
    {name:'orderNo',label:'订单号',half:true,placeholder:'可选',validate:orderRule},
    {name:'note',label:'备注',placeholder:'可选'}],
   onSubmit:async v=>{const a=list.find(x=>x.id===v.addonId);await post('addons',{addonId:v.addonId,count:Number(v.count),orderNo:v.orderNo.trim()||null,note:v.note.trim()||null},'已为「'+data.team.name+'」开通 '+a.name+' × '+v.count);}});
  for(const el of document.querySelectorAll('.modal [name=count]'))el.addEventListener('input',()=>update({addonId:document.querySelector('.modal [name=addonId]').value,count:el.value}));
 }
 function changePlan(){
  const t=data.team,plans=data.plans.filter(p=>p.listed||p.id===t.planId||p.id==='internal');
  const sum=h('div',{class:'modal-sum'});
  const term=termFields(plans,t.planId,(v,p)=>termSummary(sum,v,p));
  modal({title:'变更套餐',iconName:'package',okText:'确认变更',wide:true,extra:sum,
   lead:'从现在开始新周期：原本期算力清零（记「过期」流水），按新套餐发放本期算力；加购算力保留。计费周期跟随套餐，年付按整年开通。',
   fields:[...term.fields,{name:'orderNo',label:'订单号',half:true,placeholder:'可选',validate:orderRule},{name:'note',label:'备注',placeholder:'可选'}],
   onSubmit:async v=>{await post('subscription',{planId:v.planId,...term.body(v),orderNo:v.orderNo.trim()||null,note:v.note.trim()||null},'已变更为 '+term.find(v.planId).name);}});
  term.wire();
 }
 function renew(){
  const t=data.team,plan=data.plans.find(p=>p.id===t.planId);
  if(t.expiresAt==null&&t.status!=='expired')return toast('该团队长期有效，无需续费');
  const opts=monthsFor(plan);
  modal({title:'续费「'+t.name+'」',iconName:'calendar-clock',okText:'续费',
   lead:(t.status==='expired'?'团队已过期：续费后从现在起按当前套餐重新开通，并发放本期算力。':'在当前到期日（'+dateOnly(t.expiresAt)+'）基础上顺延，不影响本期算力。')+(plan?.cycle==='year'?' 年付套餐按整年续费。':''),
   fields:[{name:'months',label:'续费时长',type:'select',value:opts[0][0],options:opts},{name:'orderNo',label:'订单号',placeholder:'可选',validate:orderRule},{name:'note',label:'备注',placeholder:'可选'}],
   onSubmit:async v=>{await post('renew',{months:Number(v.months),orderNo:v.orderNo.trim()||null,note:v.note.trim()||null},'已续费 '+(plan?termText(plan,Number(v.months)):v.months+' 个月'));}});
 }
 function setStatus(status){
  const pause=status==='paused';
  modal({title:(pause?'暂停':'恢复')+'「'+data.team.name+'」',iconName:pause?'pause':'play',danger:pause,okText:pause?'暂停使用':'恢复使用',
   lead:pause?'暂停后该团队所有账号调用 AI 会返回「团队已暂停」，算力与周期照常结算。':'恢复后立即可用。',
   fields:[{name:'reason',label:'原因（必填，进审计）',type:'textarea',maxlength:200,validate:reasonRule}],
   onSubmit:async v=>{await post('status',{status,reason:v.reason.trim()},pause?'已暂停':'已恢复');}});
 }
 function editLimits(){
  const t=data.team,plan=data.plans.find(p=>p.id===t.planId),num=v=>v==null?'':String(v);
  const rule=(max)=>v=>{const n=intOrBlank(v);return Number.isNaN(n)||n>max?'请输入 0–'+fmt(max)+' 的整数，或留空':'';};
  const ph=v=>'套餐：'+(plan?lim(v):'—');
  const f=(name,label,value,planValue,max)=>({name,label,half:true,value:num(value),placeholder:ph(planValue),inputmode:'numeric',validate:rule(max)});
  modal({title:'自定义额度',iconName:'sliders-horizontal',okText:'保存',wide:true,lead:'留空表示沿用套餐（输入框里灰字为套餐值）。企业版按合同在这里设置；加购子账号 / 店铺也可在此修正。',
   fields:[f('customPoints','每期 AI 算力（次）',t.custom.points,plan?.quota,100000000),
    f('customShops','店铺上限',t.custom.shops,plan?.maxShops,100000),
    f('customDevices','电脑登录上限',t.custom.devices,plan?.maxDevices,100000),
    {...f('customSeats','账号上限（主账号 + 子账号）',t.custom.seats,plan?.maxSeats,100000),hint:'子账号上限 = 此值 − 1'},
    f('customProducts','商品学习上限',t.custom.products,plan?.maxProducts,10000000),
    f('customDetailPages','详情页学习上限',t.custom.detailPages,plan?.maxDetailPages,10000000),
    {name:'extraSeats',label:'加购子账号',half:true,value:String(t.extraSeats),inputmode:'numeric',validate:v=>rule(100000)(v)||(v.trim()===''?'请输入数字':'')},
    {name:'extraShops',label:'加购店铺',half:true,value:String(t.extraShops),inputmode:'numeric',validate:v=>rule(100000)(v)||(v.trim()===''?'请输入数字':'')},
    {name:'reason',label:'原因（必填，进审计）',type:'textarea',maxlength:200,placeholder:'如：合同编号',validate:reasonRule}],
   onSubmit:async v=>{await post('limits',{customPoints:intOrBlank(v.customPoints),customSeats:intOrBlank(v.customSeats),customShops:intOrBlank(v.customShops),
    customDevices:intOrBlank(v.customDevices),customProducts:intOrBlank(v.customProducts),customDetailPages:intOrBlank(v.customDetailPages),
    extraSeats:intOrBlank(v.extraSeats)??0,extraShops:intOrBlank(v.extraShops)??0,reason:v.reason.trim()},'额度已更新：上限立即生效，每期算力下个周期按新值发放');}});
 }
 async function addMember(){
  let users;try{users=(await load('/v1/admin/users')).users;}catch(e){return toast(e.message,'error');}
  const inTeam=new Set(data.members.map(m=>m.userId));
  const cand=users.filter(u=>!inTeam.has(u.id)).sort((a,b)=>(a.team?1:0)-(b.team?1:0)||a.username.localeCompare(b.username));
  if(!cand.length)return toast('所有账号都已在本团队；新账号请到「账号」页创建','error');
  modal({title:'添加成员到「'+data.team.name+'」',iconName:'user-plus',okText:'添加',lead:'一个账号只属于一个团队，已在其他团队的会被移过来。启用的账号占用账号名额（主账号 + 子账号）。',
   fields:[{name:'username',label:'账号',type:'select',value:cand[0].username,options:cand.map(u=>[u.username,u.username+(u.team?'（现属 '+u.team.name+'）':'（未加入团队）')+(u.enabled?'':' · 已停用')])},
    {name:'role',label:'团队角色',type:'select',value:'agent',options:Object.entries(TEAM_ROLE)}],
   onSubmit:async v=>{await post('members',{username:v.username,role:v.role},'已添加 '+v.username);}});
 }
 function editProfile(){
  const t=data.team;
  modal({title:'编辑团队资料',iconName:'pencil',okText:'保存',fields:[
   {name:'name',label:'团队名称',value:t.name,validate:v=>v.trim().length<2?'至少 2 个字':v.trim().length>48?'不超过 48 个字':''},
   {name:'note',label:'备注',type:'textarea',value:t.note||'',maxlength:255,placeholder:'联系人、合同、特殊约定等'}],
   onSubmit:async v=>{await post('profile',{name:v.name.trim(),note:v.note.trim()||null},'已保存');}});
 }
 refresh(false);
 return d;
}

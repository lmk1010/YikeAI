// 团队：商业 KPI 带 → 团队表（套餐与周期、状态、到期、AI 算力剩余百分比 / 剩余与总次数、店铺 / 电脑 / 子账号占用、30 天消耗）。点行打开团队抽屉；新建团队即开通套餐。
// 路由参数：#teams/<团队 id> 打开抽屉；#teams/expiring、#teams/low 等预置筛选（概览页跳转用）。
import {h,icon,avatar,fmt,compact,compactParts,debounce,planPrice} from '../dom.js';
import {api,load,invalidate} from '../api.js';
import {panel,seg,toast,modal,pager,skLines,empty,alertBar} from '../ui.js';
import {sparkline} from '../charts.js';
import {openTeamDrawer,statusBadge,cycleBadge,quotaCell,occChips,expiryCell,termFields,termSummary} from '../team-drawer.js';

const SIZE=12;
const FILTERS=[['all','全部'],['live','有效'],['trial','体验'],['expiring','即将到期'],['low','算力不足'],['off','过期 / 暂停']];
export function render(ctx){
 const {page}=ctx;
 const preset=FILTERS.some(([k])=>k===ctx.arg)?ctx.arg:'all';
 const st={q:'',filter:preset,sort:'used',dir:-1,page:1};
 let data=null;
 const band=h('section',{class:'panel kpi-band span-12','aria-label':'商业指标'},...Array.from({length:4},()=>h('div',{class:'kpi'},h('div',{class:'sk'}),h('div',{class:'sk sk-line'}))));
 const search=h('input',{class:'input',type:'search',placeholder:'搜索团队','aria-label':'搜索团队'});
 search.addEventListener('input',debounce(()=>{st.q=search.value.trim().toLowerCase();st.page=1;draw();},150));
 const filterSeg=seg(FILTERS,st.filter,v=>{st.filter=v;st.page=1;draw();},'筛选');
 const tableBox=h('div',{class:'table-wrap'},skLines(8)),foot=h('div');
 const p=panel({cls:'span-12',bodyCls:'flush'},
  h('div',{class:'toolbar'},h('div',{class:'input-icon'},icon('search'),search),filterSeg,h('span',{class:'spacer'}),
   h('button',{class:'btn',type:'button',on:{click:()=>fetch(true)}},icon('refresh-cw','sm'),'刷新'),
   h('button',{class:'btn primary',type:'button',dataset:{act:'create-team'},on:{click:create}},icon('circle-plus','sm'),'新建团队')),
  tableBox,foot);
 page.append(h('div',{class:'grid'},band,p));

 async function fetch(fresh){
  if(fresh)invalidate();
  try{data=await load('/v1/admin/teams?days=30',{fresh});if(!ctx.isCurrent())return;drawBand();draw();
   if(ctx.arg&&/^[0-9a-f-]{36}$/.test(ctx.arg)){const a=ctx.arg;ctx.arg=null;openDrawer(a);}}
  catch(x){if(ctx.isCurrent())tableBox.replaceChildren(alertBar(x.message,()=>fetch(true)));}
 }
 const openDrawer=id=>{if(location.hash!=='#teams/'+id)history.replaceState(null,'','#teams/'+id);openTeamDrawer(id,{onChange:()=>{fetch(true);ctx.refreshBadges?.();}});};

 function drawBand(){
  const s=data.summary,daily=new Array(data.days).fill(0);
  for(const t of data.teams)t.trend.forEach((v,i)=>{daily[i]+=v;});
  const kpi=(ic,tone,label,[val,unit],sub,spark,filter)=>{
   const k=h('div',{class:'kpi'+(filter?' link':''),role:filter?'button':null,tabindex:filter?'0':null,on:filter?{click:()=>{st.filter=filter;st.page=1;filterSeg.querySelector(`[data-v="${filter}"]`)?.click();}}:null},
    h('span',{class:'ico-chip '+tone},icon(ic)),h('span',{class:'k-label',text:label}),h('div',{class:'k-value'},val,unit?h('small',{text:unit}):null),
    h('div',{class:'k-foot'},sub,spark||null));
   return k;
  };
  band.replaceChildren(
   kpi('building-2','accent','活跃团队',[fmt(s.activeTeams),'个'],h('span',{class:'k-sub'},'体验 ',h('b',{text:String(s.trialTeams)}),' · 暂停 ',h('b',{text:String(s.pausedTeams)}),' · 过期 ',h('b',{text:String(s.expiredTeams)})),null,'live'),
   kpi('zap','c2','本月算力消耗（次）',compactParts(s.monthConsumed),h('span',{class:'k-sub'},'本月发放 ',h('b',{text:compact(s.monthGranted)})),sparkline(daily,'c2'),null),
   kpi('calendar-clock','warn','即将到期',[fmt(s.expiringTeams),'个'],h('span',{class:'k-sub',text:'到期前 '+s.expiringDays+' 天内'}),null,'expiring'),
   kpi('wallet','bad','算力不足',[fmt(s.lowBalanceTeams),'个'],h('span',{class:'k-sub',text:'剩余低于每期算力 '+Math.round(s.lowBalanceRatio*100)+'%'}),null,'low'));
 }

 function rows(){
  let list=data.teams;
  if(st.q)list=list.filter(t=>t.name.toLowerCase().includes(st.q)||(t.planName||'').toLowerCase().includes(st.q));
  const f=st.filter;
  if(f==='live')list=list.filter(t=>t.status==='active'||t.status==='trial');
  else if(f==='trial')list=list.filter(t=>t.status==='trial');
  else if(f==='expiring')list=list.filter(t=>t.expiring);
  else if(f==='low')list=list.filter(t=>t.lowBalance);
  else if(f==='off')list=list.filter(t=>t.status==='expired'||t.status==='paused');
  const key={name:t=>t.name,balance:t=>t.quota.unlimited?Infinity:t.quota.percent,used:t=>t.trend.reduce((a,b)=>a+b,0),expires:t=>t.expiresAt??Infinity,devices:t=>t.devices.used??0}[st.sort];
  return [...list].sort((a,b)=>{const x=key(a),y=key(b);return (typeof x==='string'?x.localeCompare(y):(x===y?0:x>y?1:-1))*st.dir||a.name.localeCompare(b.name);});
 }
 function draw(){
  const list=rows(),pages=Math.max(1,Math.ceil(list.length/SIZE));
  if(st.page>pages)st.page=pages;
  if(!list.length){tableBox.replaceChildren(data.teams.length?empty('search','没有符合条件的团队','换个关键词或筛选'):empty('data','还没有团队','点右上角「新建团队」开通第一个客户'));foot.replaceChildren();return;}
  const th=(label,key,cls='')=>{
   const e=h('th',{class:(key?'sortable ':'')+cls,'aria-sort':key&&st.sort===key?(st.dir>0?'ascending':'descending'):null},label,key?icon(st.sort===key?(st.dir>0?'arrow-up':'arrow-down'):'arrow-up-down'):null);
   if(key)e.addEventListener('click',()=>{if(st.sort===key)st.dir=-st.dir;else{st.sort=key;st.dir=key==='name'||key==='expires'?1:-1;}draw();});
   return e;
  };
  tableBox.replaceChildren(h('table',{class:'table'},
   h('thead',null,h('tr',null,th('团队','name'),th('套餐'),th('状态'),th('到期','expires'),th('AI 算力剩余','balance'),th('占用 · 店铺 / 电脑 / 子账号'),th('30 天消耗','used'),th('',null,'r'))),
   h('tbody',null,list.slice((st.page-1)*SIZE,st.page*SIZE).map(row))));
  foot.replaceChildren(pager(list.length,st.page,SIZE,n=>{st.page=n;draw();}));
 }
 function row(t){
  const used=t.trend.reduce((a,b)=>a+b,0);
  const plan=data.plans.find(x=>x.id===t.planId),[price,suffix]=planPrice(plan);
  return h('tr',{class:'clickable',on:{click:()=>openDrawer(t.id)}},
   h('td',null,h('div',{class:'who team-name'},avatar(t.id),h('div',null,h('b',{text:t.name}),h('small',null,h('span',{text:t.seats.members+' 名成员'}),t.note?h('span',{class:'dot-sep ellipsis',text:t.note.slice(0,16)}):null)))),
   h('td',null,h('div',{class:'plan-cell'},h('div',{class:'row'},h('b',{text:t.planName||'—'}),cycleBadge(t)),h('small',{class:'muted num',text:plan?price+(suffix?' '+suffix:''):''}))),
   h('td',null,statusBadge(t.status)),
   h('td',null,expiryCell(t)),
   h('td',null,quotaCell(t)),
   h('td',null,occChips(t)),
   h('td',null,h('div',{class:'row'},sparkline(t.trend,used?'c2':'muted',{w:72,h:26}),h('span',{class:'num',text:compact(used)}))),
   h('td',{class:'r'},icon('chevron-right','sm')));
 }

 function create(){
  const plans=(data?.plans||[]).filter(p=>p.listed);
  if(!plans.length)return toast('还没有上架的套餐，请先到「套餐」页配置','error');
  const names=new Set((data?.teams||[]).map(t=>t.name));
  const sum=h('div',{class:'modal-sum'});
  const term=termFields(plans,plans.find(p=>p.trialDays)?.id||plans[0].id,(v,p)=>termSummary(sum,v,p));
  modal({title:'新建团队',iconName:'building-2',okText:'创建并开通',wide:true,extra:sum,lead:'创建后立即开通所选套餐并发放本期 AI 算力（次）；计费周期跟随套餐。账号可在团队详情里添加，或在「账号」页新建时选择团队。',
   fields:[{name:'name',label:'团队名称',placeholder:'如 杭州木木母婴',validate:v=>v.trim().length<2?'至少 2 个字':v.trim().length>48?'不超过 48 个字':names.has(v.trim())?'已有同名团队':'',okText:'可以使用'},
    ...term.fields,
    {name:'orderNo',label:'订单号',half:true,placeholder:'可选',validate:v=>v&&!/^[\w.:#/-]{1,64}$/.test(v.trim())?'只能包含字母、数字与 . _ - : # /':''},
    {name:'note',label:'备注',placeholder:'联系人、合同等'}],
   onSubmit:async v=>{
    const r=await api('/v1/admin/teams',{json:{name:v.name.trim(),planId:v.planId,...term.body(v),orderNo:v.orderNo.trim()||null,note:v.note.trim()||null}});
    toast('已创建团队「'+r.team.name+'」');await fetch(true);ctx.refreshBadges?.();openDrawer(r.team.id);
   }});
  term.wire();
 }
 fetch(false);
}

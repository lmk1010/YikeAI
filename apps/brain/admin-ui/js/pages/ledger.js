// 算力流水（单位：次）：筛选（团队 / 类型 / 时间）→ KPI（发放、消耗、过期、净变动）→ 每日发放 vs 消耗 + 团队消耗 Top + 类型构成 → 明细表（服务端分页）+ CSV 导出。
// 路由参数：#ledger/<团队 id> 预选团队（团队抽屉「全部流水」跳转）。
import {h,icon,avatar,fmt,compact,compactParts,ago,when,shortDate,LEDGER_TYPE,BUCKET} from '../dom.js';
import {api,load,token} from '../api.js';
import {panel,setBody,seg,skChart,skLines,empty,alertBar,pager,toast} from '../ui.js';
import {areaChart,donut} from '../charts.js';

const SIZE=30,DAY=86400000;
const bjDate=t=>new Date(t+8*3600000).toISOString().slice(0,10);
export function render(ctx){
 const {page,go}=ctx;
 const st={teamId:ctx.arg&&/^[0-9a-f-]{36}$/.test(ctx.arg)?ctx.arg:'',type:'',days:30,page:1};
 let teams=[];
 const teamSel=h('select',{class:'select','aria-label':'团队'},h('option',{value:'',text:'全部团队'}));
 const typeSel=h('select',{class:'select','aria-label':'类型'},h('option',{value:'',text:'全部类型'}),Object.entries(LEDGER_TYPE).map(([v,[l]])=>h('option',{value:v,text:l})));
 teamSel.addEventListener('change',()=>{st.teamId=teamSel.value;st.page=1;history.replaceState(null,'','#ledger'+(st.teamId?'/'+st.teamId:''));fetchStats();fetchRows();});
 typeSel.addEventListener('change',()=>{st.type=typeSel.value;st.page=1;fetchRows();});
 const exportBtn=h('button',{class:'btn',type:'button',on:{click:exportCsv}},icon('download','sm'),'导出 CSV');
 const filters=h('section',{class:'panel span-12'},h('div',{class:'toolbar'},h('div',{class:'filters-row'},teamSel,typeSel,
  seg([[7,'7 天'],[30,'30 天'],[90,'90 天']],st.days,v=>{st.days=v;st.page=1;fetchStats();fetchRows();},'时间范围')),h('span',{class:'spacer'}),exportBtn));
 filters.classList.add('flush-panel');
 const band=h('section',{class:'panel kpi-band span-12','aria-label':'流水汇总'},...Array.from({length:4},()=>h('div',{class:'kpi'},h('div',{class:'sk'}),h('div',{class:'sk sk-line'}))));
 let metric='consume',lastStats=null;
 const trend=panel({title:'每日算力（次）',sub:'消耗为成功调用扣除；发放含周期发放、加购与人工加次',cls:'span-8',
  tools:seg([['consume','消耗'],['give','发放'],['both','对比']],metric,v=>{metric=v;if(lastStats)drawTrend(lastStats);},'指标')},skChart(250));
 const top=panel({title:'团队消耗 Top',sub:'按调用消费',cls:'span-4'},skLines(6));
 const tableBox=h('div',{class:'table-wrap'},skLines(10)),foot=h('div'),count=h('span',{class:'muted'});
 const table=panel({title:'流水明细',tools:count,cls:'span-12',bodyCls:'flush'},tableBox,foot);
 page.append(h('div',{class:'grid'},filters,band,trend,top,table));

 const range=()=>{const today=bjDate(Date.now());return {from:bjDate(Date.now()-(st.days-1)*DAY),to:today};};
 const qs=extra=>{const r=range(),p=new URLSearchParams();if(st.teamId)p.set('teamId',st.teamId);if(st.type)p.set('type',st.type);p.set('from',r.from);p.set('to',r.to);for(const [k,v] of Object.entries(extra||{}))p.set(k,String(v));return p.toString();};

 async function fetchTeams(){
  try{const d=await load('/v1/admin/teams?days=30');teams=d.teams;
   teamSel.replaceChildren(h('option',{value:'',text:'全部团队'}),teams.map(t=>h('option',{value:t.id,text:t.name,selected:t.id===st.teamId})));}catch{}
 }
 async function fetchStats(){
  try{
   const s=await load('/v1/admin/ledger/stats?days='+st.days+(st.teamId?'&teamId='+st.teamId:''));
   if(!ctx.isCurrent())return;
   const t=s.totals,net=t.granted-t.consumed-t.expired-t.adjustedOut;
   const kpi=(ic,tone,label,[v,u],sub)=>h('div',{class:'kpi'},h('span',{class:'ico-chip '+tone},icon(ic)),h('span',{class:'k-label',text:label}),h('div',{class:'k-value'},v,u?h('small',{text:u}):null),h('div',{class:'k-foot'},h('span',{class:'k-sub',text:sub})));
   band.replaceChildren(kpi('calendar-clock','c3','发放',compactParts(t.granted),'周期发放 + 加购 + 人工加次'),kpi('zap','c2','消耗',compactParts(t.consumed),'成功调用扣除'),
    kpi('hourglass','muted','过期清零',compactParts(t.expired),'周期末 + 算力包到期'),kpi('wallet',net>=0?'good':'bad','净变动',[(net>=0?'+':'')+compact(net),''],s.from+' 至 '+s.to));
   lastStats=s;drawTrend(s);
   const max=Math.max(1,...s.byTeam.map(x=>x.consume));
   const mix=s.byType.filter(x=>x.inflow+x.outflow>0);
   setBody(top,s.byTeam.length?h('div',{class:'hbars'},s.byTeam.slice(0,8).map(x=>h('div',{class:'hbar',role:'button',tabindex:'0',on:{click:()=>{teamSel.value=x.teamId;teamSel.dispatchEvent(new Event('change'));}}},
     h('div',{class:'lbl'},avatar(x.teamId,'xs'),h('span',{text:x.name||'已删除团队'})),h('div',{class:'track'},fill(x.consume/max,'c2')),h('div',{class:'val num'},compact(x.consume),h('small',{text:fmt(x.calls)+' 笔'})))))
    :st.teamId&&mix.length?donut({items:mix.map(x=>({label:LEDGER_TYPE[x.type][0],value:x.inflow+x.outflow,cls:{grant:'c3',consume:'c2',topup:'c1',adjust:'c7',expire:'muted'}[x.type]})),center:{big:compact(mix.reduce((a,b)=>a+b.inflow+b.outflow,0)),small:'次'},size:160})
    :empty('data','没有消耗','',true));
  }catch(x){if(ctx.isCurrent())setBody(trend,alertBar(x.message,fetchStats));}
 }
 // 发放是月初的尖峰、消耗是每天的小量，量级差两个数量级：默认只看消耗，「对比」时两条线同轴
 function drawTrend(s){
  const d=s.daily,give=d.map(x=>x.grant+x.topup+x.adjustIn),use=d.map(x=>x.consume);
  const series=metric==='consume'?[{name:'消耗',values:use,cls:'c2'}]:metric==='give'?[{name:'发放',values:give,cls:'c3'}]:[{name:'发放',values:give,cls:'c3',area:false},{name:'消耗',values:use,cls:'c2'}];
  const total=series.at(-1).values.reduce((a,b)=>a+b,0);
  setBody(trend,give.some(Boolean)||use.some(Boolean)?h('div',null,
   h('div',{class:'row'},h('b',{class:'num',text:fmt(total)}),h('span',{class:'muted',text:'次 · '+s.from+' 至 '+s.to}),h('span',{class:'grow'}),
    h('div',{class:'legend'},series.map(x=>h('span',{class:'s-'+x.cls},h('i',{class:'ln'}),h('b',{class:'muted',text:x.name}))))),
   areaChart({labels:d.map(x=>x.date),series,height:250,xLabel:shortDate,fmtTip:v=>fmt(v)+' 次'}))
   :empty('data','这段时间没有算力变动',''));
 }
 async function fetchRows(){
  try{
   const r=await api('/v1/admin/ledger?'+qs({limit:SIZE,offset:(st.page-1)*SIZE}));
   if(!ctx.isCurrent())return;
   count.textContent=fmt(r.total)+' 条';
   if(!r.entries.length){tableBox.replaceChildren(empty(st.type||st.teamId?'search':'data','没有符合条件的流水','开通套餐、调用 AI、加购算力都会记在这里'));foot.replaceChildren();return;}
   tableBox.replaceChildren(h('table',{class:'table'},
    h('thead',null,h('tr',null,h('th',{text:'时间'}),h('th',{text:'团队'}),h('th',{text:'类型'}),h('th',{class:'r',text:'变动'}),h('th',{class:'r',text:'变动后余额'}),h('th',{text:'账号 / 操作人'}),h('th',{text:'关联'}),h('th',{text:'备注'}))),
    h('tbody',null,r.entries.map(row))));
   foot.replaceChildren(pager(r.total,st.page,SIZE,n=>{st.page=n;fetchRows();}));
  }catch(x){if(ctx.isCurrent())tableBox.replaceChildren(alertBar(x.message,fetchRows));}
 }
 function row(e){
  const [name,tone,ic]=LEDGER_TYPE[e.type]||[e.type,'','info'];
  return h('tr',null,
   h('td',{title:when(e.at)+' · '+ago(e.at)},h('span',{class:'num',text:when(e.at).slice(5)})),
   h('td',null,h('a',{href:'#teams/'+e.teamId,text:e.teamName||e.teamId.slice(0,8)})),
   h('td',null,h('span',{class:'badge '+tone,title:'算力来源：'+(BUCKET[e.bucket]||'')},icon(ic,'sm'),name)),
   h('td',{class:'r'},h('span',{class:'pts num '+(e.type==='expire'?'exp':e.delta>0?'pos':'neg'),text:(e.delta>0?'+':'')+fmt(e.delta)})),
   h('td',{class:'r num',text:fmt(e.balanceAfter)}),
   h('td',null,e.username?h('span',{text:e.username}):e.operator?h('span',null,h('span',{class:'muted',text:'操作人 '}),e.operator):h('span',{class:'faint',text:'系统'})),
   h('td',null,e.orderNo?h('span',{class:'mono',text:e.orderNo}):e.ref?h('span',{class:'mono ref',title:e.ref,text:e.ref.length>16?e.ref.slice(0,8)+'…':e.ref}):null),
   h('td',{class:'muted'},h('span',{class:'ellipsis',text:e.note||''})));
 }
 async function exportCsv(){
  exportBtn.disabled=true;
  try{
   const res=await fetch('/v1/admin/ledger.csv?'+qs(),{headers:{authorization:'Bearer '+token.get()},credentials:'omit',cache:'no-store',redirect:'error'});
   if(!res.ok){let m='导出失败（'+res.status+'）';try{m=(await res.json()).error.message;}catch{}throw Error(m);}
   const blob=await res.blob(),r=range();
   const a=h('a',{href:URL.createObjectURL(blob),download:'易客算力流水_'+r.from+'_'+r.to+'.csv'});
   document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),2000);
   toast(res.headers.get('X-Yike-Truncated')==='1'?'已导出前 10000 条（请缩小范围导出全部）':'已导出 CSV');
  }catch(e){toast(e.message,'error');}
  finally{exportBtn.disabled=false;}
 }
 void go;
 fetchTeams();fetchStats();fetchRows();
}
function fill(r,cls){const i=h('div',{class:'fill grow-x '+cls});i.style.width=Math.max(1,r*100)+'%';return i;}

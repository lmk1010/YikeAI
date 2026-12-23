// 用量分析：日期范围 → KPI（环比）→ 趋势 / 用途 → 账号 / 店铺 / 失败原因 → 延迟分布 / 失败率 → 明细表（可导出 CSV）。
import {h,icon,avatar,fmt,compact,compactParts,pct,ms,change,shortDate,PURPOSE,ERROR_TEXT,shopName} from '../dom.js';
import {load} from '../api.js';
import {panel,setBody,seg,skChart,skLines,empty,alertBar,delta,pager,toast} from '../ui.js';
import {areaChart,barChart,donut,sparkline} from '../charts.js';

const DAY=86400000;
const bjToday=()=>new Date(Date.now()+8*3600000).toISOString().slice(0,10);
export function render(ctx){
 const {page,go}=ctx;
 let days=30,metric='tokens',stats=null,usage=null,tPage=1,sort={k:'date',dir:-1};
 const dateIn=h('input',{class:'input',type:'date','aria-label':'起始日期'});
 const rangeText=h('span',{class:'muted'});
 const rangeSeg=seg([[7,'7 天'],[14,'14 天'],[30,'30 天'],[90,'90 天']],days,v=>{days=v;syncDate();fetch();},'时间范围');
 function syncDate(){
  const today=bjToday(),from=new Date(Date.parse(today)-(days-1)*DAY).toISOString().slice(0,10);
  dateIn.max=today;dateIn.min=new Date(Date.parse(today)-89*DAY).toISOString().slice(0,10);dateIn.value=from;
  rangeText.textContent='至 '+today+' · 共 '+days+' 天';
 }
 dateIn.addEventListener('change',()=>{
  if(!dateIn.value)return;
  const n=Math.round((Date.parse(bjToday())-Date.parse(dateIn.value))/DAY)+1;
  if(!(n>=1&&n<=90)){toast('起始日期需在最近 90 天内','error');syncDate();return;}
  days=n;for(const b of rangeSeg.children)b.setAttribute('aria-pressed',String(Number(b.dataset.v)===n));syncDate();fetch();
 });
 const exportBtn=h('button',{class:'btn',type:'button',on:{click:exportCsv}},icon('download','sm'),'导出 CSV');
 const head=h('div',{class:'page-head'},rangeSeg,h('div',{class:'row'},icon('calendar','sm'),dateIn,rangeText),h('span',{class:'spacer'}),
  h('button',{class:'btn',type:'button',on:{click:()=>fetch(true)}},icon('refresh-cw','sm'),'刷新'),exportBtn);
 const kpis=h('section',{class:'panel kpi-band span-12','aria-label':'用量指标'},skLines(2));
 const P={
  trend:panel({title:'趋势',cls:'span-8',tools:seg([['tokens','Token'],['calls','调用'],['failed','失败']],metric,v=>{metric=v;drawTrend();},'指标')},skChart(260)),
  purpose:panel({title:'按用途',sub:'Token 占比',cls:'span-4'},skChart(200)),
  users:panel({title:'按账号',sub:'Token Top 8',cls:'span-4'},skLines(8)),
  shops:panel({title:'按店铺',sub:'Token Top 8',cls:'span-4'},skLines(8)),
  errors:panel({title:'失败原因',sub:'error_code',cls:'span-4'},skLines(6)),
  latency:panel({title:'延迟分布',sub:'P50 / P95 为分桶插值估算',cls:'span-7'},skChart(220)),
  fail:panel({title:'每日失败率',cls:'span-5'},skChart(220)),
 };
 const tableBox=h('div',{class:'table-wrap'},skLines(8)),tFoot=h('div');
 const table=panel({title:'明细',sub:'按天 × 账号',cls:'span-12',bodyCls:'flush'},tableBox,tFoot);
 page.append(head,h('div',{class:'grid'},kpis,...Object.values(P),table));
 syncDate();

 async function fetch(fresh){
  for(const p of Object.values(P))p.body.classList.add('fade-in');
  try{
   const [s,u]=await Promise.all([load('/v1/admin/stats?days='+days,{fresh}),load('/v1/admin/usage?days='+days,{fresh})]);
   if(!ctx.isCurrent())return;
   stats=s;usage=u;tPage=1;draw();
  }catch(x){
   if(!ctx.isCurrent())return;
   for(const p of Object.values(P))setBody(p,alertBar(x.message,()=>fetch(true)));
   tableBox.replaceChildren(alertBar(x.message,()=>fetch(true)));
  }
 }
 function draw(){
  const t=stats.totals,v=stats.previous,d=stats.daily;
  const k=(ic,tone,label,[val,unit],c,sp,cls,good)=>h('div',{class:'kpi'},h('span',{class:'ico-chip '+tone},icon(ic)),h('span',{class:'k-label',text:label}),
   h('div',{class:'k-value'},val,unit?h('small',{text:unit}):null),h('div',{class:'k-foot'},h('div',null,delta(c,good===false),h('span',{class:'delta-note',text:'较上期'})),sparkline(sp,cls)));
  const fr=change(t.failureRate,v.failureRate);
  kpis.replaceChildren(
   k('coins','accent','Token',compactParts(t.tokens),change(t.tokens,v.tokens),d.map(x=>x.tokens),'accent'),
   k('zap','c2','调用次数',compactParts(t.calls),change(t.calls,v.calls),d.map(x=>x.calls),'c2'),
   // 失败率上升是坏事：箭头方向保持真实，颜色反转
   k('circle-x','bad','失败率',[(t.failureRate*100).toFixed(2),'%'],fr,d.map(x=>x.failureRate),'bad',false),
   k('timer','c7','平均延迟',[ms(t.avgLatencyMs).split(' ')[0],ms(t.avgLatencyMs).split(' ')[1]],change(t.avgLatencyMs,v.avgLatencyMs),d.map(x=>x.avgLatencyMs),'c7',false));
  drawTrend();
  const pt=stats.byPurpose.reduce((a,b)=>a+b.tokens,0);
  setBody(P.purpose,pt?donut({items:stats.byPurpose.map((x,i)=>({label:PURPOSE[x.purpose]||x.purpose,value:x.tokens,cls:['c1','c2','c3','c4','c5','c6','c7','c8'][i%8]})),center:{big:compact(pt),small:'Token'},size:176}):empty('data','暂无数据','',true));
  hbars(P.users,stats.byUser.slice(0,8).map(u=>({label:u.username||'已删除账号',lead:avatar(u.userId,'xs'),value:u.tokens,sub:fmt(u.calls)+' 次',on:u.username?()=>go('users/'+encodeURIComponent(u.username)):null})),'c1');
  hbars(P.shops,stats.byShop.slice(0,8).map(s=>({label:shopName(s.shopId),lead:icon('store','sm'),value:s.tokens,sub:fmt(s.calls)+' 次'})),'c3');
  const errTotal=stats.byError.reduce((a,b)=>a+b.count,0);
  setBody(P.errors,errTotal?h('div',null,h('div',{class:'row'},h('b',{class:'num',text:fmt(errTotal)}),h('span',{class:'muted',text:'次失败 · 失败率 '+pct(t.failureRate,2)})),h('div',{class:'hbars'},
   stats.byError.slice(0,7).map(e=>hbarRow({label:ERROR_TEXT[e.code]||e.code||'未知',title:e.code||'',lead:h('i',{class:'sw s-bad'}),value:e.count,max:stats.byError[0].count,cls:'bad',fmtV:fmt})))):empty('clear','这段时间没有失败','',true));
  // 延迟直方图
  const b=stats.latency.buckets,lab=x=>x==null?'∞':x>=1000?(x/1000)+'s':String(x);
  const pos=p=>{const i=b.findIndex(x=>x.to==null||p<x.to);if(i<0)return b.length-0.5;const x=b[i];return x.to==null?i+0.5:i+(p-x.from)/(x.to-x.from);};
  setBody(P.latency,t.calls?h('div',null,h('div',{class:'row'},h('span',{class:'badge',text:'P50 '+ms(stats.latency.p50)}),h('span',{class:'badge warn',text:'P95 '+ms(stats.latency.p95)}),h('span',{class:'badge bad',text:'P99 '+ms(stats.latency.p99)})),
   barChart({labels:b.map(x=>x.to==null?'>'+lab(x.from):'≤'+lab(x.to)),values:b.map(x=>x.count),height:220,cls:'c7',fmtY:v=>compact(v),
    xLabel:(l,i)=>i%2?'':l,markers:[{pos:pos(stats.latency.p50),label:'P50'},{pos:pos(stats.latency.p95),label:'P95'}],
    tipTitle:i=>b[i].to==null?lab(b[i].from)+' 以上':lab(b[i].from)+' – '+lab(b[i].to)+(b[i].to<1000?' ms':''),
    tipRows:i=>[{cls:'c7',label:'调用',value:fmt(b[i].count)+' 次'},{label:'占比',value:pct(b[i].count/Math.max(1,t.calls))}]})):empty('data','暂无数据','',true));
  setBody(P.fail,t.calls?areaChart({labels:d.map(x=>x.date),series:[{name:'失败率',values:d.map(x=>x.failureRate),cls:'bad'}],height:220,xLabel:shortDate,
   fmtY:v=>(Math.round(v*1000)/10)+'%',fmtTip:(v,i)=>pct(v,2)+'（'+d[i].failed+' / '+d[i].calls+'）'}):empty('data','暂无数据','',true));
  drawTable();
 }
 function drawTrend(){
  if(!stats)return;
  const d=stats.daily,vals=d.map(x=>x[metric]);
  setBody(P.trend,h('div',{class:'row'},h('b',{class:'num',text:fmt(vals.reduce((a,b)=>a+b,0))}),h('span',{class:'muted',text:{tokens:'Token',calls:'次调用',failed:'次失败'}[metric]+' · '+stats.from+' 至 '+stats.to})),
   areaChart({labels:d.map(x=>x.date),series:[{name:{tokens:'Token',calls:'调用',failed:'失败'}[metric],values:vals,cls:metric==='failed'?'bad':'accent'}],height:260,xLabel:shortDate,
    fmtTip:(v,i)=>fmt(v)+(metric==='tokens'?' · '+fmt(d[i].calls)+' 次':'')}));
 }
 function hbars(p,items,cls){
  if(!items.length)return setBody(p,empty('data','暂无数据','',true));
  const max=Math.max(1,...items.map(x=>x.value));
  setBody(p,h('div',{class:'hbars'},items.map(x=>hbarRow({...x,max,cls}))));
 }
 function hbarRow({label,lead,sub,value,max,cls,fmtV=compact,on,title}){
  const f=h('div',{class:'fill grow-x '+cls});f.style.width=Math.max(1,value/max*100)+'%';
  return h('div',{class:'hbar',role:on?'button':null,tabindex:on?'0':null,on:on?{click:on}:null},h('div',{class:'lbl'},lead||null,h('span',{text:label,title:title||label})),h('div',{class:'track'},f),h('div',{class:'val num'},fmtV(value),sub?h('small',{text:sub}):null));
 }
 // 明细表
 const COLS=[['date','日期'],['username','账号'],['calls','调用','r'],['tokens','Token','r'],['failed','失败','r'],['failureRate','失败率','r'],['avgLatencyMs','平均延迟','r'],['images','图片','r']];
 function sorted(){const {k,dir}=sort;return [...usage.byUserDay].sort((a,b)=>{const x=a[k]??'',y=b[k]??'';return (typeof x==='string'?x.localeCompare(y):x-y)*dir||b.tokens-a.tokens;});}
 function drawTable(){
  const rows=sorted(),size=12;
  if(!rows.length){tableBox.replaceChildren(empty('data','这段时间没有用量','换个时间范围试试'));tFoot.replaceChildren();exportBtn.disabled=true;return;}
  exportBtn.disabled=false;
  const view=rows.slice((tPage-1)*size,tPage*size);
  const th=([k,l,c])=>{const e=h('th',{class:'sortable '+(c||''),'aria-sort':sort.k===k?(sort.dir>0?'ascending':'descending'):null},l,icon(sort.k===k?(sort.dir>0?'arrow-up':'arrow-down'):'arrow-up-down'));
   e.addEventListener('click',()=>{sort=sort.k===k?{k,dir:-sort.dir}:{k,dir:k==='username'?1:-1};drawTable();});return e;};
  tableBox.replaceChildren(h('table',{class:'table'},h('thead',null,h('tr',null,COLS.map(th))),h('tbody',null,view.map(r=>h('tr',null,
   h('td',{class:'num',text:r.date}),h('td',null,h('div',{class:'who'},avatar(r.userId,'xs'),h('span',{text:r.username||'已删除账号'}))),
   h('td',{class:'r num',text:fmt(r.calls)}),h('td',{class:'r num',text:fmt(r.tokens)}),h('td',{class:'r num',text:fmt(r.failed)}),
   h('td',{class:'r num'},h('span',{class:r.failureRate>=0.1?'badge bad':r.failureRate>=0.05?'badge warn':'',text:pct(r.failureRate)})),
   h('td',{class:'r num',text:ms(r.avgLatencyMs)}),h('td',{class:'r num',text:fmt(r.images)}))))));
  tFoot.replaceChildren(pager(rows.length,tPage,size,n=>{tPage=n;drawTable();}));
 }
 function exportCsv(){
  if(!usage)return;
  // 防 CSV 公式注入：以 = + - @ 开头的文本前加单引号
  const cell=v=>{let s=v==null?'':String(v);if(/^[=+\-@\t\r]/.test(s))s="'"+s;return /[",\n]/.test(s)?'"'+s.replace(/"/g,'""')+'"':s;};
  const lines=[['日期','账号','调用','Token','失败','失败率','平均延迟(ms)','图片'].join(',')];
  for(const r of sorted())lines.push([r.date,r.username||r.userId,r.calls,r.tokens,r.failed,r.failureRate,r.avgLatencyMs,r.images].map(cell).join(','));
  const blob=new Blob(['﻿'+lines.join('\r\n')],{type:'text/csv;charset=utf-8'});
  const a=h('a',{href:URL.createObjectURL(blob),download:'易客用量_'+usage.from+'_'+usage.to+'.csv'});
  document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),1000);
  toast('已导出 '+(lines.length-1)+' 行');
 }
 fetch(false);
}

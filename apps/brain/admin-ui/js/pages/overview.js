// 概览：KPI 带 → 主趋势 + 占比 → 小时分布 / 健康度 / 额度预警 → 最近动态 / 账号排行。模块顺序与显隐来自设置。
import {auditTarget,bizDetail} from '../dom.js';
import {h,icon,avatar,fmt,compact,compactParts,pct,ms,ago,change,shortDate,PURPOSE,ACTIONS,ERROR_TEXT,shopName} from '../dom.js';
import {load} from '../api.js';
import * as prefs from '../prefs.js';
import {panel,setBody,seg,skChart,skLines,skBlock,empty,alertBar,delta,meter} from '../ui.js';
import {areaChart,barChart,donut,gauge,sparkline} from '../charts.js';

const SPAN={kpi:'span-12',biz:'span-12',trend:'span-8',mix:'span-4',hourly:'span-5',health:'span-3',quota:'span-4',activity:'span-7',ranking:'span-5'};

export function render(ctx){
 const {page,go}=ctx;
 let days=prefs.get('range');
 const grid=h('div',{class:'grid overview-grid'});page.append(grid);
 const P={};
 const mk={
  kpi:()=>{const p=h('section',{class:'panel kpi-band span-12','aria-label':'核心指标'});p.body=p;for(let i=0;i<4;i++)p.append(h('div',{class:'kpi'},h('div',{class:'sk'}),h('div',{class:'sk sk-line'}),h('div',{class:'k-foot'},h('div',{class:'sk sk-line'}))));return p;},
  biz:()=>{const p=h('section',{class:'panel kpi-band span-12','aria-label':'商业指标'});p.body=p;for(let i=0;i<4;i++)p.append(h('div',{class:'kpi'},h('div',{class:'sk'}),h('div',{class:'sk sk-line'})));return p;},
  trend:()=>panel({title:'用量趋势',tools:metricSeg()},skChart(235)),
  mix:()=>panel({title:'用量构成',sub:'按 Token',tools:mixSeg()},skChart(180)),
  hourly:()=>panel({title:'按小时分布',sub:'北京时间',tools:hourSeg()},skChart(210)),
  health:()=>panel({title:'服务健康度'},skBlock()),
  quota:()=>panel({title:'额度预警',sub:'账号今日用量 · 团队算力与到期',tools:h('button',{class:'btn sm ghost',type:'button',on:{click:()=>go('quota')}},'全部',icon('chevron-right','sm'))},skLines(5)),
  activity:()=>panel({title:'最近动态',tools:h('button',{class:'btn sm ghost',type:'button',on:{click:()=>go('audit')}},'审计记录',icon('chevron-right','sm'))},skLines(6)),
  ranking:()=>panel({title:'账号排行',sub:'按 Token 用量',tools:h('button',{class:'btn sm ghost',type:'button',on:{click:()=>go('usage')}},'用量分析',icon('chevron-right','sm'))},skLines(6)),
 };
 let metric='tokens',mix='purpose',hourMode='hour',stats=null,requestVersion=0;
 function metricSeg(){return seg([['tokens','Token'],['calls','调用']],metric,v=>{metric=v;drawTrend();},'指标');}
 function rangeSeg(){return seg([[7,'7 天'],[30,'30 天'],[90,'90 天']],days,v=>{days=v;prefs.set('range',v);fetchStats();},'用量统计范围');}
 function mixSeg(){return seg([['purpose','用途'],['shop','店铺']],mix,v=>{mix=v;drawMix();},'维度');}
 function hourSeg(){return seg([['hour','小时'],['user','账号']],hourMode,v=>{hourMode=v;drawHourly();},'维度');}

 ctx.leadTools?.append(h('span',{class:'range-caption'},icon('calendar','sm'),'统计周期'),rangeSeg(),
  h('a',{class:'text-action layout-action',href:'#settings/modules'},icon('settings','sm'),'自定义布局'));

 for(const m of prefs.get('modules')){
  if(!m.on)continue;
  const p=mk[m.id]();p.classList.add(SPAN[m.id]);p.dataset.module=m.id;P[m.id]=p;grid.append(p);
 }
 if(!grid.children.length)grid.append(h('div',{class:'span-12'},empty('data','概览模块都已隐藏','到「设置 → 概览模块」里打开')));

 const label=()=>'较上 '+days+' 天';
 function drawKpi(){
  const p=P.kpi;if(!p)return;
  const t=stats.totals,v=stats.previous,d=stats.daily;
  const ok=t.calls>0?1-t.failureRate:null,okPrev=v.calls>0?1-v.failureRate:null;
  const pp=ok==null||okPrev==null?null:(ok-okPrev)*100;
  const items=[
   ['Token 用量','coins','accent',compactParts(t.tokens),change(t.tokens,v.tokens),d.map(x=>x.tokens),'accent'],
   ['调用次数','zap','c2',compactParts(t.calls),change(t.calls,v.calls),d.map(x=>x.calls),'c2'],
   ['活跃账号','users','c3',[fmt(t.activeUsers),'个'],change(t.activeUsers,v.activeUsers),d.map(x=>x.activeUsers),'c3'],
   ['成功率','shield-check','c7',ok==null?['—','']:[(ok*100).toFixed(1),'%'],pp==null?{dir:'flat',text:'无可比数据'}:{dir:Math.abs(pp)<0.05?'flat':pp>0?'up':'down',text:(pp>0?'+':'')+pp.toFixed(1)+' 点'},null,'c7'],
  ];
  p.replaceChildren(...items.map(([lab,ic,tone,[val,unit],c,sp,cls])=>h('div',{class:'kpi'},
   h('span',{class:'ico-chip '+tone},icon(ic)),h('span',{class:'k-label',text:lab}),
   h('div',{class:'k-value'},val,unit?h('small',{text:unit}):null),
   h('div',{class:'k-foot'},h('div',null,delta(c),h('span',{class:'delta-note',text:c.text==='无可比数据'?'':label()})),sp?sparkline(sp,cls):null))));
 }
 function drawTrend(){
  const p=P.trend;if(!p||!stats)return;
  const d=stats.daily,cur=d.map(x=>x[metric]);
  // 上期按天对齐：用 /stats 的 previous 只有总量，这里用 /usage 的逐日数据补齐上期曲线
  const prev=prevDaily?prevDaily.map(x=>x[metric]):null;
  const series=[{name:'本期',values:cur,cls:'accent'}];
  if(prev&&prev.length===cur.length)series.push({name:'上期',values:prev,cls:'muted',dashed:true,area:false});
  const sum=cur.reduce((a,b)=>a+b,0);
  setBody(p,h('div',{class:'row'},h('b',{class:'num',text:compact(sum)}),h('span',{class:'muted',text:(metric==='tokens'?'Token':'次调用')+' · '+stats.from+' 至 '+stats.to}),h('span',{class:'grow'}),
   h('div',{class:'legend'},h('span',{class:'s-accent'},h('i',{class:'ln'}),h('b',{class:'muted',text:'本期'})),prev?h('span',{class:'s-muted'},h('i',{class:'ln dash'}),h('b',{class:'muted',text:'上期'})):null)),
   areaChart({labels:d.map(x=>x.date),series,height:235,xLabel:shortDate,
    tipTitle:i=>d[i].date+(prevDaily?.[i]?'  vs  '+prevDaily[i].date:''),
    fmtTip:(v)=>metric==='tokens'?fmt(v)+' token':fmt(v)+' 次'}));
 }
 function drawMix(){
  const p=P.mix;if(!p||!stats)return;
  let items;
  if(mix==='purpose')items=stats.byPurpose.map((x,i)=>({label:PURPOSE[x.purpose]||x.purpose,value:x.tokens,cls:['c1','c2','c3','c4','c5','c6','c7','c8'][i%8]}));
  else{
   const top=stats.byShop.slice(0,4),rest=stats.byShop.slice(4).reduce((a,b)=>a+b.tokens,0);
   items=top.map((x,i)=>({label:shopName(x.shopId),value:x.tokens,cls:['c1','c2','c3','c4'][i]}));
   if(rest)items.push({label:'其他',value:rest,cls:'muted'});
  }
  const total=items.reduce((a,b)=>a+b.value,0);
  setBody(p,total?donut({items,center:{big:compact(total),small:'Token'},size:176}):empty('data','暂无用量','',true));
 }
 function drawHourly(){
  const p=P.hourly;if(!p||!stats)return;
  if(hourMode==='hour'){
   const v=stats.byHour.map(x=>x.calls),peak=v.indexOf(Math.max(...v));
   setBody(p,v.some(Boolean)?h('div',null,h('div',{class:'row muted'},icon('clock','sm'),'高峰 ',h('b',{class:'num',text:String(peak).padStart(2,'0')+':00–'+String(peak+1).padStart(2,'0')+':00'})),
    barChart({labels:stats.byHour.map(x=>x.hour),values:v,height:200,cls:'c1',altCls:'accent',highlight:peak,xLabel:l=>l%3?'':String(l).padStart(2,'0'),
     tipTitle:i=>String(i).padStart(2,'0')+':00 – '+String(i+1).padStart(2,'0')+':00',
     tipRows:i=>[{cls:'c1',label:'调用',value:fmt(stats.byHour[i].calls)+' 次'},{label:'Token',value:compact(stats.byHour[i].tokens)},{label:'失败',value:fmt(stats.byHour[i].failed)}]})):empty('data','暂无用量','',true));
  }else{
   const top=stats.byUser.slice(0,6),max=Math.max(1,...top.map(x=>x.tokens));
   setBody(p,top.length?h('div',{class:'hbars'},top.map(u=>h('div',{class:'hbar'},h('div',{class:'lbl'},avatar(u.userId,'xs'),h('span',{text:u.username||'已删除账号'})),
    h('div',{class:'track'},widthFill(u.tokens/max,'c1')),h('div',{class:'val num',text:compact(u.tokens)})))):empty('data','暂无用量','',true));
  }
 }
 function drawHealth(){
  const p=P.health;if(!p||!stats)return;
  const t=stats.totals;
  if(!t.calls)return setBody(p,empty('data','暂无调用记录','有调用后可查看成功率与延迟。',true));
  const ok=1-t.failureRate;
  setBody(p,h('div',{class:'health'},h('div',{class:'health-g'},gauge({value:ok,label:'成功率',text:(ok*100).toFixed(1)+'%',cls:ok>=0.98?'good':ok>=0.95?'warn':'bad',size:190})),
   h('div',{class:'health-stats'},h('div',null,h('b',{class:'num',text:ms(stats.latency.p50)}),h('span',{text:'P50'})),
    h('div',null,h('b',{class:'num',text:ms(stats.latency.p95)}),h('span',{text:'P95'})),
    h('div',null,h('b',{class:'num',text:fmt(t.failed)}),h('span',{text:'失败'}))),
   stats.byError.length?h('div',{class:'err-mini'},stats.byError.slice(0,3).map(e=>h('div',null,h('i',{class:'sw s-bad'}),h('span',{text:ERROR_TEXT[e.code]||e.code||'未知'}),h('span',{class:'mono faint',text:e.code||''}),h('b',{class:'num',text:fmt(e.count)})))):null));
 }
 function drawRanking(){
  const p=P.ranking;if(!p||!stats)return;
  const top=stats.byUser.slice(0,8),total=Math.max(1,stats.totals.tokens);
  if(!top.length)return setBody(p,empty('data','这段时间还没有用量',''));
  setBody(p,h('table',{class:'rank-table'},h('thead',null,h('tr',null,h('th',{text:'#'}),h('th',{text:'账号'}),h('th',{text:'Token'}),h('th',{text:'占比'}),h('th',{text:'失败率'}))),
   h('tbody',null,top.map((u,i)=>h('tr',{on:{click:()=>u.username&&go('users/'+encodeURIComponent(u.username))}},
    h('td',null,h('span',{class:'rank-no'+(i<3?' podium':''),text:String(i+1)})),
    h('td',null,h('div',{class:'who'},avatar(u.userId,'sm'),h('b',{class:'ellipsis',text:u.username||'已删除账号'}))),
    h('td',{class:'num',text:compact(u.tokens)}),
    h('td',null,h('div',{class:'row'},meter(u.tokens/total,'accent'),h('span',{class:'muted num',text:pct(u.tokens/total,0)}))),
    h('td',{class:'num'},h('span',{class:u.failureRate>=0.05?'badge bad':'muted',text:pct(u.failureRate)})))))));
 }
 let prevDaily=null;
 async function fetchStats(){
  const version=++requestVersion;
  for(const k of ['trend','mix','hourly','health','ranking'])if(P[k]&&stats)P[k].body.classList.add('fade-in');
  try{
   const [st,us]=await Promise.all([load('/v1/admin/stats?days='+days),load('/v1/admin/usage?days='+Math.min(90,days*2))]);
   if(!ctx.isCurrent()||version!==requestVersion)return;
   stats=st;
   // 上期逐日：取 2×days 的逐日数据的前半段
   prevDaily=us.daily.length===days*2?us.daily.slice(0,days):null;
   drawKpi();drawTrend();drawMix();drawHourly();drawHealth();drawRanking();
  }catch(x){
   if(!ctx.isCurrent()||version!==requestVersion)return;
   for(const k of ['trend','mix','hourly','health','ranking'])if(P[k])setBody(P[k],alertBar(x.message,fetchStats));
   if(P.kpi)P.kpi.replaceChildren(h('div',{class:'kpi'},alertBar(x.message,fetchStats)));
  }
 }
 async function fetchSide(){
  try{
   const [q,a,biz]=await Promise.all([load('/v1/admin/quotas'),load('/v1/admin/audit?limit=7'),load('/v1/admin/billing/summary').catch(()=>null)]);
   if(!ctx.isCurrent())return;
   if(P.biz){if(biz)drawBiz(biz);else P.biz.replaceChildren(alertBar('暂时无法读取订阅状态',fetchSide));}
   if(P.quota){
    const list=q.items.filter(x=>x.usageRate>=0.8&&x.enabled);
    P.quota.body.classList.add('col');
    const foot=h('div',{class:'quota-foot'},h('div',null,h('b',{class:'num',text:String(q.items.filter(x=>x.usageRate>=1&&x.enabled).length)}),h('span',{text:'已用尽'})),
     h('div',null,h('b',{class:'num',text:String(q.items.filter(x=>x.quotaOverride!=null).length)}),h('span',{text:'自定义额度'})),
     h('div',null,h('b',{class:'num',text:compact(q.defaultDailyTokens)}),h('span',{text:'默认 / 日'})));
    // 团队：余额不足 / 即将到期 / 已过期，排在账号预警前面
    const teamItems=(biz?.alerts||[]).slice(0,4).map(t=>{
     const rate=t.monthlyGrant>0?Math.max(0,t.total)/t.monthlyGrant:0,expired=t.status==='expired',days=t.expiresAt?Math.ceil((t.expiresAt-Date.now())/86400000):null;
     return h('div',{class:'warn-item',role:'button',tabindex:'0',on:{click:()=>go('teams/'+t.teamId)}},
      avatar(t.teamId,'sm'),h('div',{class:'grow'},h('div',{class:'row'},h('b',{class:'ellipsis grow',text:t.name}),
       h('small',{class:'muted num',text:t.lowBalance?'剩 '+compact(t.total)+' / '+compact(t.monthlyGrant)+' 次':(t.planName||'')})),t.lowBalance?meter(rate,'bad'):meter(1,expired?'bad':'warn')),
      h('span',{class:'pct num '+(expired||t.total<=0?'bad':'warn'),text:expired?'已过期':t.expiring?(days<=0?'今日到期':days+' 天到期'):'余额低'}));
    });
    const userItems=list.slice(0,Math.max(0,5-teamItems.length)).map(u=>h('div',{class:'warn-item',role:'button',tabindex:'0',on:{click:()=>go('users/'+encodeURIComponent(u.username))}},
     avatar(u.userId,'sm'),h('div',{class:'grow'},h('div',{class:'row'},h('b',{class:'ellipsis grow',text:u.username}),h('small',{class:'muted num',text:compact(u.todayTokens)+' / '+compact(u.dailyTokens)})),meter(u.usageRate)),
     h('span',{class:'pct num '+(u.usageRate>=1?'bad':'warn'),text:pct(Math.min(u.usageRate,9.99),0)})));
    setBody(P.quota,teamItems.length||userItems.length?h('div',{class:'feed'},teamItems,userItems):empty('clear','没有需要关注的账号或团队','',true),foot);
   }
   if(P.activity){
    setBody(P.activity,a.entries.length?h('div',{class:'feed'},a.entries.map(e=>{
     const [verb,ic,tone]=ACTIONS[e.action]||[e.action,'info',''];
     return h('div',{class:'feed-item'},h('span',{class:'ico-chip '+tone},icon(ic,'sm')),
      h('p',null,h('b',{text:e.adminUsername||'管理员'}),' '+verb+' ',h('b',{text:auditTarget(e)}),detailText(e)?h('span',{class:'muted',text:' '+detailText(e)}):null),
      h('small',{title:new Date(e.at).toLocaleString('zh-CN'),text:ago(e.at)}));
    })):empty('data','还没有管理操作','',true));
   }
  }catch(x){
   if(!ctx.isCurrent())return;
   for(const k of ['quota','activity'])if(P[k])setBody(P[k],alertBar(x.message,fetchSide));
   if(P.biz)P.biz.replaceChildren(alertBar(x.message,fetchSide));
  }
 }
 function drawBiz(b){
  const p=P.biz,go2=f=>()=>go('teams/'+f);
  const kpi=(ic,tone,label,[v,u],sub,href)=>h('button',{class:'kpi link',type:'button',on:{click:go2(href)}},h('span',{class:'ico-chip '+tone},icon(ic)),h('span',{class:'k-label',text:label}),
   h('div',{class:'k-value'},v,u?h('small',{text:u}):null),h('div',{class:'k-foot'},sub));
  p.replaceChildren(h('div',{class:'business-head'},h('h2',{text:'团队与订阅'}),h('a',{class:'text-action',href:'#teams'},'查看团队',icon('chevron-right','sm'))),
   kpi('building-2','accent','活跃团队',[fmt(b.activeTeams),'个'],h('span',{class:'k-sub'},'试用 ',h('b',{text:String(b.trialTeams)}),' · 共 ',h('b',{text:String(b.teams)})),'live'),
   kpi('zap','c2','本月算力消耗（次）',compactParts(b.monthConsumed),h('span',{class:'k-sub'},'本月发放 ',h('b',{text:compact(b.monthGranted)})),'all'),
   kpi('calendar-clock','warn','即将到期团队',[fmt(b.expiringTeams),'个'],h('span',{class:'k-sub'},b.expiringDays+' 天内 · 已过期 ',h('b',{text:String(b.expiredTeams)})),'expiring'),
   kpi('wallet','bad','余额不足团队',[fmt(b.lowBalanceTeams),'个'],h('span',{class:'k-sub',text:'剩余低于每期算力 '+Math.round(b.lowBalanceRatio*100)+'%'}),'low'));
 }
 fetchStats();fetchSide();

}
function widthFill(r,cls){const i=h('div',{class:'fill grow-x '+cls});i.style.width=Math.max(1,r*100)+'%';return i;}
export function detailText(e){
 const d=e.detail||{};
 if(e.action==='quota.set')return (d.previous==null?'默认':compact(d.previous))+' → '+compact(d.dailyTokens);
 if(e.action==='quota.clear')return '恢复默认';
 if(e.action==='user.create')return d.role==='admin'?'（管理员）':'（操作员）';
 return bizDetail(e);
}

// 额度：默认额度说明 + 使用率分布 + 额度配置表（行内直接编辑，回车保存 / Esc 取消）。
import {h,icon,avatar,fmt,compact,pct,ago,when} from '../dom.js';
import {api,load,invalidate,userPath} from '../api.js';
import {panel,seg,toast,skLines,empty,alertBar,meter} from '../ui.js';
import {barChart} from '../charts.js';

export function render(ctx){
 const {page,go}=ctx;
 const st={filter:'all',editing:null};
 let data=null;
 const summary=h('section',{class:'panel kpi-band span-12','aria-label':'额度概况'},skLines(2));
 const dist=panel({title:'今日使用率分布',sub:'账号数',cls:'span-5'},skLines(5));
 const rules=panel({title:'额度规则',cls:'span-7'},skLines(5));
 const tableBox=h('div',{class:'table-wrap'},skLines(8));
 const tbl=panel({title:'额度配置',sub:'点每日上限即可修改；留空恢复默认',cls:'span-12',bodyCls:'flush',
  tools:seg([['all','全部'],['warn','≥ 80%'],['custom','自定义'],['default','默认']],'all',v=>{st.filter=v;draw();},'筛选')},tableBox);
 page.append(h('div',{class:'grid'},summary,dist,rules,tbl));

 async function fetch(fresh){
  if(fresh)invalidate();
  try{data=await load('/v1/admin/quotas',{fresh});if(ctx.isCurrent())draw();}
  catch(x){if(ctx.isCurrent())tableBox.replaceChildren(alertBar(x.message,()=>fetch(true)));}
 }
 function draw(){
  const items=data.items,on=items.filter(x=>x.enabled);
  const used=on.reduce((a,b)=>a+b.todayTokens,0),cap=on.reduce((a,b)=>a+b.dailyTokens,0);
  const kpi=(ic,tone,label,val,unit,foot)=>h('div',{class:'kpi'},h('span',{class:'ico-chip '+tone},icon(ic)),h('span',{class:'k-label',text:label}),h('div',{class:'k-value'},val,unit?h('small',{text:unit}):null),h('div',{class:'k-foot'},foot));
  summary.replaceChildren(
   kpi('coins','accent','默认每日额度',compact(data.defaultDailyTokens),'Token',h('span',{class:'muted',text:'未单独设置的账号使用此值'})),
   kpi('gauge','c3','今日总用量',compact(used),'/ '+compact(cap),h('div',{class:'grow'},meter(cap?used/cap:0,'accent'))),
   kpi('triangle-alert','warn','接近上限',String(on.filter(x=>x.usageRate>=0.8&&x.usageRate<1).length),'个',h('span',{class:'muted',text:'今日使用率 80%–99%'})),
   kpi('circle-alert','bad','已用尽',String(on.filter(x=>x.usageRate>=1).length),'个',h('span',{class:'muted',text:'当日请求会被拒绝，次日 0 点重置'})));
  // 使用率分布直方图
  const bins=[[0,0.2,'<20%'],[0.2,0.4,'20–40%'],[0.4,0.6,'40–60%'],[0.6,0.8,'60–80%'],[0.8,1,'80–99%'],[1,Infinity,'≥100%']];
  const counts=bins.map(([a,b])=>on.filter(x=>x.usageRate>=a&&x.usageRate<b).length);
  dist.body.replaceChildren(barChart({labels:bins.map(b=>b[2]),values:counts,height:190,cls:'c1',fmtY:v=>String(Math.round(v)),highlight:counts.length-1,altCls:'bad',
   tipRows:i=>[{cls:i===5?'bad':'c1',label:'账号',value:counts[i]+' 个'}]}));
  rules.body.replaceChildren(h('div',{class:'kv'},
   h('div',null,h('span',{text:'计量'}),h('b',{text:'每账号每日 Token（输入 + 输出）'})),
   h('div',null,h('span',{text:'重置时间'}),h('b',{text:'每天 0 点（北京时间）'})),
   h('div',null,h('span',{text:'默认额度'}),h('b',{text:fmt(data.defaultDailyTokens)+' / 日'})),
   h('div',null,h('span',{text:'可设范围'}),h('b',{text:'0 – 100,000,000'})),
   h('div',null,h('span',{text:'设为 0'}),h('b',{text:'禁止该账号使用 AI'})),
   h('div',null,h('span',{text:'生效'}),h('b',{text:'保存后立即生效'}))));
  let list=items;
  if(st.filter==='warn')list=list.filter(x=>x.usageRate>=0.8);
  else if(st.filter==='custom')list=list.filter(x=>x.quotaOverride!=null);
  else if(st.filter==='default')list=list.filter(x=>x.quotaOverride==null);
  if(!list.length){tableBox.replaceChildren(empty(st.filter==='warn'?'clear':'search',st.filter==='warn'?'没有接近上限的账号':'没有符合条件的账号',''));return;}
  tableBox.replaceChildren(h('table',{class:'table'},
   h('thead',null,h('tr',null,h('th',{text:'账号'}),h('th',{text:'每日上限'}),h('th',{text:'来源'}),h('th',{text:'今日使用'}),h('th',{text:'近 7 日峰值'}),h('th',{text:'最近修改'}),h('th',{class:'r',text:''}))),
   h('tbody',null,list.map(row))));
 }
 function row(u){
  const editing=st.editing===u.userId;
  let cell;
  if(editing){
   const input=h('input',{class:'input',type:'text',inputmode:'numeric',value:u.quotaOverride??'',placeholder:'默认 '+compact(data.defaultDailyTokens),'aria-label':u.username+' 每日额度'});
   const save=async()=>{
    const raw=input.value.replace(/[,\s]/g,'');
    const v=raw===''?null:/^\d{1,9}$/.test(raw)&&Number(raw)<=100000000?Number(raw):NaN;
    if(Number.isNaN(v)){input.classList.add('invalid');input.title='请输入 0–100,000,000 的整数';input.focus();return;}
    try{await api(userPath(u.username,'quota'),{json:{dailyTokens:v}});toast(v===null?'已恢复 '+u.username+' 的默认额度':'已将 '+u.username+' 的每日额度设为 '+fmt(v));st.editing=null;fetch(true);ctx.refreshBadges?.();}
    catch(e){toast(e.message,'error');}
   };
   input.addEventListener('keydown',e=>{if(e.key==='Enter')save();if(e.key==='Escape'){e.stopPropagation();st.editing=null;draw();}});
   cell=h('div',{class:'inline-edit'},input,h('button',{class:'icon-btn sm',type:'button','aria-label':'保存',on:{click:save}},icon('check')),h('button',{class:'icon-btn sm',type:'button','aria-label':'取消',on:{click:()=>{st.editing=null;draw();}}},icon('x')));
   setTimeout(()=>input.focus());
  }else cell=h('button',{class:'quota-val num',type:'button',title:'点击修改',on:{click:()=>{st.editing=u.userId;draw();}}},u.dailyTokens===0?'0（已禁用）':fmt(u.dailyTokens),icon('sliders-horizontal','sm'));
  return h('tr',null,
   h('td',null,h('div',{class:'who'},avatar(u.userId,'sm'),h('div',null,h('b',{text:u.username}),h('small',{text:(u.role==='admin'?'管理员':'操作员')+(u.enabled?'':' · 已停用')})))),
   h('td',null,cell),
   h('td',null,h('span',{class:'badge'+(u.quotaOverride!=null?' admin':''),text:u.quotaOverride!=null?'自定义':'默认'})),
   h('td',null,h('div',{class:'usage-cell'},h('div',{class:'row'},h('b',{class:'num',text:compact(u.todayTokens)}),h('span',{class:'num '+(u.usageRate>=1?'badge bad':u.usageRate>=0.8?'badge warn':'muted'),text:pct(Math.min(u.usageRate,9.99),0)})),meter(u.usageRate))),
   h('td',null,h('div',{class:'usage-cell'},h('div',{class:'row'},h('span',{class:'num',text:compact(u.peak7dTokens)}),h('span',{class:'muted num',text:pct(Math.min(u.peak7dRate,9.99),0)})),meter(u.peak7dRate,'accent'))),
   h('td',null,u.updatedAt?h('div',null,h('div',{title:when(u.updatedAt),text:ago(u.updatedAt)}),h('small',{class:'muted',text:u.updatedBy?'由 '+u.updatedBy:''})):h('span',{class:'faint',text:'—'})),
   h('td',{class:'r'},h('button',{class:'btn sm ghost',type:'button',on:{click:()=>go('users/'+encodeURIComponent(u.username))}},'详情',icon('chevron-right','sm'))));
 }
 fetch(false);
}

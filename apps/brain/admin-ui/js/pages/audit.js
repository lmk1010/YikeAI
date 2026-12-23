// 审计：按天分组的时间线；按操作类型 / 管理员 / 目标账号筛选；右侧为操作构成与管理员活跃度。
import {auditTarget,bizDetail} from '../dom.js';
import {h,icon,avatar,fmt,compact,ago,when,clock,dayLabel,bjDay,ACTIONS,ACTION_NAME,debounce} from '../dom.js';
import {load,invalidate} from '../api.js';
import {panel,setBody,skLines,empty,alertBar,pager} from '../ui.js';
import {donut} from '../charts.js';

const SIZE=30;
export function render(ctx){
 const {page,go}=ctx;
 const st={action:'all',admin:'all',q:'',page:1};
 let entries=[];
 const actionSel=h('select',{class:'select','aria-label':'操作类型'},h('option',{value:'all',text:'全部操作'}),Object.entries(ACTION_NAME).map(([v,l])=>h('option',{value:v,text:l})));
 const adminSel=h('select',{class:'select','aria-label':'管理员'},h('option',{value:'all',text:'全部管理员'}));
 const q=h('input',{class:'input',type:'search',placeholder:'目标账号','aria-label':'目标账号'});
 actionSel.addEventListener('change',()=>{st.action=actionSel.value;st.page=1;draw();});
 adminSel.addEventListener('change',()=>{st.admin=adminSel.value;st.page=1;draw();});
 q.addEventListener('input',debounce(()=>{st.q=q.value.trim().toLowerCase();st.page=1;draw();},150));
 const count=h('span',{class:'muted'});
 const tl=h('div',null,skLines(10)),foot=h('div');
 const main=panel({cls:'span-8 rows-2',bodyCls:'flush'},h('div',{class:'toolbar'},actionSel,adminSel,h('div',{class:'input-icon'},icon('search'),q),h('span',{class:'spacer'}),count,
  h('button',{class:'icon-btn',type:'button','aria-label':'刷新',title:'刷新',on:{click:()=>fetch(true)}},icon('refresh-cw'))),h('div',{class:'panel-body'},tl),foot);
 const mix=panel({title:'操作构成',sub:'最近 500 条',cls:'span-4 self-start'},skLines(5));
 const admins=panel({title:'管理员',sub:'操作次数',cls:'span-4 self-start'},skLines(4));
 page.append(h('div',{class:'grid'},main,mix,admins));

 async function fetch(fresh){
  if(fresh)invalidate();
  try{entries=(await load('/v1/admin/audit?limit=500',{fresh})).entries;if(!ctx.isCurrent())return;side();draw();}
  catch(x){if(ctx.isCurrent())tl.replaceChildren(alertBar(x.message,()=>fetch(true)));}
 }
 function side(){
  const names=[...new Set(entries.map(e=>e.adminUsername||e.adminUserId))];
  adminSel.replaceChildren(h('option',{value:'all',text:'全部管理员'}),names.map(n=>h('option',{value:n,text:n})));
  adminSel.value=names.includes(st.admin)?st.admin:'all';
  const by=new Map();for(const e of entries)by.set(e.action,(by.get(e.action)||0)+1);
  const cls={'user.create':'c1','user.enable':'c3','user.disable':'c8','user.revoke':'c4','user.reset_password':'c7','quota.set':'c2','quota.clear':'c5'};
  setBody(mix,entries.length?donut({items:[...by].sort((a,b)=>b[1]-a[1]).map(([a,n])=>({label:ACTION_NAME[a]||a,value:n,cls:cls[a]||'muted'})),center:{big:fmt(entries.length),small:'条记录'},size:168,fmt}):empty('data','暂无记录','',true));
  const ad=new Map();for(const e of entries){const k=e.adminUsername||e.adminUserId;const a=ad.get(k)||ad.set(k,{n:0,last:0,id:e.adminUserId}).get(k);a.n++;a.last=Math.max(a.last,e.at);}
  setBody(admins,ad.size?h('div',{class:'feed'},[...ad].sort((a,b)=>b[1].n-a[1].n).map(([name,a])=>h('div',{class:'feed-item'},avatar(a.id,'sm'),h('p',null,h('b',{text:name}),h('br'),h('small',{text:'最近 '+ago(a.last)})),h('b',{class:'num',text:fmt(a.n)+' 次'})))):empty('data','暂无记录','',true));
 }
 function draw(){
  let list=entries;
  if(st.action!=='all')list=list.filter(e=>e.action===st.action);
  if(st.admin!=='all')list=list.filter(e=>(e.adminUsername||e.adminUserId)===st.admin);
  if(st.q)list=list.filter(e=>auditTarget(e).toLowerCase().includes(st.q));
  count.textContent=fmt(list.length)+' 条';
  if(!list.length){tl.replaceChildren(entries.length?empty('search','没有符合条件的记录','换个筛选条件'):empty('data','还没有管理操作','新建账号、改额度等操作都会记录在这里'));foot.replaceChildren();return;}
  const view=list.slice((st.page-1)*SIZE,st.page*SIZE);
  const out=[];let day=null,box=null;const today=bjDay(Date.now());
  for(const e of view){
   const d=bjDay(e.at);
   if(d!==day){day=d;out.push(h('div',{class:'tl-day',text:d===today?'今天':d===today-1?'昨天':dayLabel(e.at)}));box=h('div',{class:'tl'});out.push(box);}
   const [verb,ic,tone]=ACTIONS[e.action]||[e.action,'info',''];
   const tags=detailTags(e);
   box.append(h('div',{class:'tl-item'},h('span',{class:'ico-chip '+tone},icon(ic,'sm')),
    h('div',{class:'tl-card'},avatar(e.adminUserId,'sm'),h('div',{class:'grow'},
     h('p',null,h('b',{text:e.adminUsername||'管理员'}),' '+verb+' ',e.targetUsername?h('a',{href:'#users/'+encodeURIComponent(e.targetUsername),text:e.targetUsername}):e.detail?.teamId?h('a',{href:'#teams/'+e.detail.teamId,text:auditTarget(e)}):h('b',{text:auditTarget(e)})),
     tags.length?h('div',{class:'tags'},tags):null),
     h('time',{title:when(e.at),datetime:new Date(e.at).toISOString(),text:clock(e.at)+' · '+ago(e.at)}))));
  }
  tl.replaceChildren(...out);
  foot.replaceChildren(pager(list.length,st.page,SIZE,n=>{st.page=n;draw();}));
 }
 void go;
 fetch(false);
}
function detailTags(e){
 const d=e.detail||{},t=[];
 if(e.action==='quota.set')t.push(h('span',{class:'badge admin',text:(d.previous==null?'默认':compact(d.previous))+' → '+(d.dailyTokens===0?'0（禁用）':compact(d.dailyTokens))}));
 if(e.action==='quota.clear')t.push(h('span',{class:'badge',text:(d.previous==null?'—':compact(d.previous))+' → 默认'}));
 if(e.action==='user.create')t.push(h('span',{class:'badge'+(d.role==='admin'?' admin':''),text:d.role==='admin'?'管理员':'操作员'}));
 const b=bizDetail(e);if(b&&!t.length)t.push(h('span',{class:'badge',text:b}));
 return t;
}

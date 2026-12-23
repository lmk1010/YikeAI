// 账号详情抽屉：30 天趋势、用途构成、额度设置、强制下线 / 重置密码 / 停用启用、审计历史。
import {h,icon,avatar,fmt,compact,pct,ms,ago,when,shortDate,PURPOSE,ACTIONS,TEAM_ROLE} from './dom.js';
import {api,load,invalidate,userPath} from './api.js';
import {drawer,toast,modal,confirmBox,skChart,skLines,alertBar,meter,empty} from './ui.js';
import {areaChart} from './charts.js';

export function openUserDrawer(username,{me,onChange}={}){
 const d=drawer({label:'账号详情 '+username,onClose:()=>{if(location.hash.startsWith('#users/'))history.replaceState(null,'','#users');}});
 const refresh=async(fresh)=>{
  d.head.replaceChildren(h('div',{class:'sk avatar lg'}),h('div',{class:'grow'},h('div',{class:'sk sk-line'})),closeBtn());
  d.body.replaceChildren(skLines(2),skChart(200),skLines(5));
  let data;
  try{data=await load(userPath(username,'stats')+'?days=30',{fresh});}
  catch(x){d.body.replaceChildren(alertBar(x.message,()=>refresh(true)));if(x.status===404)d.body.append(empty('search','账号不存在',''));return;}
  draw(data);
 };
 const closeBtn=()=>h('button',{class:'icon-btn',type:'button','aria-label':'关闭',on:{click:()=>d.close()}},icon('x'));
 const changed=()=>{invalidate();onChange?.();refresh(true);};

 function draw(x){
  const u=x.user,self=me&&u.id===me.id,t=x.totals;
  d.head.replaceChildren(avatar(u.id,'lg'),h('div',{class:'grow'},h('h2',{text:u.username}),h('div',{class:'meta'},
   h('span',{class:'badge'+(u.role==='admin'?' admin':''),text:u.role==='admin'?'管理员':'操作员'}),
   h('span',{class:'badge '+(u.enabled?'good':'bad')},h('i',{class:'dot'}),u.enabled?'启用':'停用'),
   h('span',{class:'badge'},u.activeSessions?u.activeSessions+' 个会话在线':'不在线'),
   u.team?h('a',{class:'badge c7',href:'#teams/'+u.team.id},icon('building-2','sm'),u.team.name+' · '+(TEAM_ROLE[u.team.role]||u.team.role)):h('span',{class:'badge warn',text:'未加入团队'}),
   self?h('span',{class:'badge warn',text:'当前登录'}):null)),closeBtn());
  const daily=x.daily;
  const sec=(title,...kids)=>h('section',{class:'drawer-sec'},h('h4',null,...[].concat(title)),...kids);
  // 额度
  const limit=u.dailyTokens,rate=limit>0?u.todayTokens/limit:(u.todayTokens?1:0);
  const qInput=h('input',{class:'input',type:'text',inputmode:'numeric',placeholder:compact(x.defaultDailyTokens)+'（默认）',value:u.quotaOverride??null,'aria-label':'每日 Token 额度'});
  const qMsg=h('span',{class:'field-msg'});
  const parse=()=>{const v=qInput.value.replace(/[,\s]/g,'');if(v==='')return null;return /^\d{1,9}$/.test(v)&&Number(v)<=100000000?Number(v):NaN;};
  qInput.addEventListener('input',()=>{const v=parse();qInput.classList.toggle('invalid',Number.isNaN(v));qMsg.className='field-msg'+(Number.isNaN(v)?' err':'');qMsg.textContent=Number.isNaN(v)?'请输入 0–100,000,000 的整数':v===0?'设为 0 将禁止该账号使用 AI':v!=null?'约 '+compact(v)+' / 日':'';});
  const saveQ=h('button',{class:'btn primary sm',type:'button',text:'保存',on:{click:async()=>{
   const v=parse();if(Number.isNaN(v)||v===null){qInput.focus();qInput.dispatchEvent(new Event('input'));return;}
   saveQ.disabled=true;
   try{await api(userPath(u.username,'quota'),{json:{dailyTokens:v}});toast('已将 '+u.username+' 的每日额度设为 '+fmt(v));changed();}
   catch(e){toast(e.message,'error');}finally{saveQ.disabled=false;}
  }}});
  const clearQ=h('button',{class:'btn sm',type:'button',text:'恢复默认',disabled:u.quotaOverride==null,on:{click:async()=>{
   try{await api(userPath(u.username,'quota'),{json:{dailyTokens:null}});toast('已恢复 '+u.username+' 的默认额度');changed();}catch(e){toast(e.message,'error');}
  }}});
  const presets=h('div',{class:'row'},[50000,100000,200000,500000].map(v=>h('button',{class:'chip-btn',type:'button',text:compact(v),on:{click:()=>{qInput.value=String(v);qInput.dispatchEvent(new Event('input'));}}})));
  // 操作
  const act=(ic,text,cls,fn,dis,title)=>h('button',{class:'btn '+cls,type:'button',disabled:dis,title:title||null,on:{click:fn}},icon(ic,'sm'),text);
  const selfTip=self?'不能对当前登录的账号执行':null;
  const actions=h('div',{class:'action-grid'},
   act('power','强制下线','',()=>confirmBox({title:'强制下线 '+u.username+'？',text:'该账号所有设备上的登录会立即失效，需要重新登录。',okText:'强制下线',iconName:'power',
    onSubmit:async()=>{await api(userPath(u.username,'revoke'),{method:'POST'});toast(u.username+' 已强制下线');changed();}}),self,selfTip),
   act('key-round','重置密码','',()=>resetPassword(u,changed),self,selfTip),
   u.enabled?act('user-x','停用账号','danger-ghost',()=>confirmBox({title:'停用 '+u.username+'？',text:'停用后该账号无法登录，所有设备立即下线。可随时重新启用。',okText:'停用',iconName:'user-x',
    onSubmit:async()=>{await api(userPath(u.username,'disable'),{method:'POST'});toast(u.username+' 已停用');changed();}}),self,selfTip)
    :act('user-check','启用账号','',async()=>{try{await api(userPath(u.username,'enable'),{method:'POST'});toast(u.username+' 已启用');changed();}catch(e){toast(e.message,'error');}}));
  const pTotal=Math.max(1,x.byPurpose.reduce((a,b)=>a+b.tokens,0));
  d.body.replaceChildren(
   h('div',{class:'mini-kpis'},h('div',null,h('span',{text:'30 天 Token'}),h('b',{class:'num',text:compact(t.tokens)})),h('div',null,h('span',{text:'调用'}),h('b',{class:'num',text:fmt(t.calls)})),
    h('div',null,h('span',{text:'失败率'}),h('b',{class:'num',text:pct(t.failureRate)})),h('div',null,h('span',{text:'P95 延迟'}),h('b',{class:'num',text:ms(x.latency.p95)}))),
   sec('30 天趋势',t.calls?areaChart({labels:daily.map(r=>r.date),series:[{name:'Token',values:daily.map(r=>r.tokens),cls:'accent'}],height:190,xLabel:shortDate,
    fmtTip:(v,i)=>fmt(v)+' · '+fmt(daily[i].calls)+' 次'}):empty('data','30 天内没有用量','',true)),
   t.calls?sec('用途构成',h('div',{class:'hbars'},x.byPurpose.map((p,i)=>h('div',{class:'hbar'},h('div',{class:'lbl'},h('i',{class:'sw s-c'+(i+1)}),h('span',{text:PURPOSE[p.purpose]})),
    h('div',{class:'track'},fill(p.tokens/pTotal,'c'+(i+1))),h('div',{class:'val num'},compact(p.tokens),h('small',{text:fmt(p.calls)+' 次'})))))):null,
   sec(['每日额度',h('span',{class:'spacer'}),h('span',{class:'badge'+(u.quotaOverride!=null?' admin':''),text:u.quotaOverride!=null?'自定义':'默认'})],
    h('div',{class:'quota-box'},
     h('div',{class:'row'},h('span',{class:'muted',text:'今日已用'}),h('b',{class:'num',text:fmt(u.todayTokens)}),h('span',{class:'muted',text:'/ '+fmt(limit)}),h('span',{class:'grow'}),h('b',{class:'num',text:pct(Math.min(rate,9.99),0)})),
     meter(rate,null),
     h('div',{class:'row'},qInput,saveQ,clearQ),presets,qMsg)),
   sec('账号操作',actions,self?h('p',{class:'muted',text:'修改自己的密码请用右上角「修改密码」'}):null),
   sec('账号信息',h('div',{class:'kv'},h('div',null,h('span',{text:'所属团队'}),u.team?h('b',null,h('a',{href:'#teams/'+u.team.id,text:u.team.name}),' · '+(TEAM_ROLE[u.team.role]||u.team.role)):h('b',{class:'muted',text:'未加入（无法使用 AI）'})),
    h('div',null,h('span',{text:'创建时间'}),h('b',{text:when(u.createdAt)})),h('div',null,h('span',{text:'最近登录'}),h('b',{text:u.lastLoginAt?when(u.lastLoginAt)+'（'+ago(u.lastLoginAt)+'）':'从未登录'})),
    h('div',null,h('span',{text:'账号 ID'}),h('b',{class:'mono',text:u.id})))),
   sec('审计历史',x.audit.length?h('div',{class:'feed'},x.audit.slice(0,12).map(e=>{const [verb,ic,tone]=ACTIONS[e.action]||[e.action,'info',''];
    return h('div',{class:'feed-item'},h('span',{class:'ico-chip '+tone},icon(ic,'sm')),h('p',null,h('b',{text:e.adminUsername||'管理员'}),' '+verb+' ',h('b',{text:e.targetUsername||''})),h('small',{title:when(e.at),text:ago(e.at)}));}))
    :h('p',{class:'muted',text:'还没有针对该账号的管理操作'})));
 }
 refresh(false);
 return d;
}
function fill(r,cls){const i=h('div',{class:'fill grow-x '+cls});i.style.width=Math.max(1,r*100)+'%';return i;}
export function resetPassword(u,done){
 modal({title:'重置 '+u.username+' 的密码',iconName:'key-round',okText:'重置密码',lead:'重置后该账号所有设备立即下线，请通过安全渠道把新密码告知本人。',fields:[
  {name:'password',label:'新密码',type:'password',autocomplete:'new-password',meter:true,hint:'12–128 个字符',validate:v=>v.length<12?'至少 12 个字符':v.length>128?'不超过 128 个字符':''},
  {name:'confirm',label:'再次输入',type:'password',autocomplete:'new-password',dependsOn:'password',validate:(v,a)=>v!==a.password?'两次输入不一致':'',okText:'一致'}],
  onSubmit:async v=>{await api(userPath(u.username,'password'),{json:{password:v.password}});toast('已重置 '+u.username+' 的密码');done?.();}});
}

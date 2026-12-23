// 账号：搜索、角色 / 状态筛选、排序、分页、批量操作；点行打开详情抽屉；新建账号模态框（即时校验）。
import {h,icon,avatar,fmt,compact,pct,ago,when,debounce,TEAM_ROLE} from '../dom.js';
import {api,load,invalidate,userPath} from '../api.js';
import {panel,seg,toggle,toast,modal,confirmBox,pager,skLines,empty,alertBar,meter,popover,menuItem} from '../ui.js';
import {sparkline} from '../charts.js';
import {openUserDrawer,resetPassword} from '../user-drawer.js';

const SIZE=10;
export function render(ctx){
 const {page,me}=ctx;
 const st={q:'',role:'all',status:'all',sort:'weekTokens',dir:-1,page:1,sel:new Set()};
 let data=null,spark=new Map();
 const chips=h('div',{class:'stat-chips'});
 const search=h('input',{class:'input',type:'search',placeholder:'搜索用户名','aria-label':'搜索用户名'});
 search.addEventListener('input',debounce(()=>{st.q=search.value.trim().toLowerCase();st.page=1;draw();},150));
 const createBtn=h('button',{class:'btn primary',type:'button',dataset:{act:'create'},on:{click:create}},icon('user-plus','sm'),'新建账号');
 const head=h('div',{class:'toolbar'},chips,h('span',{class:'spacer'}),
  h('button',{class:'btn',type:'button',title:'刷新',on:{click:()=>fetch(true)}},icon('refresh-cw','sm'),'刷新'),createBtn);
 const filters=h('div',{class:'toolbar'},h('div',{class:'input-icon'},icon('search'),search),
  seg([['all','全部角色'],['admin','管理员'],['operator','操作员']],'all',v=>{st.role=v;st.page=1;draw();},'角色'),
  seg([['all','全部状态'],['on','启用'],['off','停用'],['online','在线']],'all',v=>{st.status=v;st.page=1;draw();},'状态'));
 const bulk=h('div',{class:'bulk-bar',hidden:true});
 const tableBox=h('div',{class:'table-wrap'},skLines(8));
 const foot=h('div');
 const p=panel({cls:'span-12',bodyCls:'flush'},head,filters,bulk,tableBox,foot);
 page.append(p);

 async function fetch(fresh){
  if(fresh)invalidate();
  try{
   const [u,g]=await Promise.all([load('/v1/admin/users',{fresh}),load('/v1/admin/usage?days=7',{fresh})]);
   if(!ctx.isCurrent())return;
   data=u;spark=new Map();
   const idx=new Map(g.daily.map((d,i)=>[d.date,i]));
   for(const r of g.byUserDay){const a=spark.get(r.userId)||spark.set(r.userId,new Array(g.daily.length).fill(0)).get(r.userId);a[idx.get(r.date)]=r.tokens;}
   draw();
   if(ctx.arg){const a=ctx.arg;ctx.arg=null;openDrawer(a);}
  }catch(x){if(ctx.isCurrent())tableBox.replaceChildren(alertBar(x.message,()=>fetch(true)));}
 }
 const openDrawer=name=>openUserDrawer(name,{me,onChange:()=>fetch(true)});

 function rows(){
  let list=data.users;
  if(st.q)list=list.filter(u=>u.username.includes(st.q));
  if(st.role!=='all')list=list.filter(u=>u.role===st.role);
  if(st.status==='on')list=list.filter(u=>u.enabled);else if(st.status==='off')list=list.filter(u=>!u.enabled);else if(st.status==='online')list=list.filter(u=>u.activeSessions>0);
  const k=st.sort;
  return [...list].sort((a,b)=>{const x=a[k]??-1,y=b[k]??-1;return (typeof x==='string'?x.localeCompare(y):x-y)*st.dir||a.username.localeCompare(b.username);});
 }
 function draw(){
  const all=data.users;
  chips.replaceChildren(
   h('div',{class:'stat-chip'},h('b',{class:'num',text:String(all.length)}),'个账号'),
   h('div',{class:'stat-chip'},h('b',{class:'num',text:String(all.filter(u=>u.enabled).length)}),'启用'),
   h('div',{class:'stat-chip'},h('b',{class:'num',text:String(all.filter(u=>u.activeSessions>0).length)}),'在线'),
   h('div',{class:'stat-chip'},h('b',{class:'num',text:String(all.filter(u=>u.role==='admin').length)}),'管理员'));
  const list=rows(),pages=Math.max(1,Math.ceil(list.length/SIZE));
  if(st.page>pages)st.page=pages;
  const view=list.slice((st.page-1)*SIZE,st.page*SIZE);
  for(const id of [...st.sel])if(!all.some(u=>u.id===id))st.sel.delete(id);
  drawBulk();
  if(!list.length){tableBox.replaceChildren(st.q||st.role!=='all'||st.status!=='all'?empty('search','没有符合条件的账号','换个关键词或清除筛选'):empty('data','还没有账号','点右上角「新建账号」'));foot.replaceChildren();return;}
  const allSel=view.length&&view.every(u=>st.sel.has(u.id));
  const selAll=h('input',{class:'check',type:'checkbox','aria-label':'全选本页',checked:allSel});
  selAll.addEventListener('change',()=>{for(const u of view){if(u.id===me.id)continue;if(selAll.checked)st.sel.add(u.id);else st.sel.delete(u.id);}draw();});
  const th=(label,key,cls='')=>{
   const e=h('th',{class:(key?'sortable ':'')+cls,'aria-sort':key&&st.sort===key?(st.dir>0?'ascending':'descending'):null},label,key?icon(st.sort===key?(st.dir>0?'arrow-up':'arrow-down'):'arrow-up-down'):null);
   if(key)e.addEventListener('click',()=>{if(st.sort===key)st.dir=-st.dir;else{st.sort=key;st.dir=key==='username'?1:-1;}draw();});
   return e;
  };
  tableBox.replaceChildren(h('table',{class:'table'},
   h('thead',null,h('tr',null,h('th',{class:'cell-col'},selAll),th('账号','username'),th('角色'),th('团队'),th('状态'),th('今日用量','todayTokens'),th('近 7 日','weekTokens'),th('最近登录','lastLoginAt'),th('会话','activeSessions','r'),th('',null,'r'))),
   h('tbody',null,view.map(u=>row(u)))));
  foot.replaceChildren(pager(list.length,st.page,SIZE,n=>{st.page=n;draw();}));
 }
 function row(u){
  const self=u.id===me.id,limit=u.dailyTokens,rate=limit>0?u.todayTokens/limit:(u.todayTokens?1:0);
  const cb=h('input',{class:'check',type:'checkbox','aria-label':'选择 '+u.username,checked:st.sel.has(u.id),disabled:self,title:self?'不能批量操作当前登录的账号':null});
  cb.addEventListener('click',e=>e.stopPropagation());
  cb.addEventListener('change',()=>{if(cb.checked)st.sel.add(u.id);else st.sel.delete(u.id);draw();});
  const sw=toggle(u.enabled,async(on,b)=>{
   if(self){toast('不能停用当前登录的账号','error');return;}
   const run=async()=>{await api(userPath(u.username,on?'enable':'disable'),{method:'POST'});toast(u.username+(on?' 已启用':' 已停用'));fetch(true);};
   if(on){b.disabled=true;try{await run();}catch(e){toast(e.message,'error');b.disabled=false;}}
   else confirmBox({title:'停用 '+u.username+'？',text:'停用后该账号无法登录，所有设备立即下线。',okText:'停用',iconName:'user-x',onSubmit:run});
  },(u.enabled?'停用 ':'启用 ')+u.username);
  if(self)sw.disabled=true;
  const more=h('button',{class:'icon-btn sm',type:'button','aria-label':'更多操作'},icon('ellipsis'));
  more.addEventListener('click',e=>{e.stopPropagation();popover(more,(el,close)=>{
   el.append(menuItem('user-round','查看详情',()=>{close();openDrawer(u.username);}),
    menuItem('power','强制下线',()=>{close();if(self)return toast('不能对当前登录的账号执行','error');confirmBox({title:'强制下线 '+u.username+'？',text:'该账号所有设备上的登录会立即失效。',okText:'强制下线',iconName:'power',onSubmit:async()=>{await api(userPath(u.username,'revoke'),{method:'POST'});toast(u.username+' 已强制下线');fetch(true);}});}),
    menuItem('key-round','重置密码',()=>{close();if(self)return toast('修改自己的密码请用右上角「修改密码」','error');resetPassword(u,()=>fetch(true));}));
  });});
  const wk=spark.get(u.id)||new Array(7).fill(0);
  return h('tr',{class:'clickable'+(st.sel.has(u.id)?' selected':''),on:{click:()=>openDrawer(u.username)}},
   h('td',{class:'cell-col'},cb),
   h('td',null,h('div',{class:'who'},avatar(u.id),h('div',null,h('b',{text:u.username}),h('small',{class:'mono',text:u.id.slice(0,8)+(self?' · 你':'')})))),
   h('td',null,h('span',{class:'badge'+(u.role==='admin'?' admin':''),text:u.role==='admin'?'管理员':'操作员'})),
   h('td',null,u.team?h('a',{class:'team-cell',href:'#teams/'+u.team.id,on:{click:e=>e.stopPropagation()}},h('b',{class:'ellipsis',text:u.team.name}),h('small',{class:'muted',text:TEAM_ROLE[u.team.role]||u.team.role}))
    :h('span',{class:'badge warn',title:'未加入团队的账号无法使用 AI',text:'未加入团队'})),
   h('td',null,h('div',{class:'row'},sw,h('span',{class:u.enabled?'':'muted',text:u.enabled?'启用':'停用'}))),
   h('td',null,h('div',{class:'usage-cell'},h('div',{class:'row'},h('b',{class:'num',text:compact(u.todayTokens)}),h('span',{class:'muted num',text:limit?pct(Math.min(rate,9.99),0)+' / '+compact(limit):'已禁用'})),meter(rate))),
   h('td',null,h('div',{class:'row'},sparkline(wk,u.weekTokens?'accent':'muted',{w:96,h:28}),h('span',{class:'num',text:compact(u.weekTokens)}))),
   h('td',{title:when(u.lastLoginAt)},h('span',{class:u.lastLoginAt?'':'muted',text:ago(u.lastLoginAt)})),
   h('td',{class:'r num'},u.activeSessions?h('span',{class:'badge good'},h('i',{class:'dot'}),String(u.activeSessions)):h('span',{class:'faint',text:'0'})),
   h('td',{class:'r'},h('div',{class:'row'},more)));
 }
 function drawBulk(){
  const n=st.sel.size;bulk.hidden=!n;if(!n)return;
  const targets=()=>data.users.filter(u=>st.sel.has(u.id)&&u.id!==me.id);
  const batch=(label,action,danger)=>h('button',{class:'btn sm'+(danger?' danger-ghost':''),type:'button',text:label,on:{click:()=>{
   const list=targets();
   confirmBox({title:label+' '+list.length+' 个账号？',text:list.map(u=>u.username).join('、'),okText:label,danger:!!danger,iconName:action==='enable'?'user-check':action==='revoke'?'power':'user-x',
    onSubmit:async()=>{let ok=0,fail=0;for(const u of list){try{await api(userPath(u.username,action),{method:'POST'});ok++;}catch{fail++;}}
     st.sel.clear();toast(label+'完成：成功 '+ok+' 个'+(fail?'，失败 '+fail+' 个':''),fail?'error':'ok');fetch(true);}});
  }}});
  bulk.replaceChildren(icon('check','sm'),h('span',{text:'已选 '+n+' 个账号'}),h('span',{class:'spacer'}),batch('启用','enable'),batch('强制下线','revoke'),batch('停用','disable',true),
   h('button',{class:'btn sm ghost',type:'button',text:'取消选择',on:{click:()=>{st.sel.clear();draw();}}}));
 }
 async function create(){
  const names=new Set((data?.users||[]).map(u=>u.username));
  let teams=[];try{teams=(await load('/v1/admin/teams')).teams.filter(t=>t.status!=='expired');}catch{}
  const seatText=t=>t.seats.limit==null?'账号不限':'账号 '+t.seats.used+' / '+t.seats.limit+(t.seats.used>=t.seats.limit?'（已满）':'');
  modal({title:'新建账号',iconName:'user-plus',okText:'创建账号',wide:true,fields:[
   {name:'username',label:'用户名',placeholder:'如 chen.xiaomei',hint:'3–48 位小写字母、数字、点、下划线或短横线',okText:'可以使用',
    validate:v=>{v=v.trim().toLowerCase();return !v?'请输入用户名':!/^[a-z0-9]/.test(v)?'首字符需为字母或数字':!/^[a-z0-9][a-z0-9._-]*$/.test(v)?'只能包含字母、数字、点、下划线、短横线':v.length<3?'至少 3 位':v.length>48?'不超过 48 位':names.has(v)?'该用户名已存在':'';}},
   {name:'role',label:'后台角色',type:'select',value:'operator',options:[['operator','操作员 — 使用易客工作台'],['admin','管理员 — 可进入本后台']]},
   {name:'teamId',label:'所属团队',type:'select',half:true,value:teams[0]?.id||'',options:[...teams.map(t=>[t.id,t.name+' · '+(t.planName||'')+' · '+seatText(t)]),['','暂不加入（无法使用 AI）']]},
   {name:'teamRole',label:'团队角色',type:'select',half:true,value:'agent',options:Object.entries(TEAM_ROLE)},
   {name:'password',label:'初始密码',type:'password',autocomplete:'new-password',meter:true,hint:'12–128 个字符，请提醒本人登录后修改',validate:v=>v.length<12?'至少 12 个字符':v.length>128?'不超过 128 个字符':''},
   {name:'confirm',label:'再次输入初始密码',type:'password',autocomplete:'new-password',dependsOn:'password',validate:(v,a)=>v!==a.password?'两次输入不一致':'',okText:'一致'}],
   onSubmit:async v=>{const username=v.username.trim().toLowerCase();await api('/v1/admin/users',{json:{username,password:v.password,role:v.role,teamId:v.teamId||null,teamRole:v.teamRole}});toast('已创建账号 '+username);fetch(true);}});
 }
 fetch(false);
}

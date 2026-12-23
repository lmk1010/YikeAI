// 易客后台入口（ES module）：登录、外壳（侧栏 / 顶栏 / 搜索 / 通知 / 主题 / 个人菜单）、路由。
// 安全约定见 js/dom.js 与 js/api.js：不拼接 HTML、不设 style 属性、令牌只在 sessionStorage、只访问同源接口。
import {h,clear,icon,avatar,ago,fmt,pct,bjDay,debounce,ACTIONS,compact,auditTarget} from './js/dom.js';
import {api,load,invalidate,token,setUnauthorizedHandler} from './js/api.js';
import * as prefs from './js/prefs.js';
import {toast,modal,popover,menuItem} from './js/ui.js';

const PAGES={
 overview:{title:'概览',group:'监控',icon:'layout-dashboard',load:()=>import('./js/pages/overview.js')},
 usage:{title:'用量分析',group:'监控',icon:'chart-spline',load:()=>import('./js/pages/usage.js')},
 users:{title:'账号',group:'管理',icon:'users',load:()=>import('./js/pages/users.js')},
 quota:{title:'额度',group:'管理',icon:'gauge',load:()=>import('./js/pages/quota.js')},
 audit:{title:'审计',group:'管理',icon:'scroll-text',load:()=>import('./js/pages/audit.js')},
 teams:{title:'团队',group:'商业',icon:'building-2',load:()=>import('./js/pages/teams.js')},
 plans:{title:'套餐',group:'商业',icon:'package',load:()=>import('./js/pages/plans.js')},
 ledger:{title:'算力流水',group:'商业',icon:'receipt-text',load:()=>import('./js/pages/ledger.js')},
 rules:{title:'计费规则',group:'商业',icon:'calculator',load:()=>import('./js/pages/rules.js')},
 settings:{title:'设置',group:'系统',icon:'settings',load:()=>import('./js/pages/settings.js')},
};

const root=document.getElementById('root');
let me=null,renderSeq=0;
prefs.apply();

// ---------- 登录 ----------
function showLogin(message){
 me=null;invalidate();
 const fieldErr=h('p',{class:'access-error',id:'access-message',role:'alert',text:message==='已退出登录'?'':message||''});
 const notice=h('p',{class:'access-notice',role:'status',text:message==='已退出登录'?message:''});
 const user=h('input',{class:'access-input',id:'access-user',type:'text',name:'username',autocomplete:'username',autocapitalize:'none',required:true,minlength:3,maxlength:48,placeholder:'请输入账号',spellcheck:'false','aria-describedby':'access-message'});
 const pw=h('input',{class:'access-input',id:'access-password',name:'password',type:'password',autocomplete:'current-password',required:true,minlength:12,maxlength:128,placeholder:'请输入密码','aria-describedby':'access-message access-caps'});
 const eye=h('button',{class:'access-eye',type:'button','aria-label':'显示密码','aria-pressed':'false',title:'显示密码',on:{click:()=>{
  const show=pw.type==='password';pw.type=show?'text':'password';eye.setAttribute('aria-pressed',String(show));eye.title=show?'隐藏密码':'显示密码';eye.setAttribute('aria-label',eye.title);eye.replaceChildren(icon(show?'eye-off':'eye'));
 }}},icon('eye'));
 const caps=h('small',{class:'access-caps',id:'access-caps',hidden:true,text:'大写锁定已开启'});
 const syncCaps=e=>{caps.hidden=!e.getModifierState?.('CapsLock');};
 pw.addEventListener('keyup',syncCaps);pw.addEventListener('keydown',syncCaps);pw.addEventListener('blur',()=>{caps.hidden=true;});
 const action=h('span',{text:'登录'});
 const btn=h('button',{class:'access-submit',type:'submit'},action,icon('chevron-right'));
 const form=h('form',{class:'access-form',autocomplete:'on','aria-labelledby':'access-heading',on:{submit:async e=>{
  e.preventDefault();if(btn.disabled)return;
  fieldErr.textContent='';notice.textContent='';
  if(user.value.trim().length<3||pw.value.length<12){fieldErr.textContent='请输入用户名和至少 12 位的密码';return;}
  btn.disabled=true;action.textContent='正在登录';form.setAttribute('aria-busy','true');
  try{
   const r=await api('/v1/login',{json:{username:user.value.trim(),password:pw.value},auth:false});
   pw.value='';token.set(r.token);await enter();
  }catch(x){fieldErr.textContent=x.status===401?'账号或密码不正确，请重试。':x.message;}
  finally{btn.disabled=false;action.textContent='登录';form.removeAttribute('aria-busy');}
 }}},
  h('div',{class:'access-heading'},h('h1',{id:'access-heading',text:'登录易客后台'}),h('p',{text:'使用管理员账号登录'})),
  h('div',{class:'access-field'},h('label',{for:'access-user',text:'账号'}),user),
  h('div',{class:'access-field'},h('label',{for:'access-password',text:'密码'}),h('div',{class:'access-password'},pw,eye),caps),
  fieldErr,notice,btn);
 const mode=h('button',{class:'access-theme',type:'button','aria-label':'切换明暗外观',title:'切换明暗外观',on:{click:()=>prefs.set('theme',prefs.resolvedTheme()==='dark'?'light':'dark')}},icon('moon','access-moon'),icon('sun','access-sun'));
 clear(root).append(h('main',{class:'access-page'},
  h('aside',{class:'access-panel','aria-label':'易客 AI'},
   h('div',{class:'access-brand'},h('img',{src:'/admin/assets/logo.webp',alt:'',width:32,height:32}),h('b',{text:'易客'}),h('span',{text:'控制台'})),
   h('div',{class:'access-art','aria-hidden':'true'}),
   h('div',{class:'access-panel-copy'},
    h('p',{class:'access-eyebrow',text:'易客 AI · 电商客服智能体'}),
    h('h2',null,'把每位顾客，',h('br',null),'都接成回头客。'))),
  h('section',{class:'access-side'},
   h('header',{class:'access-top'},mode),
   h('div',{class:'access-body'},form),
   h('p',{class:'access-foot',text:'© 2026 易客 AI'}))));
 // Do not open the phone keyboard or jump past the artwork on first paint.
 if(matchMedia('(pointer: fine)').matches)user.focus({preventScroll:true});
}
setUnauthorizedHandler(showLogin);

async function enter(){
 try{me=(await api('/v1/admin/me')).user;}
 catch(x){
  if(x.status===403){await api('/v1/logout',{method:'POST'}).catch(()=>{});token.clear();showLogin('该账号不是管理员，无法进入后台');return;}
  if(x.status!==401)showLogin(x.message);return;
 }
 buildShell();route();
}

// ---------- 外壳 ----------
let els={};
let unsubPrefs=null,disposeShell=null;
const PAGE_COPY={
 overview:['运营概览','团队用量、服务表现与订阅状态。'],usage:['用量分析','查看调用与 Token 的变化，按账号或店铺核对明细。'],
 users:['账号管理','管理成员、角色与登录状态。'],quota:['账号额度','查看今日用量，调整账号的每日限额。'],
 audit:['操作审计','按时间追溯管理操作和变更记录。'],teams:['团队管理','查看团队套餐、成员与剩余算力。'],
 plans:['订阅套餐','对比各套餐的权益、容量与价格。'],ledger:['算力流水','核对发放、消耗、加购与调整明细。'],
 rules:['计费规则','配置服务计费方式，预估每次调用的算力成本。'],settings:['控制台设置','调整外观与概览布局，查看系统参数。'],
};
function buildShell(){
 unsubPrefs?.();disposeShell?.();
 const events=new AbortController();
 disposeShell=()=>events.abort();
 const nav=h('nav',{class:'nav','aria-label':'主导航'});
 let group='';
 for(const [key,p] of Object.entries(PAGES)){
  if(p.group!==group){group=p.group;nav.append(h('div',{class:'nav-group',text:group}));}
  nav.append(h('a',{href:'#'+key,dataset:{page:key},title:p.title},icon(p.icon),h('span',{text:p.title}),key==='quota'||key==='teams'?h('b',{class:'count',dataset:{for:key},hidden:true}):null));
 }
 const collapse=h('button',{class:'collapse-btn',type:'button',on:{click:()=>{prefs.set('collapsed',!prefs.get('collapsed'));syncCollapse();}}});
 const side=h('aside',{class:'side',id:'console-sidebar'},nav,h('div',{class:'side-foot'},collapse));
 // 顶栏：品牌 + 站点导航 + 搜索 + 通知 / 主题 / 个人菜单
 const title=h('h1',{id:'page-title'}),intro=h('p');
 const search=h('input',{class:'input',type:'search',placeholder:'搜索账号…',role:'combobox','aria-label':'搜索账号','aria-autocomplete':'list','aria-expanded':'false',autocomplete:'off',spellcheck:'false'});
 const searchBox=h('div',{class:'top-search'},h('div',{class:'input-icon'},icon('search'),search),h('kbd',{text:'/'}));
 wireSearch(search,searchBox,events.signal);
 const bellCount=h('span',{class:'dot-count',hidden:true});
 const bell=h('button',{class:'icon-btn',type:'button','aria-label':'通知',title:'通知'},icon('bell'),bellCount);
 bell.addEventListener('click',()=>openNotifications(bell));
 const themeBtn=h('button',{class:'icon-btn',type:'button','aria-label':'切换深浅色',title:'切换深浅色',on:{click:()=>{prefs.set('theme',prefs.resolvedTheme()==='dark'?'light':'dark');}}});
 const meBtn=h('button',{class:'me-btn',type:'button','aria-haspopup':'menu','aria-label':'个人菜单'},avatar(me.id,'sm'),h('div',{class:'who'},h('b',{text:me.username}),h('small',{text:'管理员'})),icon('chevron-down','sm'));
 meBtn.addEventListener('click',()=>popover(meBtn,(el,close)=>{
  el.append(h('div',{class:'pop-head'},h('div',{class:'who'},avatar(me.id),h('div',null,h('b',{text:me.username}),h('small',{text:'管理员 · 本次登录仅在此标签页有效'})))),h('hr'),
   menuItem('user-round','个人信息',()=>{close();profile();}),menuItem('key-round','修改密码',()=>{close();changePassword();}),h('hr'),
   menuItem('log-out','退出登录',()=>{close();logout();},true));
 }));
 const menuBtn=h('button',{class:'icon-btn menu-btn',type:'button','aria-label':'打开导航','aria-controls':'console-sidebar','aria-expanded':'false',on:{click:()=>setMenu(!shell.classList.contains('nav-open'))}},icon('menu'));
 const smallSearch=h('button',{class:'icon-btn small-search',type:'button','aria-label':'搜索账号','aria-expanded':'false',on:{click:()=>{setSearch(!shell.classList.contains('search-open'));}}},icon('search'));
 const page=h('section',{class:'page',id:'page','aria-labelledby':'page-title'});
 const tools=h('div',{class:'lead-tools'}),lead=h('header',{class:'page-lead'},h('div',{class:'lead-copy'},title,intro),tools);
 const shell=h('div',{class:'shell'},
  h('header',{class:'topbar'},menuBtn,
   h('a',{class:'topbar-brand',href:'#overview','aria-label':'易客控制台首页'},h('img',{src:'/admin/assets/logo.webp',alt:'',width:30,height:30}),h('b',{text:'易客'}),h('span',{class:'brand-edition',text:'控制台'})),
   h('nav',{class:'topbar-nav','aria-label':'站点导航'},h('a',{href:'#overview','aria-current':'page',text:'管理控制台'}),h('a',{href:'/',target:'_blank',rel:'noopener',text:'官网'})),
   searchBox,h('div',{class:'top-actions'},smallSearch,bell,themeBtn,meBtn)),
  h('div',{class:'workbench'},side,h('div',{class:'main'},lead,page)),
  h('div',{class:'scrim nav-scrim',on:{click:()=>setMenu(false)}}));
 function setMenu(open,restore=true){shell.classList.toggle('nav-open',open);menuBtn.setAttribute('aria-expanded',String(open));menuBtn.setAttribute('aria-label',open?'关闭导航':'打开导航');if(open)nav.querySelector('[aria-current]')?.focus();else if(restore&&document.activeElement&&side.contains(document.activeElement))menuBtn.focus();}
 function setSearch(open){shell.classList.toggle('search-open',open);smallSearch.setAttribute('aria-expanded',String(open));if(open)search.focus();else if(document.activeElement===search)smallSearch.focus();}
 document.addEventListener('keydown',e=>{if(e.key==='Escape'){if(shell.classList.contains('nav-open'))setMenu(false);if(shell.classList.contains('search-open'))setSearch(false);}},{signal:events.signal});
 clear(root).append(shell);
 els={shell,nav,title,intro,tools,page,bellCount,themeBtn,collapse,search,setMenu,setSearch};
 syncCollapse();syncTheme();refreshBadges();
 unsubPrefs=prefs.onChange(k=>{if(k==='theme')syncTheme();if(k==='collapsed')syncCollapse();});
}
function syncCollapse(){
 const c=prefs.get('collapsed');els.shell.classList.toggle('collapsed',c);
 els.collapse.replaceChildren(icon(c?'panel-left-open':'panel-left-close'),h('span',{text:c?'展开侧栏':'收起侧栏'}));
 els.collapse.setAttribute('aria-label',c?'展开侧栏':'收起侧栏');
 els.collapse.setAttribute('title',c?'展开侧栏':'收起侧栏');
}
function syncTheme(){els.themeBtn.replaceChildren(icon(prefs.resolvedTheme()==='dark'?'sun':'moon'));}

// ---------- 路由：#page 或 #users/用户名、#teams/团队 id ----------
window.addEventListener('hashchange',()=>{if(me)route();});
async function route(){
 const [key,arg]=(location.hash.slice(1)||'overview').split('/');
 const name=PAGES[key]?key:'overview',p=PAGES[name];
 els.setMenu(false,false);els.setSearch(false);
 for(const a of els.nav.querySelectorAll('a')){if(a.dataset.page===name)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current');}
 els.title.textContent=PAGE_COPY[name][0];els.intro.textContent=PAGE_COPY[name][1];document.title=p.title+' · 易客后台';
 els.shell.dataset.route=name;els.tools.replaceChildren();
 const seq=++renderSeq;
 const mod=await p.load();
 if(seq!==renderSeq)return;
 const page=clear(els.page);
 mod.render({page,leadTools:els.tools,me,arg:arg?decodeURIComponent(arg):null,go,refreshBadges,isCurrent:()=>seq===renderSeq});
 if(!arg)window.scrollTo({top:0,behavior:'instant'});
}
function go(hash){if(location.hash==='#'+hash)route();else location.hash=hash;}

// ---------- 全局搜索：账号 ----------
function wireSearch(input,box,signal){
 let results=[],active=0,pop=null,request=0;
 const close=()=>{request++;pop?.remove();pop=null;results=[];input.setAttribute('aria-expanded','false');input.removeAttribute('aria-controls');input.removeAttribute('aria-activedescendant');};
 const sync=()=>{if(!pop||!results.length)return;[...pop.children].forEach((c,i)=>{c.classList.toggle('active',i===active);c.setAttribute('aria-selected',String(i===active));});input.setAttribute('aria-activedescendant','account-option-'+active);};
 const show=debounce(async()=>{
  const q=input.value.trim().toLowerCase();
  close();if(!q||document.activeElement!==input)return;const id=request;
  let users=[];try{users=(await load('/v1/admin/users')).users;}catch{return;}
  if(id!==request||!input.isConnected||input.value.trim().toLowerCase()!==q||document.activeElement!==input)return;
  results=users.filter(u=>u.username.includes(q)).slice(0,8);active=0;
  pop=h('div',{class:'pop search-pop',role:'listbox',id:'account-options','aria-label':'匹配的账号'});
  if(!results.length)pop.append(h('div',{class:'item muted',text:'没有匹配的账号'}));
  results.forEach((u,i)=>pop.append(h('button',{class:'item',id:'account-option-'+i,type:'button',role:'option',tabindex:'-1',on:{mousedown:e=>e.preventDefault(),click:()=>pick(u)}},
   avatar(u.id,'sm'),h('div',{class:'grow'},h('b',{class:'ellipsis',text:u.username}),h('small',{class:'muted',text:(u.role==='admin'?'管理员':'操作员')+' · 今日 '+fmt(u.todayTokens)+' token'})),
   h('span',{class:'badge '+(u.enabled?'good':'bad'),text:u.enabled?'启用':'停用'}))));
  box.append(pop);input.setAttribute('aria-controls','account-options');input.setAttribute('aria-expanded','true');sync();
 },120);
 const pick=u=>{input.value='';close();input.blur();go('users/'+encodeURIComponent(u.username));};
 input.addEventListener('input',show);
 input.addEventListener('blur',()=>setTimeout(()=>{if(document.activeElement!==input)close();},120));
 input.addEventListener('keydown',e=>{
  if(e.key==='Escape'&&pop){e.preventDefault();e.stopPropagation();close();return;}
  if(!pop||!results.length)return;
  if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();active=(active+(e.key==='ArrowDown'?1:-1)+results.length)%results.length;sync();}
  if(e.key==='Enter'){e.preventDefault();pick(results[active]);}
 });
 document.addEventListener('keydown',e=>{if(e.key==='/'&&input.isConnected&&!/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName)&&!document.querySelector('.modal-wrap,.drawer')){e.preventDefault();if(matchMedia('(max-width:767px)').matches)els.setSearch(true);else input.focus();}},{signal});
}

// ---------- 通知：额度预警、团队到期 / 余额不足、失败率异常、最近审计 ----------
async function notifications(){
 const [q,a,st,biz]=await Promise.all([load('/v1/admin/quotas'),load('/v1/admin/audit?limit=30'),load('/v1/admin/stats?days=7'),load('/v1/admin/billing/summary').catch(()=>null)]);
 const todayStart=(bjDay(Date.now()))*86400000-8*3600000,items=[];
 for(const t of biz?.alerts||[]){
  const href='teams/'+t.teamId;
  if(t.status==='expired')items.push({at:todayStart+3,ic:'calendar-clock',tone:'bad',parts:['团队 ',[t.name,1],' 套餐已过期'],href,label:'今日 · 订阅'});
  else if(t.expiring)items.push({at:todayStart+3,ic:'calendar-clock',tone:'warn',parts:['团队 ',[t.name,1],' 将于 '+Math.max(0,Math.ceil((t.expiresAt-Date.now())/86400000))+' 天内到期'],href,label:'今日 · 订阅'});
  if(t.lowBalance&&t.status!=='expired')items.push({at:todayStart+3,ic:'wallet',tone:t.total<=0?'bad':'warn',parts:['团队 ',[t.name,1],t.total<=0?' AI 算力已用完':' AI 算力仅剩 '+compact(t.total)+' 次'],href,label:'今日 · 算力'});
 }
 for(const u of q.items.filter(x=>x.usageRate>=0.8&&x.enabled))
  items.push({at:todayStart+1,ic:u.usageRate>=1?'circle-alert':'triangle-alert',tone:u.usageRate>=1?'bad':'warn',parts:[[u.username,1],u.usageRate>=1?' 今日额度已用尽':' 今日额度已用 '+pct(u.usageRate,0)],href:'quota',label:'今日 · 额度'});
 const today=st.daily.at(-1),prevRate=st.previous.failureRate;
 if(today&&today.calls>=20&&today.failureRate>Math.max(0.03,prevRate*1.3))
  items.push({at:todayStart+2,ic:'activity',tone:'bad',parts:['今日失败率 ',[pct(today.failureRate),1],'，高于上周期 '+pct(prevRate)],href:'usage',label:'今日 · 异常'});
 for(const e of a.entries.slice(0,12)){
  const [verb,ic,tone]=ACTIONS[e.action]||[e.action,'info',''];
  items.push({at:e.at,ic,tone,parts:[[e.adminUsername||'管理员',1],' '+verb+' ',[auditTarget(e),1]],href:'audit'});
 }
 return items.sort((x,y)=>y.at-x.at);
}
async function refreshBadges(){
 try{
  const [items,q]=await Promise.all([notifications(),load('/v1/admin/quotas')]);
  const unread=items.filter(i=>i.at>prefs.get('seenAt')).length;
  els.bellCount.hidden=!unread;els.bellCount.textContent=unread>9?'9+':String(unread);
  const warn=q.items.filter(x=>x.usageRate>=0.8&&x.enabled).length,c=els.nav.querySelector('.count[data-for=quota]');
  c.hidden=!warn;c.textContent=String(warn);
  const biz=await load('/v1/admin/billing/summary').catch(()=>null),tc=els.nav.querySelector('.count[data-for=teams]');
  const n=biz?biz.alerts.length:0;tc.hidden=!n;tc.textContent=String(n);
 }catch{}
}
async function openNotifications(bell){
 const seen=prefs.get('seenAt');
 const p=popover(bell,(el,close)=>{
  const list=h('div',{class:'notif-list'},h('div',{class:'sk sk-line'}),h('div',{class:'sk sk-line'}),h('div',{class:'sk sk-line'}));
  el.classList.add('notif-pop');
  el.append(h('div',{class:'pop-head'},h('span',{text:'通知'}),h('button',{class:'btn sm ghost',type:'button',text:'查看审计',on:{click:()=>{close();go('audit');}}})),list);
  notifications().then(items=>{
   list.replaceChildren(...(items.length?items:[]).map(i=>h('div',{class:'notif'+(i.at>seen?' unread':''),on:{click:()=>{close();go(i.href);}}},
    h('span',{class:'ico-chip '+i.tone},icon(i.ic,'sm')),
    h('div',null,h('p',null,i.parts.map(x=>Array.isArray(x)?h('b',{text:x[0]}):x)),h('small',{text:i.label||ago(i.at)})))));
   if(!items.length)list.append(h('div',{class:'empty sm'},h('img',{src:'/admin/assets/empty/empty-clear.webp',alt:'',width:104,height:100}),h('b',{text:'一切正常'})));
   prefs.set('seenAt',Date.now());refreshBadges();
  }).catch(x=>list.replaceChildren(h('div',{class:'alert',text:x.message})));
 },{align:'right'});
 return p;
}

// ---------- 个人信息、修改密码、退出 ----------
function profile(){
 modal({title:'个人信息',iconName:'user-round',okText:'关闭',onSubmit:async()=>{},extra:h('div',{class:'kv'},
  h('div',null,h('span',{text:'用户名'}),h('b',{text:me.username})),h('div',null,h('span',{text:'角色'}),h('b',{text:'管理员'})),
  h('div',null,h('span',{text:'账号 ID'}),h('b',{class:'mono',text:me.id})),h('div',null,h('span',{text:'会话'}),h('b',{text:'仅当前标签页，关闭即失效'})))});
}
function changePassword(){
 modal({title:'修改密码',iconName:'key-round',okText:'保存新密码',fields:[
  {name:'oldPassword',label:'当前密码',type:'password',autocomplete:'current-password',validate:v=>v?'':'请输入当前密码'},
  {name:'newPassword',label:'新密码',type:'password',autocomplete:'new-password',meter:true,hint:'12–128 个字符，保存后其他设备的登录会被注销',
   validate:(v,all)=>v.length<12?'至少 12 个字符':v.length>128?'不超过 128 个字符':v===all.oldPassword?'不能与当前密码相同':''},
  {name:'confirm',label:'再次输入新密码',type:'password',autocomplete:'new-password',dependsOn:'newPassword',validate:(v,all)=>v!==all.newPassword?'两次输入不一致':'',okText:'一致'}],
  onSubmit:async v=>{await api('/v1/password',{json:{oldPassword:v.oldPassword,newPassword:v.newPassword}});toast('密码已修改');}});
}
async function logout(){
 try{await api('/v1/logout',{method:'POST'});}catch{}
 token.clear();location.hash='';showLogin('已退出登录');
}

if(token.get())enter();else showLogin();

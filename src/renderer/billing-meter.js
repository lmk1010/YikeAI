'use strict';
// 易客云 AI 算力：侧栏底部显示「AI 算力 剩余 xx%」与到期时间（点开看明细），以及计费提示弹窗（余额不足 / 电脑数已满 / 功能未开通）与「去充值」。
// 只展示主进程推来的数据（cloud-billing.js summarize 的白名单字段），全部用 textContent 输出；客户端不做任何扣费判断。
// 本地模式（离线演示、本机开发账号）主进程返回 enabled=false，本模块不显示任何东西。
(()=>{
 const api=window.yike;
 if(!api?.billingStatus)return;
 const CYCLE={month:'月付',year:'年付'};
 const STATUS={trial:'体验中',active:'有效',expired:'已到期',paused:'已暂停'};
 let state={enabled:false,snapshot:null};
 const el=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!=null)n.textContent=String(text);return n;};
 const fmt=n=>Number.isFinite(n)?n.toLocaleString('zh-CN'):'—';
 const pad=n=>String(n).padStart(2,'0');
 const date=t=>{if(!Number.isFinite(t))return '长期有效';const d=new Date(t);return d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());};
 const pctText=s=>s.unlimited?'不限':(Math.round(s.percent*10)/10)+'%';
 const limitText=u=>u?.limit==null?fmt(u?.used)+' / 不限':fmt(u.used)+' / '+fmt(u.limit);

 // ---- 侧栏底部的算力条 ----
 const meter=el('button','billing-meter');meter.type='button';meter.id='billing-meter';meter.hidden=true;
 meter.setAttribute('aria-haspopup','dialog');
 const top=el('span','billing-meter-top'),label=el('span','billing-meter-label','AI 算力'),value=el('strong','billing-meter-value');
 top.append(label,value);
 const bar=el('span','billing-meter-bar'),fill=el('span','billing-meter-fill');bar.append(fill);
 const sub=el('small','billing-meter-sub');
 meter.append(top,bar,sub);
 const footer=document.querySelector('#hub-context .hub-account');
 if(footer)footer.before(meter);

 function paint(){
  const s=state.snapshot;
  meter.hidden=!(state.enabled&&s);
  if(meter.hidden)return;
  value.textContent=s.unlimited?'不限':'剩余 '+pctText(s);
  fill.style.setProperty('--billing-pct',(s.unlimited?100:s.percent)+'%');
  meter.dataset.level=s.unlimited?'ok':s.percent<=0?'empty':s.low||s.percent<10?'low':'ok';
  sub.textContent=s.status==='expired'?'已到期 · '+date(s.expiresAt):s.plan+' · 到期 '+date(s.expiresAt);
  meter.title='AI 算力剩余 '+pctText(s)+'，'+(Number.isFinite(s.expiresAt)?date(s.expiresAt)+' 到期':'长期有效')+'。点击查看明细';
  meter.setAttribute('aria-label',meter.title);
 }

 // ---- 弹窗（明细 / 提示），用原生 dialog：打开时渠道浏览器会自动让位 ----
 function sheet(title){
  const d=el('dialog','billing-sheet');d.setAttribute('aria-label',title);
  const head=el('header','billing-sheet-head');head.append(el('h2',null,title));
  const body=el('div','billing-sheet-body'),foot=el('footer','billing-sheet-foot');
  d.append(head,body,foot);document.body.append(d);
  d.addEventListener('close',()=>d.remove());
  return {d,body,foot};
 }
 const button=(text,cls,fn)=>{const b=el('button','btn '+cls,text);b.type='button';b.addEventListener('click',fn);return b;};
 const recharge=()=>{void api.openRecharge().catch(()=>{});};

 function details(){
  const s=state.snapshot;if(!s)return;
  const {d,body,foot}=sheet('AI 算力');
  const hero=el('div','billing-hero');
  const big=el('strong','billing-hero-value',s.unlimited?'不限':pctText(s));
  const heroBar=el('span','billing-meter-bar billing-hero-bar'),heroFill=el('span','billing-meter-fill');heroBar.append(heroFill);
  heroFill.style.setProperty('--billing-pct',(s.unlimited?100:s.percent)+'%');heroBar.dataset.level=meter.dataset.level;
  hero.append(el('span','billing-hero-label','剩余算力'),big,heroBar,
   el('small','billing-hero-sub',s.unlimited?'内部账号，算力不限':'剩余 '+fmt(s.remaining)+' 次 / 本期 '+fmt(s.total)+' 次'));
  const dl=el('dl','billing-facts');
  const row=(k,v)=>{const w=el('div');w.append(el('dt',null,k),el('dd',null,v));dl.append(w);};
  row('当前版本',s.plan+(s.status&&s.status!=='active'?'（'+(STATUS[s.status]||s.status)+'）':''));
  row('计费周期',(CYCLE[s.cycle]||'')+(s.cycle==='year'?' · 全年一个次数池':' · 每月发放、月末清零'));
  row('本期截止',date(s.periodEnd));
  row('到期时间',date(s.expiresAt));
  row('店铺',limitText(s.shops));
  row('电脑登录',limitText(s.devices));
  row('员工子账号',limitText(s.subAccounts));
  row('商品学习',limitText(s.products));
  row('详情页学习',limitText(s.detailPages));
  const rule=el('p','billing-rule','每次 AI 回复扣 1 次，识别图片另扣 1 次'+(s.welcomeBilling?'，欢迎语走 AI 时扣 1 次':'')+'；会话分拣不扣。');
  body.append(hero,dl,rule);
  if(s.services?.length){
   const list=el('ul','billing-services');
   for(const x of s.services){const li=el('li');li.append(el('span',null,x.name),el('em','billing-tag '+(x.kind==='soon'?'soon':'service'),x.kind==='soon'?'即将支持':'服务项'));list.append(li);}
   body.append(el('h3',null,'套餐服务'),list);
  }
  const refresh=button('刷新','ghost',async()=>{refresh.disabled=true;try{const v=await api.billingRefresh();if(v)update(v);d.close();details();}catch{refresh.disabled=false;}});
  foot.append(refresh,button('关闭','ghost',()=>d.close()),button('去充值','primary',recharge));
  d.showModal();
 }

 function alert(a){
  if(!a?.message)return;
  for(const old of document.querySelectorAll('dialog.billing-alert'))old.close();
  const {d,body,foot}=sheet(a.title||'提示');d.classList.add('billing-alert');d.dataset.kind=a.kind||'info';d.setAttribute('role','alertdialog');
  body.append(el('p','billing-alert-text',a.message));
  const done=()=>{d.close();void api.dismissBilling().catch(()=>{});};
  foot.append(button(a.action?'稍后':'知道了','ghost',done));
  if(a.action)foot.append(button(a.action,'primary',()=>{recharge();done();}));
  d.showModal();(foot.lastElementChild)?.focus();
 }

 function update(v){if(!v)return;state={enabled:!!v.enabled,snapshot:v.snapshot||null};paint();}
 // 点开 = 设置里的「套餐与算力」页（含权限与版本对比）；没有设置页时退回明细弹窗
 meter.addEventListener('click',()=>{const nav=document.querySelector('.yk-nav [data-view=appearance]');if(window.settingsCenter&&nav){window.settingsCenter.open('plan');nav.click();window.settingsCenter.open('plan');}else details();});
 api.onBillingUpdate?.(update);
 api.onBillingAlert?.(alert);
 // 首次载入（含被锁定后重新载入的登录页）：拿当前状态；若因电脑数超限 / 被下线而锁定，再弹一次说明与「去升级」
 void api.billingStatus().then(v=>{update(v);if(v?.blocked)alert(v.blocked);else if(v?.alert&&Date.now()-v.alert.at<15000)alert(v.alert);},()=>{});
})();

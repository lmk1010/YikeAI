'use strict';
// Trusted, local app UI, not a merchant page. Every control below is backed by a real local
// preference or IPC call; features the product does not have are shown as such, never faked.
window.settingsCenter=(()=>{
 const $=id=>document.getElementById(id),root=document.documentElement,y=()=>window.yike;
 const el=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!=null)n.textContent=text;return n;};
 const button=(text,fn,cls='set-button')=>{const b=el('button',cls,text);b.type='button';b.onclick=fn;return b;};
 const NS='http://www.w3.org/2000/svg';
 const glyphs={
  plan:'M3 6.5h18v11H3zM3 10h18M7 14.5h4',
  account:'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm-7 8a7 7 0 0 1 14 0',
  team:'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7Zm-6 9a6 6 0 0 1 12 0m1-9a3 3 0 1 0-1.2-5.8M17 14.2A5.5 5.5 0 0 1 21 20',
  appearance:'M12 3a9 9 0 1 0 0 18V3Zm0 0a9 9 0 0 1 0 18',
  notify:'M6 16V11a6 6 0 1 1 12 0v5l1.5 2h-15L6 16Zm4 4a2 2 0 0 0 4 0',
  shortcuts:'M3 7h18v10H3zM7 11h.01M11 11h.01M15 11h.01M8 14h8',
  reply:'M4 5h16v11H9l-5 4V5Zm4 5h8M8 8h5',
  aftersale:'M9 4h6l1 2h3v14H5V6h3l1-2Zm0 9 2 2 4-4',
  ai:'M12 3v3m0 12v3M3 12h3m12 0h3M7 7h10v10H7zM10 10h4v4h-4z',
  channels:'M3 10h18l-2.6-5H5.6L3 10Zm2 0v9h14v-9M9 19v-5h6v5',
  data:'M4 6c0-1.7 3.6-3 8-3s8 1.3 8 3-3.6 3-8 3-8-1.3-8-3Zm0 0v12c0 1.7 3.6 3 8 3s8-1.3 8-3V6M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3',
  about:'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Zm0-10v6m0-9.5v.5',
  search:'m20 20-4.3-4.3M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14Z',
  logout:'M9.5 4H5.5A1.5 1.5 0 0 0 4 5.5v13A1.5 1.5 0 0 0 5.5 20h4M15 8l4 4-4 4m4-4H9',
  check:'m5 12 4.5 4.5L19 7',lock:'M7 11V8a5 5 0 0 1 10 0v3M5.5 11h13v9h-13z',pin:'M9 4h6l-1 6 3 3H7l3-3-1-6Zm3 9v7',ext:'M14 4h6v6M20 4l-9 9M18 14v6H4V6h6',
  play:'M8 5v14l11-7z',refresh:'M20 11a8 8 0 1 0-2.3 5.7M20 5v6h-6',
  learn:'M12 3 2 8l10 5 10-5-10-5Zm-6 8v5c0 1.7 2.7 3 6 3s6-1.3 6-3v-5M22 8v6'
 };
 function icon(name,cls='set-glyph'){const s=document.createElementNS(NS,'svg'),p=document.createElementNS(NS,'path');s.setAttribute('viewBox','0 0 24 24');s.setAttribute('aria-hidden','true');s.setAttribute('class',cls);p.setAttribute('d',glyphs[name]||'');s.append(p);return s;}
 const pages=[
  ['账号',[['account','账号与登录','账号 登录 退出 会话 过期 角色'],['plan','套餐与算力','套餐 算力 积分 次数 余额 充值 续费 升级 版本 权限 到期 电脑 子账号 店铺数']]],
  ['工作台',[['appearance','外观','主题 深色 浅色 跟随系统 间距 紧凑 侧栏'],['notify','提醒','未读 角标 程序坞 提示音 声音 通知 掉线 转人工 系统通知'],['shortcuts','快捷键','快捷键 回车 Enter 核对 搜索']]],
  ['接待规则',[['reply','AI 接待','AI 接待 起草 草稿 知识 欢迎语 避让人工 转人工规则 触发词'],['aftersale','智能工单','工单 售后 待办 退款 换货 补发 物流 地址'],['learn','自学习','自学习 话术 沉淀 候选 采用 学习']]],
  ['店铺与系统',[['channels','店铺管理','渠道 店铺 重命名 置顶 移除 恢复 添加'],['about','关于易客','版本 更新 检查 状态']]]
 ];
 const flat=pages.flatMap(([,items])=>items),known=new Set(flat.map(x=>x[0]));
 const aliases={personal:'appearance',channel:'reply',team:'account',ai:'reply',data:'about'};
 const subtitles={account:'当前登录的账号与本机登录状态。',team:'角色与可用能力。',appearance:'主题、行距与侧栏。',notify:'新消息、店铺状态和需要人工跟进时如何提醒你。',shortcuts:'键盘操作与回复核对方式。',reply:'按店铺设置 AI 接待、转人工规则、欢迎语与草稿。',aftersale:'按渠道设置售后待办的默认类型。',learn:'本机沉淀的候选话术，采用与否由你决定。',ai:'起草所用的模型与发送前的隐私处理。',channels:'工作台中的店铺与已移除的店铺。',data:'本账号保存在这台电脑上的数据。',about:'版本信息与连接状态检测。'};
 const categoryNames=[['other','其他','咨询、催单等不涉及订单变更'],['refund','退款／换货','退款、退货退款、换货'],['shipping','补发／物流','漏发补发、物流异常'],['address','修改地址','发货前改地址']];
 const roleName=r=>r==='admin'?'管理员':r==='operator'?'客服操作员':r==='demo'?'离线演示':'未提供角色';
 let current=null,section='appearance',unread=0,partial=false,gen=0,lastShops=[],infoCache=null,lastUnread=null;
 function live(){return root.dataset.authState==='authenticated'}
 const mac=()=>root.dataset.chrome==='mac'||(!root.dataset.chrome&&/Mac/.test(navigator.platform));
 // ---------- unread badge, dock badge and sound (personal preferences) ----------
 let audio=null;
 function chime(){try{audio??=new AudioContext();const t=audio.currentTime;for(const [f,at] of [[880,0],[1318.5,.11]]){const o=audio.createOscillator(),g=audio.createGain();o.type='sine';o.frequency.value=f;g.gain.setValueAtTime(0,t+at);g.gain.linearRampToValueAtTime(.12,t+at+.015);g.gain.exponentialRampToValueAtTime(.0001,t+at+.32);o.connect(g).connect(audio.destination);o.start(t+at);o.stop(t+at+.34);}}catch{}}
 function systemNotify(title,body){try{if(typeof Notification==='undefined')return;const show=()=>new Notification('易客 AI · '+title,{body,silent:!window.yikeAppearance?.sound});if(Notification.permission==='granted')show();else if(Notification.permission!=='denied')Notification.requestPermission().then(p=>{if(p==='granted')show();});}catch{}}
 // Real-time notices from the main process: store dropped / reconnected, AI handed a conversation to a person.
 window.yike?.onNotify?.(x=>{if(!live()||!x)return;const ap=window.yikeAppearance;
  if(x.type==='status'&&x.status==='dropped'){const why=typeof x.reason==='string'&&x.reason?x.reason.slice(0,40):'';const text=why?'「'+x.name+'」'+why+'，AI 已暂停接待。请在官方后台点「刷新」重新接入。':'「'+x.name+'」已掉线，正在重新连接…';if(ap?.notifyDrop)systemNotify('店铺掉线',text);document.dispatchEvent(new CustomEvent('yike:toast',{detail:{text,bad:true}}));}
  if(x.type==='status'&&x.status==='error'&&x.prev==='online'&&x.reason)document.dispatchEvent(new CustomEvent('yike:toast',{detail:{text:'「'+x.name+'」'+String(x.reason).slice(0,40)+'，AI 已暂停接待',bad:true}}));
  if(x.type==='status'&&x.status==='online'&&x.prev==='dropped')document.dispatchEvent(new CustomEvent('yike:toast',{detail:{text:'「'+x.name+'」已重新上线'}}));
  if(x.type==='handoff'){if(ap?.notifyHandoff)systemNotify('需要人工跟进','「'+x.name+'」'+(x.title?' · '+x.title:'')+'：'+x.reason);document.dispatchEvent(new CustomEvent('yike:toast',{detail:{text:'已转人工：'+(x.title||'')+'（'+x.reason+'）'}}));}
 });
 function setUnread(shops){
  const rows=Array.isArray(shops)?shops:[];lastShops=rows;
  unread=rows.reduce((sum,s)=>sum+(Array.isArray(s.conversations)?s.conversations.reduce((n,c)=>n+(Number.isFinite(c.unread)&&c.unread>0?Math.floor(c.unread):0),0):0),0);
  partial=rows.some(s=>s.ok===false);
  if(live()&&lastUnread!=null&&unread>lastUnread){if(window.yikeAppearance?.sound)chime();if(window.yikeAppearance?.notifyMessage)systemNotify('新消息','有 '+(unread-lastUnread)+' 条新的未读消息');}
  lastUnread=live()?unread:null;drawUnread();
 }
 function drawUnread(){
  const b=document.querySelector('.tabs [data-view=inbox]');if(!b)return;
  let badge=$('settings-unread-badge');if(!badge){badge=el('small','settings-unread-badge');badge.id='settings-unread-badge';b.append(badge);}
  const ap=window.yikeAppearance,show=live()&&ap.unreadBadge&&unread>0;
  badge.hidden=!show;badge.textContent=show?(unread>99?'99+':(partial?'≥':'')+unread):'';
  badge.setAttribute('aria-label',show?(partial?'至少 ':'')+unread+' 条本机未读来信':'');
  if(live())void y()?.setBadge?.(ap.dockBadge?unread:0)?.catch?.(()=>{});
 }
 // ---------- frame ----------
 // 退出登录放在设置导航底部；离开设置时把按钮放回导航栏的隐藏位（auth-shell 的点击处理绑在这个按钮上）
 let logoutBtn=null;const logoutNode=()=>logoutBtn||=$('auth-logout');
 function parkLogout(){const out=logoutNode(),home=document.querySelector('.yk-nav-foot');if(out&&home&&out.parentElement!==home)home.append(out);}
 function unmount(){gen++;const c=current;c?.abort?.abort();current=null;parkLogout();if(c?.page.isConnected)c.page.remove();}
 function open(key){key=aliases[key]||key;if(!known.has(key))return;section=key;if(current){current.body.scrollTop=0;current.box.scrollTop=0;render();}}
 function status(c,t,bad=false){if(current!==c)return;c.status.textContent=t;c.status.dataset.error=String(bad);c.status.dataset.show=String(!!t);clearTimeout(c.statusTimer);if(t&&!bad)c.statusTimer=setTimeout(()=>{if(current===c)c.status.dataset.show='false'},3200);}
 document.addEventListener('yike:settings-save-failed',()=>{if(current)status(current,'未保存。请检查本机存储后重试。',true);});
 root.addEventListener('yike:appearance-change',drawUnread);
 new MutationObserver(()=>{if(!live()){section='appearance';lastUnread=null;setUnread([]);unmount();infoCache=null;}}).observe(root,{attributes:true,attributeFilter:['data-auth-state']});
 function mount(box,ctx){
  if(current&&current.ctx.id===ctx.id&&current.ctx.shop===ctx.shop&&current.page.parentElement===box){current.ctx=ctx;return;}
  const keepScroll=current&&current.page.parentElement===box;unmount();box.replaceChildren();if(!keepScroll)box.scrollTop=0;
  const page=el('section','settings-center'),nav=el('nav','set-nav'),body=el('div','set-body');page.setAttribute('aria-labelledby','settings-title');
  nav.setAttribute('aria-label','设置分类');
  const back=button('',()=>current?.ctx.back?.(),'set-back');back.id='settings-back';back.title='返回工作台（Esc）';
  const bk=document.createElementNS(NS,'svg');bk.setAttribute('viewBox','0 0 24 24');bk.setAttribute('aria-hidden','true');bk.setAttribute('class','set-glyph');const bp=document.createElementNS(NS,'path');bp.setAttribute('d','M15 18l-6-6 6-6');bk.append(bp);back.append(bk,el('span','','返回工作台'));
  const title=el('h2','set-nav-title','设置');title.id='settings-title';
  const find=el('label','set-find'),q=el('input');q.type='search';q.id='settings-search';q.placeholder='搜索设置';q.setAttribute('aria-label','搜索设置');find.append(icon('search'),q);
  const list=el('div','set-nav-list');nav.append(back,title,find,list);
  page.addEventListener('keydown',e=>{if(e.key==='Escape'&&!e.defaultPrevented&&!document.querySelector('dialog[open]')){e.preventDefault();current?.ctx.back?.();}});
  const head=el('header','set-head'),h=el('h3','set-title'),sub=el('p','set-sub'),msg=el('p','set-status');h.id='settings-page-title';msg.setAttribute('role','status');msg.setAttribute('aria-live','polite');
  const copy=el('div','set-head-copy');copy.append(h,sub);head.append(copy,msg);
  const pane=el('div','set-pane');pane.id='settings-pane';pane.setAttribute('aria-labelledby',h.id);body.append(head,pane);
  current={ctx,box,page,nav,list,body,pane,title:h,sub,status:msg};
  for(const [groupName,items] of pages){
   const g=el('div','set-nav-group');g.append(el('h4','',groupName));
   for(const [key,label,words] of items){const b=button('',()=>open(key),'set-nav-item');b.id='settings-nav-'+key;b.dataset.key=key;b.dataset.words=label+' '+words;b.append(icon(key),el('span','',label));g.append(b);}
   list.append(g);
  }
  q.oninput=()=>{const v=q.value.trim().toLowerCase();for(const g of list.children){let any=false;for(const b of g.querySelectorAll('.set-nav-item')){const hit=!v||b.dataset.words.toLowerCase().includes(v);b.hidden=!hit;any||=hit;}g.hidden=!any;}};
  q.onkeydown=e=>{if(e.key==='Enter'){const b=[...list.querySelectorAll('.set-nav-item:not([hidden])')][0];if(b){e.preventDefault();b.click();b.focus();}}if(e.key==='Escape'&&q.value){e.preventDefault();q.value='';q.oninput();}};
  list.onkeydown=e=>{if(!['ArrowDown','ArrowUp','Home','End'].includes(e.key))return;const items=[...list.querySelectorAll('.set-nav-item:not([hidden])')];let i=items.indexOf(document.activeElement);if(i<0)return;e.preventDefault();i=e.key==='Home'?0:e.key==='End'?items.length-1:(i+(e.key==='ArrowDown'?1:-1)+items.length)%items.length;items[i].focus();};
  const out=logoutNode();if(out){const foot=el('div','set-nav-foot');if(!out.querySelector('.set-logout-label')){out.replaceChildren(icon('logout'),el('span','set-logout-label','退出登录'));}foot.append(out);nav.append(foot);}
  page.append(nav,body);box.append(page);render();
 }
 // ---------- building blocks ----------
 function panel(where,name,extra){const s=el('section','set-panel');if(name){const h=el('div','set-panel-head');h.append(el('h4','set-section-title',name));if(extra)h.append(extra);s.append(h);}const box=el('div','set-box');s.append(box);where.append(s);return box;}
 function row(where,label,description,control,opts={}){
  const r=el('div','set-row'+(opts.stack?' set-row-stack':'')),copy=el('div','set-copy'),h=el('h5','');
  if(control?.tagName==='INPUT'&&control.id){const l=el('label','',label);l.htmlFor=control.id;h.append(l);}else h.textContent=label;
  copy.append(h);if(description){const hint=el('p','',description);if(control?.id){hint.id=control.id+'-hint';control.setAttribute('aria-describedby',hint.id);}copy.append(hint);}
  if(!description)r.classList.add('set-row-plain');r.append(copy);if(control)r.append(control);where.append(r);return r;
 }
 function toggle(id,label,checked,onChange,disabled=false){const input=el('input','set-switch');input.id='settings-'+id;input.type='checkbox';input.setAttribute('role','switch');input.setAttribute('aria-label',label);input.checked=checked;input.disabled=disabled;input.onchange=()=>onChange(input.checked,input);return input;}
 function value(text,cls=''){return el('span','set-value '+cls,text);}
 function pill(text,tone='neutral'){const p=el('span','set-pill');p.dataset.tone=tone;p.textContent=text;return p;}
 function kbd(combo){const box=el('span','set-kbd');for(const k of String(combo).split(' '))box.append(el('kbd','',k));return box;}
 function loading(where,text='正在读取…'){const p=el('p','set-loading',text);where.append(p);return p;}
 function retry(where,text,fn){where.replaceChildren(el('p','set-lead',text),button('重新读取',fn));}
 function fmtTime(ms){if(!ms)return '—';const d=new Date(ms),p=n=>String(n).padStart(2,'0');return d.getFullYear()+'-'+p(d.getMonth()+1)+'-'+p(d.getDate())+' '+p(d.getHours())+':'+p(d.getMinutes());}
 async function info(){if(!infoCache)infoCache=y().info().catch(e=>{infoCache=null;throw e});return infoCache;}
 const still=(c,seq)=>()=>current===c&&gen===seq&&live();
 // Per-channel scope bar: logo chips for every shop; switching uses the workbench's own shop switch.
 async function scopeBar(c,seq,where){
  const bar=el('div','set-scope');bar.setAttribute('role','group');bar.setAttribute('aria-label','适用店铺');where.append(bar);
  let shops=[];try{shops=await y().listShops();}catch{}if(!still(c,seq)())return;
  const label=el('span','set-scope-label','适用店铺');bar.append(label);
  const unreadOf=id=>{const s=lastShops.find(x=>x.id===id);return s?(s.conversations||[]).reduce((n,x)=>n+(x.unread>0?x.unread:0),0):0;};
  for(const s of shops){const b=button('',()=>{if(s.id!==c.ctx.id)window.switchShop?.(s.id);},'set-scope-chip');b.setAttribute('aria-pressed',String(s.id===c.ctx.id));b.title=s.name;
   b.append(window.channelIdentity?.badge(s.platform)||el('span'),el('span','set-scope-name',s.name));const n=unreadOf(s.id);if(n)b.append(el('small','set-scope-count',n>99?'99+':String(n)));bar.append(b);}
 }
 // Save a typed per-channel rule through the existing IPC; redraw from the authoritative result.
 function ruleWriter(c,seq,content,getData,redraw){
  let busy=false;const ok=still(c,seq);
  return patch=>async(v,input)=>{
   const data=getData();if(!ok()||busy)return;
   busy=true;status(c,'正在保存…');const disabled=[...content.querySelectorAll('input,button')].map(i=>[i,i.disabled]);for(const [i] of disabled)i.disabled=true;content.setAttribute('aria-busy','true');
   const payload=typeof patch==='string'?{[patch]:v}:patch;
   try{const next=await y().settings({shopId:c.ctx.id,...payload});if(!ok())return;const id=input?.id;redraw(next);if(id)$(id)?.focus({preventScroll:true});status(c,'已保存到「'+c.ctx.shop+'」。');
    try{await c.ctx.sync()}catch{}}
   catch{if(!ok())return;if(input?.type==='checkbox'&&typeof patch==='string')input.checked=data[patch];for(const [i,was] of disabled)i.disabled=was;content.setAttribute('aria-busy','false');status(c,'本次修改未保存，请重试。',true);input?.focus?.();}finally{busy=false;}
  };
 }
 // 多店统一配置: copy this store's reception rules to every other store.
 async function applyAll(c,data){
  let shops=[];try{shops=(await y().listShops()).filter(x=>x.id!==c.ctx.id);}catch{}if(!shops.length){status(c,'没有其他店铺。');return;}
  if(!await ykUI.confirm('应用到其他 '+shops.length+' 个店铺？\n「'+c.ctx.shop+'」的 AI 接待、转人工规则、欢迎语和起草设置会覆盖它们的设置。',{ok:'应用'}))return;
  const patch={automaticDraft:data.automaticDraft,knowledgeRequired:data.knowledgeRequired,ticketCategory:data.ticketCategory,avoidHuman:data.avoidHuman,handoffRules:data.handoffRules,handoffWords:data.handoffWords,autoTransfer:data.autoTransfer,welcome:data.welcome};
  let ok=0;for(const s of shops){try{await y().settings({shopId:s.id,...patch});await y().settings({shopId:s.id,welcomeEnabled:data.welcomeEnabled,autoReply:data.autoReply});ok++;}catch{}}
  status(c,'已应用到 '+ok+' / '+shops.length+' 个店铺。',ok<shops.length);
 }
 function channelRules(c,seq,build){
  if(!c.ctx.id){const box=panel(c.pane,'还没有店铺');box.classList.add('set-empty');box.append(el('p','set-lead','先添加店铺，再设置接待规则。'),button('添加渠道',()=>$('add-shop')?.click(),'set-button set-primary'));return;}
  const ok=still(c,seq);void scopeBar(c,seq,c.pane);
  const content=el('div','set-rule-content');content.setAttribute('aria-busy','true');loading(content,'正在读取本店规则…');c.pane.append(content);
  let data=null;
  const draw=next=>{data=next;content.replaceChildren();content.setAttribute('aria-busy','false');build(content,data,ruleWriter(c,seq,content,()=>data,draw));const foot=el('div','set-apply-all');const b=button('应用到全部店铺',()=>void applyAll(c,data),'set-button');b.id='settings-apply-all';foot.append(b);content.append(foot);};
  async function load(){try{const v=await y().channelRules(c.ctx.id);if(!ok())return;draw(v);}catch{if(!ok())return;content.setAttribute('aria-busy','false');retry(content,'本店规则未能读取，未显示其他店铺的设置。',()=>void load());}}
  void load();
 }
 // ---------- pages ----------
 const P={};
 P.account=async(c,seq)=>{
  const ok=still(c,seq),box=panel(c.pane,'');const l=loading(box);
  let a;try{a=await y().about();}catch{if(!ok())return;retry(box,'没读到账号信息',()=>render());return;}if(!ok())return;l.remove();
  const s=a.session,id=el('div','set-identity'),mark=el('span','set-identity-mark');mark.append(icon('account'));
  const who=el('div','set-identity-copy');who.append(el('strong','',s.username),el('span','',roleName(s.role)));id.append(mark,who);box.append(id);
  row(box,'登录状态','',value(s.demo?'离线演示':s.persistent?'保持登录':'本次登录'));
  if(s.expiresAt)row(box,'有效期至','',value(fmtTime(s.expiresAt)));
 };
 // ---------- 套餐与算力 ----------
 // 档位、额度、权益对齐 apps/brain/billing-seed.js 与官网 apps/site/assets/config.js（参照智客套餐表）；当前套餐、用量、已开通能力以 /v1/billing/me 为准。
 // 用图标、环形和进度表达，少用文字。
 const IC=n=>'assets/v6/'+n+'.webp';
 const PLAN_FEATURES=[['autoReply','AI 自动接待','ic-bot'],['agentTools','查商品订单','ic-order'],['vision','识图回复','ic-vision'],['offlineAlert','掉线提醒','ic-bell'],['autoRelogin','自动重连','ic-quick'],['refundIntercept','仅退款拦截','ic-refund'],['pddAfterSales','拼多多售后','ic-return'],['export','数据导出','ic-export']];
 const LITE_F=['autoReply','agentTools','offlineAlert','autoRelogin'],ALL_F=PLAN_FEATURES.map(f=>f[0]);
 const TIERS=[
  {name:'轻享版',badge:'plan-lite',price:'368',unit:'月',for:'单店起步',points:'6,000',shops:'8',devices:'1',seats:'—',learn:'1,000',f:LITE_F,svc:0},
  {name:'专业版',badge:'plan-pro',price:'3,790',unit:'年',for:'多店小团队',points:'19 万',shops:'∞',devices:'5',seats:'5',learn:'1 万',f:ALL_F,svc:1},
  {name:'企业版',badge:'plan-ent',price:'8,990',unit:'年',for:'多品牌多团队',points:'60 万',shops:'∞',devices:'∞',seats:'30',learn:'∞',f:ALL_F,svc:2,hot:true},
  {name:'尊享版',badge:'plan-vip',price:'14,990',unit:'年',for:'客服中心',points:'120 万',shops:'∞',devices:'∞',seats:'200',learn:'∞',f:ALL_F,svc:3},
  {name:'定制版',badge:'plan-custom',price:'39,990',unit:'年',for:'集团与代运营',points:'400 万',shops:'∞',devices:'∞',seats:'∞',learn:'∞',f:ALL_F,svc:4}
 ];
 const PLAN_STATUS={trial:['体验中','accent'],expired:['已到期','danger'],paused:['已暂停','warn']};
 const big=n=>!Number.isFinite(n)?'—':n>=10000?(Math.round(n/1000)/10).toLocaleString('zh-CN')+'万':n.toLocaleString('zh-CN');
 const day=t=>{const d=new Date(t),p=n=>String(n).padStart(2,'0');return d.getFullYear()+'-'+p(d.getMonth()+1)+'-'+p(d.getDate());};
 const img=(name,size,cls='')=>{const i=new Image(size,size);i.src=IC(name);i.alt='';i.className='plan-ic '+cls;i.draggable=false;return i;};
 // 环形：剩余比例；中间放主数字
 function ring(pct,center,label,level='ok'){const r=el('div','plan-ring');r.dataset.level=level;r.style.setProperty('--p',Math.max(0,Math.min(100,pct)));const inner=el('div','plan-ring-in');inner.append(el('b','',center),el('small','',label));r.append(inner);return r;}
 P.plan=async(c,seq)=>{
  const ok=still(c,seq);let v=null;try{v=await y().billingStatus?.();}catch{}if(!ok())return;
  const local=!v?.enabled,s=local?null:v.snapshot,tier=TIERS.find(x=>x.name===s?.plan);
  const recharge=()=>void y().openRecharge?.()?.catch?.(()=>{});
  // 顶部：版本徽章 + 名称 + 到期环
  const hero=el('div','plan-hero');
  const badge=img(tier?.badge||'ic-credit',64,'plan-badge');
  const copy=el('div','plan-hero-copy'),name=el('strong','plan-name',local?'离线演示':s?s.plan:'—');
  if(s&&PLAN_STATUS[s.status])name.append(pill(...PLAN_STATUS[s.status]));
  copy.append(name,el('span','plan-term',local?'不计费':!s?'没读到套餐，稍后刷新':tier?tier.for:''));
  hero.append(badge,copy);
  if(s&&Number.isFinite(s.expiresAt)){const left=Math.max(0,Math.ceil((s.expiresAt-Date.now())/864e5)),span=s.cycle==='year'?365:31;
   const due=el('div','plan-due');due.append(ring(Math.min(100,left/span*100),String(left),'天',left<=7?'empty':left<=30?'low':'ok'),el('span','',day(s.expiresAt)+' 到期'));hero.append(due);}
  const acts=el('div','plan-hero-acts');
  if(!local){const r=button('',async()=>{r.disabled=true;try{await y().billingRefresh();}catch{}if(ok())render();},'set-icon-button');r.append(icon('refresh'));r.title='刷新';r.setAttribute('aria-label','刷新');acts.append(r,button('续费 / 升级',recharge,'set-button set-primary'));}
  hero.append(acts);c.pane.append(hero);
  // 用量：AI 算力大环 + 各项额度图标块
  const use=el('div','plan-use'),unlimited=local||s?.unlimited,pct=unlimited?100:(s?.percent??0);
  const aiBox=el('div','plan-ai');aiBox.append(ring(pct,unlimited?'∞':big(s?.remaining),unlimited?'AI 算力':'AI 算力剩余',unlimited?'ok':pct<=0?'empty':pct<10||s?.low?'low':'ok'));
  if(!unlimited&&Number.isFinite(s?.total))aiBox.append(el('small','plan-ai-total','共 '+big(s.total)+' 次'+(s.cycle==='year'?' / 年':' / 月')));
  use.append(aiBox);
  const lims=el('div','plan-limits');
  for(const [k,label,ic] of [['shops','店铺','ic-store'],['devices','电脑','ic-pc'],['subAccounts','子账号','ic-team'],['products','商品学习','ic-goods'],['detailPages','详情页学习','ic-learn']]){
   const u=s?.[k]||{},lim=u.limit,used=u.used,cell=el('div','plan-limit');
   const nums=el('div','plan-limit-n');
   if(local||lim==null){nums.append(el('b','',local?'∞':(Number.isFinite(used)?big(used):'—')));if(!local)nums.append(el('small','',' / ∞'));}
   else{nums.append(el('b','',Number.isFinite(used)?big(used):'—'),el('small','',' / '+big(lim)));}
   const bar=el('span','plan-bar'),f=el('i');const ratio=!local&&Number.isFinite(lim)&&lim>0&&Number.isFinite(used)?Math.min(1,used/lim):0;f.style.width=(ratio*100)+'%';bar.dataset.level=ratio>=1?'empty':ratio>=.8?'low':'ok';if(local||lim==null)bar.dataset.unlimited='true';bar.append(f);
   cell.append(img(ic,32),nums,el('span','plan-limit-l',label),bar);lims.append(cell);
  }
  use.append(lims);c.pane.append(use);
  // 权益：图标宫格，未开通的置灰
  const on=new Set(local?ALL_F:s?.features||[]),perm=panel(c.pane,'权益'),grid=el('div','plan-perms');perm.append(grid);
  for(const [k,label,ic] of PLAN_FEATURES){const yes=on.has(k),item=el('div','plan-perm');item.dataset.on=String(yes);item.title=label+(yes?'':'（未开通）');
   const pic=el('span','plan-perm-pic');pic.append(img(ic,36));if(!yes){const lock=el('span','plan-lock');lock.append(icon('lock'));pic.append(lock);}
   item.append(pic,el('span','',label));grid.append(item);}
  if(s?.services?.length){const svc=el('div','plan-services');for(const x of s.services){const t=el('span','plan-service');t.append(img('ic-human',18),el('span','',x.name));if(x.kind==='soon')t.append(el('em','','即将支持'));svc.append(t);}perm.append(svc);}
  // 版本：五档并排，徽章 + 价格 + 关键额度图标行；当前档高亮
  const cmp=panel(c.pane,'版本'),wrap=el('div','plan-tiers');cmp.append(wrap);
  const cur=TIERS.indexOf(tier);
  const keyRows=[['ic-credit','AI 次数','points'],['ic-store','店铺','shops'],['ic-pc','电脑','devices'],['ic-team','子账号','seats'],['ic-goods','商品学习','learn']];
  const featRows=[['ic-vision','识图回复','vision'],['ic-refund','仅退款拦截','refundIntercept'],['ic-export','数据导出','export']];
  const svcNames=['—','专员 1V1','高级配置师','服务器托管','深度驻场'];
  // 左侧图例列
  const legend=el('div','plan-tier plan-legend');legend.append(el('div','plan-tier-head'));
  for(const [ic,label] of [...keyRows,...featRows,['ic-human','专属服务']]){const r=el('div','plan-tier-row');r.append(img(ic,20),el('span','',label));legend.append(r);}
  wrap.append(legend);
  for(const [i,x] of TIERS.entries()){
   const col=el('div','plan-tier');if(i===cur)col.dataset.current='true';if(x.hot&&cur<0)col.dataset.hot='true';
   const head=el('div','plan-tier-head');head.append(img(x.badge,44),el('b','',x.name));
   const price=el('div','plan-price');price.append(el('small','','¥'),el('strong','',x.price),el('small','','/'+x.unit));head.append(price);
   if(!local){if(i===cur){const b=button('当前版本',null,'set-button');b.disabled=true;head.append(b);}else if(cur<0||i>cur)head.append(button(cur<0&&!x.hot?'选择':'升级',recharge,'set-button'+(i===cur+1||(cur<0&&x.hot)?' set-primary':'')));else head.append(el('span','plan-tier-gap'));}
   col.append(head);
   for(const [,,k] of keyRows){const r=el('div','plan-tier-row');r.append(el('span','plan-val'+(x[k]==='∞'?' plan-inf':''),x[k]));col.append(r);}
   for(const [,,k] of featRows){const r=el('div','plan-tier-row');if(x.f.includes(k)){const m=el('span','plan-yes');m.append(icon('check'));r.append(m);}else r.append(el('span','plan-no','—'));col.append(r);}
   const sr=el('div','plan-tier-row');sr.append(el('span','plan-val plan-svc',svcNames[x.svc]));col.append(sr);
   wrap.append(col);
  }
 };
 P.appearance=(c)=>{
  const ap=window.yikeAppearance,box=panel(c.pane,'主题'),themes=el('div','set-tiles');themes.setAttribute('role','radiogroup');themes.setAttribute('aria-label','主题');box.append(themes);
  const tile=(group,key,label,draw,isOn,set)=>{const b=el('button','set-tile');b.type='button';b.id='appearance-'+group+'-opt-'+key;b.setAttribute('role','radio');const art=el('span','set-tile-art');art.dataset.art=key;draw(art);const cap=el('span','set-tile-cap');cap.append(el('span','set-radio'),el('span','',label));b.append(art,cap);
   const sync=()=>{const on=isOn();b.setAttribute('aria-checked',String(on));b.tabIndex=on?0:-1;};b.onclick=()=>{if(set(key)===false)document.dispatchEvent(new Event('yike:settings-save-failed'));else status(c,'个人偏好已保存。');};
   b.onkeydown=e=>{if(!['ArrowRight','ArrowLeft','ArrowDown','ArrowUp'].includes(e.key))return;e.preventDefault();const all=[...b.parentElement.children],i=all.indexOf(b),n=all[(i+(e.key==='ArrowRight'||e.key==='ArrowDown'?1:-1)+all.length)%all.length];n.click();n.focus();};
   root.addEventListener('yike:appearance-change',sync,{signal:c.abort.signal});sync();return b;};
  const mini=(art,mode)=>{const w=el('span','set-mini');w.dataset.mode=mode;const side=el('span','set-mini-side'),main=el('span','set-mini-main');for(let i=0;i<4;i++)side.append(el('i',i===1?'on':''));for(let i=0;i<3;i++)main.append(el('i',''));w.append(side,main);art.append(w);};
  for(const [k,l] of [['system','跟随系统'],['light','浅色'],['dark','深色']])themes.append(tile('theme',k,l,art=>{if(k==='system'){mini(art,'light');mini(art,'dark');}else mini(art,k);},()=>ap.theme===k,ap.setTheme));
  const dens=panel(c.pane,'列表间距'),dt=el('div','set-tiles set-tiles-2');dt.setAttribute('role','radiogroup');dt.setAttribute('aria-label','列表间距');dens.append(dt);
  for(const [k,l] of [['standard','标准'],['compact','紧凑']])dt.append(tile('density',k,l,art=>{const lines=el('span','set-lines');lines.dataset.density=k;for(let i=0;i<(k==='compact'?6:4);i++){const r=el('span','');r.append(el('b',''),el('i',''));lines.append(r);}art.append(lines);},()=>ap.density===k,ap.setDensity));
  const lay=panel(c.pane,'布局');
  const compact=()=>document.body.classList.contains('rail-compact');
  const t=toggle('railCompact','收起侧栏',compact(),(v,i)=>{if(compact()!==v)$('rail-width')?.click();i.checked=compact();status(c,'个人偏好已保存。');});
  row(lay,'收起侧栏','只显示图标，给工作区留出更多宽度。',t);
  new MutationObserver(()=>{t.checked=compact()}).observe(document.body,{attributes:true,attributeFilter:['class']});
 };
 function flagRow(c,where,id,label,hint,disabled=false){const p=window.yikeAppearance;
  const t=toggle(id,label,p[id],(v,i)=>{const ok=p.setFlag(id,v);if(!ok)i.checked=p[id];status(c,ok?'个人偏好已保存。':'未保存。请检查本机存储后重试。',!ok);},disabled);row(where,label,hint,t);return t;}
 P.notify=(c)=>{
  const box=panel(c.pane,'角标');
  flagRow(c,box,'unreadBadge','导航未读角标','在「会话」上显示未读数');
  if(mac())flagRow(c,box,'dockBadge','程序坞角标','在程序坞图标上显示未读来信数。');
  const s=panel(c.pane,'声音');
  const r=row(s,'新来信提示音','未读数增加时播放一声短提示。',null),ctl=el('div','set-inline');
  ctl.append(button('',chime,'set-icon-button'),toggle('sound','新来信提示音',window.yikeAppearance.sound,(v,i)=>{const ok=window.yikeAppearance.setFlag('sound',v);if(!ok)i.checked=!v;else if(v)chime();status(c,ok?'个人偏好已保存。':'未保存。请检查本机存储后重试。',!ok);}));
  ctl.firstChild.append(icon('play'));ctl.firstChild.setAttribute('aria-label','试听提示音');ctl.firstChild.title='试听';r.append(ctl);
  const sys=panel(c.pane,'系统通知');
  flagRow(c,sys,'notifyDrop','店铺掉线','店铺官方页面掉线时弹出系统通知。');
  flagRow(c,sys,'notifyHandoff','需要人工跟进','AI 接待把会话转人工时通知。');
  flagRow(c,sys,'notifyMessage','新消息','未读会话增加时通知。');
  // 掉线 / 转人工推到群里（企业微信、飞书、钉钉群机器人 Webhook）：人不在电脑前也能知道。
  const hook=panel(c.pane,'群消息提醒');
  const input=el('input','set-input');input.id='settings-webhook';input.type='url';input.placeholder='https://qyapi.weixin.qq.com/cgi-bin/webhook/send?key=…';input.maxLength=500;input.spellcheck=false;input.setAttribute('aria-label','群机器人 Webhook 地址');
  row(hook,'群机器人 Webhook','店铺掉线、AI 接待转人工时推一条消息到企业微信 / 飞书 / 钉钉群。只支持 https 地址；同一件事短时间内只推一次。',null,{stack:true});
  const line=el('div','set-inline set-webhook');const save=button('保存',null,'set-button'),test=button('发送测试',null,'set-button');line.append(input,save,test);hook.append(line);
  const api=window.yike;let saved='';
  const sync=()=>{const v=input.value.trim();save.disabled=v===saved;test.disabled=!saved||v!==saved;};
  void api.notifyGet?.().then(r=>{if(current!==c)return;saved=String(r?.webhookUrl||'');input.value=saved;sync();}).catch(()=>{});
  input.oninput=sync;
  save.onclick=async()=>{const v=input.value.trim();if(v&&!/^https:\/\//.test(v)){status(c,'Webhook 地址需要以 https:// 开头。',true);return;}
   save.disabled=true;try{await api.notifySet({url:v});saved=v;status(c,v?'已保存。可以点「发送测试」确认群里能收到。':'已清除群消息提醒。');}catch(e){status(c,String(e?.message||e).replace(/^Error invoking remote method '[^']+': (Error: )?/u,''),true);}finally{sync();}};
  test.onclick=async()=>{test.disabled=true;const t=test.textContent;test.textContent='发送中…';try{await api.notifyTest();status(c,'测试消息已发出，请到群里看看。');}catch(e){status(c,String(e?.message||e).replace(/^Error invoking remote method '[^']+': (Error: )?/u,''),true);}finally{test.textContent=t;sync();}};
  sync();
 };
 P.shortcuts=(c)=>{
  const ap=window.yikeAppearance,m=mac(),mod=m?'⌘':'Ctrl',box=panel(c.pane,'回复核对');
  flagRow(c,box,'replyShortcut','快捷键发送回复','组合键直接发送；新来信、售后等需要核对时才弹确认。');
  const es=flagRow(c,box,'enterSend','Enter 发送回复','Enter 发送，Shift Enter 换行。',!ap.replyShortcut);
  const list=panel(c.pane,'全部快捷键'),table=el('div','set-keys');list.append(table);
  const draw=()=>{es.disabled=!ap.replyShortcut;es.checked=ap.enterSend;table.replaceChildren();
   for(const [group,items] of [['全局',[['搜索工作台',mod+' K']]],['回复',[['发送回复',!ap.replyShortcut?'':ap.enterSend?'Enter':mod+' Enter'],['输入框换行',ap.replyShortcut&&ap.enterSend?'Shift Enter':'Enter']]],['侧栏与渠道',[['店铺操作菜单','Shift F10'],['调整侧栏宽度（聚焦分隔线）','← →'],['恢复默认侧栏宽度','Enter']]]]){
    table.append(el('h6','',group));for(const [name,key] of items){const line=el('div','set-key');line.append(el('span','',name),key?kbd(key):pill('已关闭','muted'));table.append(line);}}};
  draw();root.addEventListener('yike:appearance-change',draw,{signal:c.abort.signal});
 };
 P.reply=(c,seq)=>channelRules(c,seq,(content,data,sync)=>{
  const shopMeta=lastShops.find(x=>x.id===c.ctx.id),liveNow=!!shopMeta?.live,pdd=shopMeta?.platform==='pdd';
  const mode=panel(content,'接待模式',pill(liveNow?'店铺已登录':'店铺未登录',liveNow?'ok':'muted'));
  const tip=(pdd?'仅在空闲时切换到待回复会话。售后、投诉或需核对的问题转入本机人工队列。':'未读会话自动接待。售后、投诉或命中转人工规则时转人工。')+'\n使用当前账号的易客云模型，计入套餐用量。';
  const modeKey=data.autoReply?'auto':(data.automaticDraft===false?'manual':'assist');
  const seg=el('div','set-inline set-mode-switch');seg.setAttribute('role','group');seg.setAttribute('aria-label','接待方式');
  for(const [id,label,hint] of [['auto','自主接待','AI 自动回复未读会话；售后、投诉、命中转人工规则时转人工'],['assist','AI 辅助','打开会话 AI 起草，人工确认后发送'],['manual','纯人工','不自动起草，完全人工回复']]){
   const b=button(label,async()=>{
    if(modeKey===id)return;
    const text=id==='auto'?'切换到「自主接待」？\n「'+c.ctx.shop+'」的未读会话将由 AI 自动回复；售后、投诉或命中转人工规则时转人工。使用易客云模型，计入套餐用量。':id==='assist'?'切换到「AI 辅助」？\n打开会话时由 AI 起草，人工确认后发送，不自动回复。':'切换到「纯人工」？\n关闭自动起草与 AI 自动回复，完全人工处理。';
    if(!await ykUI.confirm(text,{ok:'切换'}))return;
    await sync({autoReply:id==='auto',automaticDraft:id!=='manual'})(null,{id:'settings-reception-mode-'+id,type:'button'});
   },'set-button');
   b.id='settings-reception-mode-'+id;b.setAttribute('aria-pressed',String(modeKey===id));b.title=hint;seg.append(b);
  }
  row(mode,'接待方式','自主接待（自动回复）/ AI 辅助（起草确认）/ 纯人工',seg);
  const autoT=toggle('auto-reply','AI 接待',data.autoReply,async(v,i)=>{if(v&&!await ykUI.confirm('开启「'+c.ctx.shop+'」的 AI 接待？\n'+tip,{ok:'开启'})){i.checked=false;return;}return sync('autoReply')(v,i);});
  row(mode,'AI 接待',liveNow?(pdd?'仅空闲时接待待回复会话。':'未读会话由小易自动回复。'):'先在店铺页登录这家店的后台',autoT);
  row(mode,'避让人工','你在后台回复时，小易先不回',toggle('avoid-human','避让人工',data.avoidHuman,sync('avoidHuman')));
  if(liveNow&&['pdd','douyin','jd'].includes(shopMeta?.platform)){
   const ok=still(c,seq),st=panel(content,'客服在线状态'),cur=el('span','set-value','读取中…');
   const labels={online:'在线',busy:'小休',offline:'离线',1:'在线',2:'离线',3:'小休'};
   const refresh=async()=>{try{const r=await y().onlineStatusGet({shopId:c.ctx.id});if(ok())cur.textContent=labels[r.status]||'未知';}catch{if(ok())cur.textContent='未能核对';}};
   row(st,'当前状态','来自官方页面。',cur);
   const acts=el('div','set-inline');let moving=false;
   const choices=pdd?[[1,'在线'],[3,'小休'],[2,'离线']]:[[1,'在线'],[2,'离线']];
   for(const [n,label] of choices)acts.append(button('设为'+label,async()=>{
    if(moving||!ok())return;moving=true;
    try{
     if(!await ykUI.confirm('将「'+c.ctx.shop+'」的客服状态设为'+label+'？',{ok:'确认切换'})||!ok())return;
     await y().setOnlineStatus({shopId:c.ctx.id,status:n,confirm:true});if(ok()){status(c,'已核对：'+label);void refresh();}
    }catch(e){if(ok())status(c,e.message||'切换失败。',true);}finally{moving=false;}
   },'set-button'));
   acts.append(button('刷新',()=>void refresh(),'set-link'));row(st,'切换状态','在官方页面切换，需核对实际结果。',acts);
   void refresh();
  }
  const tr=panel(content,'转人工规则');
  row(tr,'启用转人工规则','买家说到这些词时转给你',toggle('handoff-rules','启用转人工规则',data.handoffRules,sync('handoffRules')));
  if(shopMeta?.platform==='douyin'){
   row(tr,'转人工时自动转给同事','AI 无法回答时自动转给在线且未满载的客服；没有可用同事时留在人工队列。',toggle('auto-transfer','自动转接同事',data.autoTransfer,async(v,i)=>{
    if(v&&!await ykUI.confirm('开启「'+c.ctx.shop+'」的自动转接？\nAI 判断需要人工、且命中转人工规则时，会自动把会话转给本店在线且未满载的客服（按当前接待量从少到多选）。没有可用同事时仍留在人工队列。',{ok:'开启'})){i.checked=false;return;}
    return sync('autoTransfer')(v,i);
   }));
  }
  const words=el('textarea','set-textarea');words.id='settings-handoff-words';words.rows=2;words.value=(data.handoffWords||'').split(',').join('，');words.setAttribute('aria-label','转人工触发词');
  const wsave=button('保存触发词',()=>void sync('handoffWords')(words.value,wsave),'set-button');wsave.disabled=true;words.oninput=()=>{wsave.disabled=false;};
  const wbox=el('div','set-welcome');const wfoot=el('div','set-welcome-foot');wfoot.append(el('small','set-count','用逗号分隔'),wsave);wbox.append(words,wfoot);tr.append(wbox);
  const wel=panel(content,'欢迎语');
  const ta=el('textarea','set-textarea');ta.id='settings-welcome-text';ta.maxLength=200;ta.rows=3;ta.value=data.welcome||'';ta.placeholder='例如：您好，欢迎光临南川旗舰店，有什么可以帮您？';ta.setAttribute('aria-label','欢迎语内容');
  const count=el('small','set-count',(ta.value.length)+' / 200'),save=button('保存欢迎语',()=>void sync('welcome')(ta.value,save),'set-button');save.id='settings-welcome-save';save.disabled=true;
  ta.oninput=()=>{count.textContent=ta.value.length+' / 200';save.disabled=ta.value.trim()===(data.welcome||'');};
  const box=el('div','set-welcome');const foot=el('div','set-welcome-foot');foot.append(count,save);box.append(ta,foot);wel.append(box);
  row(wel,'新会话先发欢迎语','',toggle('welcome-on','新会话先发欢迎语',data.welcomeEnabled,sync('welcomeEnabled'),!data.welcome&&!data.welcomeEnabled));
  const rules=panel(content,'回复建议');
  row(rules,'打开会话时起草','',toggle('auto-draft','打开会话时起草',data.automaticDraft,sync('automaticDraft')));
  row(rules,'仅依知识起草','知识库里没有的不给建议',toggle('knowledge-only','仅依知识起草',data.knowledgeRequired,sync('knowledgeRequired')));
  const okIso=still(c,seq),iso=panel(content,'环境隔离与独立代理');
  const isoHint=el('p','set-lead','每家店铺拥有独立 Cookie 与本地存储分区；同平台多店如需独立网络出口，可在此配置代理与 WebRTC 防泄漏。');iso.append(isoHint);
  const enIn=toggle('proxy-enabled','启用独立代理',false,()=>{syncFields();});
  const schemeSel=el('select','set-input');schemeSel.id='settings-proxy-scheme';schemeSel.setAttribute('aria-label','代理协议');
  for(const [k,v] of [['http','HTTP'],['https','HTTPS'],['socks5','SOCKS5']])schemeSel.append(new Option(v,k));
  const hostIn=el('input','set-input');hostIn.id='settings-proxy-host';hostIn.placeholder='例如：127.0.0.1 或 proxy.example.com';hostIn.maxLength=120;hostIn.setAttribute('aria-label','代理主机');
  const portIn=el('input','set-input');portIn.id='settings-proxy-port';portIn.type='number';portIn.min='1';portIn.max='65535';portIn.placeholder='例如：7890';portIn.setAttribute('aria-label','代理端口');
  const userIn=el('input','set-input');userIn.id='settings-proxy-user';userIn.placeholder='无鉴权可留空';userIn.maxLength=120;userIn.setAttribute('aria-label','代理用户名');
  const passIn=el('input','set-input');passIn.id='settings-proxy-pass';passIn.type='password';passIn.placeholder='无鉴权可留空';passIn.maxLength=200;passIn.setAttribute('aria-label','代理密码');
  const rtcIn=toggle('proxy-webrtc','WebRTC 防泄漏',true,()=>{});
  row(iso,'启用独立代理','保存后自动按独立网络出口重载该店页面。',enIn);
  row(iso,'代理协议','',schemeSel);row(iso,'服务器地址','',hostIn);row(iso,'端口','',portIn);
  row(iso,'用户名（可选）','',userIn);row(iso,'密码（可选，系统加密保存）','',passIn);
  row(iso,'禁用非代理 WebRTC UDP','阻止通过 WebRTC 探测本机真实 IP。',rtcIn);
  const pActs=el('div','set-inline');
  const testBtn=button('测试连接',async()=>{
   if(!okIso())return;testBtn.disabled=true;const t=testBtn.textContent;testBtn.textContent='测试中…';
   try{const r=await y().shopProxyTest?.({shopId:c.ctx.id,proxy:{enabled:true,scheme:schemeSel.value,host:hostIn.value,port:Number(portIn.value),username:userIn.value,password:passIn.value,keepPassword:!passIn.value,webrtcGuard:rtcIn.checked}});
    if(okIso())status(c,r?.ok?'代理连通正常（HTTP '+r.status+'，'+r.latencyMs+'ms）':(r?.error||'代理连接失败'),!r?.ok);}
   catch(e){if(okIso())status(c,e.message||'代理测试失败。',true);}finally{testBtn.textContent=t;syncFields();}
  },'set-button');
  const saveProxy=button('保存代理',async()=>{
   if(!okIso())return;saveProxy.disabled=true;
   try{const r=await y().shopProxySet?.({shopId:c.ctx.id,proxy:{enabled:enIn.checked,scheme:schemeSel.value,host:hostIn.value,port:Number(portIn.value),username:userIn.value,password:passIn.value,keepPassword:true,webrtcGuard:rtcIn.checked}});
    if(okIso()){status(c,enIn.checked?'已保存独立代理并应用到当前店铺。':'已关闭独立代理。');if(r?.proxy?.hasPassword){passIn.value='';passIn.placeholder='已加密保存，留空保持不变';}}}
   catch(e){if(okIso())status(c,e.message||'代理保存失败。',true);}finally{syncFields();}
  },'set-button');
  const clearBtn=button('清理本店登录缓存',async()=>{
   if(!okIso()||!await ykUI.confirm('清理「'+c.ctx.shop+'」的 Cookie 与页面缓存？\n不影响其他店铺，清理后需重新登录本店官方后台。',{ok:'清理缓存',danger:true})||!okIso())return;
   try{await y().shopClearCache?.({shopId:c.ctx.id,confirm:true});if(okIso())status(c,'已清理本店登录缓存并重新加载。');}
   catch(e){if(okIso())status(c,e.message||'清理缓存失败。',true);}
  },'set-link set-link-danger');
  pActs.append(saveProxy,testBtn,clearBtn);row(iso,'隔离操作','',pActs);
  const syncFields=()=>{const on=enIn.checked;for(const x of [schemeSel,hostIn,portIn,userIn,passIn,rtcIn,testBtn])x.disabled=!on;saveProxy.disabled=false;};
  syncFields();
  void y().shopProxyGet?.({shopId:c.ctx.id}).then(r=>{
   if(!okIso()||!r)return;
   const p=r.proxy||{};
   enIn.checked=!!p.enabled;schemeSel.value=p.scheme||'http';hostIn.value=p.host||'';portIn.value=p.port?String(p.port):'';userIn.value=p.username||'';
   if(p.hasPassword)passIn.placeholder='已加密保存，留空保持不变';rtcIn.checked=p.webrtcGuard!==false;
   if(Array.isArray(r.warnings)&&r.warnings.some(w=>w.shopIds?.includes(c.ctx.id))){
    isoHint.textContent='提示：同平台多家店铺当前共享同一网络出口，如需防关联可为每家店配置独立代理。';
   }
   syncFields();
  }).catch(()=>{});
 });
 P.aftersale=(c,seq)=>channelRules(c,seq,(content,data,sync)=>{
  const box=panel(content,'新待办默认类型'),choices=el('div','set-options');choices.setAttribute('role','group');choices.setAttribute('aria-label','新待办默认类型');box.append(choices);box.classList.add('set-box-pad');
  for(const [v,label,hint] of categoryNames){const b=el('button','set-option');b.type='button';b.id='settings-category-'+v;b.setAttribute('aria-pressed',String(v===data.ticketCategory));const mark=el('span','set-radio');const oc=el('span','set-option-copy');b.append(mark,oc);oc.append(el('strong','',label),el('small','',hint));b.onclick=()=>{if(data.ticketCategory!==v)void sync('ticketCategory')(v,b)};choices.append(b);}
  const how=panel(content,'处理方式');
  row(how,'待办在本机跟进','退款、补发和改地址默认在官方后台完成；开启下方资金自动处理后，可在售后页按单确认提交。',pill('默认人工','neutral'));
  row(how,'从会话建单','自动关联会话，可在待办中回到原会话。',pill('已启用','ok'));
  const money=panel(content,'资金自动处理',pill(data.fundAuto?'已开启':'已关闭',data.fundAuto?'warn':'muted'));
  const fundT=toggle('fund-auto','资金自动处理',data.fundAuto,async(v,i)=>{
   if(v&&!await ykUI.confirm('开启「'+c.ctx.shop+'」的资金自动处理？\n开启后，可对平台待处理的售后单在售后页按单提交资金动作（同意退款、补发、换货、维修等），每次提交前仍会弹窗要求你确认，提交后回读平台状态核对。\n目前仅拼多多已接入提交协议；抖店/京东仍需到官方后台人工处理。',{ok:'开启'})){i.checked=false;return;}
   return sync('fundAuto')(v,i);
  });
  row(money,'资金自动处理','可随时关闭。默认关闭；开启后每次资金动作仍需显式确认。',fundT);
 });
 P.learn=(c,seq)=>channelRules(c,seq,(content)=>{
  const ok=still(c,seq);
  const box=panel(content,'候选话术',button('刷新',()=>void load(),'set-link'));
  const lead=el('p','set-lead','人工发送成功后自动沉淀，起草时自动召回。采用与否由你决定，只存本机。');box.append(lead);
  const list=el('div','set-learn-list');box.append(list);
  async function load(){
   list.replaceChildren(loading(list,'正在读取…'));
   let items=[];try{const r=await y().learnList({shopId:c.ctx.id});items=Array.isArray(r)?r:(r&&r.items)||[];}catch{if(!ok())return;list.replaceChildren(el('p','set-lead','未能读取。'));return;}
   if(!ok())return;list.replaceChildren();
   if(!items.length){list.append(el('p','set-lead','暂无候选话术。人工发送回复后会自动沉淀。'));return;}
   for(const it of items){
    const r=el('div','set-learn-item');
    const copy=el('div','set-learn-copy');
    copy.append(el('strong','',it.edited||it.text||''));
    if(it.question)copy.append(el('small','set-learn-q','问：'+it.question));
    const meta=el('div','set-learn-meta');
    meta.append(pill('使用 '+(it.uses||0)+' 次','neutral'));
    const t=toggle('learn-'+it.id,'启用',it.enabled!==false,async(v)=>{try{await y().learnToggle({shopId:c.ctx.id,id:it.id,enabled:v});status(c,v?'已启用。':'已停用。');}catch{status(c,'操作失败。',true);void load();}});
    const del=button('删除',async()=>{if(!ok()||!await ykUI.confirm('删除这条候选话术？',{ok:'删除'})||!ok())return;try{await y().learnRemove({shopId:c.ctx.id,id:it.id});status(c,'已删除。');void load();}catch{status(c,'删除失败。',true);}},'set-link');
    const acts=el('div','set-learn-acts');acts.append(t,del);
    r.append(copy,meta,acts);list.append(r);
   }
  }
  void load();
 });
 P.channels=async(c,seq)=>{
  const ok=still(c,seq),add=button('添加店铺',()=>$('add-shop')?.click(),'set-button set-primary');
  const box=panel(c.pane,'工作台中的店铺',add);const l=loading(box);
  let shops,arch,pf,bakInfo;try{[shops,arch,pf,bakInfo]=await Promise.all([y().listShops(),y().archivedShops(),info(),y().shopBackupInfo?.().catch(()=>null)]);}catch{if(!ok())return;retry(box,'渠道目录无法读取，原文件未改动。',()=>render());return;}if(!ok())return;l.remove();
  const names=Object.fromEntries((pf.platforms||[]).map(p=>[p.id,p.name]));
  const act=async(id,op,v,done)=>{try{await y().manageShop({id,op,value:v});status(c,done);await window.refresh?.();if(still(c,seq)())render();}catch(e){status(c,e.message||'操作未完成，请重试。',true);}};
  if(!shops.length)box.append(el('p','set-lead set-pad','尚无渠道。'));
  const unreadOf=id=>{const s=lastShops.find(x=>x.id===id);return s?{n:(s.conversations||[]).length,u:(s.conversations||[]).reduce((n,x)=>n+(x.unread>0?x.unread:0),0)}:{n:0,u:0};};
  for(const s of shops){
   const r=el('div','set-shop'),logo=window.channelIdentity?.badge(s.platform)||el('span'),copy=el('div','set-shop-copy'),nm=el('strong','',s.name);
   if(s.pinned){const pin=el('span','set-pin');pin.append(icon('pin'));pin.title='已置顶';nm.append(pin);}
   const st=unreadOf(s.id);copy.append(nm,el('small','',(names[s.platform]||s.platform)+' · '+st.n+' 个会话'+(st.u?' · '+st.u+' 未读':'')));
   const acts=el('div','set-shop-actions');
   const rename=button('重命名',()=>{const input=el('input','set-input');input.value=s.name;input.maxLength=80;input.setAttribute('aria-label','店铺名称');nm.replaceWith(input);input.focus();input.select();
    let done=false;const commit=v=>{if(done)return;done=true;const n=input.value.trim();if(!v||!n||n===s.name){input.replaceWith(nm);rename.focus();return;}void act(s.id,'rename',n,'已重命名为「'+n+'」。');};
    input.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();commit(true)}if(e.key==='Escape'){e.preventDefault();commit(false)}};input.onblur=()=>commit(true);},'set-link');
   acts.append(rename,button(s.pinned?'取消置顶':'置顶',()=>act(s.id,'pin',!s.pinned,s.pinned?'已取消置顶。':'已置顶「'+s.name+'」。'),'set-link'),
    button('清缓存',async()=>{if(await ykUI.confirm('清理「'+s.name+'」的登录缓存与本地存储？\n不影响其他店铺，清理后需重新登录本店官方后台。',{ok:'清理缓存',danger:true}))try{await y().shopClearCache?.({shopId:s.id,confirm:true});status(c,'已清理「'+s.name+'」的登录缓存。');}catch(e){status(c,e.message||'清理失败。',true);}},'set-link'),
    button('移除',async()=>{if(await ykUI.confirm('移除「'+s.name+'」？\n会话与知识保留，可随时恢复。',{ok:'移除',danger:true}))void act(s.id,'archive',null,'已移除「'+s.name+'」，可在下方恢复。');},'set-link set-link-danger'));
   r.append(logo,copy,acts);if(s.id===c.ctx.id)r.dataset.current='true';box.append(r);
  }
  const abActs=el('div','set-inline');
  const cleanBakBtn=button('清理备份',async()=>{
   if(!await ykUI.confirm('清理店铺目录备份文件（shops.json.bak / 异常副本）以及已彻底移除店铺的本地残留数据？\n不会影响工作台中的现有店铺。',{ok:'清理备份',danger:true}))return;
   try{
    const res=await y().cleanShopBackups?.({confirm:true});
    const hit=res&&(res.removedBak||res.removedBad||res.removedWorkspace>0||res.removedProxies>0);
    status(c,hit?'已清理店铺备份与本地残留数据。':'没有需要清理的备份或残留数据。');
    if(still(c,seq)())render();
   }catch(e){status(c,e.message||'清理备份失败，请重试。',true);}
  },'set-link');
  if(bakInfo?.hasBak||bakInfo?.hasBad)cleanBakBtn.title='包含 '+(bakInfo.bakCount||0)+' 条备份记录'+(bakInfo.hasBad?'及异常副本':'');
  abActs.append(cleanBakBtn);
  if(arch.length){
   abActs.append(button('全部彻底移除',async()=>{
    if(!await ykUI.confirm('彻底移除全部 '+arch.length+' 家已移除的店铺？\n将永久删除它们的本地会话、商品知识、代理配置与登录缓存，无法恢复。',{ok:'全部彻底移除',danger:true}))return;
    try{const res=await y().purgeArchivedShops({confirm:true});status(c,'已彻底移除 '+(res?.count||arch.length)+' 家店铺并清理其本地数据。');await window.refresh?.();if(still(c,seq)())render();}
    catch(e){status(c,e.message||'彻底移除失败，请重试。',true);}
   },'set-link set-link-danger'));
  }
  const ab=panel(c.pane,'已移除的店铺',abActs);
  if(!arch.length)ab.append(el('p','set-lead set-pad','没有已移除的店铺'));
  for(const s of arch){const r=el('div','set-shop set-shop-archived'),copy=el('div','set-shop-copy');copy.append(el('strong','',s.name),el('small','',(names[s.platform]||s.platform)+' · 移除于 '+fmtTime(s.archivedAt)));
   const acts=el('div','set-shop-actions');
   acts.append(
    button('恢复',()=>act(s.id,'restore',null,'已恢复「'+s.name+'」。'),'set-link'),
    button('彻底移除',async()=>{
     if(!await ykUI.confirm('彻底移除「'+s.name+'」？\n将永久删除该店的本地会话、商品知识、代理配置与登录缓存，无法恢复，并释放该店铺名称。',{ok:'彻底移除',danger:true}))return;
     try{await y().purgeShop({id:s.id,confirm:true});status(c,'已彻底移除「'+s.name+'」并清理本地数据。');await window.refresh?.();if(still(c,seq)())render();}
     catch(e){status(c,e.message||'彻底移除失败，请重试。',true);}
    },'set-link set-link-danger')
   );
   r.append(window.channelIdentity?.badge(s.platform)||el('span'),copy,acts);ab.append(r);}
 };
 // 关于：版本 + 一句话状态。只说用户能听懂的结果，不展示服务器、模型、目录等技术细节。
 const PROBLEMS={auth:['连不上易客服务','检查网络后重新检查'],storage:['这台电脑上的数据保存不了','重启易客；仍不行请联系客服'],shops:['店铺列表没读出来','重启易客后再试'],records:['部分接待记录没读出来','重启易客后再试'],model:['AI 服务暂时不可用','小易会先用话术模板回复'],vault:['无法记住登录','每次打开易客需要重新登录']};
 P.about=async(c,seq)=>{
  const ok=still(c,seq),hero=el('div','set-about');c.pane.append(hero);
  const logo=new Image(64,64);logo.src='assets/yike-mark-256.png';logo.alt='';const copy=el('div','set-about-copy');copy.append(el('strong','','易客 AI'),el('span','','—'));hero.append(logo,copy);
  const health=el('div','set-health');c.pane.append(health);
  let a;try{a=await y().about();}catch{if(!ok())return;}if(!ok())return;
  if(a)copy.lastChild.textContent='版本 '+a.version+(a.mock?' · 离线演示':'');
  async function diagnose(){health.replaceChildren(window.ykUI.art('wait',56),el('strong','','正在检查…'));
   let r=null;try{r=await y().diagnose();}catch{}if(!ok())return;health.replaceChildren();
   const bad=(r?.checks||[]).filter(x=>x.level==='error'||x.level==='warn').filter(x=>PROBLEMS[x.id]);
   const again=button('',()=>void diagnose(),'set-button');again.append(icon('refresh'),el('span','','重新检查'));
   if(!r){health.append(window.ykUI.art('think',72),el('strong','','没能完成检查'),again);return;}
   if(!bad.length){health.dataset.ok='true';health.append(window.ykUI.art('safe',72),el('strong','','一切正常'),el('span','set-health-at','检查于 '+fmtTime(r.at).slice(11)),again);return;}
   health.dataset.ok='false';health.append(window.ykUI.art('think',72),el('strong','','有 '+bad.length+' 项需要处理'));
   const list=el('ul','set-health-list');for(const x of bad){const [t,h]=PROBLEMS[x.id];const li=el('li');li.dataset.check=x.id;li.append(el('b','',t),el('span','',h));list.append(li);}
   health.append(list,again);}
  void diagnose();
 };
 function render(){
  const c=current;if(!c)return;const seq=++gen;c.abort?.abort();c.abort=new AbortController();c.pane.replaceChildren();status(c,'');
  for(const b of c.list.querySelectorAll('.set-nav-item')){const yes=b.dataset.key===section;if(yes)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current');}
  const meta=flat.find(x=>x[0]===section);c.title.textContent=meta[1];c.sub.textContent=subtitles[section]||'';c.page.dataset.section=section;
  const r=P[section](c,seq);if(r?.catch)r.catch(()=>{if(current===c&&gen===seq)status(c,'页面未能读取，请重试。',true);});
 }
 return Object.freeze({mount,unmount,open,setUnread});
})();

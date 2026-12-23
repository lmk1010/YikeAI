'use strict';
// 新店首次登录引导：1) 商品同步过渡页（可重试/可跳过，不中断后台拉取） 2) 店铺配置页（快捷生效后进入工作台）。
window.shopOnboarding=(()=>{
 const NS='http://www.w3.org/2000/svg';
 const el=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!=null)n.textContent=text;return n;};
 const btn=(label,run,extra='ghost')=>{const b=el('button','btn '+extra,label);b.type='button';b.onclick=run;return b;};
 function iconSvg(kind){
  const s=document.createElementNS(NS,'svg'),p=document.createElementNS(NS,'path');
  s.setAttribute('viewBox','0 0 24 24');s.setAttribute('aria-hidden','true');
  const d=kind==='done'?'m5 12 4.5 4.5L19 7':kind==='error'?'M12 8v5m0 3.5h.01M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Z':'M20 11a8 8 0 1 0-2.3 5.7M20 5v6h-6';
  p.setAttribute('d',d);s.append(p);return s;
 }

 const states=new Map();
 let root=null,activeShopId=null,cfg={};
 const hostEl=()=>document.getElementById('shop-onboarding');
 const pname=p=>cfg.platformName?.(p)||p||'';

 function getOrCreate(shopId,meta={}){
  let s=states.get(shopId);
  if(!s){
   s={shopId,name:meta.name||'新店铺',platform:meta.platform||'',step:'sync',sync:{state:'running',total:0,done:0,added:0,updated:0,skipped:0,error:''},rules:null,rulesLoading:false,rulesError:'',saving:false,form:null};
   states.set(shopId,s);
  }else{
   if(meta.name)s.name=meta.name;
   if(meta.platform)s.platform=meta.platform;
  }
  return s;
 }

 function isOpen(shopId=activeShopId){
  return !!(shopId&&states.has(shopId)&&activeShopId===shopId);
 }

 function notifyHost(){
  const box=hostEl();
  const visible=isOpen(activeShopId);
  if(box)box.hidden=!visible;
  cfg.onVisibilityChange?.(visible);
 }

 function syncActiveShop(shopId){
  activeShopId=shopId||null;
  render();
  notifyHost();
 }

 function open(meta){
  if(!meta?.shopId)return;
  const s=getOrCreate(meta.shopId,meta);
  activeShopId=meta.shopId;
  render();
  notifyHost();
  void cfg.api?.syncProductStatus?.({shopId:meta.shopId}).then(st=>{
   if(!states.has(meta.shopId)||!st)return;
   if(st.state&&st.state!=='idle')s.sync={...s.sync,...st};
   if(activeShopId===meta.shopId)render();
  }).catch(()=>{});
 }

 function updateShop(meta){
  if(!meta?.shopId||!states.has(meta.shopId))return;
  const s=states.get(meta.shopId);
  if(meta.name)s.name=meta.name;
  if(s.form&&!s.form.nameTouched)s.form.shopName=s.name;
  if(activeShopId===meta.shopId)render();
 }

 function onSyncEvent(ev){
  if(!ev?.shopId)return;
  const s=states.get(ev.shopId);
  if(!s)return;
  if(ev.name)s.name=ev.name;
  s.sync={...s.sync,state:ev.state||s.sync.state,total:Number(ev.total)||0,done:Number(ev.done)||0,added:Number(ev.added)||0,updated:Number(ev.updated)||0,skipped:Number(ev.skipped)||0,error:ev.error||''};
  if(activeShopId===ev.shopId)render();
 }

 function dismiss(shopId){
  if(!shopId)return false;
  const had=states.delete(shopId);
  if(activeShopId===shopId||!had){
   const box=hostEl();if(box)box.replaceChildren();
  }
  notifyHost();
  return had;
 }

 async function completeOnboarding(shopId,{message=''}={}){
  try{await cfg.api?.finishShopOnboarding?.({shopId});}catch{}
  dismiss(shopId);
  try{await cfg.onDone?.(shopId);}catch{}
  if(message)cfg.notice?.(message);
 }

 async function retrySync(s){
  s.sync={...s.sync,state:'running',error:''};
  render();
  try{
   await cfg.api?.syncProducts?.({shopId:s.shopId});
  }catch(e){
   const msg=String(e?.message||e||'商品同步失败').replace(/^Error invoking remote method '[^']+': (Error: )?/u,'');
   s.sync={...s.sync,state:'error',error:msg};
   render();
  }
 }

 async function ensureRules(s){
  if(s.rules||s.rulesLoading)return;
  s.rulesLoading=true;s.rulesError='';render();
  try{
   const r=await cfg.api?.channelRules?.(s.shopId);
   if(!states.has(s.shopId))return;
   s.rules=r||{};
   s.form={
    shopName:s.name,
    nameTouched:false,
    autoReply:!!r?.autoReply,
    avoidHuman:r?.avoidHuman!==false,
    handoffRules:r?.handoffRules!==false,
    handoffWords:(r?.handoffWords||'').split(',').filter(Boolean).join('，'),
    welcomeEnabled:!!r?.welcomeEnabled,
    welcome:r?.welcome||'',
    automaticDraft:r?.automaticDraft!==false,
    ticketCategory:r?.ticketCategory||'other'
   };
  }catch(e){
   s.rulesError=String(e?.message||e||'读取店铺规则失败').replace(/^Error invoking remote method '[^']+': (Error: )?/u,'');
  }finally{
   s.rulesLoading=false;
   if(activeShopId===s.shopId)render();
  }
 }

 function goStep(s,step){
  s.step=step;
  if(step==='config')void ensureRules(s);
  render();
 }

 function headerNode(s){
  const head=el('header','so-head');
  const id=el('div','so-identity');
  const badge=window.channelIdentity?.badge?.(s.platform)||el('span');
  const copy=el('div','so-title-copy');
  copy.append(el('strong','',s.name),el('small','',pname(s.platform)+' · 新店初始化向导'));
  id.append(badge,copy);
  const steps=el('ol','so-steps');
  const s1=el('li','so-step');
  s1.dataset.state=s.step==='sync'?'active':'done';
  s1.append(el('span','so-step-num','1'),el('span','','同步商品知识'));
  const s2=el('li','so-step');
  s2.dataset.state=s.step==='config'?'active':'pending';
  s2.append(el('span','so-step-num','2'),el('span','','店铺配置'));
  steps.append(s1,s2);
  head.append(id,steps);
  return head;
 }

 function renderSyncCard(s){
  const card=el('section','so-card');
  const st=s.sync.state||'running';
  const hero=el('div','so-hero');
  const mark=el('div','so-mark');mark.dataset.state=st;mark.append(iconSvg(st));
  const copy=el('div','so-hero-copy');
  const title=st==='running'?'正在同步「'+s.name+'」的商品信息…':st==='error'?'商品信息同步失败':(s.sync.total>0||s.sync.added>0||s.sync.updated>0)?'商品信息同步完成':'暂未读取到在售商品';
  const desc=st==='running'?'正在从官方后台读取在售商品并整理到「知识 → 商品知识」，你可先去配置店铺或跳过引导，后台会继续同步。'
   :st==='error'?(s.sync.error||'未能读取官方后台商品，可点击重试，或先跳过稍后在「知识」页手动同步。')
   :(s.sync.total>0||s.sync.added>0||s.sync.updated>0)
    ?('共读取 '+s.sync.total+' 件在售商品：新增 '+s.sync.added+' 条，更新 '+s.sync.updated+' 条（已写入知识库）。')
    :'官方页面刚连接时可能尚未载入在售商品。你可以点击「重新同步」，或先进入店铺配置，稍后在「知识」页随时点击「同步商品」。';
  copy.append(el('h2','',title),el('p','',desc));
  hero.append(mark,copy);card.append(hero);

  if(st==='running'){
   const prog=el('div','so-progress');
   const track=el('div','so-track'),fill=el('div','so-fill');
   const hasCount=s.sync.total>0;
   track.dataset.indeterminate=String(!hasCount);
   fill.style.width=hasCount?Math.max(8,Math.min(100,Math.round((s.sync.done/s.sync.total)*100)))+'%':'38%';
   track.append(fill);
   const meta=el('div','so-progress-meta');
   meta.append(el('span','',hasCount?('已处理 '+s.sync.done+' / '+s.sync.total+' 件（新增 '+s.sync.added+' · 更新 '+s.sync.updated+'）'):'正在连接官方后台读取在售商品…'),el('span','',hasCount?Math.round((s.sync.done/s.sync.total)*100)+'%':'进行中'));
   prog.append(track,meta);card.append(prog);
  }

  const tips=el('ul','so-tip-list');
  tips.append(
   el('li','','仅只读采集商品名称、价格、库存、规格等信息用于辅助起草与答疑，不修改店铺线上商品。'),
   el('li','','同步完成后结果会自动写入本店「知识」页，后续随用随查。')
  );
  card.append(tips);

  const actions=el('div','so-actions');
  const skipBtn=btn('跳过引导',()=>void completeOnboarding(s.shopId,{message:'已跳过引导，后台将继续完成商品同步'}),'ghost');
  const right=el('div','so-actions-group');
  if(st==='running'){
   right.append(btn('跳过，去店铺配置',()=>goStep(s,'config'),'primary'));
  }else if(st==='error'){
   right.append(btn('跳过，去店铺配置',()=>goStep(s,'config'),'ghost'),btn('重试同步',()=>void retrySync(s),'primary'));
  }else{
   right.append(btn('跳过配置，直接进入',()=>void completeOnboarding(s.shopId),'ghost'));
   if(s.sync.total===0){
    right.append(btn('下一步：店铺配置',()=>goStep(s,'config'),'ghost'),btn('重新同步',()=>void retrySync(s),'primary'));
   }else{
    right.append(btn('重新同步',()=>void retrySync(s),'ghost'),btn('下一步：店铺配置',()=>goStep(s,'config'),'primary'));
   }
  }
  actions.append(skipBtn,right);
  card.append(actions);
  return card;
 }

 function syncBannerNode(s){
  const banner=el('div','so-sync-banner');
  const st=s.sync.state||'running';
  banner.dataset.state=st;
  const text=st==='running'
   ?(s.sync.total>0?'后台商品同步中：'+s.sync.done+' / '+s.sync.total+' 件…':'后台正在同步商品信息，配置完成后即可使用…')
   :st==='error'
    ?('商品同步失败：'+(s.sync.error||'未知错误'))
    :(s.sync.total>0?'商品已同步（共 '+s.sync.total+' 件，新增 '+s.sync.added+' 条）':'暂未同步到在售商品，可点右侧重试或稍后在「知识」页同步');
  banner.append(el('span','',text));
  if(st!=='running'){
   banner.append(btn(st==='error'?'重试同步':'再同步一次',()=>void retrySync(s),'business-link'));
  }
  return banner;
 }

 function switchControl(id,label,checked,onChange){
  const i=el('input','so-switch');i.type='checkbox';i.id=id;i.setAttribute('aria-label',label);i.checked=!!checked;
  i.onchange=()=>onChange(i.checked,i);return i;
 }

 function renderConfigCard(s){
  const card=el('section','so-card');
  card.append(syncBannerNode(s));
  if(s.rulesLoading){
   card.append(el('p','','正在读取店铺默认配置…'));
   const acts=el('div','so-actions');
   acts.append(btn('返回同步页',()=>goStep(s,'sync'),'ghost'),btn('跳过，保持默认',()=>void completeOnboarding(s.shopId),'ghost'));
   card.append(acts);
   return card;
  }
  if(s.rulesError&&!s.form){
   card.append(el('p','so-error',s.rulesError));
   const acts=el('div','so-actions');
   acts.append(btn('返回同步页',()=>goStep(s,'sync'),'ghost'));
   const right=el('div','so-actions-group');
   right.append(btn('跳过，保持默认',()=>void completeOnboarding(s.shopId),'ghost'),btn('重新读取配置',()=>{s.rulesError='';void ensureRules(s);},'primary'));
   acts.append(right);card.append(acts);
   return card;
  }

  const f=s.form||(s.form={shopName:s.name,nameTouched:false,autoReply:false,avoidHuman:true,handoffRules:true,handoffWords:'',welcomeEnabled:false,welcome:'',automaticDraft:true,ticketCategory:'other'});
  const form=el('form','so-form');
  const errLine=el('p','so-error');errLine.hidden=true;

  // 1. 店铺名称
  const rName=el('div','so-field-row'),cName=el('div','so-field-copy');
  const lName=el('label','','店铺显示名称');lName.htmlFor='so-shop-name';
  cName.append(lName,el('small','','已自动识别官方店名，可根据习惯微调'));
  const iName=el('input','so-input');iName.id='so-shop-name';iName.maxLength=80;iName.value=f.shopName;
  iName.oninput=()=>{f.shopName=iName.value;f.nameTouched=true;};
  rName.append(cName,iName);form.append(rName);

  // 2. AI 接待
  const rAuto=el('div','so-field-row'),cAuto=el('div','so-field-copy');
  cAuto.append(el('strong','','AI 自动接待'),el('small','',s.platform==='pdd'?'仅在空闲时接待待回复会话；售后/投诉转入本机人工队列':'新消息自动起草并回复；售后及转人工词自动转交客服'));
  rAuto.append(cAuto,switchControl('so-auto-reply','AI 自动接待',f.autoReply,v=>{f.autoReply=v;}));
  form.append(rAuto);

  // 3. 避让人工
  const rAvoid=el('div','so-field-row'),cAvoid=el('div','so-field-copy');
  cAvoid.append(el('strong','','避让人工'),el('small','','人工客服在官方后台回复时，AI 先暂停介入'));
  rAvoid.append(cAvoid,switchControl('so-avoid-human','避让人工',f.avoidHuman,v=>{f.avoidHuman=v;}));
  form.append(rAvoid);

  // 4. 转人工规则与触发词
  const rHandoff=el('div','so-field-row so-stack'),hTop=el('div','so-row-inline'),cHandoff=el('div','so-field-copy');
  cHandoff.append(el('strong','','转人工触发词'),el('small','','买家提到这些词时自动转入人工队列（逗号分隔）'));
  hTop.append(cHandoff,switchControl('so-handoff-on','启用转人工规则',f.handoffRules,v=>{f.handoffRules=v;tHandoff.disabled=!v;}));
  const tHandoff=el('textarea','so-textarea');tHandoff.rows=2;tHandoff.value=f.handoffWords;tHandoff.disabled=!f.handoffRules;tHandoff.setAttribute('aria-label','转人工触发词');
  tHandoff.oninput=()=>{f.handoffWords=tHandoff.value;};
  rHandoff.append(hTop,tHandoff);form.append(rHandoff);

  // 5. 欢迎语
  const rWel=el('div','so-field-row so-stack'),wTop=el('div','so-row-inline'),cWel=el('div','so-field-copy');
  cWel.append(el('strong','','新会话欢迎语'),el('small','','买家首次发起对话时自动发送或用于首句推荐'));
  const tWel=el('textarea','so-textarea');tWel.rows=2;tWel.maxLength=200;tWel.value=f.welcome;tWel.placeholder='例如：您好，欢迎光临，请问有什么可以帮您？';tWel.setAttribute('aria-label','欢迎语内容');
  const wCount=el('span','',f.welcome.length+' / 200');
  const wMeta=el('div','so-submeta');wMeta.append(el('span','','最多 200 字'),wCount);
  const wToggle=switchControl('so-welcome-on','启用新会话欢迎语',f.welcomeEnabled,v=>{f.welcomeEnabled=v;});
  wToggle.disabled=!f.welcome.trim()&&!f.welcomeEnabled;
  tWel.oninput=()=>{f.welcome=tWel.value;wCount.textContent=tWel.value.length+' / 200';wToggle.disabled=!tWel.value.trim()&&!wToggle.checked;if(!tWel.value.trim()&&wToggle.checked){wToggle.checked=false;f.welcomeEnabled=false;}};
  wTop.append(cWel,wToggle);
  rWel.append(wTop,tWel,wMeta);form.append(rWel);

  // 6. 自动起草 + 默认售后类型
  const rDraft=el('div','so-field-row'),cDraft=el('div','so-field-copy');
  cDraft.append(el('strong','','打开会话时自动起草'),el('small','','在会话页点开买家消息时自动生成参考回复草稿'));
  rDraft.append(cDraft,switchControl('so-auto-draft','打开会话时自动起草',f.automaticDraft,v=>{f.automaticDraft=v;}));
  form.append(rDraft);

  const rCat=el('div','so-field-row'),cCat=el('div','so-field-copy');
  cCat.append(el('label','','新待办默认类型'),el('small','','从会话新建售后或跟进工单时的默认分类'));
  const selCat=el('select','so-select');selCat.id='so-ticket-cat';
  for(const [k,v] of [['other','其他'],['refund','退款／换货'],['shipping','补发／物流'],['address','修改地址']])selCat.append(new Option(v,k));
  selCat.value=f.ticketCategory;selCat.onchange=()=>{f.ticketCategory=selCat.value;};
  cCat.firstChild.htmlFor=selCat.id;
  rCat.append(cCat,selCat);form.append(rCat);

  const actions=el('div','so-actions');
  const backBtn=btn('返回同步页',()=>goStep(s,'sync'),'ghost');
  const skipBtn=btn('跳过，保持默认',()=>void completeOnboarding(s.shopId,{message:'已跳过配置，可随时在「设置 → 接待规则」中调整'}),'ghost');
  const saveBtn=el('button','btn primary',s.saving?'保存中…':'保存配置并完成');saveBtn.type='submit';saveBtn.disabled=s.saving;
  const right=el('div','so-actions-group');right.append(skipBtn,saveBtn);
  actions.append(backBtn,right);

  form.onsubmit=async e=>{
   e.preventDefault();
   if(s.saving)return;
   const nextName=String(f.shopName||'').trim();
   if(!nextName){errLine.textContent='请填写店铺显示名称。';errLine.hidden=false;iName.focus();return;}
   if(f.welcomeEnabled&&!String(f.welcome||'').trim()){errLine.textContent='开启欢迎语前请先填写欢迎语内容。';errLine.hidden=false;tWel.focus();return;}
   errLine.hidden=true;s.saving=true;saveBtn.disabled=true;saveBtn.textContent='保存中…';
   try{
    if(nextName!==s.name){
     await cfg.api.manageShop({id:s.shopId,op:'rename',value:nextName});
     s.name=nextName;
    }
    await cfg.api.settings({
     shopId:s.shopId,
     autoReply:!!f.autoReply,
     avoidHuman:!!f.avoidHuman,
     handoffRules:!!f.handoffRules,
     handoffWords:String(f.handoffWords||''),
     welcome:String(f.welcome||'').trim(),
     welcomeEnabled:!!f.welcomeEnabled,
     automaticDraft:!!f.automaticDraft,
     ticketCategory:f.ticketCategory||'other'
    });
    await completeOnboarding(s.shopId,{message:'已保存「'+s.name+'」配置，可开始接待'});
   }catch(err){
    errLine.textContent=String(err?.message||err||'保存配置失败，请重试').replace(/^Error invoking remote method '[^']+': (Error: )?/u,'');
    errLine.hidden=false;
   }finally{
    if(states.has(s.shopId)){s.saving=false;if(activeShopId===s.shopId){saveBtn.disabled=false;saveBtn.textContent='保存配置并完成';}}
   }
  };

  form.append(errLine,actions);
  card.append(form);
  return card;
 }

 function render(){
  const box=hostEl();if(!box)return;
  if(!isOpen(activeShopId)){box.replaceChildren();return;}
  const s=states.get(activeShopId);
  const shell=el('div','so-shell');
  shell.append(headerNode(s),s.step==='config'?renderConfigCard(s):renderSyncCard(s));
  box.replaceChildren(shell);
 }

 function init(options={}){
  cfg={...options};
  root=hostEl();
 }

 return Object.freeze({init,open,updateShop,onSyncEvent,syncActiveShop,isOpen,dismiss});
})();

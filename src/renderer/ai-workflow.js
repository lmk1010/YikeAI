'use strict';
// All strings from customers, store knowledge and operators are rendered as text, not HTML.
const workflow=(()=>{
 const node=(tag,text,cls='')=>{const n=document.createElement(tag);n.className=cls;if(text!=null)n.textContent=text;return n;};
 const get=id=>document.getElementById(id);
 const names={handoff:'转入人工队列',resume:'恢复接待',reviewed:'人工确认回复内容',live_sent:'已在官方页面发送',auto_sent:'AI 接待已回复',auto_welcome:'AI 接待已发欢迎语',transferred:'已转接给同事',takeover:'人工接管',release:'交回 AI 接待',demo_sent:'演示：已发送',unconfirmed:'发送未确认'};
 let ctx=null,resolveReview=null,controlBusy=false;
 let lastWidth=-1,isComposing=false,compositionEnded=-Infinity;
 function sizeEditor(){
  const t=get('draft');if(!t||t.offsetWidth<1)return;
  const style=getComputedStyle(t),minimum=parseFloat(style.minHeight)||50,cap=parseFloat(style.maxHeight)||160;
  const position=t.scrollTop;
  t.style.height='auto';const target=Math.min(Math.max(t.scrollHeight,minimum),cap);
  t.style.height=target+'px';t.style.overflowY=t.scrollHeight>target+1?'auto':'hidden';
  t.scrollTop=Math.min(position,Math.max(0,t.scrollHeight-t.clientHeight));
 }
 function updateEditor(c){
  const t=get('draft'),len=t.value.length,limit=4000,overflow=len>limit;
  t.setAttribute('aria-invalid',String(overflow));get('wf-length').hidden=len<limit-250;
  get('wf-length').textContent=overflow?'超出 '+(len-limit)+' 字，请缩短后再确认':len+' / '+limit;
  if(overflow)get('send').disabled=true;
 }
 function editorKeys(e){
  if(window.yikeAppearance?.replyShortcut===false||e.isComposing||isComposing||e.keyCode===229||e.key==='Process'||performance.now()-compositionEnded<100)return false;
  if(e.key!=='Enter'||e.shiftKey||e.altKey)return false;
  // 快捷键触发发送；是否弹二次确认由 reviewReason 决定。
  return window.yikeAppearance?.enterSend===true?!(e.ctrlKey||e.metaKey):(e.ctrlKey||e.metaKey);
 }
 function notes(c){return (c.workspace?.flowEvents||[]).filter(e=>e.chatId===c.chat);}
 function held(c){return !!c.chat&&(Object.hasOwn(c.workspace?.handoffs||{},c.chat)||c.selected?.handoff===true);}
 function taken(c){return !!c.chat&&Object.hasOwn(c.workspace?.takeovers||{},c.chat);}
 function label(c){
  if(held(c))return '待人工';
  if(taken(c))return '人工接管中';
  if(c.draft?.stale)return '新来信待核对';
  const last=notes(c).at(-1);
  if(last&&!c.draft.text&&['demo_sent','live_sent','auto_sent','auto_welcome','unconfirmed'].includes(last.action))return names[last.action];
  return c.draft?.triage?.label||'待核对';
 }
 function evidence(container,c){
  container.replaceChildren();const list=c.draft?.evidence||[];
  if(!list.length){container.append(node('p','未引用商品知识，请自行核实。','wf-muted'));return;}
  for(const ref of list){const article=node('article',null,'wf-citation');article.append(node('strong',ref.title),node('p',ref.body));container.append(article);}
 }
 function render(){
  if(!ctx)return;const c=ctx();updateEditor(c);const locked=held(c),busy=controlBusy||c.busy;
  get('wf-badge').textContent=label(c);get('wf-badge').dataset.held=String(locked);
  get('wf-controls').hidden=!c.chat;
  const takeover=get('wf-takeover'),takenNow=taken(c);
  if(takeover){takeover.hidden=!c.chat||locked;takeover.textContent=takenNow?'交回 AI':'人工接管';takeover.disabled=!c.ready||busy;takeover.title=takenNow?'交回 AI 自动接待，小易继续自动回复此会话':'人工接管此会话，暂停 AI 自动回复；人工可正常发送';takeover.dataset.active=String(takenNow);}
  get('wf-handoff').textContent=locked?'恢复接待':'转人工';
  get('wf-handoff').hidden=!!(c.chat&&takenNow);
  get('wf-handoff').disabled=!c.ready||busy;get('wf-evidence').disabled=!c.ready||busy;
  if(locked){get('send').disabled=true;get('regen').disabled=true;}
  const trail=get('wf-trail');trail.replaceChildren();
  const history=notes(c).slice(-5).reverse();
  if(!history.length){trail.append(node('p',c.chat?'暂无人工操作记录。':'选择会话后查看记录。','wf-muted'));return;}
  for(const row of history){
   const item=node('li');const time=node('time',new Date(row.at).toLocaleTimeString('zh-CN',{hour:'2-digit',minute:'2-digit',hour12:false}));
   time.title=new Date(row.at).toLocaleString('zh-CN');item.append(time,node('span',names[row.action]||'已记录'));
   if(row.reason)item.append(node('small',row.reason));
   if(row.action==='reviewed'&&row.sources?.length)item.append(node('small','参考：'+row.sources.join('、')));
   trail.append(item);
  }
 }
 // 发送前是否需要二次确认：默认直接发，只有两种情况才弹「确认回复」。
 //  · 草稿生成后买家又发了新消息（草稿可能答非所问）
 //  · 售后 / 投诉类（涉及退款、赔付等承诺）
 // 未命中知识、一般咨询等不再拦截，草稿就在输入框里，人已经看过了。
 function reviewReason(c){
  if(!c?.draft)return '';
  if(c.draft.stale)return '草稿生成后有新来信';
  const kind=c.draft.triage?.kind;
  if(kind==='aftercare'||kind==='escalate')return c.draft.triage.label||'售后/投诉';
  return '';
 }
 function display(kind){
  const c=ctx(),dlg=get('wf-dialog');if(!c.ready||dlg.open||resolveReview)return Promise.resolve(false);
  get('wf-dialog-title').textContent=kind==='send'?'确认回复':'回复依据';
  get('wf-recipient').textContent=[c.shopName,c.selected?.title||'当前会话'].join('  /  ');
  const knowledgeChanged=(c.draft.evidence||[]).some(ref=>!c.workspace?.knowledge?.some(row=>row.id===ref.id&&row.body===ref.body&&row.title===ref.title));
  const alerts=[c.draft.stale?'草稿生成后有新来信，请重新核对。':'',knowledgeChanged?'引用的知识已变更。下方保留起草时的原文，建议重新生成。':'',c.draft.triage?.reason||'请核对信息和回复对象。'];
  get('wf-note').textContent=alerts.filter(Boolean).join(' ');
  evidence(get('wf-sources'),c);
  get('wf-preview').hidden=kind!=='send';get('wf-copy').textContent=c.draft.text.trim();
  get('wf-effect').hidden=kind!=='send';get('wf-effect').textContent=c.mock?'只发到演示会话':'将在「'+c.shopName+'」官方页面的这个会话里发送';
  get('wf-confirm').hidden=kind!=='send';get('wf-confirm').textContent=c.mock?'确认演示发送':'发送到官方页面';
  get('wf-cancel').textContent=kind==='send'?'返回编辑':'关闭';
  get('wf-sources').hidden=false;get('wf-sources').previousElementSibling.hidden=false;get('wf-note').previousElementSibling.hidden=false;
  return new Promise(resolve=>{resolveReview=resolve;dlg.showModal();get('wf-cancel').focus()});
 }
 function start(getContext,actions){
  ctx=getContext;
  const editor=get('draft');
  const hint=()=>{const ap=window.yikeAppearance;get('wf-input-hint').textContent=ap?.replyShortcut===false?'Enter 换行 · 点按钮发送':ap?.enterSend?'Shift Enter 换行 · Enter 发送':document.documentElement.dataset.chrome==='mac'?'Enter 换行 · ⌘ Enter 发送':'Enter 换行 · Ctrl Enter 发送';};hint();document.documentElement.addEventListener('yike:appearance-change',hint);
  editor.addEventListener('compositionstart',()=>{isComposing=true});
  editor.addEventListener('compositionend',()=>{isComposing=false;compositionEnded=performance.now();sizeEditor()});
  editor.addEventListener('input',sizeEditor);
  new ResizeObserver(entries=>{const width=entries[0]?.contentRect.width??0;if(width>0&&Math.abs(width-lastWidth)>.5){lastWidth=width;sizeEditor();}}).observe(editor);
  get('wf-evidence').onclick=()=>void display('evidence');
  const dlg=get('wf-dialog');
  get('wf-confirm').onclick=()=>dlg.close('confirm');
  get('wf-cancel').onclick=()=>dlg.close('cancel');
  dlg.addEventListener('cancel',()=>{dlg.returnValue='cancel'});
  dlg.addEventListener('close',()=>{const fn=resolveReview;resolveReview=null;const confirmed=dlg.returnValue==='confirm';dlg.returnValue='';fn?.(confirmed);});
  const takeoverBtn=get('wf-takeover');
  if(takeoverBtn)takeoverBtn.onclick=async()=>{const c=ctx();if(!c.ready||controlBusy||!c.chat)return;controlBusy=true;render();
   try{
    const releasing=taken(c);
    await actions.record(c,releasing?'release':'takeover',releasing?{reason:'交回 AI 接待'}:{reason:'人工接管'});
    await actions.sync();
    actions.notice(releasing?'已交回 AI，小易会继续自动接待':'已人工接管，小易不会自动回复此会话');
   }catch(e){actions.notice(String(e?.message||e).replace(/^Error invoking remote method '[^']+': (Error: )?/u,''),true)}finally{controlBusy=false;render()}
  };
  get('wf-handoff').onclick=()=>{const c=ctx();if(!c.ready||controlBusy)return;
   const kind=held(c)?'resume':'handoff';
   const perform=async reason=>{
    if(controlBusy)return;controlBusy=true;render();
    try{
     if(ctx().token!==c.token||ctx().chat!==c.chat)throw Error('会话已切换，请重试。');
     await actions.record(c,kind,{reason});await actions.sync();
     actions.notice(kind==='handoff'?'已转人工，小易不会自动回复':'已恢复接待。');
    }finally{controlBusy=false;render();}
   };
   if(kind==='resume'){actions.form('恢复接待',[['reason','人工处置说明','','long',160]],async v=>perform(v.reason.trim()));return;}
   actions.form('转人工',[['reason','转人工原因（勿填客户隐私）',c.draft?.triage?.manual?c.draft.triage.reason:'','long',160]],async v=>{if(v.reason.trim().length>160)throw Error('请将原因控制在 160 字以内');await perform(v.reason.trim())});
  };
  render();
 }
 return {start,render,held,taken,sizeEditor,editorKeys,reviewReason,review:()=>display('send')};
})();

'use strict';
// This surface acts only on the captured, locally recorded conversation. Opening its
// menu is never an instruction to open, read, send to or navigate to a customer.
window.yikeConversationActions=(()=>{
 const make=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!=null)n.textContent=text;return n;};
 const composition=e=>e.isComposing||e.keyCode===229||e.key==='Process';
 function create({lookup,current,choose,notice,fail}){
  const menu=document.getElementById('conversation-actions'),list=document.getElementById('conversations'),head=document.getElementById('chat-more'),fallback=()=>document.querySelector('[data-queue][aria-pressed=true]')||document.getElementById('import-chat');
  let target=null,sessionKey='',source='more',spot=null,signature='',presentedRevision=null;
  const controls='conversation-actions';
  const same=(a,b)=>!!a&&!!b&&a.id===b.id&&a.shop===b.shop;
  const rowFor=t=>[...list.querySelectorAll('.conv-entry')].find(n=>n.dataset.chat===t.id&&n.dataset.shop===t.shop);
  const opener=(t,type=source)=>!t?null:type==='header'?(same(current(),t)?head:null):rowFor(t)?.querySelector(type==='row'?'.conv':'.conv-more');
  function tellExpanded(t,value){if(!t)return;const row=rowFor(t);row?.querySelectorAll('[aria-haspopup=menu]').forEach(b=>b.setAttribute('aria-expanded',String(value)));if(same(current(),t))head.setAttribute('aria-expanded',String(value));}
  function close(restore=false){
   if(!target)return;const t=target,type=source;tellExpanded(t,false);target=null;signature='';presentedRevision=null;sessionKey='';menu.hidden=true;menu.replaceChildren();
   if(restore){const b=opener(t,type)||fallback();if(b?.getClientRects().length)b.focus({preventScroll:true});}
  }
  function entries(c){
   const open=!!c.canOpen&&!c.mock,unread=!!c.unread||c.unreadReminder===true,manual=c.id.startsWith('manual:');
   const live=c.id.startsWith('live:'),work=manual||live?'':'这个会话不支持此操作',flow=manual||live?'':work;
   return [
    {id:'open',label:'打开会话',symbol:'i-chat',hint:flow},
    {id:unread?'read':'unread',label:unread?'标为已读':'标为未读',symbol:'i-task',hint:flow,group:1},
    {id:c.handoff?'resume':'handoff',label:c.handoff?'恢复接待':'转入人工队列',symbol:'i-task',hint:flow},
    // 飞鸽 / 咚咚 / 拼多多能力：把买家转给店里其他在线客服。
    {id:'transfer',label:'转接给同事',symbol:'i-chat',hint:!live||!['douyin','jd','pdd'].includes(c.platform)?'目前只支持抖店、京东或拼多多会话':c.owner==='other'?'他人接待中，本号不能转接':c.closed?'会话已结束，不能转接':''},
    {id:'exportHistory',label:'导出聊天记录',symbol:'i-search',hint:!live?'目前只支持导出已连接官方会话的聊天记录':''},
    {id:'newTicket',label:'新建工单',symbol:'i-plus',hint:flow},
    {id:'link',label:'关联已有待办',symbol:'i-task',hint:work||(c.linkableTickets?'':'本店没有未关联的待处理事项')},
    {id:'tickets',label:'查看关联工单',count:c.linkedTickets||0,symbol:'i-search',hint:work||(c.linkedTickets?'':'此会话尚未关联工单')},
    {id:'store',label:'打开该店官方后台',symbol:'i-channel-sheet',hint:open?'':c.mock?'离线演示不打开真实店铺后台':'当前渠道未提供内嵌入口',group:1}];
  }
  function glyph(id){const svg=document.createElementNS('http://www.w3.org/2000/svg','svg'),u=document.createElementNS(svg.namespaceURI,'use');svg.setAttribute('aria-hidden','true');u.setAttribute('href','#'+id);svg.append(u);return svg;}
  function position(){
   if(!target)return;const a=opener(target),r=a?.getBoundingClientRect();if(!r){close();return;}
   const b=menu.getBoundingClientRect(),x=spot?spot.x:r.right-b.width,y=spot?spot.y:r.bottom+4,margin=6;
   menu.style.left=Math.max(margin,Math.min(innerWidth-b.width-margin,x))+'px';menu.style.top=Math.max(margin,Math.min(innerHeight-b.height-margin,y))+'px';
   // 从触发点展开：右键在指针处，按钮在右上角。
   const ox=spot?spot.x-parseFloat(menu.style.left):b.width,oy=spot?spot.y-parseFloat(menu.style.top):0;
   menu.style.setProperty('--yk-menu-origin',Math.round(Math.max(0,Math.min(b.width,ox)))+'px '+Math.round(Math.max(0,Math.min(b.height,oy)))+'px');
  }
  function refresh({initial=false}={}){
   if(!target)return;const c=lookup(target);if(!c||!opener(target)){close(true);return;}if(!initial&&presentedRevision!==c.revision){close(true);notice('这条会话刚有新来信，请重新核对。');return;}presentedRevision=c.revision;tellExpanded(target,true);
   const actions=entries(c),sig=JSON.stringify([c.title,c.shopLabel,c.reference,c.revision,actions]);if(sig===signature&&!initial){position();return;}
   const was=menu.contains(document.activeElement),focusId=document.activeElement?.dataset.convAction;signature=sig;menu.replaceChildren();
   const ctx=make('div','conv-menu-recipient');ctx.id='conversation-actions-title';ctx.append(make('strong','',c.title),make('small','',c.shopLabel+(c.reference?' · '+c.reference:'')));ctx.title=c.title+' · '+c.shopLabel+(c.reference?' · '+c.reference:'');menu.append(ctx);
   for(const item of actions){
    if(item.group){const sep=make('div','conv-menu-rule');sep.setAttribute('role','separator');menu.append(sep);}
    const b=make('button','conv-menu-item');b.type='button';b.tabIndex=-1;b.setAttribute('role','menuitem');b.dataset.convAction=item.id;b.setAttribute('aria-label',item.label);
    const caption=make('span','');caption.append(make('span','',item.label));if(item.hint){const small=make('small','',item.hint);small.id='conv-menu-reason-'+item.id;caption.append(small);b.setAttribute('aria-describedby',small.id);b.setAttribute('aria-disabled','true');}
    b.append(glyph(item.symbol),caption);if(item.count){const n=make('span','conv-menu-count',String(item.count));b.append(n);}
    b.onclick=()=>{if(item.hint){notice(item.hint);return;}const live=lookup(target);if(!live||!same(live,c)){close(true);return;}
     close(true);try{Promise.resolve(choose(item.id,c)).catch(fail);}catch(e){fail(e);}};
    menu.append(b);
   }position();
   if(was||initial) (menu.querySelector('[data-conv-action="'+(focusId||'open')+'"]')||menu.querySelector('[role=menuitem]')).focus({preventScroll:true});
  }
  function open(ref,type,event){
   const c=lookup(ref);if(!c||document.querySelector('dialog[open]'))return;
   const sk=JSON.stringify([ref.shop,ref.id,type]);if(target&&sessionKey===sk&&event?.type==='click'){close(true);return;}
   close();target={shop:ref.shop,id:ref.id};source=type;sessionKey=sk;spot=event?.type==='contextmenu'&&(event.clientX||event.clientY)?{x:event.clientX,y:event.clientY}:null;
   menu.hidden=false;refresh({initial:true});
  }
  function wireContext(item,ref,type){
   item.addEventListener('contextmenu',e=>{if(e.defaultPrevented)return;e.preventDefault();e.stopPropagation();open(ref(),type,e);});
   item.addEventListener('keydown',e=>{if(composition(e)||e.altKey||e.metaKey||e.ctrlKey)return;
    if((e.shiftKey&&e.key==='F10')||e.key==='ContextMenu'){e.preventDefault();e.stopPropagation();open(ref(),type);}});
  }
  function wrap(b,c,selected){
   const wrapper=make('div','conv-entry'+(selected?' selected':''));wrapper.dataset.shop=c.shop;wrapper.dataset.chat=c.id;wrapper.setAttribute('role','group');wrapper.setAttribute('aria-label',c.title+' · '+c.shopName);
   const ref=()=>({shop:c.shop,id:c.id});wireContext(b,ref,'row');b.setAttribute('aria-haspopup','menu');b.setAttribute('aria-controls',controls);b.setAttribute('aria-expanded','false');b.setAttribute('aria-keyshortcuts','Shift+F10');
   const more=make('button','conv-more','•••');more.type='button';more.title='会话操作';more.setAttribute('aria-label','会话操作');more.setAttribute('aria-description',c.title+' · '+c.shopName);more.setAttribute('aria-haspopup','menu');more.setAttribute('aria-controls',controls);more.setAttribute('aria-expanded','false');more.onclick=e=>open(ref(),'more',e);wireContext(more,ref,'more');wrapper.append(b,more);return wrapper;
  }
  head.onclick=e=>open(current(),'header',e);wireContext(head,current,'header');
  list.addEventListener('keydown',e=>{if(composition(e)||e.shiftKey||e.ctrlKey||e.metaKey||e.altKey||!e.target.matches('.conv')||!['ArrowUp','ArrowDown','Home','End'].includes(e.key))return;
   const a=[...list.querySelectorAll('.conv')],i=a.indexOf(e.target);const j=e.key==='Home'?0:e.key==='End'?a.length-1:Math.max(0,Math.min(a.length-1,i+(e.key==='ArrowDown'?1:-1)));e.preventDefault();a[j]?.focus();});
  menu.addEventListener('keydown',e=>{if(composition(e))return;
   if(e.key==='Escape'){e.preventDefault();e.stopPropagation();close(true);return;}if(e.key==='Tab'){close(true);return;}
   if(!['ArrowUp','ArrowDown','Home','End'].includes(e.key)||e.altKey||e.metaKey||e.ctrlKey)return;
   const a=[...menu.querySelectorAll('[role=menuitem]')],i=a.indexOf(document.activeElement),j=e.key==='Home'?0:e.key==='End'?a.length-1:(i+(e.key==='ArrowDown'?1:-1)+a.length)%a.length;e.preventDefault();e.stopPropagation();a[j]?.focus();
  });
  document.addEventListener('pointerdown',e=>{if(target&&!menu.contains(e.target)&&!opener(target)?.contains(e.target))close();},true);
  document.addEventListener('focusin',e=>{if(target&&!menu.contains(e.target)&&!opener(target)?.contains(e.target))close();});
  list.addEventListener('scroll',()=>{if(target&&!menu.contains(document.activeElement))close();else if(target)position();},{passive:true});
  window.addEventListener('resize',position);window.addEventListener('blur',()=>close());
  return {wrap,close,refresh};
 }
 return {create};
})();

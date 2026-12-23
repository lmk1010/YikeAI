'use strict';
// All channel actions operate on the trusted local account directory. No merchant-page scripting.
window.yikeChannelDesk=(()=>{
 const $=s=>document.querySelector(s);
 const node=(tag,cls,text)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text!=null)e.textContent=text;return e;};
 const button=(cls,text)=>{const b=node('button',cls,text);b.type='button';return b;};
 const svgns='http://www.w3.org/2000/svg';
 const glyphs={ai:'M10 2.5l1.6 4.4 4.4 1.6-4.4 1.6L10 14.5l-1.6-4.4L4 8.5l4.4-1.6zM15.5 13l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8z',open:'M9 4H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h9a2 2 0 0 0 2-2v-4m-5-8h6v6m0-6-8 8',chat:'M4 4h12a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2H8l-4 3v-3a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z',rename:'M3 16.9l3.5-.7L16.7 6 14 3.3 3.7 13.6zM12.5 5l2.6 2.6',pin:'M7 3h7l-1.2 4.8L15 10v1.4H5V10l2.9-2.3zM10 12v5',archive:'M16.5 8V5.4A1.4 1.4 0 0 0 15.1 4H4.9a1.4 1.4 0 0 0-1.4 1.4v9.2A1.4 1.4 0 0 0 4.9 16H10m2.3-3h5.4',restore:'M3.5 10a6.5 6.5 0 1 1 2 4.8M3.5 5.8V10h4.2'};
 function icon(key){const s=document.createElementNS(svgns,'svg');s.setAttribute('viewBox','0 0 20 20');s.setAttribute('aria-hidden','true');if(key==='more'){for(const x of [4,10,16]){const dot=document.createElementNS(svgns,'circle');dot.setAttribute('cx',x);dot.setAttribute('cy','10');dot.setAttribute('r','1.6');dot.setAttribute('fill','currentColor');dot.setAttribute('stroke','none');s.append(dot);}}else{const p=document.createElementNS(svgns,'path');p.setAttribute('d',glyphs[key]);s.append(p);}return s;}
 function create(ctx){
  const shops=$('#shops'),filter=$('#channel-filter'),filterLine=$('#channel-filter-line'),filterToggle=$('#channel-filter-toggle'),clear=$('#channel-filter-clear'),archiveList=$('#archived-shops'),fold=$('#nav-fold'),tabs=$('#hub-functions'),disclosure=$('#channel-disclosure');
  let signature='',query='',target=null,anchorKind='more',restoreFocus=true,viewGeneration=0;
  const menu=node('dialog','desk-menu-dialog'),items=node('div','desk-menu-items'),caption=node('div','desk-menu-caption');
  menu.id='channel-actions-menu';menu.setAttribute('aria-label','店铺操作');items.setAttribute('role','menu');items.setAttribute('aria-label','店铺操作');menu.append(caption,items);
  const sheet=node('dialog','desk-sheet');sheet.id='desk-channel-dialog';sheet.setAttribute('aria-labelledby','desk-dialog-title');document.body.append(menu,sheet);
  const selected=id=>ctx.shops().find(s=>s.id===id);
  function findRow(id){return [...shops.children].find(n=>n.dataset.shopId===id);}
  function focusShop(id,kind='link'){const r=findRow(id);if(r&&!shops.hidden)r.querySelector(kind==='more'?'.shop-overflow':'.shop-link')?.focus({preventScroll:true});else if(!filterLine.hidden)filter.focus();else if(!$('#add-shop').disabled)$('#add-shop').focus();}
  function closeMenu(restore=true){if(!menu.open)return;restoreFocus=restore;menu.close();markExpanded();}
  function markExpanded(){for(const b of shops.querySelectorAll('.shop-overflow'))b.setAttribute('aria-expanded',String(menu.open&&b.closest('[data-shop-id]')?.dataset.shopId===target));}
  menu.addEventListener('close',()=>{markExpanded();if(!menu.open&&restoreFocus&&!document.querySelector('dialog[open]')&&ctx.auth())focusShop(target,anchorKind);});
  menu.addEventListener('click',e=>{if(e.target===menu&&!inside(menu,e))closeMenu();});
  function inside(d,e){const r=d.getBoundingClientRect();return e.clientX>=r.left&&e.clientX<=r.right&&e.clientY>=r.top&&e.clientY<=r.bottom;}
  function openMenu(id,anchor,point){
   const shop=selected(id);if(!shop||!ctx.auth()||sheet.open||document.querySelector('dialog[open]:not(#channel-actions-menu)'))return;
   if(menu.open)closeMenu(false);target=id;anchorKind=anchor.classList.contains('shop-link')?'link':'more';restoreFocus=true;
   const platform=ctx.platform(shop.platform),canOpen=ctx.canBrowse(shop),label=ctx.demo()?'打开本地预览':'打开店铺后台';caption.textContent=shop.name;caption.title=shop.name+' · '+platform;items.replaceChildren();
   const choices=[...(canOpen?[['open',label,()=>ctx.navigate(id,'channel')]]:[]),['pin',shop.pinned?'取消置顶':'置顶店铺',async()=>{await mutate(id,'pin',!shop.pinned);focusShop(id,'more');ctx.notice(shop.pinned?'已取消置顶':'已置顶店铺');}],...(ctx.demo()?[]:[['ai',ctx.status?.(id)?.ai?'关闭 AI 接待':'开启 AI 接待',()=>ctx.toggleAi?.(id)]]),['rename','重命名',()=>editName(id)],['archive','从工作台移除',()=>confirmArchive(id)]];
   for(const [key,text,run] of choices){const b=button('desk-menu-action');b.dataset.action=key;b.setAttribute('role','menuitem');b.tabIndex=-1;b.append(icon(key),node('span','',text));b.addEventListener('click',async()=>{closeMenu(false);if(!selected(id)||!ctx.auth())return;try{await run();}catch(e){ctx.fail(e);}});items.append(b);}
   const r=anchor.getBoundingClientRect();menu.style.left='0px';menu.style.top='0px';menu.showModal();markExpanded();
   // Clamp to viewport including the Mac titlebar and the Windows caption button region.
   const m=menu.getBoundingClientRect(),pad=8,left=point?.x??r.right-m.width,below=point?.y??r.bottom+3,above=point?.y??r.top;
   menu.style.left=Math.round(Math.max(pad,Math.min(left,innerWidth-m.width-pad)))+'px';
   menu.style.top=Math.round(Math.max(pad,Math.min(below+m.height+pad<=innerHeight?below:above-m.height-3,innerHeight-m.height-pad)))+'px';
   // 菜单从触发点展开：右键在指针处，按钮在按钮角。
   const ox=point?point.x-parseFloat(menu.style.left):r.right-parseFloat(menu.style.left),oy=point?point.y-parseFloat(menu.style.top):(below+m.height+pad<=innerHeight?0:m.height);
   menu.style.setProperty('--yk-menu-origin',Math.round(Math.max(0,Math.min(m.width,ox)))+'px '+Math.round(Math.max(0,Math.min(m.height,oy)))+'px');
   items.firstElementChild?.focus({preventScroll:true});
  }
  menu.addEventListener('keydown',e=>{
   if(e.altKey||e.metaKey||e.ctrlKey)return;
   if(e.key==='Tab'){e.preventDefault();closeMenu();return;}
   const opts=[...items.children];if(!opts.length||!['Home','End','ArrowUp','ArrowDown'].includes(e.key))return;e.preventDefault();const i=opts.indexOf(document.activeElement);
   opts[e.key==='Home'?0:e.key==='End'?opts.length-1:(i+(e.key==='ArrowUp'?-1:1)+opts.length)%opts.length]?.focus({preventScroll:true});
  });
  shops.addEventListener('contextmenu',e=>{const row=e.target.closest('[data-shop-id]');if(!row)return;e.preventDefault();if(menu.open&&target===row.dataset.shopId)return;openMenu(row.dataset.shopId,row.querySelector('.shop-link'),{x:e.clientX,y:e.clientY});});
  shops.addEventListener('keydown',e=>{if(e.key!=='ContextMenu'&&!(e.key==='F10'&&e.shiftKey))return;const r=e.target.closest('[data-shop-id]');if(!r)return;e.preventDefault();e.stopPropagation();openMenu(r.dataset.shopId,e.target);});
  window.addEventListener('resize',()=>{if(menu.open)closeMenu();});
  new MutationObserver(()=>{if(!ctx.auth()){viewGeneration++;if(menu.open)closeMenu(false);if(sheet.open)sheet.close();filter.value='';query='';signature='';}}).observe(document.documentElement,{attributes:true,attributeFilter:['data-auth-state']});
  function setFilter(open,focus=true){
   if(open&&disclosure.getAttribute('aria-expanded')==='false')disclosure.click();
   filterLine.hidden=!open;filterToggle.setAttribute('aria-expanded',String(open));
   if(!open){filter.value='';query='';}render();
   if(focus){(open?filter:filterToggle).focus({preventScroll:true});}
  }
  filterToggle.onclick=()=>setFilter(filterLine.hidden);filter.oninput=()=>{query=filter.value.trim().toLocaleLowerCase();render();};
  clear.onclick=()=>{filter.value='';query='';render();filter.focus();};
  filter.onkeydown=e=>{if(e.key==='Escape'){e.stopPropagation();e.preventDefault();if(query)clear.click();else setFilter(false);}else if(e.key==='ArrowDown'){const first=shops.querySelector('.shop-link');if(first){e.preventDefault();first.focus();}}};
  disclosure.addEventListener('click',()=>{if(disclosure.getAttribute('aria-expanded')==='false'&&!filterLine.hidden)setFilter(false,false);});
  function foldNav(hidden,save=false){
   tabs.hidden=hidden;fold.setAttribute('aria-expanded',String(!hidden));fold.title=hidden?'展开工作台功能':'收起功能，为渠道留出更多空间';
   if(save)try{localStorage.setItem('yike:fold-functions:v1',hidden?'1':'0');}catch{}
  }
  try{foldNav(localStorage.getItem('yike:fold-functions:v1')==='1');}catch{}
  fold.onclick=()=>foldNav(!tabs.hidden,true);
  function render(){
   const list=ctx.shops(),arch=ctx.archived(),cur=ctx.current(),state=JSON.stringify([list.map(s=>[s.id,s.name,s.platform,!!s.pinned,ctx.status?.(s.id)]),arch.map(s=>s.id),cur,query,!!filterLine.hidden,ctx.auth()]);
   if(state===signature)return;signature=state;
   const activeEl=document.activeElement,prevRow=activeEl?.closest('#shops [data-shop-id]'),keep=prevRow&&[prevRow.dataset.shopId,activeEl.classList.contains('shop-overflow')?'more':'link'],top=shops.scrollTop;
   const visible=list.filter(s=>!query||(s.name+' '+ctx.platform(s.platform)).toLocaleLowerCase().includes(query));
   window.channelIdentity.channelCount(list.length);$('#rail-channel-count').textContent=query?visible.length+' / '+list.length:String(list.length);
   filterToggle.disabled=!list.length&&filterLine.hidden;clear.hidden=!filter.value;archiveList.hidden=!arch.length;archiveList.textContent='已移除店铺 · '+arch.length;archiveList.setAttribute('aria-label','已移除店铺（'+arch.length+'）');
   const frag=document.createDocumentFragment();
   if(!visible.length){
    const empty=node('div','desk-list-empty'),t=node('span','',query?'没有匹配的店铺':arch.length?'没有使用中的店铺':'还没有店铺');empty.append(t);
    if(query){const reset=button('desk-link','清除筛选');reset.onclick=()=>{clear.click();};empty.append(reset);}
    else if(!arch.length)empty.classList.add('desk-list-first');
    frag.append(empty);
   }
   for(const shop of visible){
    const row=node('div','shop'+(shop.id===cur?' active':''));row.dataset.shopId=shop.id;
    const b=button('btn shop-link'),name=node('span','shop-name',shop.name),label=node('span','channel-label');b.setAttribute('aria-pressed',String(shop.id===cur));
    b.title=shop.name+' · '+ctx.platform(shop.platform)+(shop.pinned?' · 已置顶':'');b.setAttribute('aria-label',b.title);b.onclick=()=>void ctx.choose(shop.id).catch(ctx.fail);
    const sub=node('small','muted-small',ctx.platform(shop.platform));if(shop.pinned){const pin=icon('pin');pin.classList.add('desk-pin');sub.prepend(pin);}
    // Store connection state and AI switch, as in the reference client's store list.
    const st=ctx.status?.(shop.id);if(st&&!ctx.demo()){const names={online:'在线',login:'未登录',dropped:'掉线',error:'连接失败',connecting:'连接中',offline:'未打开'};const dot=node('span','shop-status',names[st.status]||'未打开');dot.dataset.status=st.status||'offline';sub.append(dot);if(st.ai){const ai=node('span','shop-ai','AI');ai.title='AI 接待已开启';sub.append(ai);}if(st.reason&&st.status!=='online')dot.title=st.reason;b.title+=' · '+(names[st.status]||'未打开')+(st.reason&&st.status!=='online'?'（'+st.reason+'）':'')+(st.ai?' · AI 接待已开启':'');}
    label.append(name,sub);b.append(window.channelIdentity.badge(shop.platform),label);
    const more=button('shop-overflow');more.title='更多操作（也可右键）';more.setAttribute('aria-label',shop.name+' · 更多操作');more.setAttribute('aria-haspopup','menu');more.setAttribute('aria-controls',menu.id);more.setAttribute('aria-expanded',String(menu.open&&target===shop.id));more.append(icon('more'));more.onclick=()=>openMenu(shop.id,more);row.append(b,more);frag.append(row);
   }
   shops.replaceChildren(frag);shops.scrollTop=top;if(keep&&!menu.open&&!sheet.open)focusShop(...keep);
  }
  async function mutate(id,op,value){await window.yike.manageShop({id,op,value});if(!ctx.auth())return;await ctx.refresh();}
  function buildSheet(title,desc){
   if(sheet.open)sheet.close();const seq=++viewGeneration;sheet.replaceChildren();
   const h=node('h2','',title);h.id='desk-dialog-title';sheet.append(h);
   if(desc){const d=node('p','desk-help',desc);d.id='desk-dialog-help';sheet.setAttribute('aria-describedby',d.id);sheet.append(d);}else{sheet.removeAttribute('aria-describedby');}
   const error=node('p','desk-error');error.setAttribute('role','alert');error.hidden=true;
   const active=()=>seq===viewGeneration&&sheet.open&&ctx.auth();
   const fail=e=>{if(active()){error.textContent=String(e?.message||e).replace(/^Error invoking remote method '[^']+': (Error: )?/u,'');error.hidden=false;}};
   return {error,active,fail};
  }
  function editName(id){
   const shop=selected(id);if(!shop)return;const x=buildSheet('重命名店铺','');
   const form=node('form','desk-form'),label=node('label','', '店铺名称'),input=node('input','desk-input'),actions=node('footer','desk-sheet-actions'),save=button('btn primary','保存'),cancel=button('btn ghost','取消');
   label.htmlFor='desk-rename';input.id='desk-rename';input.name='name';input.maxLength=80;input.value=shop.name;input.required=true;input.autocomplete='off';save.type='submit';save.disabled=true;
   input.oninput=()=>{save.disabled=!input.value.trim()||input.value.trim()===shop.name;x.error.hidden=true;};cancel.onclick=()=>sheet.close();
   actions.append(cancel,save);form.append(label,input,x.error,actions);sheet.append(form);sheet.showModal();input.focus();input.select();
   sheet.onclose=()=>{if(!sheet.open)focusShop(id,'more');};
   form.onsubmit=async e=>{e.preventDefault();if(save.disabled||!x.active())return;save.disabled=true;try{await mutate(id,'rename',input.value);if(x.active()){sheet.close();ctx.notice('已改名');}}catch(e){x.fail(e);save.disabled=false;input.focus();}};
  }
  function confirmArchive(id){
   const shop=selected(id);if(!shop||!ctx.auth())return;
   const x=buildSheet('移除「'+shop.name+'」？','会话、知识和待办都保留，可随时恢复。');
   const f=node('footer','desk-sheet-actions'),cancel=button('btn ghost','取消'),archive=button('btn primary','移除');cancel.onclick=()=>sheet.close();
   f.append(cancel,archive);sheet.append(x.error,f);sheet.showModal();cancel.focus();sheet.onclose=()=>{if(!sheet.open)focusShop(selected(id)?id:ctx.current(),'more');};
   archive.onclick=async()=>{if(archive.disabled||!x.active())return;archive.disabled=true;
    try{if(ctx.current()===id)$('#channel-host').dataset.browserStarted='false';await mutate(id,'archive');if(!x.active())return;sheet.close();ctx.notice('已移除，可随时恢复');}catch(e){x.fail(e);archive.disabled=false;}};
  }
  function showArchive(){
   const rows=ctx.archived();if(!rows.length||!ctx.auth())return;
   const x=buildSheet('已移除店铺','恢复后，原有会话、知识和售后待办会回到同一个店铺。');const list=node('ul','desk-archived-list'),footer=node('footer','desk-sheet-actions'),done=button('btn ghost','关闭');
   let restored='';done.onclick=()=>sheet.close();
   for(const shop of rows){const li=node('li',''),text=node('span','desk-archive-name'),title=node('strong','',shop.name),meta=node('small','',ctx.platform(shop.platform)),restore=button('btn ghost','恢复');
    restore.setAttribute('aria-label','恢复 '+shop.name);title.title=shop.name;text.append(title,meta);li.append(window.channelIdentity.badge(shop.platform),text,restore);
    restore.onclick=async()=>{if(!x.active()||restore.disabled)return;restore.disabled=true;try{await mutate(shop.id,'restore');if(!x.active())return;restored=shop.id;const next=li.nextElementSibling||li.previousElementSibling;li.remove();ctx.notice('已恢复店铺');if(!list.children.length)sheet.close();else next?.querySelector('button')?.focus();}catch(e){x.fail(e);restore.disabled=false;}};list.append(li);}
   footer.append(done);sheet.append(list,x.error,footer);sheet.showModal();done.focus();sheet.onclose=()=>{if(!sheet.open){if(archiveList.hidden||restored)focusShop(restored||ctx.current());else archiveList.focus();}};
  }
  archiveList.onclick=showArchive;
  sheet.addEventListener('click',e=>{if(e.target===sheet&&!inside(sheet,e))sheet.close();});
  return {render,confirmArchive,clearFilter(){if(!filterLine.hidden)setFilter(false,false);},editName};
 }
 return {create};
})();

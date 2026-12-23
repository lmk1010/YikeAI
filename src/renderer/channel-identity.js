'use strict';
/* Bundled identifiers, not trust badges or official-account verification. */
window.channelIdentity=(()=>{
 const assets=Object.freeze({pdd:'assets/pinduoduo-channel.png',douyin:'assets/channels/douyin.png',xhs:'assets/channels/xhs.png',kuaishou:'assets/channels/kuaishou.png',taobao:'assets/channels/taobao.png',jd:'assets/channels/jd.png',wechat:'assets/channels/wechat.png',xsd:'assets/channels/douyin.png'});
 const ns='http://www.w3.org/2000/svg';
 function icon(key){
  const svg=document.createElementNS(ns,'svg'),path=document.createElementNS(ns,'path');svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');svg.setAttribute('class','identity-glyph');
  path.setAttribute('d',key==='check'?'m5 12 4.5 4.5L19 7':'M3 10h18l-2.8-5H5.8L3 10Zm2 0v9h14v-9M9 19v-5h6v5');svg.append(path);return svg;
 }
 function badge(id){
  const box=document.createElement('span');box.className='channel-identity';box.setAttribute('aria-hidden','true');box.dataset.channel=id;
  if(Object.hasOwn(assets,id)){
   const pic=new Image(32,32);pic.alt='';pic.decoding='async';pic.onerror=()=>box.replaceChildren(icon('shop'));pic.src=assets[id];box.append(pic);
  }else box.append(icon('shop'));
  return box;
 }
 const hub=document.querySelector('.shell'),railToggle=document.getElementById('rail-width'),disclosure=document.getElementById('channel-disclosure');
 const list=document.getElementById('shops'),narrow=matchMedia('(max-width:799px)');let folded=false,compact=false,count=-1,preferred=null;
 try{const stored=localStorage.getItem('ui:compact-rail');if(stored==='0'||stored==='1')preferred=stored==='1';}catch{}
 const adapt=()=>{compact=preferred??narrow.matches;layout();};narrow.addEventListener('change',adapt);
 function layout(){
  if(!hub||!railToggle||!disclosure||!list)return;
  document.body.classList.toggle('rail-compact',compact);
  railToggle.setAttribute('aria-expanded',String(!compact));
  railToggle.title=compact?'展开店铺列':'收起店铺列';railToggle.setAttribute('aria-label',railToggle.title);
  const collapsed=folded&&!compact&&count>0;
  list.hidden=collapsed;disclosure.setAttribute('aria-expanded',String(!collapsed));disclosure.disabled=count===0;
 }
 if(railToggle)railToggle.onclick=()=>{preferred=compact=!compact;try{localStorage.setItem('ui:compact-rail',compact?'1':'0')}catch{}layout()};
 if(disclosure)disclosure.onclick=()=>{folded=!folded;layout()};
 if(hub){
  for(const b of hub.querySelectorAll('.tabs button')){b.title=b.textContent.trim();b.setAttribute('aria-label',b.title)}
  hub.addEventListener('keydown',e=>{
   if(e.altKey||e.ctrlKey||e.metaKey||!['ArrowDown','ArrowUp','Home','End'].includes(e.key))return;
   const nav=e.target.closest('.tabs,#shops');if(!nav)return;
   const source=nav.id==='shops'?(e.target.closest('[data-shop-id]')?.querySelector('.shop-link')||e.target):e.target;
   const options=[...nav.querySelectorAll(nav.id==='shops'?'.shop-link:not(:disabled)':'button:not(:disabled)')],i=options.indexOf(source);if(i===-1)return;
   e.preventDefault();let next=e.key==='Home'?0:e.key==='End'?options.length-1:(i+(e.key==='ArrowDown'?1:-1)+options.length)%options.length;options[next].focus();
  });
 }
 function channelCount(total){
  if(count>=0&&total>count)folded=false;count=total;
  if(disclosure){document.getElementById('rail-channel-count').textContent=String(total);disclosure.title='渠道列表（'+total+'）'}
  layout();
 }
 adapt();
 // A permanent platform rail, not a popover. A hidden native select remains the only submitted platform value.
 function enhance(select,provided,{demo=false}={}){
  if(!select||select.dataset.enhanced)return;
  const base=select.closest('label'),dialog=select.closest('dialog'),fields=base?.parentElement,name=fields?.querySelector('input[name=name]'),nameLabel=name?.closest('label');
  if(!base||!dialog)return;
  const options=Array.from(select.options),spec=new Map(provided.map(p=>[p.id,p]));if(!options.length)return;
  const el=(tag,cls,content)=>{const n=document.createElement(tag);n.className=cls;if(content)n.textContent=content;return n;};
  base.hidden=true;select.tabIndex=-1;select.dataset.enhanced='true';select.setAttribute('aria-hidden','true');
  const split=el('div','identity-picker'),rail=el('div','identity-rail'),head=el('h3','identity-label','选择平台');
  const list=el('div','identity-options');list.setAttribute('role','listbox');list.setAttribute('aria-label','渠道平台');
  const right=el('div','identity-config'),selected=el('div','identity-current'),text=el('div','identity-current-copy'),title=el('h3','identity-selected-name'),method=el('p','identity-method');
  method.id='identity-method';text.append(title,method);selected.setAttribute('aria-live','polite');selected.setAttribute('aria-atomic','true');
  rail.append(head,list);
  if(nameLabel){
   right.append(selected,nameLabel);split.append(rail,right);
   if(!name.placeholder)name.placeholder='例如：品牌旗舰店';name.autocomplete='off';name.maxLength=80;
  }else split.append(rail);
  base.after(split);
  const buttons=options.map((o,i)=>{
   const b=el('button','identity-option');b.type='button';b.id='channel-option-'+i;b.setAttribute('role','option');
   b.append(badge(o.value),el('span','identity-option-label',o.text),icon('check'));b.onclick=()=>choose(i,false);list.append(b);return b;
  });
  function paint(){
   const selectedIndex=select.selectedIndex,o=options[selectedIndex];if(!o)return;
   for(const [i,b] of buttons.entries()){b.tabIndex=i===selectedIndex?0:-1;b.setAttribute('aria-selected',String(i===selectedIndex));}
   title.textContent=o.text;
   method.textContent=demo?'本地演示':spec.get(o.value)?.canOpen?'官方商家后台':'暂无网页入口';
   selected.replaceChildren(badge(o.value),text);
  }
  function choose(i,moveFocus){
   if(i<0||i>=options.length)return;select.selectedIndex=i;select.dispatchEvent(new Event('change',{bubbles:true}));if(moveFocus)buttons[i].focus();
  }
  list.addEventListener('keydown',e=>{
   if(e.altKey||e.ctrlKey||e.metaKey)return;const target=e.target.closest('[role=option]'),i=buttons.indexOf(target);if(i<0)return;
   const columns=Math.max(1,getComputedStyle(list).gridTemplateColumns.split(' ').filter(Boolean).length);
   const colMove={ArrowDown:columns,ArrowUp:-columns,ArrowLeft:-1,ArrowRight:1};
   const index=e.key==='Home'?0:e.key==='End'?buttons.length-1:Object.hasOwn(colMove,e.key)?Math.min(buttons.length-1,Math.max(0,i+colMove[e.key])):null;
   if(index!==null){e.preventDefault();choose(index,true);}
  });
  select.addEventListener('change',paint);paint();buttons[select.selectedIndex]?.focus({preventScroll:true});
 }
 return Object.freeze({badge,enhance,channelCount});
})();

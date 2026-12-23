'use strict';
/* One select-only combobox per preference. Focus stays on its trigger; arrows preview,
 * Enter/Space applies, Escape/Tab/outside click dismisses without changing preferences. */
window.appearanceSettings=(()=>{
 const el=(name,clazz,text)=>{const x=document.createElement(name);if(clazz)x.className=clazz;if(text!=null)x.textContent=text;return x;};
 const shapes={theme:'M12 3a9 9 0 1 0 0 18z M12 3a9 9 0 0 1 0 18',density:'M4 6h16M4 12h16M4 18h16',down:'m7 10 5 5 5-5',check:'m5 12 4 4L19 6'};
 const svg=(shape)=>{const s=document.createElementNS('http://www.w3.org/2000/svg','svg'),p=document.createElementNS(s.namespaceURI,'path');s.setAttribute('viewBox','0 0 24 24');s.setAttribute('aria-hidden','true');p.setAttribute('d',shapes[shape]);s.append(p);return s;};
 const entries=[
  {id:'theme',label:'主题',hint:'跟随系统时，随设备的外观自动切换。',items:[['system','跟随系统','s'],['light','浅色','l'],['dark','深色','d']],set(v){return window.yikeAppearance.setTheme(v);}},
  {id:'density',label:'列表间距',hint:'调整导航、会话和记录列表的行距，字号保持不变。',items:[['standard','标准','s'],['compact','紧凑','c']],set(v){return window.yikeAppearance.setDensity(v);}}
 ];
 let mounted=null,dispose=null;
 function unmount(){dispose?.();dispose=null;mounted=null;}
 function mount(box){
  if(mounted?.parentElement===box)return;
  unmount();box.replaceChildren();
  const abort=new AbortController(),signal=abort.signal,root=document.documentElement;
  const section=el('section','appearance-settings-page');section.setAttribute('aria-labelledby','appearance-title');mounted=section;
  const title=el('h3','','外观与间距');title.id='appearance-title';
  const intro=el('p','appearance-lead','用于工作台。登录页沿用此设备的外观。');
  const rows=el('div','appearance-rows');section.append(title,intro,rows);box.append(section);
  const bindings=[];let opened=null;
  const close=()=>{if(!opened)return;const {trigger,menu,popupAbort}=opened;opened=null;popupAbort.abort();trigger.setAttribute('aria-expanded','false');trigger.removeAttribute('aria-activedescendant');if(menu.matches(':popover-open'))menu.hidePopover();};
  function row(spec){
   const base='appearance-'+spec.id,row=el('div','appearance-setting-row'),info=el('div','appearance-setting-info'),label=el('h3','',spec.label),hint=el('p','',spec.hint);
   label.id=base+'-label';hint.id=base+'-hint';info.append(label,hint);
   const trigger=el('button','appearance-combo');trigger.id=base;trigger.type='button';trigger.setAttribute('role','combobox');trigger.setAttribute('aria-haspopup','listbox');trigger.setAttribute('aria-expanded','false');trigger.setAttribute('aria-labelledby',label.id);trigger.setAttribute('aria-describedby',hint.id);
   const value=el('span','appearance-value');trigger.append(value,svg('down'));
   const menu=el('div','appearance-menu');menu.setAttribute('popover','manual');menu.id=base+'-list';menu.setAttribute('role','listbox');menu.setAttribute('aria-labelledby',label.id);trigger.setAttribute('aria-controls',menu.id);
   const options=spec.items.map(([v,text],idx)=>{
    const opt=el('div','appearance-option');opt.id=base+'-opt-'+v;opt.setAttribute('role','option');opt.dataset.value=v;opt.append(el('span','',text),svg('check'));
    opt.addEventListener('pointermove',e=>{if(e.pointerType==='mouse'&&opened?.trigger===trigger)setActive(idx);},{signal});
    opt.addEventListener('pointerdown',e=>{if(e.button===0)e.preventDefault();},{signal});
    opt.addEventListener('click',()=>commit(idx),{signal});menu.append(opt);return opt;
   });
   let activeIndex=0;
   const selected=()=>Math.max(0,spec.items.findIndex(x=>x[0]===window.yikeAppearance[spec.id]));
   const sync=()=>{const ix=selected();value.textContent=spec.items[ix][1];options.forEach((o,i)=>o.setAttribute('aria-selected',String(ix===i)));};
   function setActive(i){activeIndex=Math.max(0,Math.min(options.length-1,i));options.forEach((o,n)=>o.dataset.active=String(n===activeIndex));trigger.setAttribute('aria-activedescendant',options[activeIndex].id);}
   function place(){const r=trigger.getBoundingClientRect(),w=Math.min(216,innerWidth-16),h=menu.offsetHeight;
    menu.style.width=w+'px';menu.style.left=Math.max(8,Math.min(innerWidth-w-8,r.right-w))+'px';const below=r.bottom+h+12<innerHeight;menu.style.top=(below?r.bottom+5:Math.max(6,r.top-h-5))+'px';
    menu.style.setProperty('--yk-menu-origin',(r.right-parseFloat(menu.style.left)-8)+'px '+(below?'0px':'100%'));}
   function open(){if(opened?.trigger===trigger)return;close();const popupAbort=new AbortController(),sig=popupAbort.signal;opened={trigger,menu,popupAbort};sync();trigger.setAttribute('aria-expanded','true');menu.showPopover();setActive(selected());place();
    document.addEventListener('pointerdown',e=>{if(!trigger.contains(e.target)&&!menu.contains(e.target))close();},{capture:true,signal:sig});
    window.addEventListener('resize',close,{signal:sig});document.addEventListener('scroll',e=>{if(!menu.contains(e.target))close();},{capture:true,signal:sig});
   }
   function commit(i){if(opened?.trigger!==trigger)return;close();if(spec.set(spec.items[i][0])===false){document.dispatchEvent(new Event('yike:settings-save-failed'));}trigger.focus({preventScroll:true});}
   trigger.addEventListener('click',()=>{if(opened?.trigger===trigger)close();else open();},{signal});
   trigger.addEventListener('blur',()=>{if(opened?.trigger===trigger)close();},{signal});
   trigger.addEventListener('keydown',e=>{
    if(e.ctrlKey||e.metaKey||e.isComposing)return;
    const isOpen=opened?.trigger===trigger;
    if(e.key==='Tab'){if(isOpen)close();return;}
    if(e.key==='Escape'){if(isOpen){e.preventDefault();e.stopPropagation();close();}return;}
    if(e.key==='Enter'||e.key===' '){e.preventDefault();if(isOpen)commit(activeIndex);else open();return;}
    if(['ArrowUp','ArrowDown','Home','End'].includes(e.key)){
     e.preventDefault();if(e.altKey&&e.key==='ArrowUp'&&isOpen){close();return;}
     if(!isOpen){open();if(e.key==='ArrowUp'||e.key==='ArrowDown')return;}
     setActive(e.key==='Home'?0:e.key==='End'?options.length-1:activeIndex+(e.key==='ArrowDown'?1:-1));return;
    }
    const ix=spec.items.findIndex(x=>e.key.toLowerCase()===x[2]||e.key===x[1][0]);if(ix>=0){e.preventDefault();if(!isOpen)open();setActive(ix);}
   },{signal});
   bindings.push(sync);row.append(info,trigger,menu);rows.append(row);sync();
  }
  entries.forEach(row);
  const sample=el('div','appearance-sample'),cap=el('h3','appearance-sample-caption','列表预览');sample.append(cap);
  const examples=el('div','appearance-example-lines');examples.setAttribute('aria-hidden','true');
  for(const [label,hint] of [['客户会话','接待工作台'],['售后跟进','业务待办']]){const line=el('div','appearance-example-row'),mark=el('i',''),copy=el('span','');copy.append(el('b','',label),el('small','',hint));line.append(mark,copy);examples.append(line);}
  sample.append(examples);section.append(sample);
  root.addEventListener('yike:appearance-change',()=>bindings.forEach(sync=>sync()),{signal});
  const guard=new MutationObserver(()=>{if(root.dataset.authState!=='authenticated'){unmount();section.remove();}});guard.observe(root,{attributes:true,attributeFilter:['data-auth-state']});
  dispose=()=>{close();abort.abort();guard.disconnect();};
 }
 return Object.freeze({mount,unmount});
})();

'use strict';
// A searchable, keyboard-operable, local-only selector for large after-sales queues.
// The native select remains the form value, but a typed query can never submit a previous case ID.
window.yikeCasePicker=(select)=>{
 if(!select?.parentElement)return;
 const wrap=document.createElement('div'),field=select.parentElement,doc=select.ownerDocument;
 wrap.className='field case-picker';field.replaceWith(wrap);const label=doc.createElement('label');
 label.htmlFor='case-picker-query';label.textContent='选择本店待办';wrap.append(label);select.hidden=true;select.required=false;select.removeAttribute('aria-label');select.tabIndex=-1;wrap.append(select);
 const fieldBox=doc.createElement('div'),q=doc.createElement('input'),toggle=doc.createElement('button'),pane=doc.createElement('div'),info=doc.createElement('small'),options=doc.createElement('div'),extra=doc.createElement('button');
 fieldBox.className='case-picker-field';q.id='case-picker-query';q.type='text';q.autocomplete='off';q.spellcheck=false;q.placeholder='搜索事项、类型或编号尾号';q.setAttribute('role','combobox');q.setAttribute('aria-autocomplete','list');q.setAttribute('aria-expanded','false');q.setAttribute('aria-controls','case-picker-options');q.setAttribute('aria-describedby','case-picker-count');q.required=true;q.setCustomValidity('请选择已有待办');
 toggle.type='button';toggle.className='case-picker-toggle';toggle.tabIndex=-1;toggle.innerText='⌄';toggle.setAttribute('aria-label','展开待办列表');toggle.setAttribute('aria-controls','case-picker-options');
 fieldBox.append(q,toggle);pane.className='case-picker-pane';pane.hidden=true;options.setAttribute('role','listbox');options.id='case-picker-options';options.setAttribute('aria-label','本店未关联的待处理事项');extra.type='button';extra.className='case-picker-extra';info.id='case-picker-count';info.setAttribute('role','status');wrap.append(fieldBox,pane,info);pane.append(options,extra);
 const fold=s=>String(s).normalize('NFKC').toLocaleLowerCase();const choices=[...select.options].filter(o=>o.value).map(o=>({id:o.value,label:o.textContent,query:fold(o.textContent)}));
 let results=choices,chosen=null,cursor=-1,limit=40,ime=false,pointerOpening=false;
 function isOpen(){return !pane.hidden;}
 function show(open){pane.hidden=!open;q.setAttribute('aria-expanded',String(open));toggle.setAttribute('aria-label',open?'收起待办列表':'展开待办列表');if(!open)q.removeAttribute('aria-activedescendant');}
 function announce(){info.textContent=chosen?'已选择此待办。':results.length===0?'没有匹配的待办，请修改搜索词。':results.length>limit?'匹配 '+results.length+' 条，已显示 '+limit+' 条。':'匹配 '+results.length+' 条。';}
 function draw(){
  options.replaceChildren();const end=Math.min(results.length,limit);
  for(let i=0;i<end;i++){const x=results[i],item=doc.createElement('div');item.id='case-picker-o-'+i;item.dataset.index=String(i);item.setAttribute('role','option');item.setAttribute('aria-selected',String(x.id===chosen));item.setAttribute('aria-posinset',String(i+1));item.setAttribute('aria-setsize',String(results.length));item.dataset.active=String(i===cursor);item.textContent=x.label;item.title=x.label;options.append(item);}
  extra.hidden=results.length<=limit;extra.textContent='再显示 '+Math.min(40,Math.max(0,results.length-limit))+' 条';announce();
  if(isOpen()&&cursor>=0&&cursor<end){q.setAttribute('aria-activedescendant','case-picker-o-'+cursor);options.children[cursor]?.scrollIntoView({block:'nearest'});}else q.removeAttribute('aria-activedescendant');
 }
 function open(){if(isOpen())return;results=chosen?choices:choices.filter(x=>x.query.includes(fold(q.value.trim())));cursor=chosen?results.findIndex(x=>x.id===chosen):-1;limit=Math.max(40,cursor+1);show(true);draw();}
 function pick(i){const x=results[i];if(!x)return;chosen=x.id;select.value=x.id;q.value=x.label;q.setCustomValidity('');q.setAttribute('aria-invalid','false');show(false);announce();q.focus({preventScroll:true});}
 options.addEventListener('pointerdown',e=>{if(e.target.closest('[role=option]'))e.preventDefault();});
 options.addEventListener('click',e=>{const n=e.target.closest('[role=option]');if(n)pick(Number(n.dataset.index));});
 q.addEventListener('pointerdown',()=>{pointerOpening=true;});q.addEventListener('click',()=>{open();pointerOpening=false;});
 toggle.onpointerdown=e=>e.preventDefault();toggle.onclick=()=>{if(isOpen())show(false);else open();q.focus({preventScroll:true});};
 q.addEventListener('focus',()=>{if(!pointerOpening&&!chosen)open();});
 q.addEventListener('compositionstart',()=>{ime=true;});q.addEventListener('compositionend',()=>{ime=false;});
 q.addEventListener('input',()=>{chosen=null;select.value='';q.setCustomValidity('请选择搜索结果中的待办');q.removeAttribute('aria-invalid');results=choices.filter(x=>x.query.includes(fold(q.value.trim())));limit=40;cursor=-1;show(true);draw();});
 q.addEventListener('invalid',()=>{q.setAttribute('aria-invalid','true');open();});
 extra.addEventListener('pointerdown',e=>e.preventDefault());extra.onclick=()=>{const first=limit;limit+=40;cursor=first;q.focus({preventScroll:true});draw();};
 q.addEventListener('keydown',e=>{if(ime||e.isComposing||e.keyCode===229||e.ctrlKey||e.altKey||e.metaKey||e.shiftKey)return;
  if(e.key==='Escape'&&isOpen()){e.preventDefault();e.stopPropagation();show(false);return;}
  if(e.key==='Tab'){show(false);return;}
  if(e.key==='Enter'&&isOpen()){e.preventDefault();e.stopPropagation();if(cursor>=0)pick(cursor);return;}
  if(!['ArrowDown','ArrowUp','Home','End'].includes(e.key)||(e.key==='Home'||e.key==='End')&&!isOpen())return;
  e.preventDefault();open();if(results.length){cursor=e.key==='Home'?0:e.key==='End'?results.length-1:e.key==='ArrowDown'?Math.min(results.length-1,cursor+1):cursor<0?results.length-1:Math.max(0,cursor-1);if(cursor>=limit)limit=Math.min(results.length,Math.ceil((cursor+1)/40)*40);draw();}
 });
 wrap.addEventListener('focusout',e=>{if(!wrap.contains(e.relatedTarget))show(false);});draw();q.focus();
};

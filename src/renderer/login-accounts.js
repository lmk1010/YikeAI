'use strict';
// Names and a yes/no credential indicator only. Passwords are never returned to this component.
(()=>{
 const el=k=>document.getElementById('auth-'+k);
 const normalize=items=>Array.isArray(items)?items.filter(x=>x&&typeof x.username==='string'&&x.username.length>0&&x.username.length<=48&&x.username.trim()===x.username&&!/[\u0000-\u001f\u007f]/.test(x.username)).slice(0,32).map(x=>({username:x.username,hasSavedPassword:x.hasSavedPassword===true})):[];
 window.createLoginAccountPicker=({onSelect,onForget,onChange,onError})=>{
  const input=el('username'),root=el('account-field'),trigger=el('history-toggle'),pop=el('account-pop'),list=el('account-list'),edit=el('history-edit'),empty=el('history-empty'),manage=el('history-manage'),confirm=el('history-confirm'),cancel=el('history-cancel'),forget=el('history-forget');
  let entries=[],rows=[],mode='select',index=-1,target='',filter='',enabled=false,busy=false,epoch=0,ime=false;
  const entryFor=n=>entries.find(x=>x.username.toLowerCase()===n.toLowerCase())||null;
  const isOpen=()=>!pop.hidden;
  function layout(){
   const box=input.getBoundingClientRect(),down=innerHeight-box.bottom-12,up=box.top-12;
   pop.dataset.place=down<114&&up>down?'above':'below';
   pop.style.setProperty('--yk-menu-origin','50% '+(pop.dataset.place==='above'?'100%':'0px'));
   pop.style.setProperty('--auth-menu-height',Math.max(45,Math.min(200,pop.dataset.place==='above'?up:down))+'px');
  }
  function setActive(i,scroll=false){
   index=i>=0&&i<rows.length?i:-1;
   list.querySelectorAll('[role=option]').forEach((opt,n)=>{
    opt.dataset.active=String(n===index);opt.setAttribute('aria-selected',String(n===index));
    if(n===index&&scroll)opt.scrollIntoView({block:'nearest'});
   });
   if(index>=0&&!pop.hidden&&mode==='select')input.setAttribute('aria-activedescendant','auth-history-opt-'+index);
   else input.removeAttribute('aria-activedescendant');
  }
  function close(){
   pop.hidden=true;input.setAttribute('aria-expanded','false');trigger.setAttribute('aria-expanded','false');
   mode='select';target='';filter='';setActive(-1);
  }
  function select(name){
   const item=entryFor(name);if(!item||!enabled||busy)return;
   close();input.value=name;onSelect(item);
  }
  function render(){
   list.replaceChildren();edit.replaceChildren();rows=entries.filter(x=>!filter||x.username.toLocaleLowerCase().includes(filter.toLocaleLowerCase()));
   list.hidden=mode!=='select';edit.hidden=mode!=='manage';confirm.hidden=mode!=='confirm';
   manage.hidden=mode==='confirm'||entries.length===0;manage.textContent=mode==='manage'?'完成':'管理';
   empty.hidden=mode==='confirm'||(mode==='select'?rows.length:entries.length)>0;
   empty.textContent=entries.length?'没有匹配的账号':'未保存账号。登录时勾选「记住账号」即可添加。';
   if(mode==='select'){
    rows.forEach((item,i)=>{
     const li=document.createElement('li');li.id='auth-history-opt-'+i;li.setAttribute('role','option');li.dataset.index=String(i);
     const name=document.createElement('span');name.textContent=item.username;li.append(name);
     if(item.hasSavedPassword){const tag=document.createElement('small');tag.textContent='已存密码';li.append(tag);}
     li.addEventListener('pointerdown',e=>e.preventDefault());li.addEventListener('click',()=>select(item.username));list.append(li);
    });
   }else if(mode==='manage'){
    entries.forEach(item=>{
     const b=document.createElement('button');b.type='button';b.setAttribute('aria-label','移除 '+item.username);
     const name=document.createElement('span'),action=document.createElement('small');name.textContent=item.username;action.textContent='移除';b.append(name,action);
     b.addEventListener('click',()=>{target=item.username;mode='confirm';render();cancel.focus({preventScroll:true});});edit.append(b);
    });
   }else{
    el('history-prompt').textContent='从此设备移除「'+target+'」和已记住的密码？不会删除易客账号。';
   }
   setActive(index);layout();
  }
  function open(query=''){
   if(!enabled||busy||input.disabled)return;mode='select';target='';filter=query;index=-1;
   pop.hidden=false;input.setAttribute('aria-expanded','true');trigger.setAttribute('aria-expanded','true');render();
  }
  input.addEventListener('click',()=>{if(!isOpen())open();});
  input.addEventListener('compositionstart',()=>{ime=true;});
  input.addEventListener('compositionend',()=>{ime=false;if(entries.length&&input.value)open(input.value.trim());});
  input.addEventListener('input',()=>{
   if(!enabled)return;onChange(entryFor(input.value.trim()));
   if(!ime&&entries.length){if(input.value.trim())open(input.value.trim());else open();}
  });
  function keys(ev){
   if(!enabled||busy||ime||ev.isComposing||ev.keyCode===229)return;
   if(ev.key==='Escape'&&isOpen()){
    ev.preventDefault();ev.stopPropagation();
    if(mode==='confirm'){mode='manage';target='';render();manage.focus();return;}
    close();input.focus({preventScroll:true});return;
   }
   if(ev.target!==input&&ev.target!==trigger)return;
   if(ev.key==='ArrowDown'||ev.key==='ArrowUp'){
    ev.preventDefault();if(!isOpen()||mode!=='select')open();if(!rows.length)return;
    const offset=ev.key==='ArrowDown'?1:-1;setActive(index<0?(offset>0?0:rows.length-1):(index+offset+rows.length)%rows.length,true);input.focus({preventScroll:true});
   }else if(isOpen()&&mode==='select'&&index>=0&&ev.key==='Enter'){ev.preventDefault();select(rows[index].username);}
   else if(isOpen()&&mode==='select'&&index>=0&&(ev.key==='Home'||ev.key==='End')){ev.preventDefault();setActive(ev.key==='Home'?0:rows.length-1,true);}
  }
  root.addEventListener('keydown',keys);
  trigger.addEventListener('click',()=>{if(isOpen()){close();input.focus({preventScroll:true});}else{open();input.focus({preventScroll:true});}});
  manage.addEventListener('click',()=>{mode=mode==='manage'?'select':'manage';filter='';index=-1;render();if(mode==='manage')edit.querySelector('button')?.focus();else input.focus();});
  cancel.addEventListener('click',()=>{mode='manage';target='';render();edit.querySelector('button')?.focus();});
  forget.addEventListener('click',async()=>{
   if(busy||!target)return;const n=target,version=epoch;busy=true;forget.disabled=cancel.disabled=true;
   try{const changed=await onForget(n);if(epoch!==version)return;entries=normalize(changed);filter='';mode=entries.length?'manage':'select';target='';index=-1;render();if(!entries.length){input.focus();}else if(!pop.hidden){(edit.querySelector('button')||manage).focus();}}
   catch(e){if(epoch===version)onError(e);}
   finally{busy=false;forget.disabled=cancel.disabled=false;}
  });
  document.addEventListener('pointerdown',e=>{if(isOpen()&&!root.contains(e.target))close();});
  root.addEventListener('focusout',e=>{if(e.relatedTarget&&!root.contains(e.relatedTarget))close();});
  window.addEventListener('resize',()=>{if(isOpen())layout();});
  return {
   reset(){++epoch;enabled=false;entries=[];close();list.replaceChildren();edit.replaceChildren();trigger.hidden=true;input.removeAttribute('aria-activedescendant');},
   bind(array){++epoch;enabled=true;entries=normalize(array);close();trigger.hidden=false;return entries;},
   lookup:entryFor,close,
   setBusy(yes){trigger.disabled=yes;if(yes)close();}
  };
 };
})();

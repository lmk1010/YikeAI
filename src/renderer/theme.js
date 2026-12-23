'use strict';
// Deliberately synchronous in <head>. Persist only this enumerated appearance preference.
(()=>{
 const root=document.documentElement,key='yike:appearance:v1',modes=['system','light','dark'];
 const densityKey='yike:density:v1',densities=['standard','compact'];
 const system=window.matchMedia('(prefers-color-scheme: dark)');
 const read=()=>{try{const v=localStorage.getItem(key);return modes.includes(v)?v:'system';}catch{return 'system';}};
 const readDensity=()=>{try{const v=localStorage.getItem(densityKey);return densities.includes(v)?v:'standard';}catch{return 'standard';}};
 let scope=null,mode=read(),density=readDensity();
 // Personal boolean preferences. Defaults are the shipped behaviour; storage holds only on/off.
 const flagDefaults=Object.freeze({replyShortcut:true,unreadBadge:true,dockBadge:true,sound:false,enterSend:false,notifyDrop:true,notifyHandoff:true,notifyMessage:false});let flags={...flagDefaults};
 const pk=field=>'yike.personal.v1:'+scope+':'+field;
 function loadPersonal(){
  mode=read();density=readDensity();flags={...flagDefaults};
  if(scope)try{const a=localStorage.getItem(pk('theme')),b=localStorage.getItem(pk('density'));if(modes.includes(a))mode=a;if(densities.includes(b))density=b;for(const k of Object.keys(flagDefaults)){const v=localStorage.getItem(pk(k));if(v==='on'||v==='off')flags[k]=v==='on';}}catch{}
 }
 function bindAccount(id){scope=typeof id==='string'&&/^[0-9a-f]{64}$/.test(id)?id:null;loadPersonal();apply();}
 function save(k,v){try{localStorage.setItem(k,v);return true}catch{return false}}
 function setFlag(field,value){
  if(!scope||!Object.hasOwn(flagDefaults,field)||typeof value!=='boolean'||!save(pk(field),value?'on':'off'))return false;
  flags[field]=value;apply();return true;
 }
 const names={system:'跟随系统',light:'浅色',dark:'深色'};
 const icons={system:'M4 5h16v12H4z M9 21h6 M12 17v4',light:'M12 3v2m0 14v2M3 12h2m14 0h2M5.6 5.6 7 7m10 10 1.4 1.4M5.6 18.4 7 17m10-10 1.4-1.4 M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0',dark:'M20 14.5A8.2 8.2 0 0 1 9.6 4a8.4 8.4 0 1 0 10.4 10.5z'};
 let animTimer=0;
 function apply(){
  const resolved=mode==='system'?(system.matches?'dark':'light'):mode;
  if(root.dataset.theme&&root.dataset.theme!==resolved){root.classList.add('theme-anim');clearTimeout(animTimer);animTimer=setTimeout(()=>root.classList.remove('theme-anim'),320);}
  root.dataset.theme=resolved;root.dataset.themePreference=mode;root.dataset.density=density;
  for(const box of document.querySelectorAll('.appearance-picker')){
   const sel=box.querySelector('select');sel.value=mode;box.title='外观：'+names[mode];sel.setAttribute('aria-label','外观');
   box.querySelector('path').setAttribute('d',icons[mode]);box.querySelector('.appearance-name').textContent=names[mode];
  }
  root.dispatchEvent(new CustomEvent('yike:appearance-change'));
 }
 function select(value){if(!modes.includes(value))return;if(!save(scope?pk('theme'):key,value))return false;mode=value;apply();return true;}
 function setDensity(value){if(!densities.includes(value))return;if(!save(scope?pk('density'):densityKey,value))return false;density=value;apply();return true;}
 // Renderer-only preferences. No IPC, account data or access to merchant documents.
 window.yikeAppearance=Object.freeze({get theme(){return mode;},get density(){return density;},get replyShortcut(){return flags.replyShortcut;},get unreadBadge(){return flags.unreadBadge;},get dockBadge(){return flags.dockBadge;},get sound(){return flags.sound;},get enterSend(){return flags.enterSend;},get notifyDrop(){return flags.notifyDrop;},get notifyHandoff(){return flags.notifyHandoff;},get notifyMessage(){return flags.notifyMessage;},setTheme:select,setDensity,bindAccount,setFlag});
 function picker(id,compact){
  const box=document.createElement('label');box.className='appearance-picker'+(compact?' appearance-compact':'');
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');svg.append(document.createElementNS(svg.namespaceURI,'path'));
  const name=document.createElement('span');name.className='appearance-name';name.setAttribute('aria-hidden','true');
  const sel=document.createElement('select');sel.id=id;sel.setAttribute('aria-label','外观');for(const m of modes)sel.add(new Option(names[m],m));sel.addEventListener('change',()=>{if(select(sel.value)===false){apply();document.dispatchEvent(new Event('yike:settings-save-failed'));}});
  box.append(svg,name,sel);return box;
 }
 // Locking always returns to public/device presentation; another operator cannot inherit
 // the account's unread preference or shortcut choice if a renderer is reused.
 new MutationObserver(()=>{if(root.dataset.authState==='locked'&&scope)bindAccount(null)}).observe(root,{attributes:true,attributeFilter:['data-auth-state']});
 apply();system.addEventListener('change',()=>{if(mode==='system')apply();});
 window.addEventListener('storage',e=>{if(e.key===key||e.key===densityKey||e.key===null||(scope&&e.key?.startsWith('yike.personal.v1:'+scope+':'))){loadPersonal();apply();}});
 document.addEventListener('DOMContentLoaded',()=>{
  document.querySelector('#auth-screen .auth-brand-id')?.append(picker('auth-appearance',false));
  apply(); // 主题只在 设置 › 外观 里切换，导航栏不再放图标
 },{once:true});
})();

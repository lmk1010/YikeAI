'use strict';
(()=>{
 const get=id=>document.getElementById('auth-'+id),root=document.documentElement,api=window.yike;
 let pending=false,started=false,localDev=false,ready=false,canKeep=false,canSave=false,scope=null,revision=0;
 let savedFor=null,lastName='',lastDelete=Promise.resolve();
 const note=(msg='',kind='error')=>{const node=get('error');node.dataset.kind=kind;node.textContent=msg||'';};
 const friendly=e=>String(e?.message||'登录未完成，请重试。').replace(/^Error invoking remote method '[^']+':\s*(?:Error:\s*)?/,'');
 const validName=n=>typeof n==='string'&&/^[a-z0-9][a-z0-9._-]{2,47}$/i.test(n);
 const picker=window.createLoginAccountPicker({
  onSelect(account){
   if(!ready||pending)return;resetPassword();note();useAccount(account);focusEntry(false);
  },
  onChange(account){
   const name=get('username').value.trim();
   if(name!==lastName){
    resetPassword();note();
    // Never silently opt a different person into remembering a name or secret on a shared machine.
    const isNew=!picker.lookup(lastName);const remember=isNew&&get('remember').checked,save=isNew&&get('save').checked&&!savedFor;
    useAccount(account);if(!account){get('remember').checked=remember;get('save').checked=remember&&save&&canSave;syncPasswordField();}
   }
  },
  async onForget(name){
   const current=scope,newList=await api.forgetLoginAccount(name);if(current!==scope)return [];
   if(get('username').value.trim()===name){get('username').value='';get('password').value='';useAccount(null);}
   note();return newList;
  },
  onError:e=>note(friendly(e))
 });
 function resetPassword(){const f=get('password'),r=get('reveal');f.value='';f.type='password';r.title='显示密码';r.setAttribute('aria-pressed','false');r.setAttribute('aria-label',r.title);}
 function useAccount(account){
  lastName=get('username').value.trim();savedFor=account?.hasSavedPassword?account.username:null;
  get('remember').checked=Boolean(account);get('save').checked=Boolean(savedFor&&canSave);
  syncPasswordField();
 }
 function savedSelected(){return canSave&&get('save').checked&&savedFor!==null&&get('username').value.trim().toLowerCase()===savedFor.toLowerCase()&&!get('password').value;}
 function syncPasswordField(){
  const input=get('password'),saved=savedSelected();
  input.required=!saved;input.placeholder=saved?'已保存密码，点登录即可':'';
  get('reveal').hidden=saved;
  if(saved){input.type='password';get('reveal').setAttribute('aria-pressed','false');get('reveal').setAttribute('aria-label','显示密码');}
  get('save-hint').hidden=canSave||!scope||!canKeep;
 }
 get('password').addEventListener('input',()=>{syncPasswordField();note();});
 function focusEntry(demo){get(demo?'demo':!get('username').value?'username':savedSelected()?'submit':'password').focus({preventScroll:true});}
 function lockFields(yes){
  get('submit').disabled=!ready||yes;get('demo').disabled=yes;get('username').disabled=yes;get('password').disabled=yes;
  get('remember').disabled=yes;get('save').disabled=yes||!canSave;get('keep').disabled=yes||!canKeep;get('reveal').disabled=yes;picker.setBusy(yes);
 }
 function updateKeep(s){
  const supported=typeof s.canKeepSignedIn==='boolean'&&!s.demoAvailable;canKeep=supported&&s.canKeepSignedIn;
  get('keep-row').hidden=!supported;get('keep').checked=false;
  const info=canKeep?'下次打开时自动验证登录状态。':'系统安全存储不可用，本次不能保持登录。';
  get('keep-row').title=info;get('keep-hint').textContent=info;get('keep-hint').hidden=!supported||canKeep;
 }
 async function bindPreference(s,version){
  scope=null;savedFor=null;lastName='';get('username').value='';get('remember').checked=false;get('save').checked=false;
  get('remember-row').hidden=true;get('save-row').hidden=true;canSave=false;picker.reset();
  if(s.demoAvailable||typeof s.loginPreferenceScope!=='string'||!/^[0-9a-f]{64}$/.test(s.loginPreferenceScope))return;
  scope=s.loginPreferenceScope;canSave=s.canSavePassword===true;
  get('remember-row').hidden=false;get('save-row').hidden=false;
  const info=canSave?'仅在此设备的系统安全存储中记住密码。':'系统安全存储不可用，不能记住密码。';
  get('save-row').title=info;get('save-hint').textContent=info;
  if(!canSave&&!canKeep&&!get('keep-row').hidden)get('keep-hint').textContent='系统安全存储不可用：本次不能记住密码或保持登录。';
  let accounts=s.loginAccounts;
  const key='yike.login-name.v1:'+scope;
  // Upgrade an already opted-in username exactly once. No passwords are read from browser storage.
  try{
   const old=localStorage.getItem(key);
   if(old!==null){
    if(validName(old)){accounts=await api.importLoginName(old);if(version!==revision)return;}
    localStorage.removeItem(key);
   }
  }catch{if(version===revision)note('未能迁移旧账号，可直接输入账号登录。','info');}
  if(version!==revision)return;
  const items=picker.bind(accounts);if(items.length){get('username').value=items[0].username;useAccount(items[0]);}else{useAccount(null);}
 }
 async function paint(s){
  if(!s)return;const version=++revision;
  get('retry').hidden=s.authenticated||!s.canRetrySession;
  if(typeof s.localDevelopment==='boolean')localDev=s.localDevelopment;
  document.title=s.demoAvailable?'易客 AI · 离线演示':localDev?'易客 AI · 本机开发':'易客 AI · 商家工作台';
  if(s.authenticated){
   get('user').textContent=s.user.username;const roleEl=get('role');if(roleEl)roleEl.textContent=({admin:'管理员',operator:'客服操作员',demo:'离线演示'})[s.user.role]||'';
   get('password').value='';get('username').value='';get('remember').checked=get('save').checked=false;savedFor=null;lastName='';scope=null;picker.reset();
   root.dataset.authState='authenticated';get('screen').hidden=true;
   if(!started){started=true;document.dispatchEvent(new Event('yike:authenticated'));}
   if(s.preferenceWarning)document.dispatchEvent(new CustomEvent('yike:toast',{detail:{text:s.preferenceWarning,bad:true}}));
  }else{
   ready=false;lockFields(true);root.dataset.authState='locked';get('screen').hidden=false;
   get('demo').hidden=!s.demoAvailable;get('form').hidden=s.demoAvailable;
   get('mode').textContent=s.demoAvailable?'离线演示':localDev?'本机开发':'';get('mode').hidden=!(s.demoAvailable||localDev);
   note(s.reason||s.historyWarning,'info');get('password').value='';updateKeep(s);
   await bindPreference(s,version);if(version!==revision)return;ready=true;lockFields(false);
   if(s.canRetrySession)get('retry').focus();else focusEntry(s.demoAvailable);
  }
 }
 async function run(work,signing=true){
  if(!ready||pending)return;pending=true;note();lockFields(true);get('submit').textContent='正在登录…';
  try{await paint(await work());}
  catch(e){note(friendly(e));get('password').value='';syncPasswordField();}
  finally{pending=false;get('submit').textContent='登录';lockFields(false);if(signing&&root.dataset.authState==='locked')focusEntry(false);}
 }
 get('keep').addEventListener('change',()=>{get('keep-hint').hidden=true;});
 get('save').addEventListener('change',()=>{
  if(get('save').checked){get('remember').checked=true;syncPasswordField();return;}
  const name=get('username').value.trim(),current=scope;syncPasswordField();
  if(!current||!picker.lookup(name)?.hasSavedPassword)return;
  savedFor=null;get('save').disabled=true;syncPasswordField();
  lastDelete=lastDelete.then(()=>api.forgetLoginPassword(name)).then(next=>{
   if(current!==scope)return;picker.bind(next);
   if(name===get('username').value.trim()){savedFor=null;syncPasswordField();}
  }).catch(e=>{if(current===scope){note(friendly(e));if(name===get('username').value.trim())useAccount(picker.lookup(name));}}).finally(()=>{if(current===scope)get('save').disabled=pending||!canSave;});
 });
 get('remember').addEventListener('change',()=>{
  if(get('remember').checked)return;
  get('save').checked=false;syncPasswordField();
  const name=get('username').value.trim(),current=scope;if(!picker.lookup(name)||!current)return;
  // Explicitly unchecking a remembered username forgets it now, not just on a later successful sign-in.
  savedFor=null;get('remember').disabled=true;syncPasswordField();
  lastDelete=lastDelete.then(()=>api.forgetLoginAccount(name)).then(next=>{
   if(current!==scope)return;picker.bind(next);
   if(name===get('username').value.trim()){savedFor=null;syncPasswordField();}
  }).catch(e=>{if(current===scope){note(friendly(e));if(name===get('username').value.trim())useAccount(picker.lookup(name));}}).finally(()=>{if(current===scope)get('remember').disabled=pending;});
 });
 get('form').addEventListener('submit',e=>{
  e.preventDefault();const username=get('username').value.trim(),password=get('password').value,useSavedPassword=savedSelected();
  if(!username||(!password&&!useSavedPassword))return;
  const args={username,rememberAccount:get('remember').checked,savePassword:canSave&&get('save').checked,keepSignedIn:canKeep&&get('keep').checked,useSavedPassword};
  if(!useSavedPassword)args.password=password;
  void run(async()=>{
   await lastDelete;
   try{return await api.signIn(args);}
   catch(e){
    if(useSavedPassword){
     // A server-invalid saved password may have been cleared by main, whereas a brief outage preserves it.
     try{const s=await api.authState();if(s.loginPreferenceScope===scope&&Array.isArray(s.loginAccounts)){picker.bind(s.loginAccounts);useAccount(picker.lookup(username));}}catch{/* Manual login is still available. */}
    }
    throw e;
   }
  });
 });
 get('demo').addEventListener('click',()=>void run(()=>api.offlineDemo(),false));
 get('retry').addEventListener('click',async()=>{
  if(!ready||pending)return;pending=true;get('retry').disabled=true;lockFields(true);note('正在验证已保存的登录…','info');
  try{await paint(await api.authState({retry:true}));}catch(e){note(friendly(e));}
  finally{pending=false;get('retry').disabled=false;lockFields(false);if(!get('retry').hidden)get('retry').focus();}
 });
 function lock(reason=''){
  ++revision;ready=false;canKeep=false;canSave=false;get('keep').checked=get('save').checked=false;scope=null;savedFor=null;lastName='';picker.reset();get('username').value='';get('password').value='';get('remember').checked=false;get('remember-row').hidden=get('save-row').hidden=true;lockFields(true);
  root.dataset.authState='locked';get('screen').hidden=false;note(reason,'info');
 }
 get('logout').addEventListener('click',()=>{lock();void api.signOut().catch(()=>note('无法完成退出，请关闭工作台。'));});
 api.onAuthLocked(lock);void api.authState().then(paint,()=>note('无法初始化账号登录，请重新打开工作台。'));
})();

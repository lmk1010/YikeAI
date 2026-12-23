'use strict';
// 浮层退场动画：打开动画由 CSS 负责；这里只拦截「关闭」，播完退场再真正隐藏。
// 覆盖三类浮层：dialog（showModal/close）、popover（showPopover/hidePopover）、hidden 属性面板。
// 原则：关闭逻辑（焦点恢复、状态清理）仍在原处同步执行，这里只延迟视觉隐藏 ≤140ms。
(()=>{
 const reduced=matchMedia('(prefers-reduced-motion: reduce)');
 const OUT_MS=130;
 const pending=new WeakMap(); // el -> {timer, finish}
 function cancelOut(el){const p=pending.get(el);if(p){clearTimeout(p.timer);pending.delete(el);el.classList.remove('yk-closing');}}
 function playOut(el,finish){
  if(reduced.matches||!el.isConnected){finish();return;}
  cancelOut(el);
  el.classList.add('yk-closing');
  const timer=setTimeout(()=>{pending.delete(el);el.classList.remove('yk-closing');try{finish();}catch{}},OUT_MS);
  pending.set(el,{timer,finish});
 }
 // ---- dialog：close() 延迟到退场播完；showModal() 会先取消未完成的退场 ----
 const dialogClose=HTMLDialogElement.prototype.close;
 const dialogShow=HTMLDialogElement.prototype.showModal;
 HTMLDialogElement.prototype.close=function(...args){
  if(!this.open||pending.has(this))return dialogClose.apply(this,args);
  playOut(this,()=>dialogClose.apply(this,args));
 };
 HTMLDialogElement.prototype.showModal=function(...args){cancelOut(this);return dialogShow.apply(this,args);};
 // Esc 关闭也走退场：cancel 默认立即 close，这里接管。
 document.addEventListener('cancel',e=>{
  const d=e.target;
  if(d instanceof HTMLDialogElement&&d.open&&!pending.has(d)&&!reduced.matches){e.preventDefault();d.close();}
 },true);
 // 退场期间浮层不拦截点击（外部点击/ backdrop 判定不受影响）。
 const style=document.createElement('style');
 style.textContent='.yk-closing{pointer-events:none!important}';
 document.head.append(style);
 // ---- popover：hidePopover() 同理 ----
 if(HTMLElement.prototype.hidePopover){
  const hide=HTMLElement.prototype.hidePopover,show=HTMLElement.prototype.showPopover;
  HTMLElement.prototype.hidePopover=function(...args){
   if(!this.matches(':popover-open')||pending.has(this))return hide.apply(this,args);
   playOut(this,()=>{if(this.matches(':popover-open'))hide.apply(this,args);});
  };
  HTMLElement.prototype.showPopover=function(...args){cancelOut(this);return show.apply(this,args);};
 }
 // ---- hidden 属性面板（会话菜单 / 账号历史 / 待办选择）：置 true 时先播退场 ----
 const hiddenDesc=Object.getOwnPropertyDescriptor(HTMLElement.prototype,'hidden');
 if(hiddenDesc?.set){
  Object.defineProperty(HTMLElement.prototype,'hidden',{
   configurable:true,enumerable:hiddenDesc.enumerable,get:hiddenDesc.get,
   set(v){
    const el=this;
    if(v===true&&el.dataset.ykAnimated!==undefined&&!el.hidden&&!pending.has(el)){
     playOut(el,()=>hiddenDesc.set.call(el,true));return;
    }
    if(v===false)cancelOut(el);
    hiddenDesc.set.call(el,v);
   }
  });
 }
 // 标记需要退场动画的 hidden 面板（静态 + 动态创建的都覆盖）
 function mark(root){
  for(const sel of ['.conv-actions-menu','#auth-account-pop','.case-picker-pane']){
   if(root.matches?.(sel))root.dataset.ykAnimated='';
   root.querySelectorAll?.(sel).forEach(n=>n.dataset.ykAnimated='');
  }
 }
 mark(document);
 new MutationObserver(muts=>{for(const m of muts)for(const n of m.addedNodes)if(n.nodeType===1)mark(n);}).observe(document.documentElement,{childList:true,subtree:true});
})();
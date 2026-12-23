'use strict';
(()=>{
 const split=document.getElementById('sidebar-splitter'),root=document.documentElement,body=document.body,toggle=document.getElementById('rail-width');
 if(!split||!toggle)return;
 const key='yike:sidebar-width:v1',normal=248,floor=200,ceiling=420,clamp=(n,lo,hi)=>Math.min(hi,Math.max(lo,n));
 let preferred=normal,drag=null;
 try{const saved=localStorage.getItem(key);if(saved!==null&&/^\d{2,3}$/.test(saved)){const n=Number(saved);if(n>=floor&&n<=ceiling)preferred=n;}}catch{}
 // Never consume more than half the window. Narrow laptops may reclaim space reserved by the old fixed 580px stage.
 function range(){const max=Math.max(110,Math.min(ceiling,Math.floor(Math.min(innerWidth*.49,Math.max(innerWidth-516,innerWidth*.28)))));return {min:Math.min(floor,max),max};}
 function width(n){const r=range();return clamp(Math.round(n),r.min,r.max);}
 function paint(n=preferred){
  const r=range(),w=width(n);root.style.setProperty('--yk-sidebar-measured',w+'px');
  split.setAttribute('aria-valuemin',String(r.min));split.setAttribute('aria-valuemax',String(r.max));split.setAttribute('aria-valuenow',String(w));split.setAttribute('aria-valuetext',w+' 像素');
 }
 function remember(n){preferred=clamp(Math.round(n),floor,ceiling);try{localStorage.setItem(key,String(preferred));}catch{}}
 // An open embedded browser is a sibling native view, not a DOM element. Suspend only its
 // projection during a drag and keep its page/session alive. No web page input or styling.
 function notify(){document.dispatchEvent(new Event('yike:sidebar-drag'));} 
 function finish(save){
  const d=drag;if(!d)return;drag=null;
  if(save&&d.changed&&width(d.last)!==width(preferred))remember(d.last);
  delete body.dataset.sidebarResizing;
  if(split.hasPointerCapture(d.id))split.releasePointerCapture(d.id);
  paint();notify();
 }
 split.addEventListener('pointerdown',e=>{
  if(drag||!e.isPrimary||e.button!==0||body.classList.contains('rail-compact'))return;
  e.preventDefault();split.focus({preventScroll:true});const w=width(preferred);drag={id:e.pointerId,x:e.clientX,start:w,last:w,changed:false};
  split.setPointerCapture(e.pointerId);body.dataset.sidebarResizing='true';notify();
 });
 function move(e){if(!drag||e.pointerId!==drag.id)return;const next=width(drag.start+e.clientX-drag.x);drag.last=next;if(next!==drag.start)drag.changed=true;paint(next);}
 split.addEventListener('pointermove',move);
 split.addEventListener('pointerup',e=>{if(drag?.id===e.pointerId){move(e);finish(true);}});
 split.addEventListener('pointercancel',e=>{if(drag?.id===e.pointerId)finish(false);});
 split.addEventListener('lostpointercapture',e=>{if(drag?.id===e.pointerId)finish(false);});
 function restoreDefault(){if(drag||body.classList.contains('rail-compact'))return;preferred=normal;try{localStorage.removeItem(key);}catch{}paint();}
 split.addEventListener('dblclick',restoreDefault);
 split.addEventListener('keydown',e=>{
  if(e.key==='Escape'&&drag){e.preventDefault();finish(false);return;}
  if(drag||e.metaKey||e.ctrlKey||e.altKey||body.classList.contains('rail-compact'))return;
  if(e.key==='Enter'){e.preventDefault();restoreDefault();return;}
  if(!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;e.preventDefault();
  const r=range(),was=width(preferred),delta=e.shiftKey?32:8;
  const target=width(e.key==='Home'?r.min:e.key==='End'?r.max:was+(e.key==='ArrowRight'?delta:-delta));
  if(target!==was)remember(target);paint();
 });
 addEventListener('resize',()=>{if(drag)finish(false);else paint();});
 addEventListener('blur',()=>finish(false));addEventListener('pagehide',()=>finish(false));document.addEventListener('visibilitychange',()=>{if(document.hidden)finish(false);});
 new MutationObserver(()=>{if(body.classList.contains('rail-compact'))finish(false);}).observe(body,{attributes:true,attributeFilter:['class']});
 new MutationObserver(()=>{if(root.dataset.authState!=='authenticated')finish(false);}).observe(root,{attributes:true,attributeFilter:['data-auth-state']});
 paint();
})();

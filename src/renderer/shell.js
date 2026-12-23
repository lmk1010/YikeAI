'use strict';
(()=>{
 const input=document.getElementById('inbox-search'),editor=document.getElementById('editor');
 const kind=new URLSearchParams(location.search).get('chrome');
 document.documentElement.dataset.shellChrome=kind||'native';
 const mac=kind==='mac';document.getElementById('search-shortcut').textContent=mac?'⌘ K':'Ctrl K';
 const root=document.documentElement;
 // The sandboxed renderer may choose only a palette name; native colors/geometry live in main.
 const system=matchMedia('(prefers-color-scheme: dark)');
 function applyNativeTheme(){
  const value=root.dataset.theme==='dark'||root.dataset.theme==='light'?root.dataset.theme:(system.matches?'dark':'light');
  if(window.yike?.setChromeTheme)void window.yike.setChromeTheme(value).catch(()=>{});
 }
 new MutationObserver(applyNativeTheme).observe(root,{attributes:true,attributeFilter:['data-theme']});
 system.addEventListener('change',applyNativeTheme);applyNativeTheme();
 const inDialog=()=>!!editor?.open||!!document.querySelector('dialog[open]');
 // Only navigating to results on entry preserves the module and its data until the user actually searches.
 input.addEventListener('input',()=>{
  if(input.value.trim()&&!inDialog()){
   const inbox=document.querySelector('button[data-view="inbox"]');
   if(inbox?.getAttribute('aria-pressed')!=='true')inbox?.click();
  }
 },true);
 document.addEventListener('keydown',e=>{
  if(document.documentElement.dataset.authState!=='authenticated'||e.isComposing||inDialog())return;
  if((mac?e.metaKey:e.ctrlKey)&&!e.altKey&&!e.shiftKey&&e.key.toLowerCase()==='k'){
   e.preventDefault();const inbox=document.querySelector('button[data-view="inbox"]');if(inbox?.getAttribute('aria-pressed')!=='true')inbox?.click();input.focus();input.select();
  }else if(e.key==='Escape'&&document.activeElement===input){
   e.preventDefault();e.stopImmediatePropagation();
   if(input.value){input.value='';input.dispatchEvent(new Event('input',{bubbles:true}))}
   else input.blur();
  }
 },true);
})();

'use strict';
// Change only the display type of the password input: this module never reads its value.
(()=>{
 const reveal=document.getElementById('auth-reveal'),input=document.getElementById('auth-password');
 if(!reveal||!input)return;
 const reset=()=>{input.type='password';reveal.setAttribute('aria-pressed','false');reveal.title='显示密码';reveal.setAttribute('aria-label',reveal.title)};
 reveal.addEventListener('click',()=>{const visible=input.type==='password';input.type=visible?'text':'password';reveal.setAttribute('aria-pressed',String(visible));reveal.title=visible?'隐藏密码':'显示密码';reveal.setAttribute('aria-label',reveal.title);});
 document.getElementById('auth-form').addEventListener('reset',reset);
 document.getElementById('auth-form').addEventListener('submit',reset);
 new MutationObserver(reset).observe(document.documentElement,{attributes:true,attributeFilter:['data-auth-state']});
})();

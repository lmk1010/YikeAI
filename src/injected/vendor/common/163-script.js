/*
 * vendor: 来自智客AI v3.0.75 的注入脚本（逆向提取，仅内部研究用）
 * 原始片段: 163-script.js (764 字符)
 * 分组: common
 * 由 scripts/vendorize.js 自动导入，请勿手工修改。
 */
(function(){function v(e){if(!e)return false;var r=e.getBoundingClientRect();return r.width>0&&r.height>0;}function c(e){if(!e)return false;e.scrollIntoView({block:'center'});e.dispatchEvent(new MouseEvent('mousedown',{bubbles:true,cancelable:true,view:window}));e.dispatchEvent(new MouseEvent('mouseup',{bubbles:true,cancelable:true,view:window}));e.click();return true;}var input=document.querySelector('@输入框');if(input){input.focus();}var btn=document.querySelector('@发送按钮');if(c(btn))return '1';btn=Array.from(document.querySelectorAll('button,span,div')).find(function(x){var s=(x.innerText||x.textContent||x.title||x.getAttribute('aria-label')||'').trim();return v(x)&&(s=='发送'||s=='回复'||s=='Send'||s.indexOf('发送')>=0);});if(c(btn))return '1';return '0';})()
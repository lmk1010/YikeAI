/*
 * vendor: 来自智客AI v3.0.75 的注入脚本（逆向提取，仅内部研究用）
 * 原始片段: 084-script.js (421 字符)
 * 分组: common
 * 由 scripts/vendorize.js 自动导入，请勿手工修改。
 */
')}catch(x){e=null}if(!e)return '0';if(e.disabled===true||e.getAttribute('aria-disabled')==='true')return '2';var t=e;try{t=e.closest('button,[role=button],div')||e}catch(x){t=e}var seq=['pointerdown','mousedown','pointerup','mouseup','click'];for(var i=0;i<seq.length;i++){try{t.dispatchEvent(new MouseEvent(seq[i],{bubbles:true,cancelable:true,view:window}))}catch(x){}}try{if(e.click)e.click()}catch(x){}return '1'})()
/*
 * vendor: 来自智客AI v3.0.75 的注入脚本（逆向提取，仅内部研究用）
 * 原始片段: 088-script.js (602 字符)
 * 分组: common
 * 由 scripts/vendorize.js 自动导入，请勿手工修改。
 */
(function(){function vis(e){if(!e)return false;var r=e.getBoundingClientRect();return r.width>0&&r.height>0;}function clk(e){if(!e)return false;try{e.scrollIntoView({block:'center'});}catch(x){}var seq=['pointerdown','mousedown','pointerup','mouseup','click'];for(var i=0;i<seq.length;i++){try{e.dispatchEvent(new MouseEvent(seq[i],{bubbles:true,cancelable:true,view:window}));}catch(x){}}try{e.click();}catch(x){}return true;}var ic=document.querySelector('span.i-icon.i-icon-look-note')||document.querySelector('[class*=look-note]');if(!ic||!vis(ic))return '0|no_icon';clk(ic);return '1|clicked';})()
/*
 * vendor: 来自智客AI v3.0.75 的注入脚本（逆向提取，仅内部研究用）
 * 原始片段: 089-script.js (559 字符)
 * 分组: common
 * 由 scripts/vendorize.js 自动导入，请勿手工修改。
 */
(function(){function vis(e){if(!e)return false;var r=e.getBoundingClientRect();return r.width>0&&r.height>0;}function dg(s){var o='';for(var i=0;i<s.length;i++){var c=s.charCodeAt(i);if(c>=48&&c<=57)o=o+s.charAt(i);}return o;}var el=document.querySelector('[data-btm=d43705]');if(el&&vis(el)){var a=dg(String(el.innerText||el.textContent||''));if(a.length>=15)return a;}var sp=document.querySelectorAll('span,div');for(var k=0;k<sp.length;k++){if(!vis(sp[k]))continue;var b=dg(String(sp[k].innerText||''));if(b.length==19)return b;}return '0|no_order_id';})()
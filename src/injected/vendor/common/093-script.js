/*
 * vendor: 来自智客AI v3.0.75 的注入脚本（逆向提取，仅内部研究用）
 * 原始片段: 093-script.js (412 字符)
 * 分组: common
 * 由 scripts/vendorize.js 自动导入，请勿手工修改。
 */
(function(){let t='客服B组';let items=document.querySelectorAll('.item-PNMTBV,[data-qa-id=\"qa-transfer-customer\"]');for(let item of items){let n=item.querySelector('.name-SIiYae')||item.querySelector('.FFXROCoiaUvjhFOvSKwI')||item.querySelector('.N0Fv0iEB3RazkJkRgbnK');if(n&&n.innerText.trim()===t){item.dispatchEvent(new MouseEvent('click',{bubbles:true,cancelable:true,view:window}));return '1'}}return '0'})()
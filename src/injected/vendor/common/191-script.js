/*
 * vendor: 来自智客AI v3.0.75 的注入脚本（逆向提取，仅内部研究用）
 * 原始片段: 191-script.js (518 字符)
 * 分组: common
 * 由 scripts/vendorize.js 自动导入，请勿手工修改。
 */
(function(){
    let t='客服B组';
    let items=document.querySelectorAll('.item-PNMTBV,[data-qa-id="qa-transfer-customer"]');
    for(let item of items){
        // 移除不存在的 .name-SIiYae，只保留页面真实名称容器
        let n = item.querySelector('.GK0gS5rtYHTWUM_njUOQ') || item.querySelector('.N0Fv0iEB3RazkJkRgbnK');
        if(n && n.innerText.trim() === t){
            item.dispatchEvent(new MouseEvent('click',{bubbles:true,cancelable:true,view:window}));
            return '1';
        }
    }
    return '0';
})()
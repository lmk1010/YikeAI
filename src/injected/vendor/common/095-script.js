/*
 * vendor: 来自智客AI v3.0.75 的注入脚本（逆向提取，仅内部研究用）
 * 原始片段: 095-script.js (411 字符)
 * 分组: common
 * 由 scripts/vendorize.js 自动导入，请勿手工修改。
 */
(function(){
    let key='客服B组';
    let list=document.querySelectorAll('[data-qa-id="qa-transfer-customer"]');
    for(let i=0;i<list.length;i++){
        let el=list[i];
        // 替换成页面真实class FFXROCoiaUvjhFOvSKwI
        let nameDom = el.querySelector('.GK0gS5rtYHTWUM_njUOQ');
        if(nameDom && nameDom.innerText.trim() === key){
            return '1';
        }
    }
    return '0';
})()
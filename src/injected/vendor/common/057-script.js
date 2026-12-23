/*
 * vendor: 来自智客AI v3.0.75 的注入脚本（逆向提取，仅内部研究用）
 * 原始片段: 057-script.js (622 字符)
 * 分组: common
 * 由 scripts/vendorize.js 自动导入，请勿手工修改。
 */
(function(){
    let items = document.querySelectorAll('.reasonItem');
    for(let item of items){
        let text = item.textContent.trim();
        if(text.includes("无原因直接转移")){
            let btn = item.querySelector('button');
            if(!btn) return "0";
            btn.focus();
            btn.dispatchEvent(new MouseEvent('mousedown',{bubbles:true,view:window}));
            btn.dispatchEvent(new MouseEvent('mouseup',{bubbles:true,view:window}));
            btn.dispatchEvent(new MouseEvent('click',{bubbles:true,view:window}));
            return "1";
        }
    }
    return "0";
})();
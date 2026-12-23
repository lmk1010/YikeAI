/*
 * vendor: 来自智客AI v3.0.75 的注入脚本（逆向提取，仅内部研究用）
 * 原始片段: 125-script.js (1061 字符)
 * 分组: common
 * 由 scripts/vendorize.js 自动导入，请勿手工修改。
 */
(function(){
    var targetItem = null;
    // 找到所有弹出层
    var popovers = document.querySelectorAll('.transform-list-popover');
    for(var i = 0; i < popovers.length; i++){
        var pop = popovers[i];
        // 只取显示中的弹窗（display不为none）
        if(getComputedStyle(pop).display === 'none') continue;
        // 在可见弹窗里找目标原因
        var listItems = pop.querySelectorAll('.trasnfer-remark-item');
        for(var j = 0; j < listItems.length; j++){
            var textDom = listItems[j].querySelector('.reason-content');
            if(!textDom) continue;
            if(textDom.textContent.trim() === "无原因直接转移"){
                targetItem = listItems[j];
                break;
            }
        }
        if(targetItem) break;
    }
    if(!targetItem) return "0";

    // 模拟点击
    targetItem.dispatchEvent(new MouseEvent('mousedown',{bubbles:true,cancelable:true,view:window}));
    targetItem.dispatchEvent(new MouseEvent('mouseup',{bubbles:true,cancelable:true,view:window}));
    targetItem.click();

    return "1";
})();
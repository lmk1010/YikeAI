/*
 * vendor: 来自智客AI v3.0.75 的注入脚本（逆向提取，仅内部研究用）
 * 原始片段: 056-script.js (902 字符)
 * 分组: common
 * 由 scripts/vendorize.js 自动导入，请勿手工修改。
 */
(function(){
    // 遍历表格行
    let rows = document.querySelectorAll('.ant-table-tbody .ant-table-row');
    for(let row of rows){
        // 取账号昵称单元格文本
        let nameCell = row.querySelector('.ant-table-cell:first-child');
        if(!nameCell) continue;
        let name = nameCell.textContent.trim();
        if(name === "自己"){
            // 找到当前行的转移按钮
            let transferBtn = row.querySelector('button span');
            if(!transferBtn) return "0";
            let btn = transferBtn.closest('button');
            btn.focus();
            // 完整模拟鼠标事件
            btn.dispatchEvent(new MouseEvent('mousedown',{bubbles:true,view:window}));
            btn.dispatchEvent(new MouseEvent('mouseup',{bubbles:true,view:window}));
            btn.dispatchEvent(new MouseEvent('click',{bubbles:true,view:window}));
            return "1";
        }
    }
    return "0";
})();
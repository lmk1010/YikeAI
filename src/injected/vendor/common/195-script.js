/*
 * vendor: 来自智客AI v3.0.75 的注入脚本（逆向提取，仅内部研究用）
 * 原始片段: 195-script.js (1070 字符)
 * 分组: common
 * 由 scripts/vendorize.js 自动导入，请勿手工修改。
 */
(function(){
    var targetName = "主账号";
    var rows = document.querySelectorAll('.el-table__body .el-table__row');
    let matchRow = null;

    // 1. 遍历匹配指定名称行
    for(var i = 0; i < rows.length; i++){
        var cell = rows[i].querySelector('td.el-table_1_column_1 > .cell');
        if(!cell) continue;
        var text = cell.textContent.trim();
        if(text === targetName){
            matchRow = rows[i];
            break;
        }
    }

    // 没找到匹配行直接返回0
    if(!matchRow) return "0";

    // 2. 匹配成功后执行转接按钮点击
    var btnIndex = 0; // 0普通转移，1带微信通知
    var btnList = matchRow.querySelectorAll('.item-btn-transfer');
    if(btnIndex < 0 || btnIndex >= btnList.length) return "0";
    var btn = btnList[btnIndex];

    // 模拟完整鼠标点击事件
    btn.dispatchEvent(new MouseEvent('mouseover',{bubbles:true,cancelable:true,view:window}));
    btn.dispatchEvent(new MouseEvent('mousedown',{bubbles:true,cancelable:true,view:window}));
    btn.dispatchEvent(new MouseEvent('mouseup',{bubbles:true,cancelable:true,view:window}));
    btn.click();

    return "1";
})();
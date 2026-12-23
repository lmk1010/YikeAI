/*
 * vendor: 来自智客AI v3.0.75 的注入脚本（逆向提取，仅内部研究用）
 * 原始片段: 126-script.js (488 字符)
 * 分组: common
 * 由 scripts/vendorize.js 自动导入，请勿手工修改。
 */
(function(){
    var targetName = "主账号";
    var rows = document.querySelectorAll('.el-table__body .el-table__row');

    for(var i = 0; i < rows.length; i++){
        // 精准取第一列单元格
        var cell = rows[i].querySelector('td.el-table_1_column_1 > .cell');
        if(!cell) continue;

        // 去除首尾空格 + 严格全等判断
        var text = cell.textContent.trim();
        if(text === targetName){
            return "1";
        }
    }
    // 遍历完都没匹配到，返回0
    return "0";
})();
/*
 * vendor: 来自智客AI v3.0.75 的注入脚本（逆向提取，仅内部研究用）
 * 原始片段: 121-window..js (637 字符)
 * 分组: common
 * 由 scripts/vendorize.js 自动导入，请勿手工修改。
 */
(function(){
    var list = Array.from(document.querySelectorAll('.remark-box .order-remark-input textarea, .remark-box .order-remark-input .el-textarea__inner, .remark-box textarea.el-textarea__inner'));
    var input = list.find(function(el){
        if(!el) return false;
        var style = window.getComputedStyle(el);
        var rect = el.getBoundingClientRect();
        return style.display !== 'none' && style.visibility !== 'hidden' && rect.width > 0 && rect.height > 0;
    });
    if(!input) return '0';
    input.focus();
    input.setSelectionRange(input.value.length, input.value.length);
    return '1';
})()
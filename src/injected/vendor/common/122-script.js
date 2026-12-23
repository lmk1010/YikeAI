/*
 * vendor: 来自智客AI v3.0.75 的注入脚本（逆向提取，仅内部研究用）
 * 原始片段: 122-script.js (430 字符)
 * 分组: common
 * 由 scripts/vendorize.js 自动导入，请勿手工修改。
 */
(function(){
    // 选择目标输入框
    var input = document.querySelector('.el-input__inner[maxlength="60"]');
    if(!input){
        return "0";
    }
    // 1. 清空内容
    input.value = "";
    input.dispatchEvent(new Event('input',{bubbles:true}));
    // 2. 填入新内容，修改这里为你要输入的文本
    var writeText = "测试内容";
    input.value = writeText;
    input.dispatchEvent(new Event('input',{bubbles:true}));
    
    return "1";
})();
/*
 * vendor: 来自智客AI v3.0.75 的注入脚本（逆向提取，仅内部研究用）
 * 原始片段: 118-window..js (795 字符)
 * 分组: pdd
 * 由 scripts/vendorize.js 自动导入，请勿手工修改。
 */
(async function(){
    var options = __OPTIONS__;
    options.type = Number(__TYPE__);
    options.submit = true;
    var state = { status: 'running', message: '', type: options.type, orderSn: options.orderSn };
    window.__pddAftersaleCommandState = state;
    try {
        if (!window.pddAftersale || typeof window.pddAftersale.apply !== 'function') {
            throw new Error('售后助手JS未安装');
        }
        var result = await window.pddAftersale.apply(options.type, options);
        state.status = 'success';
        state.message = '售后申请提交成功';
        state.result = result;
    } catch (e) {
        state.status = 'failed';
        state.errorCode = String(e && (e.errorCode || e.error_code) || '');
        state.message = String(e && e.message || e);
    }
})()
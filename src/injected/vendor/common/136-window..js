/*
 * vendor: 来自智客AI v3.0.75 的注入脚本（逆向提取，仅内部研究用）
 * 原始片段: 136-window..js (450 字符)
 * 分组: common
 * 由 scripts/vendorize.js 自动导入，请勿手工修改。
 */
(function(){
    var el = document.querySelector('#root > section > section > main');
    if (!el) return 'ERR';
    var rect = el.getBoundingClientRect();
    var vw = window.innerWidth || document.documentElement.clientWidth || 0;
    var vh = window.innerHeight || document.documentElement.clientHeight || 0;
    var dpr = window.devicePixelRatio || 1;
    return [rect.left, rect.top, rect.width, rect.height, vw, vh, dpr].join(',');
})()
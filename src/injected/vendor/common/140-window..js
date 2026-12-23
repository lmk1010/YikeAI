/*
 * vendor: 来自智客AI v3.0.75 的注入脚本（逆向提取，仅内部研究用）
 * 原始片段: 140-window..js (593 字符)
 * 分组: common
 * 由 scripts/vendorize.js 自动导入，请勿手工修改。
 */
var inputElement = document.querySelectorAll('@选择器')[@索引];

var rect = inputElement.getBoundingClientRect();

var computedStyle = window.getComputedStyle(inputElement);
var width = computedStyle.width;
var height = computedStyle.height;

if (width === "auto") {
    width = inputElement.offsetWidth;
} else {
    width = parseFloat(width);
}

if (height === "auto") {
    height = inputElement.offsetHeight;
} else {
    height = parseFloat(height);
}

var clickX = rect.left + width / 2;
var clickY = rect.top + height / 2;

clickX.toString() + "," + clickY.toString();
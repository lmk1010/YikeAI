/*
 * vendor: 来自智客AI v3.0.75 的注入脚本（逆向提取，仅内部研究用）
 * 原始片段: 009-script.js (1078 字符)
 * 分组: common
 * 由 scripts/vendorize.js 自动导入，请勿手工修改。
 */
function checkDivider() {
  const el = document.querySelector('.resize-divider.phrase-divider');
  // 元素不存在直接返回0
  if (!el) return "0";
  // 获取实际渲染样式
  const style = getComputedStyle(el);
  // display不等于none、visibility不是hidden、宽高大于0才算可见
  if (style.display !== "none" && style.visibility !== "hidden" && el.offsetWidth > 0 && el.offsetHeight > 0) {
    return "1";
  } else {
    return "0";
  }
}
let flag = checkDivider();
console.log(flag);

// 判断分割线可视则点击快捷短语svg
if (flag === "1") {
  const svg = document.querySelector('body > div.root > div > div.container > div.panel-content > div.panel-content-left > div.chat-wrap > div.chat-content-w > div.chat-foot > div > div.chat-foot-tool > div.chat-foot-tool_right > div > span > i > svg');
  if (svg) {
    const rect = svg.getBoundingClientRect();
    const clickEvent = new MouseEvent('click', {
      bubbles: true,
      cancelable: true,
      composed: true,
      clientX: rect.left + rect.width / 2,
      clientY: rect.top + rect.height / 2
    });
    svg.dispatchEvent(clickEvent);
  }
}
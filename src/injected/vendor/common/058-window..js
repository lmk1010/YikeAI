/*
 * vendor: 来自智客AI v3.0.75 的注入脚本（逆向提取，仅内部研究用）
 * 原始片段: 058-window..js (498 字符)
 * 分组: common
 * 由 scripts/vendorize.js 自动导入，请勿手工修改。
 */
window.switchIMConversation = function (targetId) {
  if (
    targetId === undefined ||
    targetId === null ||
    targetId === ""
  ) {
    throw new Error("targetId 不能为空");
  }

  const channel = window.Garfish?.channel;

  if (!channel || typeof channel.emit !== "function") {
    throw new Error("没有找到 Garfish.channel");
  }

  const userId = String(targetId);

  channel.emit("openConversation", {
    user_id: userId,
    securityUid: userId
  });

  return true;
};
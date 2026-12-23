/*
 * vendor: 来自智客AI v3.0.75 的注入脚本（逆向提取，仅内部研究用）
 * 原始片段: 150-script.js (876 字符)
 * 分组: common
 * 由 scripts/vendorize.js 自动导入，请勿手工修改。
 */
const pinia = (() => {
  for (const el of document.querySelectorAll("*")) {
    const app = el.__vueParentComponent?.appContext?.app || el.__vue_app__;
    if (!app) continue;

    if (app.config?.globalProperties?.$pinia?._s) {
      return app.config.globalProperties.$pinia;
    }

    for (const v of Reflect.ownKeys(app._context?.provides || {}).map(k => app._context.provides[k])) {
      if (v?._s instanceof Map) return v;
    }
  }
})();

const roomStore = [...pinia._s.values()]
  .find(s => typeof s.setCurrentRoomFromSearch === "function");

function switchRoom(roomId, lastMsgId = "") {
  const url = new URL(location.href);
  url.searchParams.set("roomId", roomId);
  history.replaceState(history.state, "", url);

  return roomStore.setCurrentRoomFromSearch({
    roomId: String(roomId),
    lastMsgId: String(lastMsgId || "")
  });
}
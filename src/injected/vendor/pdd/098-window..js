/*
 * vendor: 来自智客AI v3.0.75 的注入脚本（逆向提取，仅内部研究用）
 * 原始片段: 098-window..js (1425 字符)
 * 分组: pdd
 * 由 scripts/vendorize.js 自动导入，请勿手工修改。
 */
(() => {
  function getRootVm() {
    return document.querySelector("#app")?.__vue__
      || [...document.querySelectorAll("*")].map(el => el.__vue__).find(Boolean);
  }

  function findVm(vm, pred, seen = new Set()) {
    if (!vm || seen.has(vm)) return null;
    seen.add(vm);
    if (pred(vm)) return vm;
    for (const child of vm.$children || []) {
      const found = findVm(child, pred, seen);
      if (found) return found;
    }
    return null;
  }

  const root = getRootVm();
  const chatVm = findVm(root, vm => typeof vm.handleSelectChatByUid === "function");
  const store = root?.$store || chatVm?.$store;

  if (!chatVm || !store) {
    throw new Error("没找到聊天组件，等页面加载完成后再执行");
  }

  const chats = store.state.chatList || [];
  const uids = chats
    .map(x => x?.userInfo?.uid)
    .filter(Boolean)
    .map(String);

  window.__pddChatUids = uids.slice(0, 2);

  window.switchPddChat = function (uid, chatTypeId = 1) {
    chatVm.tab = "all";
    return chatVm.handleSelectChatByUid(String(uid), chatTypeId);
  };

  window.switchPddChatByIndex = function (index = 0) {
    const uid = window.__pddChatUids[index];
    if (!uid) throw new Error("这个 index 没有 uid");
    return window.switchPddChat(uid);
  };

  console.log("前两个 UID：", window.__pddChatUids);
  console.log("切换第一个：switchPddChatByIndex(0)");
  console.log("切换第二个：switchPddChatByIndex(1)");
})();
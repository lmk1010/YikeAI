/*
 * vendor: 来自智客AI v3.0.75 的注入脚本（逆向提取，仅内部研究用）
 * 原始片段: 053-script.js (1814 字符)
 * 分组: common
 * 由 scripts/vendorize.js 自动导入，请勿手工修改。
 */
(() => {
  const root = document.querySelector(".SessionListGroup-FolderSessions");
  if (!root) return null;

  const getFiber = el => {
    const key = Object.keys(el).find(k => k.startsWith("__reactFiber$"));
    return key ? el[key] : null;
  };

  const isSession = x =>
    x &&
    typeof x === "object" &&
    x.targetId != null &&
    (x.nickname || x.targetUserInfo || x.activeTime || x.lastMessage);

  const getSession = card => {
    let f = getFiber(card);
    let n = 0;

    while (f && n++ < 20) {
      const p = f.memoizedProps || {};

      if (isSession(p.session)) return p.session;
      if (isSession(p.targetSession)) return p.targetSession;
      if (isSession(p.item)) return p.item;
      if (isSession(p.data)) return p.data;

      for (const v of Object.values(p)) {
        if (isSession(v)) return v;
      }

      f = f.return;
    }

    return null;
  };

  const getFirstByGroup = groupName => {
    const group = [...root.querySelectorAll(".SessionListGroupItem")]
      .find(g => g.querySelector(".SessionListGroupItem-groupName")?.innerText.trim() === groupName);

    if (!group) return null;

    const card =
      group.querySelector(".SessionStarCard") ||
      group.querySelector(".SessionBaseCard");

    if (!card) return null;

    const session = getSession(card);
    const uid = session?.targetId ? String(session.targetId) : "";
    const nick =
      session?.nickname ||
      session?.targetUserInfo?.nickname ||
      session?.targetUserInfo?.name ||
      card.querySelector(".SessionBaseCard-topHeadName")?.innerText.trim() ||
      "";

    if (!uid) return null;

    return `${nick}//${uid}`;
  };

  return (
    getFirstByGroup("请在3分钟内回复") ||
    getFirstByGroup("已超时")
  );
})();
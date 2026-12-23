/*
 * vendor: 来自智客AI v3.0.75 的注入脚本（逆向提取，仅内部研究用）
 * 原始片段: 060-window..js (6160 字符)
 * 分组: douyin
 * 由 scripts/vendorize.js 自动导入，请勿手工修改。
 */
(() => {
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const safe = fn => {
    try { return fn(); } catch (_) { return undefined; }
  };

  function getReq() {
    if (window.__pigeonWebpackRequire) return window.__pigeonWebpackRequire;

    for (const key of Object.keys(window)) {
      if (!key.includes("@ecom-vmok/pigeon-im-pc")) continue;
      const chunk = window[key];
      if (!Array.isArray(chunk) || typeof chunk.push !== "function") continue;

      let req;
      try {
        chunk.push([[`pigeon_req_${Date.now()}`], {}, r => { req = r; }]);
        if (req?.(653005)) {
          window.__pigeonWebpackRequire = req;
          return req;
        }
      } catch (_) {}
    }

    throw new Error("没找到 webpack require");
  }

  function asKey(v) {
    if (!v) return "";
    if (typeof v === "string") return v;
    return String(v.id || v.buyerAndServiceEntityId || v.userId || v.uid || v.value || "");
  }

  function splitKey(raw) {
    const s = asKey(raw);
    const [buyerId, serviceEntityId = ""] = s.split(":");
    return { buyerId, serviceEntityId };
  }

  const req = getReq();
  const store = req(653005);

  function getBuyerMap() {
    return safe(() => store._2(s => s.buyerMap));
  }

  function getTalkerMap() {
    return safe(() => store._2(s => s.talkerMap));
  }

  function convWaitState(id) {
    try {
      const bm = getBuyerMap();
      const ci = safe(() => store._2(s => s.conversationsInfo));
      const info = safe(() => bm && bm.getInfoByNewId(id), null) || {};
      const convId = info.conversationId || "";
      const map = ci && ci.conversationMap;
      const conv = (map && convId && typeof map.get === "function") ? map.get(convId) : null;
      const cd = safe(() => conv && conv.countdown, undefined);
      const mute = safe(() => conv && conv.isMute, false);
      return { countdown: cd === true || cd === "true", mute: mute === true };
    } catch (e) {
      return { countdown: false, mute: false };
    }
  }

  function getFirstRaw() {
    const bm = getBuyerMap();
    const ci = safe(() => store._2(s => s.conversationsInfo));
    const cc = (ci && ci.currentConversation) || null;
    let raw = "";
    // 1) 老版字段:第一个待回复 / 超三分钟待回复
    raw = asKey(safe(() => bm && bm.waitReplyBuyers && bm.waitReplyBuyers[0], ""));
    if (raw) return raw;
    raw = asKey(safe(() => bm && bm.overThreeBuyers && bm.overThreeBuyers[0], ""));
    if (raw) return raw;
    // 2) 新版字段:页面自己维护的“等待回复会话”(每项带 buyerAndServiceEntityId)
    const tw = safe(() => ci && ci.top2WaitingConversations, null);
    if (tw && tw.length) {
      raw = asKey(safe(() => (tw[0] || {}).buyerAndServiceEntityId || (tw[0] || {}).buyerId || (tw[0] || {}).id, ""));
      if (raw) return raw;
    }
    // 3) 新版兜底:会话列表里挑第一个“倒计时中(待回复)且未静音”的
    const sb = safe(() => bm && bm.servicingBuyers, null);
    if (sb && sb.length) {
      for (let i = 0; i < sb.length; i++) {
        const id = asKey(sb[i]);
        if (!id) continue;
        const st = convWaitState(id);
        if (st.countdown && !st.mute) return id;
      }
    }
    // 4) 最后才退回当前会话
    const cands = [
      safe(() => bm && bm.currentTalkingBuyerId),
      safe(() => cc && cc.buyerId),
      safe(() => cc && cc.securityPigeonUid),
      safe(() => cc && cc.id),
      safe(() => cc && cc.currentTalkId)
    ];
    for (let i = 0; i < cands.length; i++) {
      raw = asKey(cands[i]);
      if (raw) return raw;
    }
    return "";
  }

  function readBuyerName(raw) {
    const { buyerId, serviceEntityId } = splitKey(raw);
    const tm = getTalkerMap();
    const bm = getBuyerMap();

    const info =
      safe(() => tm?.getBuyerInfo?.(buyerId, "buyer", undefined, serviceEntityId || undefined)) ||
      safe(() => tm?.getBuyerInfo?.(buyerId, "buyer")) ||
      safe(() => bm?.getInfoByNewId?.(raw)) ||
      safe(() => bm?.getInfoByBuyerAndServiceEntityId?.(buyerId, serviceEntityId || undefined)) ||
      safe(() => bm?.getInfo?.(buyerId, serviceEntityId || undefined));

    const name =
      info?.name ||
      info?.nickName ||
      info?.nickname ||
      info?.displayName ||
      info?.buyerName ||
      info?.userName ||
      "";

    return { buyerId, name };
  }

  function format() {
    const raw = getFirstRaw();
    if (!raw) return "";
    const { buyerId, name } = readBuyerName(raw);
    return `${buyerId}::${name || ""}`;
  }

  window.getCurrentBuyerUid = () => asKey(getFirstRaw());
  window.__zkAqbDiag = function () {
    const bm = getBuyerMap();
    const ci = safe(() => store._2(s => s.conversationsInfo));
    const out = [];
    out.push("waitReply=" + safe(() => (bm && bm.waitReplyBuyers || []).length, -1));
    out.push("overThree=" + safe(() => (bm && bm.overThreeBuyers || []).length, -1));
    out.push("top2=" + safe(() => (ci && ci.top2WaitingConversations || []).length, -1));
    out.push("servicing=" + safe(() => (bm && bm.servicingBuyers || []).length, -1));
    out.push("currentTalking=" + asKey(safe(() => bm && bm.currentTalkingBuyerId, "")));
    out.push("convId=" + asKey(safe(() => ci && ci.currentConversation && ci.currentConversation.id, "")));
    out.push("pick=" + asKey(getFirstRaw()));
    return out.join("; ");
  };
  window.getFirstNoReplyId = format;
  window.getFirstNoReplyInfo = format;

  window.getFirstNoReplyInfoAsync = async function (timeoutMs = 2000) {
    const raw = getFirstRaw();
    if (!raw) return "";

    const { buyerId, serviceEntityId } = splitKey(raw);
    const tm = getTalkerMap();

    safe(() => tm?.fetchBuyerInfo?.(buyerId));
    safe(() => tm?.getBuyerInfo?.(buyerId, "buyer", undefined, serviceEntityId || undefined));

    const start = Date.now();
    while (Date.now() - start < timeoutMs) {
      const { name } = readBuyerName(raw);
      if (name) return `${buyerId}::${name}`;
      await sleep(100);
    }

    return `${buyerId}::`;
  };

  console.log("[Pigeon] 已挂载：getFirstNoReplyId() / getFirstNoReplyInfo() / getFirstNoReplyInfoAsync()");
})();
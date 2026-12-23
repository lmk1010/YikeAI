/*
 * vendor: 来自智客AI v3.0.75 的注入脚本（逆向提取，仅内部研究用）
 * 原始片段: 059-window..js (3023 字符)
 * 分组: douyin
 * 由 scripts/vendorize.js 自动导入，请勿手工修改。
 */
(async () => {
  async function pigeonSendMessage({ text, userId = "", conversationId = "" }) {
    const sleep = ms => new Promise(r => setTimeout(r, ms));
    const ok = v => v !== undefined && v !== null && v !== "";

    const pick = (...fns) => {
      for (const fn of fns) {
        try {
          const v = fn();
          if (ok(v)) return v;
        } catch (_) {}
      }
    };

    function getReq() {
      try {
        if (window.__pigeonWebpackRequire?.(435149)?.im) {
          return window.__pigeonWebpackRequire;
        }
      } catch (_) {}

      for (const k of Object.keys(window)) {
        const chunk = window[k];
        if (!Array.isArray(chunk) || typeof chunk.push !== "function") continue;

        let req;
        try {
          chunk.push([[`pigeon_send_${Date.now()}`], {}, r => { req = r; }]);
          if (req?.(435149)?.im) {
            window.__pigeonWebpackRequire = req;
            return req;
          }
        } catch (_) {}
      }

      throw new Error("没找到飞鸽 webpack require");
    }

    const req = getReq();
    const im = req(435149).im;
    const store = req(653005);

    if (typeof im.ensureImInitSuccess === "function") {
      await im.ensureImInitSuccess();
    }

    const getCurrentConversationId = () => pick(
      () => store._2("/conversationsInfo/currentConversation/id"),
      () => store._2(s => s.conversationsInfo.currentConversation?.id),
      () => store._2(s => s.conversationsInfo.currentConversation?.currentTalkId)
    );

    let targetConversationId = conversationId;

    if (!targetConversationId && userId) {
      const serviceEntityId = pick(
        () => store._2("/shopInfo/id"),
        () => store._2(s => s.shopInfo.id),
        () => store._2(s => s.buyerMap.currentTalkingServiceEntityId),
        () => store._2(s => s.conversationsInfo.currentConversation?.serviceEntityId)
      );

      if (!serviceEntityId) throw new Error("没取到 service_entity_id");

      if (typeof im.chatWithUidOrOrderId === "function") {
        await im.chatWithUidOrOrderId({
          user_id: String(userId),
          service_entity_id: String(serviceEntityId)
        });
      } else {
        await im.chatWithUid(String(userId), String(serviceEntityId));
      }

      for (let i = 0; i < 30; i++) {
        await sleep(100);
        targetConversationId = getCurrentConversationId();
        if (targetConversationId) break;
      }
    }

    if (!targetConversationId) {
      targetConversationId = getCurrentConversationId();
    }

    if (!targetConversationId) throw new Error("没取到 conversationId");

    const result = await im.sendText(String(targetConversationId), String(text));

    console.log("[Pigeon] 发送完成", {
      conversationId: String(targetConversationId),
      result
    });

    return result;
  }

  window.pigeonSendMessage = pigeonSendMessage;
  console.log("[Pigeon] 已挂载：window.pigeonSendMessage");
})();
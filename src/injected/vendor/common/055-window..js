/*
 * vendor: 来自智客AI v3.0.75 的注入脚本（逆向提取，仅内部研究用）
 * 原始片段: 055-window..js (3210 字符)
 * 分组: common
 * 由 scripts/vendorize.js 自动导入，请勿手工修改。
 */
(async function () {
  var GOODS_ID = "3923353029580"; // 改这里

  function sleep(ms) {
    return new Promise(function (r) { setTimeout(r, ms); });
  }

  function getWins() {
    var arr = [];
    function add(w) {
      try {
        if (w && arr.indexOf(w) < 0) arr.push(w);
      } catch (e) {}
    }
    function scan(w) {
      add(w);
      try { add(w.parent); } catch (e) {}
      try { add(w.top); } catch (e) {}
      try { add(w.document.querySelector("#__chat_sdk_iframe__")?.contentWindow); } catch (e) {}
      try {
        for (var i = 0; i < w.frames.length; i++) add(w.frames[i]);
      } catch (e) {}
    }
    scan(window);
    try { scan(window.top); } catch (e) {}
    return arr;
  }

  function getReq(w) {
    try {
      if (w.__ks_cs_req__ && w.__ks_cs_req__(79438)?.z?.getSingleton) {
        return w.__ks_cs_req__;
      }
    } catch (e) {}

    try {
      var keys = Object.keys(w).filter(function (k) {
        return k.indexOf("webpackChunk") === 0;
      });

      for (var i = 0; i < keys.length; i++) {
        var chunk = w[keys[i]];
        if (!chunk || typeof chunk.push !== "function") continue;

        var req;
        chunk.push([[Date.now() + "_get_req"], {}, function (r) { req = r; }]);

        try {
          if (req && req(79438)?.z?.getSingleton) {
            w.__ks_cs_req__ = req;
            return req;
          }
        } catch (e) {}
      }
    } catch (e) {}

    return null;
  }

  var sdk = null;
  var req = null;

  for (var n = 0; n < 80 && !sdk; n++) {
    var wins = getWins();
    for (var i = 0; i < wins.length; i++) {
      req = getReq(wins[i]);
      try {
        sdk = req && req(79438).z.getSingleton();
        if (sdk?.https?.post && sdk?.messageSender?.sendCommodityMsg) break;
        sdk = null;
      } catch (e) {
        sdk = null;
      }
    }
    if (!sdk) await sleep(100);
  }

  if (!sdk) throw new Error("没拿到 SDK，请确认控制台在快语客服 workbench 页面");

  var routeUd = new URLSearchParams(location.hash.slice(1)).get("ud");
  var session = sdk.store?.get?.("chatTargetSession");
  var buyerId = Number(routeUd || session?.targetId || sdk.invisibleChatUserId);

  if (!buyerId) throw new Error("没拿到当前会话 buyerId/ud");

  var pre = await sdk.https.post("/rest/app/tts/cs/card/preSendCommodity", {
    targetId: buyerId,
    commodityId: String(GOODS_ID)
  });

  var preCommodity = pre?.preCommodity || pre?.data?.preCommodity || pre?.data || pre;
  if (!preCommodity) {
    console.log("preSendCommodity raw =", pre);
    throw new Error("没拿到商品卡片数据");
  }

  var extra;
  try {
    extra = req(6257).pj(sdk);
  } catch (e) {
    console.warn("extra 生成失败，先尝试不带 extra 发送", e);
  }

  var payload = {
    targetType: 0,
    targetId: buyerId,
    content: Object.assign({}, preCommodity, preCommodity.commodity || {})
  };
  if (extra) payload.extra = extra;

  var res = await sdk.messageSender.sendCommodityMsg(payload);
  try { sdk.logSendMessage("goodsCard"); } catch (e) {}

  console.log("商品卡片已发送", {
    buyerId: buyerId,
    goodsId: GOODS_ID,
    res: res,
    pre: pre
  });

  return res;
})();
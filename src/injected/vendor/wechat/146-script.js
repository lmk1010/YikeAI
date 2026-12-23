/*
 * vendor: 来自智客AI v3.0.75 的注入脚本（逆向提取，仅内部研究用）
 * 原始片段: 146-script.js (1302 字符)
 * 分组: wechat
 * 由 scripts/vendorize.js 自动导入，请勿手工修改。
 */
(async () => {
  const productId = "10000415916107";

  const roomId =
    document.querySelector(".session-list-card.current")
      ?.closest("[data-room-id]")
      ?.dataset.roomId;

  if (!roomId) throw new Error("没找到当前会话，先点开左侧会话");

  const nickname =
    document.querySelector(".account-info-wrapper .account-name")?.textContent?.trim() ||
    document.querySelector(".account-info-wrapper")?.textContent?.trim() ||
    "";

  const headImg =
    document.querySelector(".account-info-wrapper img")?.src ||
    "";

  const { b3: sendRoomMsg } = await import(
    "https://static.wxqcloud.qq.com.cn/mp/kf/client/assets/chunk-main-7oWwg9TW.js"
  );

  const ret = await sendRoomMsg({
    room_id: roomId,
    msg_type: 11,
    msg_kf_content: JSON.stringify({
      type: 13,
      content: JSON.stringify({ product_id: productId }),
    }),
    msg_content: JSON.stringify({
      type: 13,
      content: JSON.stringify({ product_id: productId }),
    }),
    extra_info: JSON.stringify({
      head_img: headImg,
      nickname: nickname,
    }),
    send_source: 2,
    send_tools: 0,
    create_time_ms: Date.now(),
    imunion_msg_id: `mmec-commkf-v2-${crypto.randomUUID()}`,
  });

  console.log("roomId =", roomId);
  console.log(ret);
})();
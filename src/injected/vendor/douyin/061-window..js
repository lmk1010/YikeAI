/*
 * vendor: 来自智客AI v3.0.75 的注入脚本（逆向提取，仅内部研究用）
 * 原始片段: 061-window..js (2487 字符)
 * 分组: douyin
 * 由 scripts/vendorize.js 自动导入，请勿手工修改。
 */
window.getImSecurityUid = function (firstAqb, orderId) {
  if (!firstAqb) {
    return Promise.reject(new Error("第一个 AQB 不能为空"));
  }

  if (!orderId) {
    return Promise.reject(new Error("订单号不能为空"));
  }

  const url = new URL(
    "https://pigeon.jinritemai.com/backstage/queryOriginUid"
  );

  url.searchParams.set("user_id", String(firstAqb));
  url.searchParams.set("from_order", String(orderId));
  url.searchParams.set("biz_type", "4");
  url.searchParams.set("PIGEON_BIZ_TYPE", "2");
  url.searchParams.set("_pms", "1");
  url.searchParams.set("device_platform", "web");
  url.searchParams.set("FUSION", "true");

  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();

    xhr.open("GET", url.href, true);
    xhr.withCredentials = true;
    xhr.setRequestHeader(
      "Accept",
      "application/json, text/plain, */*"
    );

    xhr.onload = () => {
      let result;

      try {
        result = JSON.parse(xhr.responseText);
      } catch {
        reject(new Error("接口返回的不是 JSON"));
        return;
      }

      console.log("queryOriginUid 完整返回：", result);

      if (xhr.status < 200 || xhr.status >= 300) {
        reject(new Error(result?.msg || `HTTP ${xhr.status}`));
        return;
      }

      const securityUid = result?.data?.security_user_id;
      const serviceEntityId =
        result?.data?.ext?.service_entity_id ??
        result?.data?.ext?.serviceEntityId;

      if (!securityUid) {
        reject(
          new Error(
            result?.msg ||
            "接口没有返回 data.security_user_id；第一个 AQB 可能不支持直接映射"
          )
        );
        return;
      }

      resolve({
        securityUid,
        serviceEntityId,
        raw: result
      });
    };

    xhr.onerror = () => {
      reject(new Error("queryOriginUid 网络请求失败"));
    };

    xhr.send();
  });
};

window.openBuyerFromFirstAqb = async function (firstAqb, orderId) {
  const mapped = await getImSecurityUid(firstAqb, orderId);

  const channel = window.Garfish?.channel;

  if (!channel || typeof channel.emit !== "function") {
    throw new Error("没有找到 Garfish.channel");
  }

  channel.emit("openConversation", {
    user_id: String(firstAqb),
    securityUid: String(mapped.securityUid),
    ...(mapped.serviceEntityId != null && {
      serviceEntityId: mapped.serviceEntityId
    })
  });

  console.log("已发送无刷新会话切换：", mapped);
  return mapped;
};
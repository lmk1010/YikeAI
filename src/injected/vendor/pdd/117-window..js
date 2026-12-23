/*
 * vendor: 来自智客AI v3.0.75 的注入脚本（逆向提取，仅内部研究用）
 * 原始片段: 117-window..js (26655 字符)
 * 分组: pdd
 * 由 scripts/vendorize.js 自动导入，请勿手工修改。
 */
(function () {
  "use strict";

  var API = {
    recentOrders: "/latitude/order/recentGrouped",
    allOrders: "/latitude/order/userAllOrder",
    existingAfterSales: "/mercury/chat/afterSales/queryList",
    refundInfo: "/plateau/message/ask_refund_apply/infoV2",
    submitRefund: "/plateau/message/ask_refund_apply/send",
    replenishReasons: "/latitude/afterSales/replenishment/getApplicationReason",
    replenishDetail: "/latitude/afterSales/replenishment/getDetail",
    submitReplenish: "/latitude/afterSales/replenishment/sendReplenishmentCard",
    exchangeDetail: "/longtitude/afterSales/merchantForExchange/getDetail",
    submitExchange: "/longtitude/afterSales/merchantForExchange/sendExchangeCard",
    repairDetail: "/longtitude/applyAfsForCustomers/getDetail",
    submitRepair: "/longtitude/applyAfsForCustomers/sendRepairCard"
  };

  var TYPE = {
    refund: 1,
    returnRefund: 2,
    replenishment: 3,
    exchange: 4,
    repair: 5
  };

  var DEFAULT_REASON_LABEL = "其他";

  var REFUND_REASONS = [
    { value: 103, label: "不喜欢、效果不好" },
    { value: 104, label: "不想要了" },
    { value: 275, label: "缺货" },
    { value: 4000, label: "发货慢" },
    { value: 97, label: "质量问题" },
    { value: 99, label: "卖家发错货" },
    { value: 262, label: "空包裹" },
    { value: 111, label: "其他原因" },
    { value: 90, label: "收到商品少件（含少配件）" },
    { value: 91, label: "商品破损或污渍" }
  ];

  var RETURN_REFUND_REASONS = [
    { value: 87, label: "不喜欢、效果不好" },
    { value: 88, label: "不想要了" },
    { value: 81, label: "质量问题" },
    { value: 83, label: "卖家发错货" },
    { value: 195, label: "空包裹" },
    { value: 95, label: "其他原因" },
    { value: 90, label: "收到商品少件（含少配件）" },
    { value: 91, label: "商品破损或污渍" }
  ];

  function sleep(ms) {
    return new Promise(function (resolve) {
      setTimeout(resolve, Math.max(0, ms));
    });
  }

  function text(value) {
    return value == null ? "" : String(value).trim();
  }

  function clone(value) {
    return JSON.parse(JSON.stringify(value));
  }

  function getCurrentUid() {
    var direct = [
      window.customeruid,
      window.customerUid,
      window.currentCustomerUid
    ];
    for (var i = 0; i < direct.length; i++) {
      if (text(direct[i])) return text(direct[i]);
    }

    var active = document.querySelector(
      ".chat-item.active[data-uid]," +
      ".chat-item.active[data-user-id]," +
      "[data-active='true'][data-uid]"
    );
    if (active) {
      return text(
        active.getAttribute("data-uid") ||
        active.getAttribute("data-user-id")
      );
    }

    try {
      var app = document.querySelector("#app");
      var root = app && app.__vue__;
      var state = root && root.$store && root.$store.state;
      var paths = [
        ["currentChat", "userInfo", "uid"],
        ["activeChat", "userInfo", "uid"],
        ["chat", "currentChat", "userInfo", "uid"],
        ["chatInfo", "uid"]
      ];
      for (var p = 0; p < paths.length; p++) {
        var current = state;
        for (var j = 0; j < paths[p].length && current; j++) {
          current = current[paths[p][j]];
        }
        if (text(current)) return text(current);
      }
    } catch (error) {}

    return "";
  }

  function findVmWithAxios(vm, seen) {
    if (!vm || seen.has(vm)) return null;
    seen.add(vm);
    if (vm.$axios && typeof vm.$axios.post === "function") return vm;

    var children = vm.$children || [];
    for (var i = 0; i < children.length; i++) {
      var found = findVmWithAxios(children[i], seen);
      if (found) return found;
    }
    return null;
  }

  function getPageAxios() {
    var app = document.querySelector("#app");
    var root = app && app.__vue__;
    var vm = findVmWithAxios(root, new Set());
    return vm && vm.$axios;
  }

  function normalizeAxiosResult(value) {
    // 页面的 this.$axios 会把接口 result 自动解包。
    // 同时兼容原生 AxiosResponse 和未解包的完整接口响应。
    if (
      value &&
      typeof value === "object" &&
      value.data != null &&
      (
        value.config ||
        value.headers ||
        value.status ||
        value.statusText
      )
    ) {
      value = value.data;
    }
    if (
      value &&
      typeof value === "object" &&
      Object.prototype.hasOwnProperty.call(value, "success")
    ) {
      return value;
    }
    return {
      success: true,
      errorCode: 1000000,
      result: value
    };
  }

  async function directRequest(method, path, body) {
    var options = {
      method: method,
      credentials: "include",
      headers: {
        "Accept": "application/json, text/plain, */*",
        "X-Requested-With": "XMLHttpRequest"
      }
    };
    if (body != null) {
      options.headers["Content-Type"] = "application/json;charset=UTF-8";
      options.body = JSON.stringify(body);
    }

    var response = await fetch(path, options);
    var raw = await response.text();
    var data;
    try {
      data = JSON.parse(raw || "{}");
    } catch (error) {
      data = { raw: raw };
    }
    if (!response.ok) {
      throw new Error("HTTP " + response.status + ": " + raw.slice(0, 500));
    }
    return data;
  }

  async function api(method, path, body) {
    var axios = getPageAxios();
    if (axios) {
      if (method === "GET") {
        return normalizeAxiosResult(await axios.get(path));
      }
      return normalizeAxiosResult(await axios.post(path, body || {}));
    }
    return directRequest(method, path, body);
  }

  function apiSuccess(data) {
    if (data === true) return true;
    if (!data || data.success !== true) return false;
    return (
      data.errorCode == null ||
      Number(data.errorCode) === 1000000 ||
      Number(data.error_code) === 1000000
    );
  }

  function apiError(data) {
    if (!data) return "接口返回空";
    return (
      text(data.message) ||
      text(data.errorMsg) ||
      text(data.error_msg) ||
      JSON.stringify(data).slice(0, 500)
    );
  }

  function actionError(data, label) {
    var source = data && data.response && data.response.data
      ? data.response.data
      : data;
    var code = Number(
      source && (source.errorCode || source.error_code)
    );
    if (code === 43002) {
      return new Error(
        label + "：平台提示商家沟通态度问题，前端可设置 insistSubmit:true 再提交"
      );
    }
    if (code === 43005) {
      return new Error(
        label + "：平台提示严重沟通态度问题，前端可设置 insistSubmit:true 再提交"
      );
    }
    if (code === 43001) {
      return new Error(label + "：拼多多登录会话已过期");
    }
    return new Error(label + "：" + apiError(source));
  }

  function resolveReason(input, options, label) {
    var value = input;
    if (
      typeof value === "object" &&
      value !== null &&
      Object.prototype.hasOwnProperty.call(value, "value")
    ) {
      value = value.value;
    }
    if (typeof value === "number" || /^\d+$/.test(text(value))) {
      return Number(value);
    }

    var keyword = text(value);
    if (!keyword) {
      throw new Error("缺少" + label + "；请传原因 value 或 label");
    }
    var matches = options.filter(function (item) {
      return text(item.label) === keyword || text(item.label).indexOf(keyword) >= 0;
    });
    if (!matches.length) {
      throw new Error(
        "没有找到" + label + "：" + keyword + "。可选：" +
        options.map(function (item) {
          return item.value + "=" + item.label;
        }).join("，")
      );
    }
    if (matches.length > 1) {
      throw new Error(
        "原因匹配到多个，请改传 value：" +
        matches.map(function (item) {
          return item.value + "=" + item.label;
        }).join("，")
      );
    }
    return Number(matches[0].value);
  }

  function toCents(input) {
    var yuan = input.Amount;
    if (yuan == null || yuan === "") {
      throw new Error("缺少 Amount（单位：元）");
    }
    return Math.round(Number(yuan) * 100);
  }

  async function listRecentOrders(uid) {
    var result = await api("POST", API.recentOrders, {
      uid: Number(uid),
      pageNo: 1,
      pageSize: 20,
      version: 2
    });
    return result && result.result && Array.isArray(result.result.resultList)
      ? result.result.resultList
      : [];
  }

  async function listAllOrders(uid) {
    var result = await api("POST", API.allOrders, {
      pageNo: 1,
      pageSize: 20,
      showHistory: true,
      uid: String(uid)
    });
    return result && result.result && Array.isArray(result.result.orders)
      ? result.result.orders
      : [];
  }

  async function findOrder(orderSn, uid) {
    var recent = await listRecentOrders(uid);
    var order = recent.find(function (item) {
      return text(item.orderSn) === orderSn;
    });
    if (order) return order;

    var all = await listAllOrders(uid);
    return all.find(function (item) {
      return text(item.orderSn) === orderSn;
    }) || null;
  }

  async function checkExistingAfterSales(orderSn) {
    var data = await api("POST", API.existingAfterSales, {
      orderSns: [orderSn]
    });
    if (!apiSuccess(data)) {
      throw new Error("查询已有售后失败：" + apiError(data));
    }
    var map = data.result && data.result.orderSn2AfterSalesListMap || {};
    var value = map[orderSn];
    if (Array.isArray(value)) return value;
    if (value && typeof value === "object") return [value];
    return [];
  }

  function triggerSupports(trigger, bitFromRight) {
    var value = Number(trigger);
    if (!Number.isFinite(value) || value < 0) return false;
    return Math.floor(value / Math.pow(2, bitFromRight)) % 2 === 1;
  }

  async function loadTypeData(orderSn) {
    function optional(promise) {
      return promise.catch(function (error) {
        return {
          success: false,
          errorMsg: text(error && error.message) || String(error)
        };
      });
    }
    var results = await Promise.all([
      api("POST", API.refundInfo, { order_sn: orderSn }),
      optional(api("GET", API.replenishReasons, null)),
      optional(api("POST", API.replenishDetail, { orderSn: orderSn })),
      optional(api("POST", API.exchangeDetail, { orderSn: orderSn })),
      optional(api("POST", API.repairDetail, { orderSn: orderSn }))
    ]);
    return {
      refundInfo: results[0],
      replenishReasons: results[1],
      replenishDetail: results[2],
      exchangeDetail: results[3],
      repairDetail: results[4]
    };
  }

  async function inspect(orderSn, options) {
    var opts = options || {};
    orderSn = text(orderSn);
    if (!orderSn) throw new Error("缺少 orderSn");

    var uid = text(opts.uid) || getCurrentUid();
    if (!uid) throw new Error("没有读取到买家 UID，请显式传 uid");

    var existing = await checkExistingAfterSales(orderSn);
    var typeData = await loadTypeData(orderSn);
    var order = await findOrder(orderSn, uid);

    var infoData = typeData.refundInfo;
    if (!apiSuccess(infoData) || !infoData.result) {
      throw new Error("读取售后能力失败：" + apiError(infoData));
    }
    var info = infoData.result;

    var replenish = typeData.replenishDetail;
    var exchange = typeData.exchangeDetail;
    var repair = typeData.repairDetail;
    var replenishResult = replenish && replenish.result || {};
    var exchangeResult = exchange && exchange.result || {};
    var repairResult = repair && repair.result || {};
    var replenishReasons = Array.isArray(typeData.replenishReasons && typeData.replenishReasons.result)
      ? typeData.replenishReasons.result
      : [];
    var repairReasons = Array.isArray(repairResult.showReasonForRepair)
      ? repairResult.showReasonForRepair
      : [];

    var available = [];
    if (triggerSupports(info.trigger, 0)) {
      available.push({
        type: TYPE.refund,
        name: "refund",
        label: info.is_only_refund_gray ? "退款" : "仅退款"
      });
    }
    if (triggerSupports(info.trigger, 1)) {
      available.push({ type: TYPE.returnRefund, name: "returnRefund", label: "退货退款" });
    }
    if (replenishResult.inGray && replenishResult.isApply) {
      available.push({ type: TYPE.replenishment, name: "replenishment", label: "补寄" });
    }
    if (exchangeResult.inGray && exchangeResult.canShow) {
      available.push({ type: TYPE.exchange, name: "exchange", label: "换货" });
    }
    if (repairResult.canShowRepair) {
      available.push({ type: TYPE.repair, name: "repair", label: "维修" });
    }

    var result = {
      orderSn: orderSn,
      uid: uid,
      order: order,
      notDelivered: Number(info.shipping_status) === 0,
      shippingPolicy: Number(info.shipping_status) === 0
        ? "订单尚未发货，平台仅允许退款，不允许退货退款、换货、维修"
        : "订单已发货，可按平台返回的可选类型继续",
      existingAfterSales: existing,
      hasExistingAfterSales: existing.length > 0,
      info: info,
      available: available,
      reasons: {
        refund: REFUND_REASONS,
        returnRefund: RETURN_REFUND_REASONS,
        replenishment: replenishReasons,
        repair: repairReasons
      },
      detail: {
        replenishment: replenishResult,
        exchange: exchangeResult,
        repair: repairResult
      }
    };

    console.group("[拼多多售后检查] " + orderSn);
    console.log("订单：", order);
    console.log("已有售后：", existing);
    console.log("可选类型：", available);
    console.log("退款信息：", info);
    console.log("补寄原因：", replenishReasons);
    console.log("维修原因：", repairReasons);
    console.log("完整结果：", result);
    console.groupEnd();
    return result;
  }

  function ensureCanSubmit(context, type, options) {
    if (context.hasExistingAfterSales && options.allowExisting !== true) {
      throw new Error(
        "该订单已有售后，默认阻止重复提交：" +
        JSON.stringify(context.existingAfterSales)
      );
    }
    if (Number(context.info.shipping_status) === 0) {
      if (type === TYPE.returnRefund) {
        throw new Error("订单尚未发货，平台不允许申请退货退款，只能申请退款");
      }
      if (type === TYPE.exchange) {
        throw new Error("订单尚未发货，平台不允许申请换货，只能申请退款");
      }
      if (type === TYPE.repair) {
        throw new Error("订单尚未发货，平台不允许申请维修，只能申请退款");
      }
    }
    var supported = context.available.some(function (item) {
      return item.type === type;
    });
    if (!supported) {
      throw new Error(
        "当前订单不支持该售后类型 type=" +
        type +
        "。可用类型：" +
        (context.available.length
          ? context.available.map(function (item) {
              return item.label + "(" + item.type + ")";
            }).join("、")
          : "无") +
        "，trigger=" +
        context.info.trigger
      );
    }
  }

  function buildRefundDefaultMessage(info, afterSalesType) {
    var prefix = info.judge_merchant_res_defect_codes
      ? "亲亲，实在抱歉～"
      : "亲亲，";
    var position = info.send_card_before_message ? "上方" : "下方";
    if (afterSalesType === TYPE.returnRefund) {
      return prefix +
        "这边帮您申请退货退款" +
        (info.can_compensate ? "（享退货包运费）" : "") +
        "，您看可以吗？若同意可以点击" +
        position +
        "卡片按钮哦～";
    }
    return prefix +
      (info.is_only_refund_gray
        ? "这边帮您申请退款，"
        : "这边帮您申请仅退款，") +
      (info.do_received ? "您无需退货，" : "") +
      "您看可以吗？若同意可以点击" +
      position +
      "卡片按钮哦～";
  }

  function buildReposeInfo(detail) {
    var source = detail || {};
    return {
      userName: source.userName == null ? null : source.userName,
      mobile: source.mobile == null ? null : source.mobile,
      provinceId: source.provinceId == null ? null : source.provinceId,
      provinceName: source.provinceName == null ? null : source.provinceName,
      cityId: source.cityId == null ? null : source.cityId,
      cityName: source.cityName == null ? null : source.cityName,
      districtId: source.districtId == null ? null : source.districtId,
      districtName: source.districtName == null ? null : source.districtName,
      address: source.address == null ? null : source.address,
      isApply: source.isApply === true,
      inGray: source.inGray === true,
      orderSn: source.orderSn == null ? null : source.orderSn,
      mallId: source.mallId == null ? null : source.mallId,
      uid: source.uid == null ? null : source.uid
    };
  }

  async function prepareRefund(input, afterSalesType) {
    var opts = input || {};
    var context = opts.context || await inspect(opts.orderSn, opts);
    ensureCanSubmit(context, afterSalesType, opts);

    var reasons = afterSalesType === TYPE.refund
      ? context.reasons.refund
      : context.reasons.returnRefund;
    var reason = resolveReason(
      opts.reason != null
        ? opts.reason
        : (opts.questionType != null ? opts.questionType : DEFAULT_REASON_LABEL),
      reasons,
      afterSalesType === TYPE.refund ? "退款原因" : "退货退款原因"
    );
    var notDelivered = Number(context.info.shipping_status) === 0;
    var userShipStatus = Number(opts.userShipStatus);
    if (opts.received === true) userShipStatus = 2;
    if (opts.received === false) userShipStatus = 1;
    if (notDelivered) userShipStatus = 1;
    if (
      userShipStatus !== 1 &&
      userShipStatus !== 2 &&
      context.info.do_received === true
    ) {
      userShipStatus = 2;
    }
    if (
      userShipStatus !== 1 &&
      userShipStatus !== 2 &&
      context.info.do_received === false
    ) {
      userShipStatus = 1;
    }
    if (
      userShipStatus !== 1 &&
      userShipStatus !== 2 &&
      context.order &&
      Number(context.order.shippingStatus) === 0
    ) {
      userShipStatus = 1;
    }
    if (userShipStatus !== 1 && userShipStatus !== 2) {
      throw new Error("请传 userShipStatus 或 received：1=未收到货，2=已收到货");
    }

    var amount;
    var forceFullAmount =
      notDelivered ||
      context.info.cash_amount_lock === true ||
      afterSalesType === TYPE.returnRefund;
    if (afterSalesType === TYPE.returnRefund) {
      amount = Number(context.info.total_amount || 0);
      if (amount <= 0) {
        throw new Error("退货退款订单全额为空，无法提交");
      }
    } else if (forceFullAmount) {
      amount = Number(context.info.total_amount || 0);
    } else {
      if (
        opts.Amount == null ||
        opts.Amount === ""
      ) {
        throw new Error(
          "订单已发货，申请仅退款必须填写 Amount（单位：元）"
        );
      }
      amount = toCents(opts);
    }
    if (amount <= 0) throw new Error("退款金额必须大于0");
    var totalAmount = Number(context.info.total_amount || 0);
    if (totalAmount > 0 && amount > totalAmount) {
      throw new Error("退款金额不能超过 " + (totalAmount / 100).toFixed(2) + " 元");
    }

    var defaultMessage = buildRefundDefaultMessage(
      context.info,
      afterSalesType
    );
    var message = text(opts.message) || defaultMessage;
    var body = {
      order_sn: context.orderSn,
      after_sales_type: afterSalesType,
      user_ship_status: userShipStatus,
      question_type: reason,
      refund_amount: amount,
      reposeInfo: buildReposeInfo(context.detail.replenishment),
      message: message,
      manualEditedNote: opts.manualEditedNote == null
        ? message !== defaultMessage
        : opts.manualEditedNote === true,
      send_card_before_message: context.info.send_card_before_message === true
    };

    if (context.info.need_mobile === true && text(opts.mobile)) {
      body.mobile = text(opts.mobile);
    }
    if (opts.deliverGoodsType != null) {
      body.deliver_goods_type = Number(opts.deliverGoodsType);
    }
    if (Array.isArray(opts.shipmentBatchListToCancel)) {
      body.shipment_batch_list_to_cancel = opts.shipmentBatchListToCancel;
    }
    if (opts.insistSubmit === true) body.insist_submit = true;

    return { context: context, body: body };
  }

  async function submitPrepared(prepared, options) {
    var opts = options || {};
    if (opts.submit !== true) {
      console.group("[拼多多售后预览]");
      console.log("只预览，不会提交。确认后加 submit:true");
      console.log(prepared.body);
      console.groupEnd();
      return { submitted: false, body: prepared.body };
    }
    return { submitted: true, body: prepared.body };
  }

  async function submitAction(path, body, label) {
    var result;
    try {
      result = await api("POST", path, body);
    } catch (error) {
      throw actionError(error, label);
    }
    if (!apiSuccess(result)) throw actionError(result, label);
    return result;
  }

  async function refund(input) {
    var prepared = await prepareRefund(input, TYPE.refund);
    var preview = await submitPrepared(prepared, input);
    if (!preview.submitted) return preview;
    var result = await submitAction(API.submitRefund, prepared.body, "申请退款失败");
    return { submitted: true, type: TYPE.refund, body: prepared.body, result: result };
  }

  async function returnRefund(input) {
    var prepared = await prepareRefund(input, TYPE.returnRefund);
    var preview = await submitPrepared(prepared, input);
    if (!preview.submitted) return preview;
    var result = await submitAction(API.submitRefund, prepared.body, "申请退货退款失败");
    return { submitted: true, type: TYPE.returnRefund, body: prepared.body, result: result };
  }

  async function replenishment(input) {
    var opts = input || {};
    var context = opts.context || await inspect(opts.orderSn, opts);
    ensureCanSubmit(context, TYPE.replenishment, opts);
    var detail = context.detail.replenishment;
    var order = context.order;
    if (!order) throw new Error("没有找到订单信息，无法补寄");

    var reason = resolveReason(
      opts.reason != null
        ? opts.reason
        : (opts.questionType != null ? opts.questionType : DEFAULT_REASON_LABEL),
      context.reasons.replenishment,
      "补寄原因"
    );
    var reasonItem = context.reasons.replenishment.find(function (item) {
      return Number(item.value) === reason;
    });
    var defaultMessage = "亲亲，这边帮您申请补寄，您看可以吗？";
    var message = text(opts.message) || defaultMessage;
    var body = {
      uid: Number(detail.uid || context.uid),
      orderSn: context.orderSn,
      questionType: reason,
      questionDesc: reasonItem ? reasonItem.label : "",
      goodsNumber: Number(order.goodsNumber || 0),
      skuId: order.skuId,
      provinceId: Number(detail.provinceId || 0),
      provinceName: text(detail.provinceName),
      cityId: Number(detail.cityId || 0),
      cityName: text(detail.cityName),
      districtId: Number(detail.districtId || 0),
      districtName: text(detail.districtName),
      message: message,
      manualEditedNote: opts.manualEditedNote == null
        ? message !== defaultMessage
        : opts.manualEditedNote === true,
      sendCardBeforeMessage: context.info.send_card_before_message === true
    };

    if (text(opts.userName)) body.userName = text(opts.userName);
    if (text(opts.mobile)) body.mobile = text(opts.mobile);
    if (text(opts.address)) body.address = text(opts.address);
    if (opts.insistSubmit === true) body.insistSubmit = true;

    var preview = await submitPrepared({ body: body }, opts);
    if (!preview.submitted) return preview;
    var result = await submitAction(API.submitReplenish, body, "申请补寄失败");
    return { submitted: true, type: TYPE.replenishment, body: body, result: result };
  }

  async function exchange(input) {
    var opts = input || {};
    var context = opts.context || await inspect(opts.orderSn, opts);
    ensureCanSubmit(context, TYPE.exchange, opts);

    var defaultMessage = "亲亲，这边帮您申请换货，您看可以吗？";
    var message = text(opts.message) || defaultMessage;
    var body = {
      orderSn: context.orderSn,
      message: message,
      manualEditedNote: opts.manualEditedNote == null
        ? message !== defaultMessage
        : opts.manualEditedNote === true,
      sendCardBeforeMessage: context.info.send_card_before_message === true
    };
    if (opts.insistSubmit === true) body.insistSubmit = true;

    var preview = await submitPrepared({ body: body }, opts);
    if (!preview.submitted) return preview;
    var result = await submitAction(API.submitExchange, body, "申请换货失败");
    return { submitted: true, type: TYPE.exchange, body: body, result: result };
  }

  async function repair(input) {
    var opts = input || {};
    var context = opts.context || await inspect(opts.orderSn, opts);
    ensureCanSubmit(context, TYPE.repair, opts);

    var reason = resolveReason(
      opts.reason != null
        ? opts.reason
        : (opts.questionType != null ? opts.questionType : DEFAULT_REASON_LABEL),
      context.reasons.repair,
      "维修原因"
    );
    var reasonItem = context.reasons.repair.find(function (item) {
      return Number(item.value) === reason;
    });
    var defaultMessage = text(context.detail.repair.preFilledTextForRepair);
    var message = text(opts.message) || defaultMessage;
    var body = {
      orderSn: context.orderSn,
      text: message,
      questionType: reason,
      questionDesc: reasonItem ? reasonItem.label : "",
      sendCardBeforeMessage: context.info.send_card_before_message === true
    };
    if (opts.insistSubmit === true) body.insistSubmit = true;

    var preview = await submitPrepared({ body: body }, opts);
    if (!preview.submitted) return preview;
    var result = await submitAction(API.submitRepair, body, "申请维修失败");
    return { submitted: true, type: TYPE.repair, body: body, result: result };
  }

  async function apply(type, input) {
    var normalized = Number(type);
    if (normalized === TYPE.refund) return refund(input);
    if (normalized === TYPE.returnRefund) return returnRefund(input);
    if (normalized === TYPE.replenishment) return replenishment(input);
    if (normalized === TYPE.exchange) return exchange(input);
    if (normalized === TYPE.repair) return repair(input);
    throw new Error("不支持的售后类型：" + type);
  }

  window.pddAftersale = {
    inspect: inspect,
    apply: apply,
    refund: refund,
    returnRefund: returnRefund,
    replenishment: replenishment,
    exchange: exchange,
    repair: repair,
    type: TYPE,
    reasons: {
      refund: REFUND_REASONS,
      returnRefund: RETURN_REFUND_REASONS
    }
  };

  console.log(
    "[拼多多售后] 已加载。先 await pddAftersale.inspect(\"订单号\")，默认只预览，submit:true 才提交。"
  );
  return "OK:installed";
})();
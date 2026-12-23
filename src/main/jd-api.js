'use strict';
// 京东／京麦后台同源会话接口（ddmall.jd.com / sff.jd.com）。
// 所有请求通过店铺独立隔离分区的 session.fetch 发起，仅白名单 https://*.jd.com/，
// 写操作必须 confirm === true 并做回读校验，订单与售后严格剔除买家 PII。

const ROBOT_GET_URL = 'https://ddmall.jd.com/mall/api?m=getBindRobot4Mall';
const ROBOT_SET_URL = 'https://ddmall.jd.com/mall/api?m=configRobot4Mall';
const AFS_QUERY_URL = 'https://sff.jd.com/api?v=1.0&appId=BHPQ4MHJBUOQZKTFTRNS&api=dsm.seller.afs.bff.serviceOrderQueryDsmService.page';
const SHOP_BASE_URL = 'https://sff.jd.com/api?v=1.0&appId=P9Q5MDPM2DHRJOCY4UDL&api=dsm.shop.pageframe.rightboard.shopFacade.findBaseInfo';
const COLOR_API_URL = 'https://api.m.jd.com/client.action';
const WARE_LIST_URL = 'https://ware.shop.jd.com/rest/ware/list';

const KEFU_HEADERS = {
  accept: 'application/json, text/plain, */*',
  'accept-language': 'zh-CN,zh;q=0.9',
  origin: 'https://shop.jd.com',
  referer: 'https://shop.jd.com/jdm/kefu/kf-manage-lite/'
};

const DSM_HEADERS = {
  accept: 'application/json, text/plain, */*',
  'accept-language': 'zh-CN,zh;q=0.9,en-US;q=0.8,en;q=0.7',
  'content-type': 'application/json;charset=UTF-8',
  'dsm-file-path': 'lineation-price',
  'dsm-lang': 'zh-CN',
  'dsm-platform': 'pc',
  origin: 'https://shop.jd.com',
  referer: 'https://shop.jd.com/jdm/trade/after-sale/independent-after-sale/list?tabCode=waitProcess'
};

function assertJdUrl(raw) {
  let u;
  try { u = new URL(String(raw)); } catch { throw Error('无效京东接口地址'); }
  if (u.protocol !== 'https:' || u.username || u.password || (u.hostname !== 'jd.com' && !u.hostname.endsWith('.jd.com'))) {
    throw Error('拒绝访问非京东官方域名');
  }
  return u.href;
}

const clip = (v, n) => (v == null ? '' : String(v).replace(/\s+/g, ' ').trim().slice(0, n));
const num = v => (Number.isFinite(Number(v)) ? Number(v) : 0);

function isLoginFailure(res) {
  if (!res) return false;
  if (res.status === 401 || res.status === 403) return true;
  const text = String(res.text || '');
  if (/passport\.jd\.com|\/uc\/login|<title>\s*京东-欢迎登录/i.test(text)) return true;
  const j = res.json;
  if (j && typeof j === 'object') {
    const msg = String(j.msg || j.message || j.errorMsg || j.resultMsg || '');
    const code = Number(j.code ?? j.resultCode ?? j.status);
    if (code === 401 || code === 403 || code === -100 || /未登录|登录已失效|请先登录|not\s*login/i.test(msg)) return true;
  }
  return false;
}

function toFen(v) {
  if (v == null || v === '') return 0;
  const n = Number(v);
  if (!Number.isFinite(n) || n < 0) return 0;
  // 京麦 SFF 金额常见为元字符串/小数（如 "59.00" 或 59），若已为整分需结合原始形态判断；默认元转分，若带 fen 命名由调用方传分。
  return Math.round(n * 100);
}

function parseTimeMs(v) {
  if (typeof v === 'number' && Number.isFinite(v)) return v > 1e12 ? v : v * 1000;
  const s = clip(v, 40);
  if (!s) return 0;
  if (/^\d{10,13}$/.test(s)) return s.length === 10 ? Number(s) * 1000 : Number(s);
  const t = Date.parse(s.replace(' ', 'T'));
  return Number.isFinite(t) ? t : 0;
}

function mapAfsType(raw) {
  const txt = clip(raw.afsTypeName || raw.serviceTypeName || raw.customerExpectName || raw.applyTypeName || raw.typeName, 30);
  const rawCode = num(raw.afsType ?? raw.serviceType ?? raw.customerExpect);
  const refundOnly = /仅退款/.test(txt) || rawCode === 10 || rawCode === 40;
  const type = refundOnly ? 1 : /退货/.test(txt) ? 2 : /补发/.test(txt) ? 7 : /换货/.test(txt) ? 6 : 0;
  return { type, typeText: txt || (refundOnly ? '仅退款' : '售后'), refundOnly };
}

// 白名单清洗：只保留售后流转与工单提醒所需字段，彻底剔除收件人、手机号、地址、账号等 PII。
function normalizeJdAftersaleItem(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const id = clip(raw.afsServiceId ?? raw.serviceId ?? raw.id ?? raw.afsId, 30).replace(/[^\d]/g, '');
  if (!/^\d{6,30}$/.test(id)) return null;
  const orderId = clip(raw.orderId ?? raw.parentOrderId ?? raw.orderSn, 30).replace(/[^\d]/g, '');
  const t = mapAfsType(raw);
  const skuName = clip(
    raw.wareName || raw.skuName || raw.productName ||
    (Array.isArray(raw.wareList) && raw.wareList[0] && (raw.wareList[0].wareName || raw.wareList[0].skuName)) || '',
    100
  );
  const amount = raw.refundFeeFen != null ? Math.max(0, num(raw.refundFeeFen)) : toFen(raw.applyRefundPrice ?? raw.refundAmount ?? raw.afsMoney ?? raw.payPrice);
  const payAmount = raw.payMoneyFen != null ? Math.max(0, num(raw.payMoneyFen)) : toFen(raw.orderPayPrice ?? raw.payMoney ?? raw.actualPayPrice);
  const deadline = parseTimeMs(raw.timeoutTime || raw.approveTimeout || raw.deadline || raw.statusDeadline || raw.expireTime);
  const applyAt = parseTimeMs(raw.afsApplyTime || raw.applyTime || raw.createTime);
  return {
    id,
    orderId: /^\d{6,30}$/.test(orderId) ? orderId : '',
    type: t.type,
    typeText: t.typeText,
    refundOnly: t.refundOnly,
    status: num(raw.afsServiceState ?? raw.serviceState ?? raw.status ?? 6),
    statusText: clip(raw.afsServiceStateName || raw.stateName || raw.statusName || '待商家处理', 40),
    reason: clip(raw.questionTypeCid1Name || raw.afsReasonName || raw.applyReason || raw.reason, 80),
    amount,
    payAmount,
    quantity: Math.max(1, num(raw.applyNum || raw.wareNum || raw.quantity || 1)),
    applyAt,
    deadline,
    deadlineAction: clip(raw.timeoutActionName || raw.deadlineAction || (deadline ? '超时自动处理' : ''), 30),
    product: skuName,
    logisticsText: clip(raw.expressStateName || raw.logisticsStatusName || raw.waybillStateName, 40),
    returnLogisticsText: clip(raw.returnExpressStateName || '', 40),
    interceptTip: '',
    arbitrate: '',
    buyerId: ''
  };
}

// 白名单清洗商品信息：只保留商品基本参数与规格属性，彻底剔除无关卖家隐私。
function normalizeJdWareItem(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const pid = clip(raw.pid ?? raw.skuId ?? raw.wareId ?? raw.id ?? raw.outerId, 30).replace(/[^\d]/g, '');
  if (!/^\d{1,30}$/.test(pid)) return null;
  const name = clip(raw.wareName || raw.name || raw.title || raw.skuName || raw.productName, 120) || '未命名商品';
  const price = clip(raw.price3 ?? raw.price ?? raw.jdPrice ?? raw.marketPrice ?? raw.salePrice ?? raw.minPrice, 30);
  const props = [];
  const groups = [
    ...(Array.isArray(raw.propGroups) ? raw.propGroups : []),
    ...(Array.isArray(raw.expandGroups) ? raw.expandGroups : [])
  ];
  for (const g of groups) {
    if (!g || props.length >= 24) continue;
    if (Array.isArray(g.attrs)) {
      for (const a of g.attrs) {
        if (props.length >= 24) break;
        if (a && (a.attrName || a.attrVal)) props.push(clip(a.attrName, 30) + '：' + clip(a.attrVal, 60));
      }
    } else if (g.attrName || g.attrVal) {
      props.push(clip(g.attrName, 30) + '：' + clip(g.attrVal, 60));
    }
  }
  const stockRaw = raw.stockNum ?? raw.stock;
  return {
    id: pid,
    pid,
    name,
    price,
    brandName: clip(raw.brandName, 50),
    color: clip(raw.color, 40),
    size: clip(raw.size, 40),
    stock: Number.isFinite(Number(stockRaw)) ? Math.max(0, Number(stockRaw)) : 1,
    sold: clip(raw.sold ?? raw.saleCount ?? '', 20),
    onSale: raw.wareStatus != null ? Number(raw.wareStatus) === 8 : raw.onSale !== false,
    props,
    url: 'https://item.jd.com/' + pid + '.html'
  };
}

function createJdApi({ fetchForShop, now = () => Date.now(), log = () => {} }) {
  const writeLog = (event, data) => { try { log(event, data); } catch {} };
  const shapeLabel = value => {
    if (value == null) return String(value);
    if (Array.isArray(value)) return 'array[' + value.length + ']';
    if (typeof value === 'object') return 'object{' + Object.keys(value).slice(0, 24).join(',') + '}';
    return typeof value === 'string' ? 'string(' + value.length + ')' : typeof value;
  };
  async function request(shopId, url, init) {
    const href = assertJdUrl(url);
    return fetchForShop(shopId, href, init);
  }

  async function getRobotStatus(shopId) {
    const res = await request(shopId, ROBOT_GET_URL, { method: 'GET', headers: KEFU_HEADERS });
    if (isLoginFailure(res)) return { ok: false, code: 'login', loginExpired: true, error: '京麦登录已失效' };
    const j = res.json;
    if (!res.ok || !j || typeof j !== 'object') {
      return { ok: false, error: '读取官方机器人状态失败' };
    }
    const data = j.data && typeof j.data === 'object' ? j.data : j;
    const sw = data.funcSwitch ?? data.robotSwitch ?? j.funcSwitch;
    const assist = Array.isArray(data.assistWaiterList) ? data.assistWaiterList : (Array.isArray(j.assistWaiterList) ? j.assistWaiterList : []);
    const serviceCode = clip(data.serviceCode ?? j.serviceCode ?? '', 80);
    const enabled = Number(sw) === 1 || sw === true || data.bindFlag === true || data.isBind === true;
    return {
      ok: true,
      enabled,
      funcSwitch: Number(sw) || 0,
      serviceCode,
      assistWaiterList: assist,
      loginExpired: false
    };
  }

  async function closeRobot(shopId, { confirm } = {}) {
    if (confirm !== true) throw new Error('关闭京东官方机器人需要确认。');
    const before = await getRobotStatus(shopId);
    if (!before.ok) throw new Error(before.error || '无法读取官方机器人状态');
    if (!before.enabled) return { ok: true, changed: false, robot: false, effective: true };

    const body = new URLSearchParams({
      serviceCode: before.serviceCode || '',
      funcSwitch: '0',
      assistWaiterList: JSON.stringify(before.assistWaiterList || []),
      m: 'configRobot4Mall'
    }).toString();

    const res = await request(shopId, ROBOT_SET_URL, {
      method: 'POST',
      headers: {
        ...KEFU_HEADERS,
        'content-type': 'application/x-www-form-urlencoded;charset=UTF-8'
      },
      body
    });
    if (isLoginFailure(res)) throw new Error('京麦登录已失效，请重新登录。');
    const j = res.json;
    if (!res.ok || !j || Number(j.code) !== 1) {
      throw new Error((j && (j.msg || j.message)) || '关闭官方机器人请求被拒绝');
    }
    const after = await getRobotStatus(shopId).catch(() => null);
    const robot = after && after.ok ? after.enabled : false;
    return { ok: true, changed: true, robot, effective: after && after.ok ? !after.enabled : false };
  }

  async function queryAftersale(shopId, { page = 1, size = 10, days = 30 } = {}) {
    const endMs = now();
    const startMs = endMs - Math.max(1, Math.min(90, Number(days) || 30)) * 86400 * 1000;
    const pageIndex = Math.max(1, Math.min(20, Number(page) || 1));
    const pageSize = Math.max(1, Math.min(50, Number(size) || 10));
    const payload = {
      request: {
        data: {
          tabCode: 'waitProcess',
          pageIndex,
          pageSize,
          ifTimeout: 0,
          callType: 0,
          ifUnresolved: 0,
          ifJdUpgrade: 0,
          applyTime: [startMs, endMs],
          sortField: 'default',
          applyTimeRange: { dateBegin: startMs, dateEnd: endMs },
          transferFeedbackTimeRange: {},
          approveTimeRange: {}
        }
      },
      accessContext: { source: 'web' }
    };
    const res = await request(shopId, AFS_QUERY_URL, {
      method: 'POST',
      headers: DSM_HEADERS,
      body: JSON.stringify(payload)
    });
    if (isLoginFailure(res)) return { ok: false, code: 'login', error: '京麦后台登录已失效' };
    const j = res.json;
    if (!res.ok || !j || typeof j !== 'object') return { ok: false, code: 'error', error: '读取京麦售后列表失败' };
    if (j.success === false || (j.code != null && Number(j.code) !== 0 && Number(j.code) !== 200)) {
      return { ok: false, code: 'error', error: clip(j.msg || j.message || j.errorMsg || '京麦售后接口返回异常', 100) };
    }
    const data = (j.result && j.result.data) || j.data || j.result || {};
    const rawList = Array.isArray(data.list) ? data.list : Array.isArray(data.data) ? data.data : Array.isArray(data.records) ? data.records : [];
    const items = rawList.map(normalizeJdAftersaleItem).filter(Boolean);
    const total = num(data.totalNum ?? data.total ?? data.totalCount ?? items.length);
    return {
      ok: true,
      data: {
        items,
        total,
        hasMore: pageIndex * pageSize < total && rawList.length >= pageSize
      }
    };
  }

  async function findShopBaseInfo(shopId) {
    const res = await request(shopId, SHOP_BASE_URL, {
      method: 'POST',
      headers: {
        ...DSM_HEADERS,
        referer: 'https://shop.jd.com/jdm/seller/shop/information?_JDMOMID_=1201'
      },
      body: JSON.stringify({ request: {}, accessContext: { source: 'web' } })
    });
    if (isLoginFailure(res)) return { ok: false, code: 'login', error: '京麦后台登录已失效' };
    const j = res.json;
    if (!res.ok || !j || typeof j !== 'object') return { ok: false, error: '读取京东店铺信息失败' };
    const d = (j.data && j.data.baseInfo) || j.data || {};
    return {
      ok: true,
      data: {
        shopId: clip(d.shopId, 40),
        shopName: clip(d.shopName || d.shopTitle || d.shopNameAlias, 80),
        shopNameAlias: clip(d.shopNameAlias, 80),
        venderId: clip(d.venderId, 40),
        venderName: clip(d.venderName, 80)
      }
    };
  }

  async function queryProducts(shopId, options = {}) {
    const startedAt = now();
    const page = Math.max(1, Math.min(20, Number(options?.page) || 1));
    const size = Math.max(1, Math.min(50, Number(options?.size) || 20));
    const keywordLen = String(options?.keyword == null ? '' : options.keyword).trim().length;
    const meta = {
      shopId: clip(shopId, 80), page, size, keywordLen, trace: clip(options?.trace || '', 60),
      hasPin: !!options?.pin, venderId: clip(options?.venderId || '', 40)
    };
    writeLog('jd_api.products.start', meta);
    let result;
    try {
      result = await queryProductsCore(shopId, options);
    } catch (e) {
      writeLog('jd_api.products.end', { ...meta, ok: false, code: 'exception', error: clip(e && e.message || e, 200), durationMs: Math.max(0, now() - startedAt) });
      throw e;
    }
    writeLog('jd_api.products.end', {
      ...meta,
      ok: result?.ok === true,
      code: result?.code || '',
      error: clip(result?.error || '', 200),
      source: result?.data?.source || '',
      count: Array.isArray(result?.data?.items) ? result.data.items.length : 0,
      total: Number(result?.data?.total) || 0,
      durationMs: Math.max(0, now() - startedAt)
    });
    return result;
  }

  async function queryProductsCore(shopId, { page = 1, size = 20, keyword = '', pin = '', venderId = '', trace = '' } = {}) {
    const pageNum = Math.max(1, Math.min(20, Number(page) || 1));
    const pageSize = Math.max(1, Math.min(50, Number(size) || 20));
    const kw = clip(keyword, 50);
    const logMeta = { shopId: clip(shopId, 80), trace: clip(trace, 60) };

    const pickArray = root => {
      let cur = root;
      if (typeof cur === 'string') {
        try { cur = JSON.parse(cur); } catch { cur = null; }
      }
      if (!cur || typeof cur !== 'object') return { list: null, total: 0 };
      const list = Array.isArray(cur)
        ? cur
        : Array.isArray(cur.data)
          ? cur.data
          : Array.isArray(cur.list)
            ? cur.list
            : Array.isArray(cur.products)
              ? cur.products
              : Array.isArray(cur.wares)
                ? cur.wares
                : Array.isArray(cur.records)
                  ? cur.records
                  : (cur.pid || cur.wareId) ? [cur] : null;
      return { list, total: num(cur.total ?? cur.totalNum ?? cur.totalCount ?? (list ? list.length : 0)) };
    };

    let colorCleanEmpty = false;
    let lastError = '读取京麦商品列表失败';

    const colorStarted = now();
    try {
      writeLog('jd_api.color.start', logMeta);
      const colorPayload = {
        pageNum,
        pageSize,
        keyword: kw,
        searchKey: kw,
        encryptNew: 'plaintext',
        authType: 4,
        ddAuthUUid: {
          appId: 'im.waiter',
          pin: clip(pin, 80),
          aid: '',
          client: 'pc',
          venderId: clip(venderId, 40)
        }
      };
      const form = new URLSearchParams();
      form.append('body', JSON.stringify(colorPayload));
      const res = await request(shopId, COLOR_API_URL + '?functionId=halleyProductPage&appid=customerAssistant', {
        method: 'POST',
        headers: {
          accept: 'application/json, text/plain, */*',
          'content-type': 'application/x-www-form-urlencoded;charset=UTF-8',
          origin: 'https://shop.jd.com',
          referer: 'https://shop.jd.com/'
        },
        body: form.toString()
      });
      const loginExpired = isLoginFailure(res);
      const j = res.json;
      const colorOk = res.ok && j && typeof j === 'object' &&
        (j.code == null || Number(j.code) === 0) &&
        (j.subCode == null || Number(j.subCode) === 0) &&
        j.success !== false;
      const message = clip((j && (j.msg || j.message || j.errorMsg)) || '', 200);
      writeLog('jd_api.color.response', {
        ...logMeta, http: res.status == null ? null : res.status, httpOk: res.ok === true,
        loginExpired, code: j && j.code != null ? j.code : null,
        subCode: j && j.subCode != null ? j.subCode : null, success: j && j.success != null ? j.success : null,
        message, textLength: String(res.text || '').length, durationMs: Math.max(0, now() - colorStarted)
      });
      if (loginExpired) return { ok: false, code: 'login', error: '京麦后台登录已失效' };
      if (colorOk) {
        const root = j.body != null ? j.body : (j.data != null ? j.data : (j.result != null ? j.result : j));
        const { list, total } = pickArray(root);
        writeLog('jd_api.color.parsed', { ...logMeta, rootShape: shapeLabel(root), rawCount: Array.isArray(list) ? list.length : -1, total });
        if (Array.isArray(list)) {
          const items = list.map(normalizeJdWareItem).filter(Boolean);
          writeLog('jd_api.color.normalized', { ...logMeta, rawCount: list.length, kept: items.length, dropped: list.length - items.length });
          if (items.length > 0) return { ok: true, data: { items, total: total || items.length, source: 'color_api' } };
          colorCleanEmpty = true;
        }
      } else if (message) {
        lastError = clip(message, 100);
      }
    } catch (e) {
      writeLog('jd_api.color.error', { ...logMeta, error: clip(e && e.message || e, 200), durationMs: Math.max(0, now() - colorStarted) });
      lastError = clip(e && e.message, 100) || lastError;
    }

    const wareStarted = now();
    try {
      writeLog('jd_api.ware.start', logMeta);
      const res2 = await request(shopId, WARE_LIST_URL, {
        method: 'POST',
        headers: {
          ...DSM_HEADERS,
          origin: 'https://ware.shop.jd.com',
          referer: 'https://ware.shop.jd.com/'
        },
        body: JSON.stringify({ page: pageNum, pageSize, wareStatus: 8, title: kw })
      });
      const loginExpired2 = isLoginFailure(res2);
      const j2 = res2.json;
      const wareOk = res2.ok && j2 && typeof j2 === 'object' &&
        j2.success !== false &&
        (j2.code == null || Number(j2.code) === 0 || Number(j2.code) === 200);
      const message2 = clip((j2 && (j2.msg || j2.message || j2.errorMsg)) || '', 200);
      writeLog('jd_api.ware.response', {
        ...logMeta, http: res2.status == null ? null : res2.status, httpOk: res2.ok === true,
        loginExpired: loginExpired2, code: j2 && j2.code != null ? j2.code : null,
        success: j2 && j2.success != null ? j2.success : null, message: message2,
        textLength: String(res2.text || '').length, durationMs: Math.max(0, now() - wareStarted)
      });
      if (loginExpired2) return { ok: false, code: 'login', error: '京麦后台登录已失效' };
      if (wareOk) {
        const root2 = (j2.result && j2.result.data) || j2.data || j2.result || j2;
        const { list, total } = pickArray(root2);
        writeLog('jd_api.ware.parsed', { ...logMeta, rootShape: shapeLabel(root2), rawCount: Array.isArray(list) ? list.length : -1, total });
        if (Array.isArray(list)) {
          const items = list.map(normalizeJdWareItem).filter(Boolean);
          writeLog('jd_api.ware.normalized', { ...logMeta, rawCount: list.length, kept: items.length, dropped: list.length - items.length });
          return { ok: true, data: { items, total: total || items.length, source: 'ware_list' } };
        }
      } else if (message2) {
        lastError = clip(message2, 100);
      }
    } catch (e) {
      writeLog('jd_api.ware.error', { ...logMeta, error: clip(e && e.message || e, 200), durationMs: Math.max(0, now() - wareStarted) });
      lastError = clip(e && e.message, 100) || lastError;
    }

    if (colorCleanEmpty) return { ok: true, data: { items: [], total: 0, source: 'color_api' } };
    return { ok: false, code: 'error', error: lastError };
  }

  return { getRobotStatus, closeRobot, queryAftersale, findShopBaseInfo, queryProducts };
}

module.exports = { createJdApi, normalizeJdAftersaleItem, normalizeJdWareItem, assertJdUrl };

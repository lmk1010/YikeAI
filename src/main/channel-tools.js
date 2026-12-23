'use strict';
// 通用接待工具：工具名与参数对所有渠道一致，模型只面对这一套；各渠道用自己平台的外部能力实现（bindings）。
// 查询类工具立即执行并返回事实；对顾客可见的动作（商品卡片、售后申请卡片）进入动作队列，
// 由接待流程在文字回复确认送达后按顺序执行。资金类售后只发平台原生「申请卡片」，顾客确认后才生效。
// 目前实现：拼多多。其他渠道没有绑定的工具不会提供给模型。

const SPECS = {
  search_products: {
    description: '按关键词搜索本店在售商品，返回商品 ID、名称、拼团价（元）、库存、销量、优惠。顾客问有什么、找某类商品、比价时使用；空关键词返回在售商品。',
    parameters: {type: 'object', properties: {keyword: {type: 'string', description: '商品关键词，可为空'}}, required: ['keyword']}
  },
  get_product_detail: {
    description: '查询一件商品的完整资料：各规格的实时价格与库存、发货时效、售后承诺、多件优惠，以及详情页里的尺寸、材质、用法等要点。',
    parameters: {type: 'object', properties: {goodsId: {type: 'string', description: '商品 ID（优先）'}, keyword: {type: 'string', description: '没有商品 ID 时用商品名关键词'}}}
  },
  send_product_cards: {
    description: '给顾客发送平台原生商品卡片（带图、价格、下单入口），可一次发多件。顾客要链接、想看看、想买、问「这个」，或你推荐/介绍了具体商品时必须调用本工具；发几张由顾客的需要决定。goodsIds 用 search_products 或 get_product_detail 返回的商品 ID（productId）。返回 ok:true 才表示卡片已安排、会在文字回复之后发出；返回 ok:false 时必须先改正参数重新调用，不能在文字里对顾客说已发送。文字里不要写链接。',
    parameters: {type: 'object', properties: {goodsIds: {type: 'array', items: {type: 'string'}, description: '要发送的商品 ID 列表，按发送顺序'}}, required: ['goodsIds']}
  },
  get_orders: {
    description: '查询当前顾客在本店的订单：订单号、商品、规格、金额（元）、商品 ID，以及平台订单统计（未发货/已发货未收货/已收货/退款）。顾客问订单、发货、物流、要订单链接或售后前使用。',
    parameters: {type: 'object', properties: {}}
  },
  track_logistics: {
    description: '查询某个订单的物流：快递公司、快递单号、物流轨迹（最新在前）。顾客问到哪了、什么时候到、快递单号时使用。',
    parameters: {type: 'object', properties: {orderSn: {type: 'string', description: '订单号（来自 get_orders）'}}, required: ['orderSn']}
  },
  send_invite_order: {
    description: '给顾客发送平台原生「邀请下单」卡片：选好的商品和规格，顾客点卡片即可直接拼单付款（按原价，不附带优惠）。顾客想买、让你帮下单、确定了款式规格时使用；可一次放多件。',
    parameters: {type: 'object', properties: {items: {type: 'array', items: {type: 'object', properties: {
      goodsId: {type: 'string', description: '商品 ID'}, spec: {type: 'string', description: '规格（如颜色、尺码），商品有多个规格时必填，用 get_product_detail 返回的规格名'}, count: {type: 'number', description: '数量，默认 1'}}, required: ['goodsId']}}}, required: ['items']}
  },
  get_coupons: {
    description: '查询店铺当前可以发给这位顾客的优惠券（店铺券、商品券、专属券）：面额、门槛、适用商品。顾客问有没有优惠、犹豫价格时使用。',
    parameters: {type: 'object', properties: {}}
  },
  send_coupon: {
    description: '给顾客发送一张店铺优惠券卡片（必须是 get_coupons 返回的券）。顾客在意价格、犹豫不决、或下单前可以使用。',
    parameters: {type: 'object', properties: {batchSn: {type: 'string', description: '优惠券批次号'}}, required: ['batchSn']}
  },
  get_aftersale_options: {
    description: '查询某个订单当前可以申请的售后类型（退款、退货退款、补寄、换货、维修）、是否已发货、是否已有售后、可退金额上限。办理售后前先调用。',
    parameters: {type: 'object', properties: {orderSn: {type: 'string', description: '订单号'}}, required: ['orderSn']}
  },
  send_aftersale_card: {
    description: '给顾客发送平台原生售后申请卡片，顾客在卡片上确认后才会生效（不会直接退款或发货）。类型必须是 get_aftersale_options 返回的可用类型。',
    parameters: {type: 'object', properties: {
      orderSn: {type: 'string', description: '订单号'},
      kind: {type: 'string', enum: ['refund', 'return_refund', 'replenish', 'exchange', 'repair'], description: 'refund 退款 / return_refund 退货退款 / replenish 补寄 / exchange 换货 / repair 维修'},
      reason: {type: 'string', description: '售后原因，如「质量问题」「不想要了」「发货慢」「商品破损或污渍」'},
      amount: {type: 'number', description: '退款金额（元），仅退款类需要；不填按订单实付全额'},
      message: {type: 'string', description: '随卡片发给顾客的一句话（可选）'}
    }, required: ['orderSn', 'kind']}
  }
};

const MAX_CARDS = 10;
const yuan = v => (v == null || v === '' || !Number.isFinite(Number(v)) ? null : Math.round(Number(v)) / 100);

function pddBinding({rid, call, catalog, shopId}) {
  const q = s => JSON.stringify(String(s == null ? '' : s));
  const goods = keyword => call('window.__sp.goods(' + q(rid) + ',' + q(String(keyword || '').slice(0, 30)) + ')');
  const brief = g => ({goodsId: g.goodsId, name: g.name, price: g.price, stock: g.stock, sold: g.sold, discounts: g.discounts});
  async function resolveGoods(a) {
    const id = String(a && a.goodsId || '').trim();
    if (/^\d{1,20}$/.test(id)) return id;
    const g = await goods(a && a.keyword);
    const hit = [...(g.todayBrowsed || []), ...(g.onSale || [])].find(x => x.goodsId);
    return hit ? hit.goodsId : null;
  }
  return {
    async search_products(a) {
      const g = await goods(a && a.keyword);
      return {onSale: (g.onSale || []).slice(0, 10).map(brief), customerBrowsed: [...(g.todayBrowsed || []), ...(g.historyBrowsed || [])].slice(0, 5).map(brief)};
    },
    async get_product_detail(a) {
      const id = await resolveGoods(a);
      if (!id) return {found: false};
      const d = await call('window.__sp.goodsDetail(' + q(id) + ')');
      const k = catalog && catalog.knowledgeFor(shopId, id);
      const at = k ? k.body.indexOf('详情页要点：') : -1;
      return {found: true, goodsId: id, name: d.name, skus: (d.skus || []).slice(0, 30), shipHours: d.shipHours, refundable: d.refundable,
        fakeCompensation: d.fakeCompensation, multiPieceDiscount: d.twoPiecesDiscount ? '两件' + d.twoPiecesDiscount / 10 + '折' : null, groupSize: d.groupSize,
        detailPoints: at >= 0 ? k.body.slice(at + 6).split('\n详情版本：')[0].slice(0, 1200) : '（详情页要点尚未同步）'};
    },
    async get_orders() {
      const r = await call('window.__sp.orders(' + q(rid) + ')');
      const orders = (r.orders || []).map(o => ({orderSn: o.orderSn, goodsId: o.goodsId != null ? String(o.goodsId) : undefined, goodsName: o.goodsName, spec: o.spec,
        quantity: o.goodsNumber, paidYuan: yuan(o.orderAmount), goodsPriceYuan: yuan(o.goodsPrice), discountYuan: yuan(o.discountAmount),
        ...Object.fromEntries(Object.entries(o).filter(([k]) => /status|ship|track|express|logistics|time|refund/i.test(k)))}));
      // 每笔订单附上下单日期（订单号前 6 位为 YYMMDD）和物流状态（是否发货、快递公司与单号、最新轨迹、多久没更新）。
      for (const o of orders) {
        const m = /^(\d{2})(\d{2})(\d{2})-/.exec(String(o.orderSn || ''));
        if (m) o.orderDate = '20' + m[1] + '-' + m[2] + '-' + m[3];
      }
      for (const o of orders.slice(0, 5)) {
        if (!o.orderSn) continue;
        const t = await call('window.__sp.logistics(' + q(o.orderSn) + ')').catch(() => null);
        if (!t) { o.logistics = '物流查询失败'; continue; }
        o.logistics = t.shipped ? {status: '已发货', company: t.company, trackingNumber: t.trackingNumber, latest: t.traces && t.traces[0] || null,
          daysSinceUpdate: t.daysSinceUpdate, ...(t.note ? {note: t.note} : {})} : {status: '未发货'};
      }
      // 平台统计只覆盖近期订单；全为 0 但列表里有订单时不给出，避免误判「没有发货」。
      const sum = r.summary && Number(r.summary.sum) > 0 ? r.summary : null;
      return {today: new Date().toISOString().slice(0, 10), summary: sum, orders,
        note: '以每笔订单的 logistics 为准：已发货会给出快递公司、单号和最新轨迹；daysSinceUpdate 很大说明物流长期未更新，应如实告知并建议联系快递或转人工核实'};
    },
    async track_logistics(a) {
      const t = await call('window.__sp.logistics(' + q(a && a.orderSn) + ')');
      return {...t, today: new Date().toISOString().slice(0, 10)};
    },
    async get_coupons() {
      const list = await call('window.__sp.coupons(' + q(rid) + ')');
      return {coupons: list, note: list.length ? '' : '店铺目前没有可发的优惠券'};
    },
    async get_aftersale_options(a) {
      return call('window.__sp.aftersaleOptions(' + q(rid) + ',' + q(a && a.orderSn) + ')');
    },
    // 动作：返回规范化后的动作对象（进入队列），以及给模型的确认信息。
    async send_product_cards(a) {
      const ids = [...new Set((Array.isArray(a && a.goodsIds) ? a.goodsIds : []).map(x => String(x).trim()).filter(x => /^\d{1,20}$/.test(x)))].slice(0, MAX_CARDS);
      if (!ids.length) return {action: null, result: {ok: false, reason: '没有有效的商品 ID，请先搜索商品拿到 goodsId'}};
      return {action: {type: 'product_cards', goodsIds: ids}, result: {ok: true, willSend: ids.length, note: '卡片会在文字回复后发出'}};
    },
    async send_invite_order(a) {
      const items = [];
      for (const it of (Array.isArray(a && a.items) ? a.items : []).slice(0, 10)) {
        const id = String(it && it.goodsId || '').trim();
        if (!/^\d{1,20}$/.test(id)) return {action: null, result: {ok: false, reason: '商品 ID 无效：' + id}};
        const d = await call('window.__sp.goodsDetail(' + q(id) + ')');
        const skus = (d.skus || []).filter(k => k.skuId && k.stock > 0);
        if (!skus.length) return {action: null, result: {ok: false, reason: d.name + ' 暂无可售规格'}};
        const want = String(it.spec || '').replace(/\s+/g, '');
        const match = skus.length === 1 ? skus[0] : want ? skus.find(k => k.spec.replace(/\s+/g, '').includes(want)) || skus.find(k => want.split(/[，,、/]/).every(p => p && k.spec.includes(p))) : null;
        if (!match) return {action: null, result: {ok: false, reason: d.name + ' 有多个规格，请先和顾客确认规格', specs: skus.slice(0, 20).map(k => k.spec + '（' + k.groupPrice + '元）')}};
        items.push({goodsId: id, skuId: match.skuId, count: Math.max(1, Math.min(99, Number(it.count) || 1)), name: d.name, spec: match.spec, price: match.groupPrice});
      }
      if (!items.length) return {action: null, result: {ok: false, reason: '没有商品'}};
      return {action: {type: 'invite_order', items: items.map(x => ({goodsId: x.goodsId, skuId: x.skuId, count: x.count}))},
        result: {ok: true, items: items.map(x => ({name: x.name, spec: x.spec, count: x.count, groupPrice: x.price})), note: '邀请下单卡片会在文字回复后发出，顾客点卡片即可付款'}};
    },
    async send_coupon(a) {
      const sn = String(a && a.batchSn || '').trim();
      const list = await call('window.__sp.coupons(' + q(rid) + ')');
      const hit = list.find(c => c.batchSn === sn);
      if (!hit) return {action: null, result: {ok: false, reason: '没有这张券，请先用 get_coupons 查询'}};
      return {action: {type: 'coupon', batchSn: sn}, result: {ok: true, coupon: hit, note: '优惠券卡片会在文字回复后发出'}};
    },
    async send_aftersale_card(a) {
      const kind = String(a && a.kind || ''), sn = String(a && a.orderSn || '').trim();
      if (!['refund', 'return_refund', 'replenish', 'exchange', 'repair'].includes(kind) || !sn) return {action: null, result: {ok: false, reason: '订单号或售后类型无效'}};
      const opts = await call('window.__sp.aftersaleOptions(' + q(rid) + ',' + q(sn) + ')');
      const TYPE = {refund: 1, return_refund: 2, replenish: 3, exchange: 4, repair: 5};
      if (opts.hasExisting) return {action: null, result: {ok: false, reason: '该订单已有售后，不重复申请'}};
      if (!(opts.available || []).some(x => Number(x.type) === TYPE[kind])) return {action: null, result: {ok: false, reason: '该订单当前不支持这个售后类型', available: opts.available}};
      const amount = Number(a.amount);
      if (Number.isFinite(amount) && amount > 0 && opts.orderAmount != null && amount > opts.orderAmount) return {action: null, result: {ok: false, reason: '退款金额超过订单实付 ' + opts.orderAmount + ' 元'}};
      return {action: {type: 'aftersale_card', orderSn: sn, kind, reason: a.reason ? String(a.reason).slice(0, 30) : undefined,
        amount: Number.isFinite(amount) && amount > 0 ? amount : undefined, message: a.message ? String(a.message).slice(0, 120) : undefined},
        result: {ok: true, note: '申请卡片会在文字回复后发出，顾客确认后生效'}};
    },
    // 执行队列里的动作（文字回复送达之后）。
    async execute(action) {
      if (action.type === 'product_cards') {
        const out = [];
        for (const id of action.goodsIds) out.push(await call('window.__sp.sendGoodsCard(' + q(rid) + ',' + q(id) + ')', {raw: true}));
        return {ok: out.every(x => x && x.confirmed), detail: out};
      }
      if (action.type === 'invite_order') return call('window.__sp.inviteOrder(' + q(rid) + ',' + JSON.stringify(action.items) + ')', {raw: true});
      if (action.type === 'coupon') return call('window.__sp.sendCoupon(' + q(rid) + ',' + q(action.batchSn) + ')', {raw: true});
      if (action.type === 'aftersale_card') {
        return call('window.__sp.aftersaleCard(' + q(rid) + ',' + q(action.orderSn) + ',' + q(action.kind) + ',' + JSON.stringify({reason: action.reason, amount: action.amount, message: action.message}) + ')', {raw: true});
      }
      return {ok: false, error: '未知动作'};
    }
  };
}

function jdBinding({rid, call}) {
  const q = s => JSON.stringify(String(s == null ? '' : s));
  return {
    async search_products(a) {
      const list = await call('window.__sp.products(' + q(String(a && a.keyword || '').slice(0, 30)) + ')');
      const b = await call('window.__sp.browsing(' + q(rid) + ')').catch(() => null);
      return {
        onSale: (Array.isArray(list) ? list : []).slice(0, 10).map(p => ({id: p.id, name: p.name, price: p.price, stock: p.stock, url: p.url})),
        customerBrowsed: b ? (b.browsing || []).slice(0, 5) : []
      };
    },
    async get_product_detail(a) {
      let id = String(a && a.goodsId || '').trim();
      if (!/^\d{1,30}$/.test(id) && a && a.keyword) {
        const list = await call('window.__sp.products(' + q(String(a.keyword).slice(0, 30)) + ')');
        if (Array.isArray(list) && list[0]) id = list[0].id;
      }
      if (!id) return {found: false};
      const d = await call('window.__sp.productDetail(' + q(id) + ')', {raw: true});
      if (!d || !d.ok || !d.data) return {found: false};
      return {found: true, ...d.data};
    },
    async get_orders() {
      const r = await call('window.__sp.orders(' + q(rid) + ')');
      return {today: new Date().toISOString().slice(0, 10), total: Number(r && r.total) || 0, orders: (r && r.orders) || []};
    },
    async track_logistics(a) {
      const sn = String(a && a.orderSn || '').trim();
      if (!sn) return {shipped: false, traces: []};
      const t = await call('window.__sp.logistics(' + q(sn) + ')');
      return {...t, today: new Date().toISOString().slice(0, 10)};
    }
  };
}

// 抖店（飞鸽）绑定：商品、商品详情、买家订单、物流轨迹、商品卡片。售后申请走抖店后台人工处理，不在这里发资金类卡片。
// 物流轨迹只在抖店后台（fxg）同源可用，由 fxg（飞鸽页内隐藏的 fxg 框架执行器）调用；未就绪时如实返回查不到，不抛错。
function douyinBinding({rid, call, fxg}) {
  const q = s => JSON.stringify(String(s == null ? '' : s));
  const products = keyword => call('window.__sp.products(' + q(String(keyword || '').slice(0, 30)) + ')');
  const brief = p => ({productId: p.id, name: p.name, price: p.price, stock: p.stock, sold: p.sold, campaign: p.campaign, onSale: p.onSale !== false});
  async function resolveProduct(a) {
    const id = String(a && (a.productId || a.goodsId) || '').trim();
    if (/^\d{1,30}$/.test(id)) return id;
    const list = await products(a && a.keyword);
    const hit = (Array.isArray(list) ? list : []).find(x => x && x.id && x.onSale !== false) || (Array.isArray(list) ? list : []).find(x => x && x.id);
    return hit ? String(hit.id) : null;
  }
  return {
    async search_products(a) {
      const list = await products(a && a.keyword);
      return {onSale: (Array.isArray(list) ? list : []).slice(0, 10).map(brief)};
    },
    async get_product_detail(a) {
      const id = await resolveProduct(a);
      if (!id) return {found: false};
      const d = await call('window.__sp.productDetail(' + q(id) + ')');
      return {found: true, productId: id, detail: d};
    },
    async get_orders() {
      const r = await call('window.__sp.orders(' + q(rid) + ')');
      const P = require('./payment-reminder');
      const orders = (Array.isArray(r && r.orders) ? r.orders : []).slice(0, 10).map(o => {
        const orderSn = P.orderIdOf(o), m = /^(\d{2})(\d{2})(\d{2})-/.exec(orderSn), cents = P.amountOf(o);
        const goodsId = String(o.product_id || o.goods_id || (o.detail && o.detail.product_id) || '');
        const remark = String(o.seller_remark || o.sellerRemark || o.remark || '');
        return {orderSn, statusText: P.statusOf(o).slice(0, 40), goodsName: P.productOf(o), amountYuan: cents == null ? null : Math.round(cents) / 100,
          unpaid: P.isUnpaid(o), ...(/^\d{1,30}$/.test(goodsId) ? {goodsId} : {}), ...(m ? {orderDate: '20' + m[1] + '-' + m[2] + '-' + m[3]} : {}), ...(remark ? {remark: remark.slice(0, 200)} : {})};
      });
      return {total: r && r.total || 0, orders, note: 'amountYuan 单位为元；unpaid=true 表示待付款；查物流轨迹请用 track_logistics'};
    },
    async track_logistics(a) {
      const sn = String(a && a.orderSn || '').trim();
      if (!/^\d{6,30}$/.test(sn)) return {shipped: false, traces: [], note: '订单号无效，请先用 get_orders 拿到订单号'};
      if (typeof fxg !== 'function') return {shipped: false, traces: [], note: '抖店后台物流通道未就绪，稍后再试'};
      const r = await fxg('window.__sp.logistics(' + q(sn) + ')');
      if (!r || r.ok !== true) return {shipped: false, traces: [], note: (r && r.error) || '物流查询失败，稍后再试'};
      const list = (Array.isArray(r.data) ? r.data : []).filter(x => x && typeof x === 'object');
      if (!list.length) return {shipped: false, traces: [], note: '这笔订单暂无物流信息（可能尚未发货或刚发货）'};
      const first = list[0];
      return {shipped: true, orderSn: sn, company: first.company || '', trackingTail: first.trackingTail || '', state: first.state || '', stateCode: first.stateCode || '',
        latest: first.latest || '', latestAt: first.latestAt || 0, sentAt: first.sentAt || 0, packages: list.length, today: new Date().toISOString().slice(0, 10)};
    },
    async send_product_cards(a) {
      const ids = [...new Set((Array.isArray(a && a.goodsIds) ? a.goodsIds : []).map(x => String(x).trim()).filter(x => /^\d{1,30}$/.test(x)))].slice(0, 5);
      if (!ids.length) return {action: null, result: {ok: false, reason: '没有有效的商品 ID，请先搜索商品拿到商品 ID'}};
      return {action: {type: 'product_cards', goodsIds: ids}, result: {ok: true, willSend: ids.length, note: '商品卡片会在文字回复后发出'}};
    },
    async execute(action) {
      if (action.type === 'product_cards') {
        const out = [];
        for (const id of action.goodsIds) out.push(await call('window.__sp.sendGoodsCard(' + JSON.stringify({chatId: rid, productId: String(id)}) + ')', {raw: true}));
        return {ok: out.every(x => x && x.ok), detail: out};
      }
      return {ok: false, error: '未知动作'};
    }
  };
}

const BINDINGS = {pdd: pddBinding, jd: jdBinding, douyin: douyinBinding};
const ACTION_TOOLS = new Set(['send_product_cards', 'send_invite_order', 'send_coupon', 'send_aftersale_card']);

// 为一次起草构建工具集。actions 传数组时提供动作类工具（自动接待）；不传则只提供查询类工具（人工起草参考）。
function createChannelKit({platform, shopId, rid, call, catalog = null, actions = null, fxg = null}) {
  const make = BINDINGS[platform];
  if (!make || !rid) return {tools: {}, execute: async () => ({ok: false, error: '渠道未适配'})};
  const binding = make({rid, call, catalog, shopId, fxg});
  const tools = {};
  for (const [name, spec] of Object.entries(SPECS)) {
    if (typeof binding[name] !== 'function') continue;
    if (ACTION_TOOLS.has(name) && !Array.isArray(actions)) continue;
    tools[name] = {description: spec.description, parameters: spec.parameters, run: async args => {
      if (!ACTION_TOOLS.has(name)) return binding[name](args || {});
      const {action, result} = await binding[name](args || {});
      if (action) actions.push(action);
      return result;
    }};
  }
  return {tools, execute: action => binding.execute(action)};
}

module.exports = {createChannelKit, SPECS};

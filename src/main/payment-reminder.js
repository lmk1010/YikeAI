'use strict';
// 催付任务（对标智客「抖店_催付任务 / 淘宝_催付任务」）：
// 从订单列表里挑出「待付款」，生成催付草稿 + 待办，由人确认后发送。
// 只读订单、只写本地；不自动发消息。平台订单字段在不同接口里命名不一致，这里做成适配层。
const fs = require('node:fs'), path = require('node:path'), { randomUUID } = require('node:crypto');
const SHOP = /^[a-zA-Z0-9-]{1,80}$/, OID = /^(?:\d{6,30}|\d{6}-\d{6,23})$/;
const UNPAID = /待付款|待支付|未付款|等待买家付款|等待付款/;
const COOLDOWN = 24 * 3600e3, MAX_PER_RUN = 20, KEEP = 30 * 864e5;
const pick = (o, keys) => { for (const k of keys) { const v = k.split('.').reduce((x, p) => (x == null ? x : x[p]), o); if (v != null && v !== '') return v; } return ''; };

function orderIdOf(o) { const v=pick(o,['order_id','orderId','id','order_info.order_id']); return typeof v==='string' ? v : Number.isSafeInteger(v)&&v>=0 ? String(v) : ''; }
function statusOf(o) { return String(pick(o, ['statusText', 'status_desc', 'statusDesc', 'order_status_text', 'orderStatusText', 'status_text', 'status']) || ''); }
// 金额契约：订单金额进出此模块均为人民币整数分；优先读取规范字段，不猜单位。
function asCents(raw) {
  if (typeof raw !== 'number' && !(typeof raw === 'string' && /^\d+$/.test(raw))) return null;
  const n = Number(raw); return Number.isSafeInteger(n) && n >= 0 ? n : null;
}
function amountOf(o) {
  if (o && Object.hasOwn(o, 'amountCents')) return asCents(o.amountCents);
  return asCents(pick(o, ['pay_amount', 'payAmount', 'order_amount', 'orderAmount', 'amount']));
}
function yuan(cents) {
  const s=String(cents).padStart(3,'0');
  return s.slice(0,-2)+'.'+s.slice(-2);
}
function ordersFromReply(reply) {
  if (!reply || reply.ok !== true) throw Error('订单读取失败，不能判断是否有待付款订单。');
  const data=reply.data, rows=Array.isArray(data)?data:data?.orders;
  if (data?.ok===false || data?.success===false || data?.error) throw Error('平台未确认订单读取成功。');
  if (!Array.isArray(rows) || rows.some(row => !row || typeof row !== 'object' || Array.isArray(row) ||
      !OID.test(orderIdOf(row)) || !statusOf(row).trim())) throw Error('订单响应格式异常，未生成催付草稿。');
  if (!Array.isArray(data) && Object.hasOwn(data,'total')) {
    const total=asCents(data.total);
    if (total===null || (rows.length===0 && total>0)) throw Error('订单数量与明细不一致，未生成催付草稿。');
  }
  return rows;
}
function productOf(o) { return String(pick(o, ['detail.product_name', 'product_name', 'productName', 'title']) || '').slice(0, 60); }

function isUnpaid(o) { return !!(o && typeof o === 'object' && UNPAID.test(statusOf(o)) && OID.test(orderIdOf(o))); }
function draft(o, { shopName = '我们' } = {}) {
  const product = productOf(o), amount = amountOf(o);
  if (amount === null || amount === 0) return '';
  const money = '（¥' + yuan(amount) + '）';
  const item = product ? '「' + product + '」' : '您拍的宝贝';
  return ('亲，看到您的订单' + item + money + '还差最后一步付款，付款后' + shopName + '会尽快安排发货～如果遇到支付问题随时回我。').slice(0, 300);
}

function createPaymentReminder({ dir }) {
  const file = path.join(dir, 'reminders.json');
  function read() {
    try {
      const o = JSON.parse(fs.readFileSync(file, 'utf8'));
      if (!o || typeof o.shops !== 'object' || !o.shops) throw Error('bad');
      return o;
    } catch (e) {
      if (e.code === 'ENOENT') return { shops: {} };
      try { fs.renameSync(file, file + '.bad-' + Date.now()); } catch {}
      return { shops: {} };
    }
  }
  function write(db) {
    fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
    const temp = file + '.' + randomUUID();
    try { fs.writeFileSync(temp, JSON.stringify(db), { mode: 0o600 }); fs.renameSync(temp, file); }
    finally { fs.rmSync(temp, { force: true }); }
  }
  function shop(db, id) { if (!SHOP.test(String(id || ''))) throw new Error('店铺无效'); return db.shops[id] || (db.shops[id] = { orders: {} }); }

  // 生成待办：同一订单 24 小时内不重复催；每轮最多 20 单。
  function plan(shopId, orders, { now = Date.now(), shopName } = {}) {
    if (!Array.isArray(orders)) throw Error('订单列表不可用，未生成催付草稿。');
    const db = read(), s = shop(db, shopId);
    let pruned=false;
    for (const k of Object.keys(s.orders)) if (now - (s.orders[k].at || 0) > KEEP) {delete s.orders[k];pruned=true;}
    const items = [], skipped = [], unique = new Map();
    for (const row of orders) {
      const id=orderIdOf(row); if (!OID.test(id)) continue;
      const prev=unique.get(id);
      if (!prev) unique.set(id,{row,unpaid:isUnpaid(row),ambiguous:false});
      else {
        if (isUnpaid(prev.row)!==isUnpaid(row) || amountOf(prev.row)!==amountOf(row)) prev.ambiguous=true;
        prev.unpaid=prev.unpaid||isUnpaid(row);
      }
    }
    let unpaid=0;
    for (const [id,entry] of unique) {
      if (!entry.unpaid) continue;
      unpaid++;
      const o=entry.row, amountCents=amountOf(o), prior=s.orders[id];
      if (entry.ambiguous || amountCents===null || amountCents===0) {
        const reason=entry.ambiguous?'order_conflict':amountCents===null?'amount_unknown':'zero_due';
        skipped.push({orderId:id,reason}); continue;
      }
      if (prior && now - (prior.at || 0) < COOLDOWN) { skipped.push({orderId:id,reason:'cooling'}); continue; }
      const chatId = typeof o.__chatId === 'string' && /^live:[^\s]{1,150}$/.test(o.__chatId) ? o.__chatId : '';
      if (items.length < MAX_PER_RUN) items.push({orderId:id,statusText:statusOf(o).slice(0,40),amount:amountCents,amountCents,product:productOf(o),draft:draft(o,{shopName}),...(chatId?{chatId}:{})});
    }
    if (pruned) write(db);
    return {ok:true,unpaid,items,skipped};
  }
  function moreOrderPages(reply,rows) { return !Array.isArray(reply.data) && Number(reply.data.total)>rows.length; }
  function fromReply(shopId,reply,options) {
    const rows=ordersFromReply(reply), result=plan(shopId,rows,options);
    if (moreOrderPages(reply,rows)) result.scan={ordersRead:rows.length,hasMoreOrders:true};
    return result;
  }
  async function fromConversations(shopId,snapshot,readOrders,options) {
    if (!snapshot || snapshot.error || !Array.isArray(snapshot.conversations)) throw Error('会话列表读取失败，不能判断是否有待付款订单。');
    const selected=snapshot.conversations.slice(0,30), rows=[]; let failed=0,hasMoreOrders=false;
    for (const conversation of selected) {
      try { const reply=await readOrders(conversation), page=ordersFromReply(reply); if(moreOrderPages(reply,page))hasMoreOrders=true;
        const cid=typeof conversation?.id==='string'&&/^live:[^\s]{1,150}$/.test(conversation.id)?conversation.id:'';
        rows.push(...page.map(o=>({...o,__chatId:cid}))); }
      catch { failed++; }
    }
    if (failed) throw Error('所查 '+selected.length+' 个会话中有 '+failed+' 个订单列表不可用。为免误催，本次未生成催付草稿。');
    const scan={conversationsChecked:selected.length,hasMoreConversations:snapshot.conversations.length>selected.length};
    if (hasMoreOrders) Object.assign(scan,{ordersRead:rows.length,hasMoreOrders:true});
    return {...plan(shopId,rows,options),scan};
  }
  // 人点「已催付」才记时间，避免只是生成草稿就占用冷却。
  function mark(shopId, orderId, { now = Date.now() } = {}) {
    if (!OID.test(String(orderId || ''))) throw new Error('订单号无效');
    const db = read(), s = shop(db, shopId), prior = s.orders[orderId];
    s.orders[orderId] = { at: now, count: (prior && prior.count || 0) + 1 };
    write(db);
    return { ok: true, orderId, count: s.orders[orderId].count };
  }
  function list(shopId, { now = Date.now() } = {}) {
    const s = shop(read(), shopId);
    return { ok: true, items: Object.entries(s.orders).filter(([, v]) => now - (v.at || 0) <= KEEP).map(([orderId, v]) => ({ orderId, ...v })) };
  }
  return { plan, fromReply, fromConversations, mark, list };
}
module.exports = { createPaymentReminder, isUnpaid, draft, orderIdOf, statusOf, amountOf, productOf };
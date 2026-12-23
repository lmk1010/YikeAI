'use strict';
// 售后资金动作编排（对标智客拼多多_售后自动化；抖店侧智客亦无提交协议，只提醒）。
// 三重门：店铺开关 fundAuto 默认关 → 每次动作显式确认 → 提交后回读校验；任一不满足就不提交。
// anti-content 等页面级反爬头未就绪时适配器安全失败，本层不重试、不盲写。
const KINDS = new Set(['refund', 'replenishment', 'exchange', 'repair']);
function createFundActions({ rules, adapter, tickets }) {
  function enabled(shop) { return rules(shop).fundAuto === true; }
  function candidates(shop) {
    if (!enabled(shop)) return { ok: true, enabled: false, items: [] };
    if (shop.platform !== 'pdd') return { ok: true, enabled: true, items: [], note: '该平台无资金提交协议（智客同），只提醒不代操作' };
    const items = (tickets(shop) || []).filter(t => t && t.status === 'pending' && t.aftersaleId).map(t => ({
      ticketId: t.id, aftersaleId: t.aftersaleId, kind: t.fundKind || 'refund',
      amount: (t.aftersale && t.aftersale.amount) ?? t.amount ?? 0, product: (t.aftersale && t.aftersale.product) || t.product || '',
      deadline: (t.aftersale && t.aftersale.deadline) || t.deadline || 0, title: t.title || '',
    }));
    return { ok: true, enabled: true, items };
  }
  async function submit({ shop, ticketId, kind, confirm } = {}) {
    if (!enabled(shop)) throw Error('资金动作开关未开启，未提交。');
    if (confirm !== true) throw Error('资金动作需每次显式确认，未提交。');
    if (shop.platform !== 'pdd') throw Error('该平台无资金提交协议，未提交。');
    if (!KINDS.has(kind)) throw Error('未知资金动作，未提交。');
    const t = (tickets(shop) || []).find(x => x && x.id === ticketId);
    if (!t || !t.aftersaleId) throw Error('售后单不存在或未跟踪，未提交。');
    const info = await adapter.fundInfo(kind, t.aftersaleId);
    if (!info || !info.ok) return { ok: false, error: info && info.error || '读取售后详情失败，未提交' };
    const r = await adapter.fundSubmit(kind, { aftersaleId: t.aftersaleId, info: info.data, ticket: t });
    if (!r || !r.ok) return { ok: false, error: r && r.error || '提交失败，未重试' };
    const back = await adapter.fundInfo(kind, t.aftersaleId);
    const verified = !!(back && back.ok && back.data && back.data.status !== info.data.status);
    return { ok: true, verified, error: verified ? '' : '已提交但回读状态未变化，请人工核对' };
  }
  return { candidates, submit, enabled };
}
module.exports = { createFundActions, KINDS };
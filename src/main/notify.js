'use strict';
// 掉线等提醒的 Webhook 通道（对标智客「主线程->启动短信通知规则」）：用户自配群机器人地址，仅 https。
// 设置按易客账号落盘（0600）；发送同键 5 分钟去重、5 秒超时、失败静默返回，绝不抛错打断主流程。
// 不采集任何平台凭证；地址里不允许带账号密码。
const fs = require('node:fs'), path = require('node:path'), { randomUUID } = require('node:crypto');
const MAXURL = 500;
function cleanWebhookUrl(v) {
  if (v === '' || v == null) return '';
  if (typeof v !== 'string') throw Error('Webhook 地址无效。');
  const t = v.trim(); if (!t) return '';
  if (t.length > MAXURL) throw Error('Webhook 地址过长。');
  let u; try { u = new URL(t); } catch { throw Error('Webhook 地址无效。'); }
  if (u.protocol !== 'https:') throw Error('Webhook 仅支持 https 地址。');
  if (u.username || u.password) throw Error('Webhook 地址不能带账号密码。');
  return u.toString();
}
function createNotifySettings({ dir }) {
  const file = path.join(dir, 'notify.json');
  function get() {
    try { const o = JSON.parse(fs.readFileSync(file, 'utf8')); return { webhookUrl: typeof o.webhookUrl === 'string' ? o.webhookUrl : '' }; }
    catch { return { webhookUrl: '' }; }
  }
  function set(url) {
    const clean = cleanWebhookUrl(url);
    fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
    const temp = file + '.' + randomUUID();
    try { fs.writeFileSync(temp, JSON.stringify({ webhookUrl: clean }), { mode: 0o600 }); fs.renameSync(temp, file); }
    finally { fs.rmSync(temp, { force: true }); }
    return { webhookUrl: clean };
  }
  return { get, set };
}
// 飞书与企微/钉钉的文本消息体不同；按域名识别，其余走通用 msgtype 形状。
function payloadFor(url, text) {
  let host = ''; try { host = new URL(url).hostname; } catch {}
  if (/(^|\.)(feishu\.cn|larksuite\.com)$/.test(host)) return { msg_type: 'text', content: { text } };
  return { msgtype: 'text', text: { content: text } };
}
function createWebhookNotifier({ post = (...a) => fetch(...a), now = Date.now, windowMs = 300000, timeoutMs = 5000 } = {}) {
  const last = new Map();
  async function send({ url, key, text } = {}) {
    let clean; try { clean = cleanWebhookUrl(url); } catch (e) { return { ok: false, error: String(e && e.message || e) }; }
    if (!clean) return { ok: false, error: '未配置 Webhook' };
    const k = String(key || clean);
    if (now() - (last.get(k) || 0) < windowMs) return { ok: true, skipped: 'dedup' };
    last.set(k, now());
    const ctrl = new AbortController(); const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    try {
      const res = await post(clean, {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify(payloadFor(clean, String(text || '').slice(0, 1000))),
        signal: ctrl.signal, redirect: 'error',
      });
      if (!res.ok) return { ok: false, error: 'HTTP ' + res.status };
      return { ok: true };
    } catch (e) { return { ok: false, error: String(e && e.message || e) }; }
    finally { clearTimeout(timer); }
  }
  return { send };
}
module.exports = { cleanWebhookUrl, createNotifySettings, createWebhookNotifier, payloadFor };
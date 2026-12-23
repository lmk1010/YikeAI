'use strict';
// A synthetic Pinduoduo merchant chat page, answered locally for
// https://mms.pinduoduo.com. Real mode only lists conversations that come from a
// signed-in official page, so an acceptance test that needs conversations opens
// this page and adds buyers through window.__page.addBuyer(uid, text, name).
// Nothing here reaches the real platform.

function pageHtml(convs) {
  return `<!doctype html><meta charset=utf-8><title>拼多多 商家后台（合成）</title><body>
<div id=list></div><div id=msgs class="message-list"></div><textarea></textarea><button class="send-btn">发送</button>
<script>
const convs=${JSON.stringify(convs)};let cur=null;
window.__page={convs,blocked:[],addBuyer(uid,t,name){let c=convs.find(x=>x.uid===uid);if(!c){c={uid,name:name||uid,msgs:[],unread:0};convs.push(c);}c.msgs.push({r:'buyer',t});c.unread++;draw();},
 sellerTexts(uid){return convs.find(x=>x.uid===uid).msgs.filter(m=>m.r==='seller').map(m=>m.t);},
 async probe(){for(const u of ['/PDDloginData?user=a&pass=b','https://c2mbc.api.xixikf.cn/x']){try{await fetch(u);}catch{window.__page.blocked.push(u);}}return window.__page.blocked;}};
function draw(){const L=document.getElementById('list');L.innerHTML='';for(const c of convs){const d=document.createElement('div');d.className='chat-item-box transition'+(c.uid===cur?' active':'');d.dataset.uid=c.uid;
 d.innerHTML='<span class="nickname"></span><span class="last-msg"></span>'+(c.unread?'<i class="unread">'+c.unread+'</i>':'');d.querySelector('.nickname').textContent=c.name;d.querySelector('.last-msg').textContent=(c.msgs.at(-1)||{}).t||'';
 d.onclick=()=>{cur=c.uid;c.unread=0;draw();};L.append(d);}
 const M=document.getElementById('msgs');M.innerHTML='';M.dataset.chatId=cur;const c=convs.find(x=>x.uid===cur);for(const m of c?c.msgs:[]){const n=document.createElement('div');n.className='message-item '+m.r;n.dataset.serverId=c.uid+'-'+c.msgs.indexOf(m);n.textContent=m.t;M.append(n);}}
document.querySelector('.send-btn').onclick=()=>{const ta=document.querySelector('textarea'),c=convs.find(x=>x.uid===cur);if(!c||!ta.value.trim())return;setTimeout(()=>{c.msgs.push({r:'seller',t:ta.value});ta.value='';draw();},150);};
draw();</script>`;
}

// Runs inside the Electron main process of a test app: answer every https
// request locally on the default session and on every shop partition created later.
function serve(session, convs, log) {
  const page = pageHtml(convs || []);
  const handler = (req) => {
    const u = new URL(req.url);
    if (log) log.push(u.hostname + u.pathname);
    if (u.hostname === 'mms.pinduoduo.com' && u.pathname.startsWith('/login')) return new Response('<script>location.replace("/chat-merchant/index.html")</script>', { headers: { 'content-type': 'text/html' } });
    if (u.hostname === 'mms.pinduoduo.com') return new Response(page, { headers: { 'content-type': 'text/html; charset=utf-8' } });
    return new Response('', { status: 404 });
  };
  const attach = (s) => { try { s.protocol.handle('https', handler); } catch {} };
  attach(session);
  const { app } = require('electron');
  app.on('session-created', attach);
}

// Test-process helper: open the selected shop's official page and wait for the
// adapter. Returns `inPage(expr)`, which evaluates in that shop's merchant page.
// Each shop keeps its own resident page; we identify it by the shop id the
// workbench reports for the visible channel view (channel:state / S.shop).
async function openPage(app, p) {
  const shopId = await p.evaluate(() => S.shop);
  const before = await app.evaluate(({ webContents }) => webContents.getAllWebContents().filter((w) => w.getURL().startsWith('https://mms.pinduoduo.com/chat-merchant')).map((w) => w.id));
  await p.locator('[data-view="channel"]:visible').first().click();
  for (let i = 0; i < 20 && !(await p.locator('#cb-launch').isVisible()) && !(await p.locator('#cb-collapse').isVisible()); i++) await p.waitForTimeout(100);
  if (await p.locator('#cb-launch').isVisible()) await p.locator('#cb-launch').click();
  else if (!(await p.locator('#cb-collapse').isVisible())) throw new Error('channel page cannot be opened: ' + JSON.stringify(await p.evaluate(() => ({ shop: S.shop, view: S.view, host: { ...document.querySelector('#channel-host').dataset } }))));
  // 每个店铺有独立 partition；用主进程 channels.run(shopId) 定位该店页面，而不是「最后一个页面」。
  // 等待该店页面 live：通过渲染端 collect 后该店 conversations 可读取，或 channel-host ready 且 shopId 匹配。
  let wcId = null;
  for (let i = 0; i < 100; i++) {
    const ids = await app.evaluate(({ webContents }) => webContents.getAllWebContents().filter((w) => w.getURL().startsWith('https://mms.pinduoduo.com/chat-merchant')).map((w) => w.id));
    const fresh = ids.find((id) => !before.includes(id));
    const candidates = fresh ? [fresh] : ids;
    for (const id of candidates) {
      const ok = await app.evaluate(async ({ webContents }, cid) => {
        const wc = webContents.fromId(cid);
        if (!wc || wc.isDestroyed()) return false;
        try { return await wc.executeJavaScript('!!window.__sp', true); } catch { return false; }
      }, id);
      if (!ok) continue;
      // 确认这个页面属于当前店铺：主进程 entries 以 shopId 为键，但测试无法直接访问。
      // 用「该页面所在 session 的 partition」与店铺 id 的哈希对应不可行；改为：切店后新出现的页面即当前店铺。
      if (fresh || ids.length === 1) { wcId = id; break; }
    }
    if (wcId != null) break;
    // 同店重开：只有一个页面时直接用；多店重开时等待 channel-host 的 shopId 与当前一致且 ready。
    const hostShop = await p.evaluate(() => document.querySelector('#channel-host').dataset.shopId);
    if (hostShop === shopId && await p.evaluate(() => document.querySelector('#channel-host').dataset.channelState === 'ready')) {
      // 找到 visible 的 WebContentsView：它是 contentView.children 中最后一个 merchant 页面。
      wcId = await app.evaluate(({ BrowserWindow }) => {
        const win = BrowserWindow.getAllWindows()[0];
        const kids = win.contentView.children;
        for (let i = kids.length - 1; i >= 0; i--) {
          const wc = kids[i].webContents;
          if (wc && wc.getURL().startsWith('https://mms.pinduoduo.com/chat-merchant')) return wc.id;
        }
        return null;
      });
      if (wcId != null) break;
    }
    await p.waitForTimeout(150);
  }
  if (wcId == null) throw new Error('merchant page did not open for shop ' + shopId);
  const inPage = (expr) => app.evaluate(async ({ webContents }, { id, x }) => {
    const wc = webContents.fromId(id);
    return wc && !wc.isDestroyed() ? wc.executeJavaScript(x, true) : 'no-page';
  }, { id: wcId, x: expr });
  for (let i = 0; i < 60 && (await inPage('!!window.__sp')) !== true; i++) await p.waitForTimeout(200);
  return inPage;
}

module.exports = { pageHtml, serve, openPage };

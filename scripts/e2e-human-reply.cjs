'use strict';
// Retired from scripts/qa/run.cjs on 2026-12-10: real mode no longer lists manually entered
// conversations and demo mode sends them directly, so the copy-based manual reply workflow this
// suite exercised (copy, clipboard failure, open store backend, mark replied) can no longer be reached.
// The merchant-origin navigation is fulfilled by a local synthetic document at the Electron session protocol boundary.
// No real clipboard reads/writes, storefront, credentials, incoming/outgoing customer messages, receipt or profile.
const {join}=require('node:path'),fs=require('node:fs/promises'),os=require('node:os'),a=require('node:assert/strict'),{once}=require('node:events'),{randomBytes}=require('node:crypto');
const {openStore}=require('../apps/auth/store'),{createApp}=require('../apps/auth/server'),{_electron}=require(process.env.PLAYWRIGHT_CORE_PATH||'playwright-core');
(async()=>{
 const root=join(__dirname,'..');a.equal(require('../package.json').main,'src/main/workbench-main.js');const dir=await fs.mkdtemp(join(os.tmpdir(),'yike-manual-reply-')),db=openStore({dir:join(dir,'db')}),srv=createApp({store:db});let app;
 try{
  const entry=join(dir,'run.cjs');await fs.writeFile(entry,`const e=require('electron');if(process.platform==='darwin')e.app.setActivationPolicy('accessory');
   global.testLedger={copies:[],portals:[],failCopy:false};e.clipboard.writeText=t=>{if(global.testLedger.failCopy)throw Error('测试剪贴板不可用');global.testLedger.copies.push(t)};
   e.app.on('session-created',s=>{s.protocol.handle('https',req=>{global.testLedger.portals.push(new URL(req.url).origin);return new Response('Local synthetic document only',{headers:{'content-type':'text/plain'}})})});
   e.app.on('browser-window-created',(_e,w)=>{w.setFocusable(false);w.show=w.showInactive=w.focus=()=>{}});require(${JSON.stringify(join(root,require('../package.json').main))});`);
  const pw=randomBytes(25).toString('hex');await db.create('local.reply.qa',pw,'operator');srv.listen(0,'127.0.0.1');await once(srv,'listening');
  app=await _electron.launch({executablePath:require('electron'),args:[entry,'--disable-background-networking'],env:{...process.env,YIKE_USER_DATA:join(dir,'profile'),YIKE_AUTH_ORIGIN:'http://127.0.0.1:'+srv.address().port,YIKE_TEST_BACKGROUND:'1',SHOP_PILOT_MOCK:'0',SHOP_PILOT_AI_KEY:'',YIKE_OPEN_OFFICIAL:''}});
  const p=await app.firstWindow();p.setDefaultTimeout(7000);await p.waitForFunction(()=>document.documentElement.dataset.authState==='locked'&&!document.getElementById('auth-submit').disabled);await p.locator('#auth-username').fill('local.reply.qa');await p.locator('#auth-password').fill(pw);await p.locator('#auth-submit').click();await p.locator('.shell').waitFor().catch(async e=>{console.error('Local login state:',await p.locator('#auth-error').textContent());throw e;});if(await p.locator('#rail-width').getAttribute('aria-expanded')==='false')await p.locator('#rail-width').click();await p.locator('.yk-nav [data-view=channel]').click();await p.locator('#add-shop:enabled').waitFor();
  a.equal(await app.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows().some(w=>w.isFocusable())),false);
  const nav=async v=>p.locator('.yk-nav [data-view="'+v+'"]').click();
  const addShop=async(platform,name)=>{await p.locator('#add-shop').click();await p.getByRole('option',{name:platform}).click();await p.getByLabel('店铺名称',{exact:true}).fill(name);await p.locator('#editor').getByRole('button',{name:'保存'}).click();await p.locator('#editor').waitFor({state:'hidden'});return p.evaluate(()=>S.shop)};
  const importChat=async(title,body)=>{await nav('inbox');if(await p.getByRole('button',{name:'粘贴顾客来信'}).isVisible())await p.getByRole('button',{name:'粘贴顾客来信'}).click();else await p.locator('#import-chat').click();await p.getByLabel('会话别名').fill(title);await p.getByLabel('来信内容（请先脱敏）').fill(body);await p.locator('#editor').getByRole('button',{name:'保存'}).click();await p.waitForFunction(()=>document.querySelector('#draft').value.length>0);return p.evaluate(()=>S.chat)};
  const copies=()=>app.evaluate(()=>global.testLedger.copies.length);
  const report=(id)=>p.evaluate(i=>yike.report(i).then(r=>r.counts),id);
  const sa=await addShop('拼多多','本地甲店');await p.evaluate(i=>yike.addRecord({shopId:i,kind:'knowledge',data:{title:'测试材质',tags:'材质',body:'本地测试材质为棉'}}),sa);
  const ca=await importChat('甲顾客','这款是什么材质？');await p.locator('#send').click();await p.locator('#wf-sources').getByText('测试材质',{exact:true}).waitFor();await p.locator('#wf-cancel').click();a.equal(await copies(),0);a.equal((await report(sa)).pending_replies,0);
  await app.evaluate(()=>{global.testLedger.failCopy=true});await p.locator('#send').click();await p.locator('#wf-confirm').click();await p.waitForFunction(()=>document.getElementById('toast').textContent.includes('剪贴板不可用'));a.equal(await copies(),0);a.equal((await report(sa)).pending_replies,0);await app.evaluate(()=>{global.testLedger.failCopy=false});
  await p.locator('#send').click();await p.getByRole('dialog').getByRole('button',{name:'复制并打开该店后台'}).click();await p.locator('#wf-back-to-chat').waitFor();
  await p.waitForFunction(()=>document.querySelector('#channel-host').dataset.channelState==='ready');a.deepEqual(await app.evaluate(()=>[...new Set(global.testLedger.portals)]),['https://mms.pinduoduo.com']);
  a.equal(await copies(),1);a.equal((await report(sa)).pending_replies,1);a.equal((await report(sa)).manual_replied||0,0);
  await p.locator('#wf-back-to-chat').click();await p.locator('#wf-mark-replied').click();await p.locator('#wf-cancel').click();a.equal((await report(sa)).pending_replies,1);
  await p.locator('#wf-mark-replied').click();await p.getByRole('button',{name:'我已手动发送'}).click();await p.waitForFunction(()=>document.querySelector('#wf-manual').hidden);a.equal((await report(sa)).pending_replies,0);a.equal((await report(sa)).manual_replied,1);
  await nav('report');await p.locator('#module').getByText('人工已回（本人标记）',{exact:true}).waitFor();await p.getByText('已复制待发送（当前）',{exact:true}).waitFor();
  const sb=await addShop(/京东/,'本地乙店'),cb=await importChat('乙顾客','请问库存？');
  await p.locator('#send').click();await p.locator('#wf-effect').getByText(/复制后打开该店官方后台/).waitFor();await p.locator('#wf-confirm').click();await p.locator('#wf-back-to-chat').waitFor();await p.locator('#wf-back-to-chat').click();await p.locator('#wf-mark-replied').waitFor();a.equal(await p.locator('#wf-open-official').isVisible(),true);a.equal((await report(sb)).pending_replies,1);a.equal((await report(sb)).manual_replied||0,0);
  const check=await p.evaluate(async({sa,sb,ca,cb})=>{const pending=(await yike.workspace(sb)).pendingReplies[cb];try{await yike.addRecord({shopId:sa,kind:'manual-reply',data:{chatId:ca,copyId:pending.id}});return false}catch{return true}},{sa,sb,ca,cb});a.equal(check,true);
  // Reopening the document must not auto-confirm, resend or regenerate an already pending reply.
  await p.reload();await p.locator('.yk-nav [data-view=channel]').click();await p.locator('#add-shop:enabled').waitFor();await nav('inbox');await p.locator('#conversations').getByRole('button',{name:/乙顾客/}).click();await p.locator('#wf-mark-replied').waitFor();a.equal(await p.locator('#draft').inputValue(),'');a.equal(await copies(),2);a.equal((await report(sb)).pending_replies,1);
  a.deepEqual(await app.evaluate(()=>[...new Set(global.testLedger.portals)]),['https://mms.pinduoduo.com','https://dongdong.jd.com']);
  console.log('PASS actual Electron, local-only: import → cited draft → review/cancel/copy failure → copy + selected synthetic merchant portal → return/cancel/attest → separate counters. Manual-only platform, per-shop isolation and reload persistence verified; no system clipboard or real merchant actions.');
 }finally{await app?.close();if(srv.listening)await new Promise(r=>{srv.close(r);srv.closeAllConnections()});db.close();await fs.rm(dir,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exitCode=1});

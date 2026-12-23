'use strict';
/* Pure calculations on the already-authorized local snapshot and process-local drafts.
 * No network, per-shop database reads, persistent browser storage, or identity lookups. */
const inboxQueue=(()=>{
 const flags=['unread','review','handoff','pending'];
 const fold=x=>String(x??'').normalize('NFKC').toLocaleLowerCase();
 const key=(shop,chat)=>JSON.stringify([shop,chat]);
 function needsReview(d){return !!(d?.text?.trim()&&(d.stale||d.reviewedText!==d.text));}
 function build({shops=[],active=null,all=false,drafts=new Map(),route='all',query='',platform=x=>x}={}){
  const counts={all:0,unread:0,review:0,handoff:0,pending:0},rows=[],seen=new Set(),text=fold(query.trim());
  for(const shop of shops){
   if(!all&&shop.id!==active)continue;
   for(const c of shop.conversations||[]){
    const id=key(shop.id,c.id);if(seen.has(id))continue;seen.add(id);
    const state={unread:Number(c.unread)>0||c.unreadReminder===true,handoff:c.handoff===true,pending:c.manualReplyState==='pending',review:c.handoff!==true&&c.manualReplyState!=='pending'&&(drafts.has(id)?needsReview(drafts.get(id)):c.hasSavedDraft===true)};
    counts.all++;for(const flag of flags)if(state[flag])counts[flag]++;
    if(route!=='all'&&!state[route])continue;
    if(text&&![c.title,c.last,shop.name,platform(shop.platform)].some(x=>fold(x).includes(text)))continue;
    rows.push({...c,shop:shop.id,shopName:shop.name,platform:shop.platform,queueState:state});
   }
  }
  // 进行中的在前；已结束（最近联系）和他人接待中的排后面，组内按最后消息时间倒序。
  const later=c=>c.closed===true||c.owner==='other'?1:0;
  rows.sort((a,b)=>later(a)-later(b)||(b.lastAt||0)-(a.lastAt||0));
  return {counts,rows};
 }
 return {build,needsReview};
})();
if(typeof module!=='undefined'&&module.exports)module.exports=inboxQueue;

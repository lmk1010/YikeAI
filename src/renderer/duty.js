'use strict';
/* 值守首页（design/v6 ①）：小易当班，人只处理交上来的会话。
 * 只读已授权的本地快照与本机统计；不发请求、不做写操作。 */
window.yikeDuty=(()=>{
 const el=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!=null)n.textContent=text;return n;};
 const btn=(cls,text,fn)=>{const b=el('button',cls,text);b.type='button';if(fn)b.onclick=fn;return b;};
 const STATUS={online:'在线',login:'未登录',dropped:'掉线',error:'连接失败',connecting:'连接中',offline:'未打开',demo:'演示'};
 const WHY={handoff:['要求人工','human'],pending:['待确认发送','pending'],review:['草稿待核','review']};
 let root=null,seq=0;

 function needs(ctx){
  const {rows}=inboxQueue.build({shops:ctx.snapshot,all:true,drafts:ctx.drafts,route:'all',platform:ctx.platform});
  const rank=r=>r.queueState.handoff?0:r.queueState.pending?1:2;
  return rows.filter(r=>r.queueState.handoff||r.queueState.pending||r.queueState.review).sort((a,b)=>rank(a)-rank(b)||(b.lastAt||0)-(a.lastAt||0));
 }
 function ago(at){if(!at)return '';const m=Math.round((Date.now()-at)/60000);if(m<1)return '刚刚';if(m<60)return m+' 分钟';const h=Math.round(m/60);if(h<24)return h+' 小时';return new Date(at).toLocaleDateString('zh-CN',{month:'numeric',day:'numeric'});}
 function shopState(ctx,id){const s=ctx.snapshot.find(x=>x.id===id);return {status:s?.status||'offline',ai:!!s?.ai,reason:typeof s?.statusReason==='string'?s.statusReason:''};}

 function badge(ctx){
  const count=document.getElementById('nav-duty-count'),sum=document.getElementById('duty-summary');
  const n=needs(ctx).filter(r=>r.queueState.handoff||r.queueState.pending).length;
  if(count){count.hidden=!n;count.textContent=n>99?'99+':String(n);}
  if(sum){const total=ctx.shops.length,ai=ctx.shops.filter(s=>shopState(ctx,s.id).ai).length;sum.textContent=total?ai+' / '+total+' 家开着 AI':'还没有店铺';}
 }

 function queue(ctx){
  const list=needs(ctx),box=el('section','duty-q');
  const head=el('header','duty-q-h');head.append(el('h2','','需要你'));
  if(list.length){const c=el('span','duty-cnt',String(list.length));head.append(c);}
  box.append(head);
  if(!list.length){
   const aiOn=ctx.shops.some(s=>shopState(ctx,s.id).ai),none=!ctx.shops.length;
   const empty=window.ykUI.empty({art:none?'wave':aiOn?'ok':'sleep',size:120,title:none?'先添加店铺':aiOn?'没有需要你处理的会话':'AI 接待还没开',cls:'duty-empty'});
   if(none)empty.append(btn('btn primary','添加店铺',()=>{ctx.go('channel');document.getElementById('add-shop')?.click();}));
   else if(!aiOn)empty.append(btn('btn primary','去店铺开启',()=>ctx.go('channel')));
   box.append(empty);return box;
  }
  const ul=el('div','duty-rows');
  for(const r of list.slice(0,30)){
   const kind=r.queueState.handoff?'handoff':r.queueState.pending?'pending':'review',[label,tone]=WHY[kind];
   const row=btn('duty-row');row.title=(r.title||'买家')+' · '+r.shopName;
   const av=el('span','duty-av',Array.from((r.title||'客').trim()||'客')[0]);
   const logo=window.channelIdentity?.badge?window.channelIdentity.badge(r.platform):el('span');logo.classList.add('duty-pf');av.append(logo);
   const main=el('span','duty-main'),l1=el('span','duty-l1');
   l1.append(el('b','',r.title||'买家'),el('span','duty-shop',r.shopName),el('span','duty-tag '+tone,label));
   main.append(l1,el('span','duty-l2',r.last||''));
   row.append(av,main,el('time','duty-time',ago(r.lastAt)));
   row.onclick=()=>void ctx.open(r.shop,r.id).catch(()=>{});
   ul.append(row);
  }
  box.append(ul);return box;
 }

 function side(ctx,rep){
  const box=el('aside','duty-side');
  const total=ctx.shops.length,aiOn=ctx.shops.filter(s=>shopState(ctx,s.id).ai).length;
  const me=el('div','duty-me');const img=new Image(40,40);img.src='assets/v6/st-duty.webp';img.alt='';
  const t=el('div');t.append(el('b','',aiOn?'小易当班':'小易休息中'),el('span','',total?aiOn+' / '+total+' 家店开着 AI':'还没有店铺'));
  me.append(img,t);box.append(me);
  const today=rep?.today||{},ms=rep?.avgResponseMs;
  const nums=el('div','duty-nums');
  for(const [v,l] of [[(today.conv||0).toLocaleString('zh-CN'),'今日接待'],[(today.auto||0).toLocaleString('zh-CN'),'小易回复'],[ms==null?'—':ms<60000?Math.round(ms/1000)+'s':Math.round(ms/60000)+'m','平均响应']]){const d=el('div');d.append(el('b','',v),el('span','',l));nums.append(d);}
  box.append(nums);
  const hourly=rep?.hourly||[],max=Math.max(1,...hourly.map(h=>h.conv||0)),now=new Date().getHours();
  const bars=el('div','duty-bars');bars.setAttribute('aria-label','今日每小时接待');
  for(let h=0;h<24;h++){const b=el('i');const v=hourly[h]?.conv||0;b.style.height=(h>now?6:Math.max(6,Math.round(v/max*100)))+'%';b.className=h>now?'fut':h===now?'now':'';b.title=h+':00 · '+v;bars.append(b);}
  const axis=el('div','duty-axis');axis.append(el('span','','0:00'),el('span','','12:00'),el('span','','24:00'));
  box.append(bars,axis);
  const shops=el('section','duty-sec');shops.append(el('h3','','店铺 · '+total));
  const order={dropped:0,error:0,login:1,connecting:2,offline:3,online:4,demo:4};
  for(const s of [...ctx.shops].sort((a,b)=>(order[shopState(ctx,a.id).status]??3)-(order[shopState(ctx,b.id).status]??3)).slice(0,6)){
   const st=shopState(ctx,s.id),row=el('div','duty-shoprow');row.dataset.status=st.status;
   const logo=window.channelIdentity?.badge?window.channelIdentity.badge(s.platform):el('span');logo.classList.add('duty-ring');
   row.append(logo,el('span','duty-sn',s.name),el('span','duty-ss',(STATUS[st.status]||'未打开')+(st.reason&&st.status!=='online'?' · '+st.reason:'')));
   if(['dropped','error','login'].includes(st.status))row.append(btn('btn ghost duty-go',st.status==='login'?'去登录':'重新登录',()=>void ctx.openShop(s.id).catch(()=>{})));
   else{const go=btn('duty-arrow','',()=>void ctx.openShop(s.id).catch(()=>{}));go.setAttribute('aria-label','打开 '+s.name);row.append(go);}
   shops.append(row);
  }
  box.append(shops);
  const tasks=el('section','duty-sec');tasks.append(el('h3','','待处理'));
  const c=rep?.counts||{};
  for(const [label,v,view] of [['售后与工单',c.open_tickets||0,'ticket'],['待确认发送',c.pending_replies||0,'inbox'],['今日转人工',today.handoff||0,'inbox']]){
   const r=btn('duty-task',null,()=>ctx.go(view));r.append(el('span','',label),el('b','',String(v)));tasks.append(r);
  }
  box.append(tasks);
  return box;
 }

 // quiet：数据刷新时重绘，不重播进入动画
 async function display(box,ctx,quiet=false){
  const my=++seq;root=box;if(!quiet)box.replaceChildren();
  let rep=null;try{rep=await ctx.report();}catch{}
  if(my!==seq||!ctx.current())return;
  const grid=el('div','duty'+(quiet?' no-enter':''));grid.append(queue(ctx),side(ctx,rep));box.replaceChildren(grid);
 }
 let pending=0;
 function update(ctx){if(!root||!root.isConnected||!ctx.current())return;clearTimeout(pending);pending=setTimeout(()=>{if(ctx.current())void display(root,ctx,true);},400);}
 return {display,update,badge};
})();

'use strict';
// Local, account-scoped records only. Keep transient filters in this document, never in shared storage.
window.businessPages=(()=>{
 const node=(tag,cls,text)=>{const x=document.createElement(tag);if(cls)x.className=cls;if(text!=null)x.textContent=text;return x;};
 const paths={knowledge:'M5 3.8h12.5A1.5 1.5 0 0 1 19 5.3v15H6.5A2.5 2.5 0 0 1 4 17.8V5.3A1.5 1.5 0 0 1 5.5 3.8ZM4.4 17A2.6 2.6 0 0 1 6.5 16H19M8 8h7m-7 3h5',snippet:'M5 5h14a1.5 1.5 0 0 1 1.5 1.5v9A1.5 1.5 0 0 1 19 17h-8l-5 3v-3H5a1.5 1.5 0 0 1-1.5-1.5v-9A1.5 1.5 0 0 1 5 5Zm3 4h8m-8 4h5',ticket:'M9 5h-3a1 1 0 0 0-1 1v14h14V6a1 1 0 0 0-1-1h-3M9 3h6v4H9z m-1 10 2 2 5-5',search:'M20 20l-4.5-4.5M17 10.5a6.5 6.5 0 1 1-13 0 6.5 6.5 0 0 1 13 0Z',recent:'M4 11a8 8 0 1 1 2 6M4 6v5h5m3-4v5l3 2',report:'M4 4v16h16M8 16v-4m4 4V8m4 8v-6',channel:'M4 10h16l-2-6H6l-2 6Zm1 1v9h14v-9m-10 9v-5h5v5',plus:'M12 5v14M5 12h14',arrow:'m9 5 7 7-7 7',reload:'M19 10a7 7 0 1 0 .3 5M19 5v5h-5'};
 function icon(id){const s=document.createElementNS('http://www.w3.org/2000/svg','svg'),p=document.createElementNS(s.namespaceURI,'path');s.setAttribute('viewBox','0 0 24 24');s.setAttribute('class','business-icon');s.setAttribute('aria-hidden','true');p.setAttribute('d',paths[id]||paths.knowledge);s.append(p);return s;}
 const titles={knowledge:'知识',ticket:'售后与工单',report:'数据',recent:'最近访问'};
 const hints={};
 const kindLabel={knowledge:'商品知识',snippet:'快捷话术',ticket:'工单'};
 const state={scope:'',filter:'all',category:'all',query:'',chat:null,limit:40};
 function reset(){state.chat=null;state.scope='';state.query='';state.filter='all';state.category='all';state.limit=40;}
 function preset(id,view,filter){reset();state.scope=JSON.stringify([id,view]);state.filter=filter;}
 function presetChat(shop,chatId,title){preset(shop,'ticket','all');state.chat={id:chatId,title};}
 const folded=s=>String(s??'').normalize('NFKC').toLocaleLowerCase();
 const btn=(label,run,kind='ghost')=>{const b=node('button','btn '+kind,label);b.type='button';b.onclick=run;return b;};
 // ---- 平台售后（各渠道售后监控同步，只读）：来源、截止倒计时、金额、物流、去官方后台 ----
 function asChannel(platform,url){
  if(platform==='pdd'||/^https:\/\/mms\.pinduoduo\.com\//.test(url||''))return {admin:'拼多多后台',desk:'拼多多'};
  if(platform==='jd'||/^https:\/\/shop\.jd\.com\//.test(url||''))return {admin:'京麦后台',desk:'京东'};
  return {admin:'抖店后台',desk:'飞鸽'};
 }
 const yuan=f=>{const n=Math.round(Number(f)||0)/100;return Number.isInteger(n)?String(n):n.toFixed(2);};
 function paintDeadline(c){const d=Number(c.dataset.deadline)-Date.now(),h=Math.floor(d/3600e3),m=Math.floor(d%3600e3/60e3);
  c.textContent=d<=0?'已超时':'剩 '+(h>=24?Math.floor(h/24)+' 天 '+h%24+' 小时':h?h+' 小时 '+m+' 分':Math.max(1,m)+' 分钟');c.dataset.level=d<=0?'over':d<=2*3600e3?'soon':'ok';}
 function deadlineChip(a){const c=node('span','business-deadline');c.dataset.deadline=String(a.deadline);c.title='平台处理截止 '+new Date(a.deadline).toLocaleString('zh-CN',{hour12:false})+(a.deadlineAction?'，到期'+a.deadlineAction:'');paintDeadline(c);return c;}
 setInterval(()=>{for(const c of document.querySelectorAll('.business-deadline[data-deadline]'))paintDeadline(c);},30000);
 // 链接由主进程校验后在该店登录分区的独立窗口打开；易客本身不在平台执行任何操作。
 function officialLink(a){const {admin}=asChannel(a?.platform,a?.openUrl),l=node('a','btn business-link','去'+admin+'处理');l.href=a.openUrl;l.target='_blank';l.rel='noopener noreferrer';l.title='打开'+admin+'的这张售后单，由你人工处理';return l;}
 function aftersaleFacts(a){
  const f=node('div','business-aftersale'),lg=Array.isArray(a.logistics)?a.logistics[0]:null;
  f.append(node('span','business-amount','¥'+yuan(a.amount)));if(a.state==='audit'&&a.deadline)f.append(deadlineChip(a));
  f.append(node('span','','平台：'+(a.statusText||'—')));
  const l=node('span','','物流：'+(lg?[lg.company,lg.state].filter(Boolean).join(' · '):a.logisticsText||'暂无'));if(lg?.latest)l.title=lg.latest+(lg.latestAt?'（'+new Date(lg.latestAt).toLocaleString('zh-CN',{hour12:false})+'）':'');f.append(l);
  if(a.refundOnly&&a.state==='audit')f.append(node('span','business-flag-note','仅退款：请先人工核实物流'));
  return f;
 }
 function syncBar(m){const b=node('div','business-aftersale-sync'),{desk}=asChannel(m?.platform);b.setAttribute('role','status');b.dataset.ok=String(!!m.ok);
  b.textContent=m.ok?['平台售后已同步'+(m.at?' '+new Date(m.at).toLocaleTimeString('zh-CN',{hour12:false,hour:'2-digit',minute:'2-digit'}):''),'待审核 '+(m.pending||0)+' 条',...(m.workOrders?[(desk==='飞鸽'?'飞鸽服务工单待处理 ':desk+'待处理工单 ')+m.workOrders.pending+' 条']:[])].join(' · '):(m.error||'平台售后暂未同步');return b;}
 // 提醒卡片（对标智客 addAfterSalesOrder，60 秒自动收起）。
 function aftersaleCard(x){
  const items=Array.isArray(x.items)?x.items:[],drop=x.type==='aftersale-drop';if(!items.length&&!drop)return;
  const {admin}=asChannel(x?.platform,items[0]?.openUrl);
  let host=document.getElementById('yike-aftersale-cards');if(!host){host=node('div','business-as-cards');host.id='yike-aftersale-cards';host.setAttribute('aria-live','polite');document.body.append(host);}
  const card=node('section','business-as-card'),head=node('header',''),count=node('span','business-as-count','60 秒');card.dataset.kind=drop?'drop':x.kind||'new';
  head.append(node('strong','',drop?'售后监控掉线':x.kind==='soon'?'售后即将超时':x.kind==='overdue'?'售后已超时':'新的待审核售后 '+(x.total||items.length)+' 条'),node('span','business-as-shop',x.name||''),count);card.append(head);
  if(drop)card.append(node('p','',admin+'登录已失效，待审核售后暂停同步。请在渠道页重新登录'+admin+'。'));
  for(const a of items.slice(0,3)){const r=node('div','business-as-item');r.append(node('b','',(a.refundOnly?'【仅退款】':'')+a.typeText+' ¥'+yuan(a.amount)),node('span','',a.reason||''));if(a.deadline)r.append(deadlineChip(a));if(a.openUrl)r.append(officialLink(a));card.append(r);}
  if(items.some(a=>a.refundOnly))card.append(node('p','business-as-note','仅退款单请先核实物流再处理。资金动作默认关闭；在设置→智能工单里按渠道开启后，可在售后页按单确认提交。'));
  let n=60,hold=false;const t=setInterval(()=>{if(hold)return;n--;count.textContent=n+' 秒';if(n<=0)card._dismiss();},1000);
  card._dismiss=()=>{clearInterval(t);card.remove();};card.onpointerenter=()=>{hold=true};card.onpointerleave=()=>{hold=false};
  card.append(btn('知道了',()=>card._dismiss()));host.prepend(card);while(host.children.length>3)host.lastChild._dismiss();
 }
 window.yike?.onNotify?.(x=>{if(x&&(x.type==='aftersale'||x.type==='aftersale-drop'))aftersaleCard(x);});
 function frame(box,view,shop,hint,actions=[]){
  const p=node('section','business-page'),header=node('header','business-head'),copy=node('div','business-heading-copy');
  if(shop){const s=node('div','business-scope');s.append(icon('channel'),node('span','',shop));s.title=shop;copy.append(s);}
  const h=node('h2','',titles[view]);h.id='business-title';p.setAttribute('aria-labelledby',h.id);copy.append(h);
  if(hint)copy.append(node('p','business-lead',hint));header.append(copy);
  if(actions.length){const bar=node('div','business-head-actions');bar.append(...actions);header.append(bar);}
  p.append(header);box.replaceChildren(p);return p;
 }
 function empty(target,{art,title,description,action}){
  // 插画 + 标题 + 一个动作；说明文字只在读取失败时出现
  const wrap=node('div','business-empty yk-empty'),kind={channel:'wave',search:'think',recent:'sleep',ticket:'ok',knowledge:'ok'}[art]||'ok',bad=/无法/.test(title||'');
  wrap.append(window.ykUI?window.ykUI.art(bad?'think':kind,88):icon(art),node('strong','',title));if(bad&&description)wrap.append(node('p','',description));
  if(action)wrap.append(action);target.replaceChildren(wrap);return wrap;
 }
 function problem(box,{view,shop,missing,retry}){const page=frame(box,view,shop,'');empty(page.appendChild(node('div','business-sections')),{art:missing?'channel':view,title:missing?'还没有店铺':'暂时无法读取'+titles[view],description:missing?'先添加一个店铺，再查看它的工作资料。':'本页没有显示上次的旧数据。可以重新加载。',action:btn(missing?'添加店铺':'重新加载',retry,missing?'primary':'ghost')});}
 function records(box,{view,shop,id,data,actions,add,remove,toggle,cloudControl,category,edit,openChatFrom,focusId}){
  if(state.scope!==JSON.stringify([id,view])){reset();state.scope=JSON.stringify([id,view]);}
  const ticket=view==='ticket',allRows=ticket?(data.ticket||[]).map(row=>['ticket',row]):[...(data.knowledge||[]).map(row=>['knowledge',row]),...(data.snippet||[]).map(row=>['snippet',row])];
  const scopedRows=()=>ticket&&state.chat?allRows.filter(([,r])=>r.chatId===state.chat.id):allRows;
  const page=frame(box,view,shop,hints[view],actions),tools=node('div','business-tools'),filters=node('div','business-filters');filters.setAttribute('role','group');filters.setAttribute('aria-label',ticket?'按处理状态筛选':'按资料类型筛选');
  const search=node('label','business-search'),input=node('input');input.type='search';input.placeholder=ticket?'搜索事项或备注':'搜索标题、内容或关键词';input.setAttribute('aria-label',input.placeholder);input.value=state.query;search.append(icon('search'),input);
  const list=node('div','business-list'),meta=node('div','business-result-count');meta.setAttribute('role','status');const items=node('div','business-list-items');list.append(meta,items);
  const choices=ticket?[['all','全部'],['pending','待处理'],['done','已核对']]:[['all','全部'],['knowledge','商品知识'],['snippet','快捷话术']];
  const status=(kind,row)=>ticket?(row.status==='done'?'done':'pending'):kind;
  const scopeBar=node('div','business-conversation-scope');if(ticket)page.append(scopeBar);if(ticket&&data.aftersaleMonitor)page.append(syncBar(data.aftersaleMonitor));
  // 资金动作候选（主进程按店铺开关 fundAuto 决定；未开启时不会返回条目）。
  let fundMap=new Map();
  if(ticket&&window.yike?.fundCandidates){Promise.resolve().then(()=>window.yike.fundCandidates({shopId:id})).then(r=>{if(r?.enabled&&Array.isArray(r.items)&&r.items.length){fundMap=new Map(r.items.map(x=>[x.ticketId,x]));paint();}}).catch(()=>{});}
  const ff=[];for(const [key,label] of choices){const b=btn('',()=>{state.filter=key;state.limit=40;paint();},'business-filter');b.dataset.filter=key;b.append(node('span','',label),node('small','',''));b.setAttribute('aria-label',label);filters.append(b);ff.push(b);}
  let catMenu;if(ticket){catMenu=node('div','business-filters business-categories');catMenu.setAttribute('role','group');catMenu.setAttribute('aria-label','按售后类型筛选');
   for(const [k,v] of [['all','所有类型'],...category]){const b=btn(v,()=>{state.category=k;state.limit=40;paint();},'business-filter');b.dataset.category=k;catMenu.append(b);}}
  tools.append(filters,search);page.append(tools);if(catMenu)page.append(catMenu);page.append(list);
  if(cloudControl)page.append(cloudControl);
  function paint(){
   const rows=scopedRows();if(ticket){scopeBar.replaceChildren();scopeBar.hidden=!state.chat;if(state.chat){const scope=state.chat;scopeBar.append(node('strong','','关联会话：'+scope.title),btn('返回该会话',()=>openChatFrom?.({chatId:scope.id}),'business-link'),btn('查看全店待办',()=>{state.chat=null;state.limit=40;paint();filters.querySelector('[aria-pressed=true]')?.focus();},'business-link'));}}
   ff.forEach(b=>{const key=b.dataset.filter;b.querySelector('small').textContent=String(key==='all'?rows.length:rows.filter(([k,r])=>status(k,r)===key).length);b.setAttribute('aria-pressed',String(key===state.filter));});if(catMenu)for(const b of catMenu.children)b.setAttribute('aria-pressed',String(b.dataset.category===state.category));
   const query=folded(state.query.trim()),filtered=rows.filter(([k,r])=>(!ticket||state.category==='all'||r.category===state.category)&&(state.filter==='all'||status(k,r)===state.filter)&&(!query||folded([r.title,r.body,...(r.tags||[])].join('\n')).includes(query)));
   meta.textContent=(ticket?'事项':'资料')+' · '+filtered.length+' 条';items.replaceChildren();
   if(!filtered.length){
    const capped=!!query||state.filter!=='all'||state.category!=='all';empty(items,{art:query?'search':view,title:capped?'没有符合条件的'+(ticket?'事项':'资料'):ticket?'还没有售后事项':'还没有商品知识或话术',
     description:capped?'调整筛选条件，或查看全部记录。':ticket?'记录需要跟进的问题，在核对后更新处理状态。':'先录入一条核实过的信息，接待时就能引用。',
     action:capped?btn('清除筛选',()=>{input.value='';state.query='';state.filter='all';state.category='all';state.limit=40;paint();input.focus();}):undefined});return;
   }
   for(const [kind,row] of filtered.slice(0,state.limit)){
    const entry=node('article','record business-record');entry.dataset.recordId=row.id;const mark=node('span','business-record-mark');mark.append(icon(kind));
    const copy=node('div','business-record-copy'),h=node('h3','',row.title),body=node('p','business-record-body',row.body),meta=node('div','business-record-meta'),op=node('div','business-record-action');
    meta.append(node('span',ticket?'business-ticket-status':'business-kind',ticket?(category.find(x=>x[0]===row.category)?.[1]||'其他')+' · '+(row.status==='done'?'已核对':'待处理'):kindLabel[kind]));
    if(ticket){meta.firstChild.dataset.status=row.status==='done'?'done':'pending';meta.append(node('span','business-source',row.aftersale?'平台售后':'手工'));if(row.aftersale?.refundOnly)meta.append(node('span','business-flag','仅退款'));}
    else if(row.tags?.length){const tags=node('details','business-tag-details'),summary=node('summary','business-tag-summary','关键词 '+row.tags.length);tags.append(summary,node('span','business-tag-text',row.tags.join('、')));meta.append(tags);}
    copy.append(meta,h,...(ticket&&row.aftersale?[aftersaleFacts(row.aftersale)]:[]),body);if(!ticket&&row.updatedAt){const dt=node('time','business-edit-time','更新于 '+new Date(row.updatedAt).toLocaleString('zh-CN',{hour12:false}));dt.dateTime=new Date(row.updatedAt).toISOString();copy.append(dt);}if(ticket&&row.activity?.length){const log=node('details','business-ticket-log'),summary=node('summary','','处理记录 · '+row.activity.length),ol=node('ol');for(const r of row.activity.slice().reverse()){ol.append(node('li','',new Date(r.at).toLocaleString('zh-CN',{hour12:false})+' · '+(r.status==='done'?'已核对':'重新打开')+'：'+r.note));}log.append(summary,ol);copy.append(log);}if(ticket&&!row.chatId){const desk=asChannel(row.aftersale?.platform,row.aftersale?.openUrl).desk;copy.append(node('small','business-edit-time',row.aftersale?(row.aftersale.chatId?'已匹配'+desk+'买家会话':'未匹配到'+desk+'买家会话'):'独立待办 · 无关联会话'));}
    if((row.body||'').length>140||(row.body||'').split('\n').length>3){
     body.classList.add('business-clamped');const b=btn('展开全文',()=>{const collapsed=body.classList.toggle('business-clamped');b.setAttribute('aria-expanded',String(!collapsed));b.textContent=collapsed?'展开全文':'收起全文';},'business-link');b.setAttribute('aria-expanded','false');copy.append(b);
    }
    const b=btn(ticket?(row.status==='done'?'重新打开':'记为已核对'):'删除',async()=>{if(b.disabled)return;b.disabled=true;try{await (ticket?toggle(row):remove(kind,row));}
     finally{b.disabled=false;const replacement=Array.from(box.querySelectorAll('[data-record-id]')).find(x=>x.dataset.recordId===row.id)?.querySelector('.business-record-action button');if(!b.isConnected&&box.isConnected&&!box.hidden)(replacement||box.querySelector('.business-filter[aria-pressed=true]'))?.focus({preventScroll:true});}},
     ticket?'business-op':'business-remove');if(edit)op.append(btn('编辑',()=>edit(kind,row),'business-link'));
    if(ticket&&row.chatId&&openChatFrom){const linked=String(row.chatId).startsWith('live:')||(data.chat||[]).some(v=>'manual:'+v.id===row.chatId);
     if(linked)op.append(btn('打开关联会话',()=>openChatFrom(row),'business-link'));}
    if(ticket&&row.aftersale){if(row.aftersale.chatId&&openChatFrom)op.append(btn('打开买家会话',()=>openChatFrom({chatId:row.aftersale.chatId}),'business-link'));if(row.aftersale.openUrl)op.append(officialLink(row.aftersale));}
    const fc=ticket&&fundMap.get(row.id);
    if(fc){
     const word={refund:'同意退款',replenishment:'同意补发',exchange:'同意换货',repair:'同意维修'}[fc.kind]||'提交资金动作';
     const fb=btn(word,async()=>{
      if(fb.disabled)return;
      if(!await ykUI.confirm('对「'+(row.title||'该售后单')+'」提交「'+word+'」？\n金额约 ¥'+yuan(fc.amount)+'。这是真实的资金动作，提交后会回读平台状态核对。',{ok:'确认提交',danger:true}))return;
      fb.disabled=true;
      try{const r=await window.yike.fundSubmit({shopId:id,ticketId:row.id,kind:fc.kind,confirm:true});if(!r||!r.ok)throw Error((r&&r.error)||'提交失败');
       document.dispatchEvent(new CustomEvent('yike:toast',{detail:{text:r.verified?'已提交，平台状态已回读确认。':(r.error||'已提交，请人工回平台核对')}}));}
      catch(e){document.dispatchEvent(new CustomEvent('yike:toast',{detail:{text:e.message||'提交失败',bad:true}}));}
      finally{fb.disabled=false;}
     },'business-link');
     fb.title='资金动作：提交前需确认，提交后回读平台状态';
     op.append(fb);
    }
    op.append(b);entry.append(mark,copy,op);items.append(entry);
   }
   if(filtered.length>state.limit){const b=btn('再显示 '+Math.min(filtered.length-state.limit,40)+' 条',()=>{state.limit+=40;paint();items.querySelectorAll('article')[state.limit-40]?.querySelector('.business-record-action button')?.focus({preventScroll:true});});items.append(b);}
  }
  input.oninput=()=>{state.query=input.value;state.limit=40;paint();};if(focusId){const pos=scopedRows().findIndex(([,r])=>r.id===focusId);if(pos>=0)state.limit=Math.max(state.limit,pos+1);}paint();
  if(focusId){const entry=Array.from(items.querySelectorAll('article')).find(x=>x.dataset.recordId===focusId);if(entry){entry.tabIndex=-1;entry.focus({preventScroll:true});entry.scrollIntoView({block:'nearest'});}}

 }
 // 经营大屏 (reference dashboard): only metrics this workbench actually records. No sales, region or
 // satisfaction figures, because no such data exists locally.
 function analytics(box,{r,today,shops=[],onRange,drill}){
  const range=node('div','business-filters business-range');range.setAttribute('role','group');range.setAttribute('aria-label','统计周期');
  for(const [days,title] of [[1,'今天'],[7,'近 7 天'],[30,'近 30 天']]){const b=btn(title,()=>onRange?.(days),'business-filter');b.setAttribute('aria-pressed',String(days===r.days));range.append(b);}
  const page=frame(box,'report','',(r.days===1?'今天':'最近 '+r.days+' 天')+' · 全部店铺',[range]);page.classList.add('dash');
  const t=today?.today||{},c=r.counts||{},online=shops.filter(x=>x.status==='online'||x.status==='demo').length,total=shops.length;
  const pct=(a,b)=>b?Math.round(a/b*100)+'%':'—',ms=v=>v==null?'—':v<60000?Math.round(v/1000)+' 秒':Math.round(v/60000)+' 分钟';
  const aiShareToday=pct(t.auto||0,t.sent||0),closed=pct(Math.max(0,(c.auto||0)-(c.handoff||0)),(c.auto||0)+(c.handoff||0));
  const kpis=node('div','dash-kpis');
  for(const [label,value,sub,key] of [['今日对话数量',(t.conv||0).toLocaleString('zh-CN'),'进线会话',null],['AI 接待占比',aiShareToday,'今日 AI 回复 / 全部回复',null],['在线店铺',online+' / '+total,'在线率 '+pct(online,total),null],['人工接管',(t.handoff||0).toLocaleString('zh-CN'),'今日转人工','handoff']]){
   const k=node('div','dash-kpi');const v=node('strong','dash-kpi-value',value);k.append(node('span','dash-kpi-label',label),v,node('small','dash-kpi-sub',sub));
   if(key&&drill){const b=btn('',()=>drill(key),'dash-kpi-link');b.setAttribute('aria-label','查看'+label);b.append(k);kpis.append(b);}else kpis.append(k);}
  page.append(kpis);
  const grid=node('div','dash-grid');page.append(grid);
  // 对话趋势：今天按小时，其余按天；全部对话 / AI 接待
  const trend=r.days===1?(today?.hourly||r.hourly||[]).map(x=>({label:x.h+'时',title:x.h+':00–'+x.h+':59',counts:{conv:x.conv,auto:x.auto}})):(r.daily||[]).map(d=>{const x=new Date(d.day);return {label:(x.getMonth()+1)+'/'+x.getDate(),title:x.toLocaleDateString('zh-CN',{month:'long',day:'numeric',weekday:'short'}),counts:d.counts||{}};});
  grid.append(barChart(r.days===1?'今日对话趋势':'对话趋势',trend,[['conv','全部对话'],['auto','AI 接待']]));
  const health=node('section','business-metric-section dash-health');health.append(node('h3','','AI 接待效能'));
  const hl=node('dl','dash-health-list');
  for(const [label,value] of [['AI 独立闭环率',closed],['平均响应',ms(r.avgResponseMs)],['人工接管',(c.handoff||0).toLocaleString('zh-CN')],['AI 回复',(c.auto||0).toLocaleString('zh-CN')]]){const row=node('div','');row.append(node('dt','',label),node('dd','',value));hl.append(row);}
  const run=node('p','dash-run');run.dataset.ok=String(online>0);run.textContent=online>0?'运行稳定 · '+online+' 个店铺在线':'暂无在线店铺';health.append(run,hl);grid.append(health);
  // 实时店铺动态
  const live=node('section','business-metric-section dash-stores');const head=node('div','biz-chart-head');head.append(node('h3','','实时店铺动态'),node('span','dash-count',online+' 在线'));live.append(head);
  const table=node('div','dash-table');const hdr=node('div','dash-row dash-row-head');for(const x of ['店铺 / 平台','今日对话','状态','最近同步'])hdr.append(node('span','',x));table.append(hdr);
  const statusName={online:'在线',login:'未登录',dropped:'掉线',error:'连接失败',connecting:'连接中',offline:'未打开',demo:'演示'};
  for(const s of shops){const row=node('div','dash-row');const nm=node('span','dash-shop');nm.append(window.channelIdentity?.badge(s.platform)||node('span'),node('b','',s.name),node('small','',s.platformName||''));
   const st=node('span','dash-status',statusName[s.status]||'未打开');st.dataset.status=s.status||'offline';
   const at=s.statusAt?new Date(s.statusAt).toLocaleTimeString('zh-CN',{hour:'2-digit',minute:'2-digit',hour12:false}):'—';
   row.append(nm,node('span','dash-num',String(today?.perShop?.[s.id]?.conv||0)),st,node('span','dash-num',at));table.append(row);}
  if(!shops.length)table.append(node('p','business-lead','尚无店铺。'));
  live.append(table);page.append(live);
 }
 // Grouped bars with legend, per-group tooltip and a table view (validated palette, see business-pages.css).
 function barChart(title,rows,series){
  const SV='http://www.w3.org/2000/svg',s=node('section','business-metric-section biz-chart'),head=node('div','biz-chart-head'),legend=node('div','biz-legend');
  head.append(node('h3','',title),legend);s.append(head);
  for(const [k,l] of series){const i=node('span','biz-legend-item');i.dataset.series=k;i.append(node('i',''),node('span','',l));legend.append(i);}
  const max=Math.max(1,...rows.flatMap(d=>series.map(([k])=>d.counts?.[k]||0)));
  const mag=Math.pow(10,Math.floor(Math.log10(Math.max(1,max/4)))),step=max<=4?1:Math.ceil(max/4/mag)*mag,top=Math.max(step,Math.ceil(max/step)*step);
  const W=720,H=180,L=30,B=22,T=8,plotW=W-L-4,plotH=H-B-T,n=Math.max(1,rows.length),gw=plotW/n,bw=Math.max(2,Math.min(14,(gw-6)/2-1));
  const svg=document.createElementNS(SV,'svg');svg.setAttribute('viewBox','0 0 '+W+' '+H);svg.setAttribute('class','biz-chart-svg');svg.setAttribute('role','img');
  svg.setAttribute('aria-label',title+'：'+rows.map(d=>d.label+' '+series.map(([k,l])=>l+' '+(d.counts?.[k]||0)).join('、')).join('；'));
  const mk=(tag,attrs,parent=svg)=>{const e=document.createElementNS(SV,tag);for(const [k,v] of Object.entries(attrs))e.setAttribute(k,v);parent.append(e);return e;};
  for(let v=0;v<=top;v+=step){const y=T+plotH-(v/top)*plotH;mk('line',{x1:L,x2:W-4,y1:y,y2:y,class:v?'biz-grid':'biz-base'});mk('text',{x:L-7,y:y+3.5,class:'biz-tick','text-anchor':'end'}).textContent=String(v);}
  const every=n>14?Math.ceil(n/8):1,tip=node('div','biz-tip');tip.hidden=true;let g;
  const bar=(x,h,cls)=>{if(h<=0)return;const r=Math.min(3,bw/2,h),y=T+plotH-h;mk('path',{class:cls,d:'M'+x+' '+(y+h)+'V'+(y+r)+'q0 -'+r+' '+r+' -'+r+'h'+(bw-2*r)+'q'+r+' 0 '+r+' '+r+'V'+(y+h)+'Z'},g);};
  rows.forEach((d,i)=>{const x0=L+i*gw,cx=x0+gw/2;g=mk('g',{class:'biz-day',tabindex:'0'});g.setAttribute('aria-label',d.title+'：'+series.map(([k,l])=>l+' '+(d.counts?.[k]||0)).join('，'));
   mk('rect',{x:x0,y:T,width:gw,height:plotH,class:'biz-hit'},g);series.forEach(([k],j)=>bar(cx-bw-1+j*(bw+2),((d.counts?.[k]||0)/top)*plotH,'biz-bar biz-'+k));
   if(i%every===0||i===n-1)mk('text',{x:cx,y:H-6,class:'biz-tick','text-anchor':'middle'}).textContent=d.label;
   const gg=g,show=()=>{tip.replaceChildren(node('strong','',d.title));for(const [k,l] of series){const row=node('div','biz-tip-row');row.dataset.series=k;row.append(node('i',''),node('b','',String(d.counts?.[k]||0)),node('span','',l));tip.append(row);}tip.hidden=false;tip.style.left=Math.min(82,Math.max(4,cx/W*100))+'%';gg.dataset.on='true';},hide=()=>{tip.hidden=true;delete gg.dataset.on;};
   gg.addEventListener('pointerenter',show);gg.addEventListener('focus',show);gg.addEventListener('pointerleave',hide);gg.addEventListener('blur',hide);});
  const wrap=node('div','biz-chart-wrap');wrap.append(svg,tip);s.append(wrap);
  const table=node('details','biz-table'),t=node('table',''),hr=node('tr','');table.append(node('summary','','查看数据表'),t);
  for(const x of ['时间',...series.map(x=>x[1])])hr.append(node('th','',x));t.append(hr);
  for(const d of [...rows].reverse()){const tr=node('tr','');tr.append(node('td','',d.title));for(const [k] of series)tr.append(node('td','',String(d.counts?.[k]||0)));t.append(tr);}
  s.append(table);return s;
 }
 return Object.freeze({reset,preset,presetChat,records,analytics,problem,icon,empty,frame});
})();

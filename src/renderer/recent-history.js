'use strict';
window.yikeRecent=(()=>{
 const node=(tag,cls,text)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text!=null)e.textContent=text;return e;};
 const clock=new Intl.DateTimeFormat('zh-CN',{hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
 const date=new Intl.DateTimeFormat('zh-CN',{year:'numeric',month:'long',day:'numeric'});
 const full=new Intl.DateTimeFormat('zh-CN',{year:'numeric',month:'long',day:'numeric',hour:'2-digit',minute:'2-digit'});
 async function display(box,options){
  const {current,open,clear,fail}=options;if(!current())return;
  const clearButton=node('button','btn ghost','清空记录');clearButton.type='button';clearButton.hidden=true;
  clearButton.onclick=async()=>{if(!current()||!await ykUI.confirm('清空最近访问？\n不会删除渠道或会话。',{ok:'清空',danger:true})||!current())return;clearButton.disabled=true;try{await clear();}catch(e){if(current())fail(e);}finally{clearButton.disabled=false;}};
  const page=window.businessPages.frame(box,'recent','','',[clearButton]);
  const results=node('div','recent-results');results.setAttribute('aria-live','polite');page.append(results);
  let rows;
  try{rows=await window.yike.recentList();}catch{
   if(current()){const retry=node('button','btn ghost','重新加载');retry.type='button';retry.onclick=()=>void display(box,options);window.businessPages.empty(results,{art:'recent',title:'无法读取最近记录',description:'不会影响已打开的渠道或会话。',action:retry});}return;
  }
  if(!current())return;
  if(!rows.length){const state=window.businessPages.empty(results,{art:'recent',title:'暂无最近访问',description:'打开渠道或手动会话后，可以从这里继续。'});state.classList.add('recent-empty');return;}
  clearButton.hidden=false;let list=null,previousDay='';
  const today=new Date(),yesterday=new Date(today);yesterday.setDate(today.getDate()-1);const d0=today.toDateString(),d1=yesterday.toDateString();
  for(const item of rows){
   const d=new Date(item.at);if(!Number.isFinite(d.getTime()))continue;const day=d.toDateString();
   if(day!==previousDay){const title=day===d0?'今天':day===d1?'昨天':date.format(d),h=node('h3','recent-day',title);
    list=node('ul','recent-items');list.setAttribute('aria-label',title+'的访问记录');results.append(h,list);previousDay=day;}
   const row=node('li'),b=node('button','recent-link');b.type='button';b.dataset.kind=item.kind;
   const chat=item.kind==='chat',title=node('span','recent-title',item.title);title.title=item.title;
   const text=node('span','recent-text'),meta=node('span','recent-meta',chat?'手动会话 · '+item.shopName:'店铺后台');
   text.append(title,meta);const stamp=node('time','recent-time',clock.format(d));stamp.dateTime=d.toISOString();stamp.title=full.format(d);
   const mark=node('span','recent-mark');mark.append(window.businessPages.icon(chat?'snippet':'channel'));mark.setAttribute('aria-hidden','true');b.append(mark,text,stamp,window.businessPages.icon('arrow'));
   b.onclick=async()=>{if(!current()||b.disabled)return;b.disabled=true;try{await open(item);}catch(e){if(current())fail(e);}finally{b.disabled=false;}};
   row.append(b);list.append(row);
  }
 }
 return {display};
})();

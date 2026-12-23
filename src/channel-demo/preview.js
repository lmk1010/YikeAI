'use strict';
// Entire fixture is fictional. No storage, remote navigation, shop APIs, or platform account data.
const chats=[
 {id:'a',name:'林小雨',color:'moss',time:'10:42',topic:'商品咨询 · 桌面照明',pending:true,
  product:true,msg:[['in','你好，想看看这盏台灯，放在 80 厘米的小书桌上会不会太大？'],['out','您好，灯罩宽 23 厘米。底座放在桌角就可以，桌面中间还能留给书和电脑。'],['in','明白了。晚上看书的话，亮度可以调吗？']]},
 {id:'b',name:'方屿',color:'slip',time:'10:38',topic:'配送咨询 · 收货时间',pending:true,msg:[['in','周五上午家里有人，可以备注这个时间吗？']]},
 {id:'c',name:'许一',color:'rose',time:'10:26',topic:'售后咨询 · 包装',pending:false,msg:[['in','杯子的外包装有点压痕，杯子本身没事。'],['out','收到，谢谢您提醒，我们会记录包装情况。']]},
 {id:'d',name:'徐老师',color:'iris',time:'10:15',topic:'商品咨询 · 实木家具',pending:true,msg:[['out','您看中的是榉木色矮凳吗？'],['in','对，想确认一下椅面的高度。']]},
 {id:'e',name:'阿砚',color:'',time:'09:56',topic:'商品咨询 · 织物',pending:false,msg:[['in','这款布套能拆洗吗？'],['out','可以拆洗，建议使用中性洗涤剂轻柔手洗。']]},
 {id:'f',name:'齐思',color:'slip',time:'09:41',topic:'商品咨询 · 布艺色样',pending:false,msg:[['in','收到了，米色和客厅很搭。'],['out','很高兴您喜欢！']]},
];
const $=id=>document.getElementById(id);
const node=(tag,cls,txt)=>{const x=document.createElement(tag);if(cls)x.className=cls;if(txt!=null)x.textContent=txt;return x};
const svgNS='http://www.w3.org/2000/svg';
const glyph=name=>{const svg=document.createElementNS(svgNS,'svg');svg.setAttribute('class','icon');svg.setAttribute('aria-hidden','true');const use=document.createElementNS(svgNS,'use');use.setAttribute('href','#'+name);svg.append(use);return svg};
function avatar(text,color){const a=node('span','av '+color,text);a.setAttribute('aria-hidden','true');return a}
const state={id:'a',filter:'all',drafts:new Map()};
const active=()=>chats.find(c=>c.id===state.id);
function drawRows(){
 const q=$('search').value.trim().toLowerCase();const filtered=chats.filter(c=>(state.filter!=='pending'||c.pending)&&(!q||[c.name,c.topic,...c.msg.map(m=>m[1])].some(v=>v.toLowerCase().includes(q))));
 $('total').textContent=String(chats.length);$('pending-count').textContent=String(chats.filter(c=>c.pending).length);
 for(const t of ['all','pending'])$(t).setAttribute('aria-pressed',String(state.filter===t));
 $('rows').replaceChildren();
 for(const c of filtered){
  const b=node('button','row');b.type='button';b.setAttribute('aria-current',String(c.id===state.id));b.setAttribute('aria-label',c.name+'，'+(c.pending?'待回复':'已处理')+'，'+c.msg.at(-1)[1]);
  const inner=node('span','inner'),line=node('span','line');line.append(node('strong','',c.name),node('time','',c.time));inner.append(line,node('span','preview',c.msg.at(-1)[1]));b.append(avatar(c.name.slice(-1),c.color),inner);
  b.onclick=()=>{document.body.classList.remove('show-inbox');if(state.id===c.id){drawThread();return}location.hash='thread/'+c.id};$('rows').append(b);
 }
 if(!filtered.length)$('rows').append(node('p','empty',q?'没有匹配的客户或消息。':'当前没有待回复会话。'));
}
function product(){
 const block=node('aside','item'),pic=node('span','thumb');pic.setAttribute('aria-hidden','true');
 const s=document.createElementNS(svgNS,'svg');s.setAttribute('viewBox','0 0 64 64');const path=(d,fill)=>{const p=document.createElementNS(svgNS,'path');p.setAttribute('d',d);p.setAttribute('fill',fill);s.append(p)};
 path('M19 52 Q29 48 46 51 L48 53 Q30 56 18 54Z','#c5b9a6');path('M29 31h4v19h-4z','#a69983');path('M22 49q10-4 18 0v2H22z','#756b5d');path('M28 11q4-3 8 0l10 19q-13 5-28 0z','#bba78a');path('M28 11q3-2 5-1l-3 21-11-1z','#d8c5a8');path('M18 30q13 3 28 0-10 6-28 0z','#796c5c');
 pic.append(s);const info=node('span','');info.append(node('small','','咨询商品'),node('b','','暮白 · 桌面阅读灯'),node('em','','暖砂色 / 可调光'));block.append(pic,info);return block;
}
function drawThread(){
 const c=active();$('person').textContent=c.name;$('topic').textContent=c.topic;$('status').replaceChildren(glyph('check'),document.createTextNode(c.pending?'标为已处理':'标为待回复'));$('status').setAttribute('aria-label',c.pending?'标为已处理':'重新标为待回复');
 const h=$('history');h.replaceChildren(node('div','day','今天 '+c.time));
 c.msg.forEach(([dir,text],i)=>{const own=dir==='out';const m=node('div','msg'+(own?' mine':''));m.setAttribute('aria-label',own?'客服回复':'客户来信');m.append(avatar(own?'禾':c.name.slice(-1),own?'staff':c.color),node('p','bub',text));h.append(m);if(c.product&&i===0)h.append(product())});
 $('reply').value=state.drafts.get(c.id)||'';$('submit').disabled=!$('reply').value.trim();h.scrollTop=h.scrollHeight;
}
$('return').onclick=()=>{document.body.classList.add('show-inbox');$('search').focus()};
$('status').onclick=()=>{const c=active();c.pending=!c.pending;drawRows();drawThread()};
$('all').onclick=()=>{state.filter='all';drawRows()};$('pending').onclick=()=>{state.filter='pending';drawRows()};$('search').oninput=drawRows;
$('reply').oninput=()=>{state.drafts.set(state.id,$('reply').value);$('submit').disabled=!$('reply').value.trim()};
$('form').onsubmit=e=>{e.preventDefault();const c=active(),v=$('reply').value.trim();if(!v)return;c.msg.push(['out',v]);c.pending=false;state.drafts.delete(c.id);drawRows();drawThread();$('reply').focus()};
$('reply').onkeydown=e=>{if((e.ctrlKey||e.metaKey)&&e.key==='Enter'&&!e.isComposing){e.preventDefault();$('form').requestSubmit()}};
function restoreRoute(){
 const id=location.hash.match(/^#thread\/([a-f])$/)?.[1];
 state.id=chats.some(c=>c.id===id)?id:'a';document.body.classList.remove('show-inbox');drawRows();drawThread();
}
window.addEventListener('hashchange',restoreRoute);
restoreRoute();

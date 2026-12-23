// 设置：外观（主题 / 主色 / 表格密度）、概览模块（显隐 + 拖拽排序）、系统参数（只读）。界面偏好只存本机浏览器。
import {h,icon,fmt,compact} from '../dom.js';
import {load} from '../api.js';
import * as prefs from '../prefs.js';
import {panel,seg,toggle,toast,skLines,alertBar} from '../ui.js';

export function render(ctx){
 const {page}=ctx;
 const moveToSection=(section,smooth=false)=>{
  const target=document.getElementById('set-'+section);if(!target)return;
  const reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
  target.scrollIntoView({behavior:smooth&&!reduce?'smooth':'instant',block:'start'});
 };
 const nav=h('nav',{class:'set-nav','aria-label':'设置分区'},
  [['appearance','外观','palette'],['modules','概览模块','layout-dashboard'],['system','系统参数','server']].map(([id,l,ic])=>h('a',{href:'#settings/'+id,on:{click:e=>{e.preventDefault();moveToSection(id,true);}}},icon(ic),l)));
 const row=(title,sub,...ctrl)=>h('div',{class:'set-row'},h('div',null,h('b',{text:title}),sub?h('span',{text:sub}):null),h('div',null,...ctrl));

 // 外观
 const themes=h('div',{class:'theme-opts',role:'group','aria-label':'主题'});
 const drawThemes=()=>themes.replaceChildren(...[['light','浅色','sun'],['dark','深色','moon'],['system','跟随系统','monitor']].map(([v,l,ic])=>
  h('button',{class:'theme-opt',type:'button','aria-pressed':String(prefs.get('theme')===v),on:{click:()=>{prefs.set('theme',v);drawThemes();}}},h('div',{class:'pv '+v},h('i'),h('i')),h('span',null,icon(ic,'sm'),l))));
 drawThemes();
 const sw=h('div',{class:'swatches',role:'group','aria-label':'品牌主色'});
 const drawSw=()=>sw.replaceChildren(...prefs.ACCENTS.map(([k,l])=>h('button',{class:'swatch sw-'+k,type:'button',title:l,'aria-label':l,'aria-pressed':String(prefs.get('accent')===k),on:{click:()=>{prefs.set('accent',k);drawSw();}}},prefs.get('accent')===k?icon('check','sm'):null)));
 drawSw();
 const appearance=panel({title:'外观',sub:'只保存在本机浏览器'},
  row('主题','深色 / 浅色 / 跟随系统',themes),
  row('品牌主色','导航选中、主按钮、主图表',sw),
  row('表格密度','账号、额度、明细表的行高',seg([['standard','标准'],['compact','紧凑']],prefs.get('density'),v=>prefs.set('density',v),'表格密度')),
  row('侧栏','收起后只显示图标',seg([['open','展开'],['mini','收起']],prefs.get('collapsed')?'mini':'open',v=>prefs.set('collapsed',v==='mini'),'侧栏')));
 appearance.id='set-appearance';appearance.classList.add('set-sec');

 // 概览模块：拖拽排序 + 显隐
 const list=h('div',{class:'mod-list'});
 const names=new Map(prefs.MODULES);
 function drawMods(){
  const mods=prefs.get('modules');
  list.replaceChildren(...mods.map((m,i)=>{
   const item=h('div',{class:'mod-item'+(m.on?'':' off'),draggable:'true',dataset:{i:String(i)}},h('span',{class:'grip'},icon('grip-vertical')),h('span',{class:'grow',text:names.get(m.id)}),
    h('button',{class:'icon-btn sm',type:'button','aria-label':'上移',disabled:i===0,on:{click:()=>move(i,i-1)}},icon('chevron-up','sm')),
    h('button',{class:'icon-btn sm',type:'button','aria-label':'下移',disabled:i===mods.length-1,on:{click:()=>move(i,i+1)}},icon('chevron-down','sm')),
    toggle(m.on,on=>{const next=prefs.get('modules').map((x,k)=>k===i?{...x,on}:x);prefs.set('modules',next);drawMods();},(m.on?'隐藏 ':'显示 ')+names.get(m.id)));
   item.addEventListener('dragstart',e=>{item.classList.add('dragging');e.dataTransfer.setData('text/plain',String(i));e.dataTransfer.effectAllowed='move';});
   item.addEventListener('dragend',()=>item.classList.remove('dragging'));
   item.addEventListener('dragover',e=>{e.preventDefault();item.classList.add('over');});
   item.addEventListener('dragleave',()=>item.classList.remove('over'));
   item.addEventListener('drop',e=>{e.preventDefault();item.classList.remove('over');const from=Number(e.dataTransfer.getData('text/plain'));if(Number.isInteger(from))move(from,i);});
   return item;
  }));
 }
 function move(from,to){
  const mods=[...prefs.get('modules')];if(to<0||to>=mods.length||from===to)return;
  const [m]=mods.splice(from,1);mods.splice(to,0,m);prefs.set('modules',mods);drawMods();
 }
 drawMods();
 const modules=panel({title:'概览模块',sub:'拖动排序，开关控制显示',tools:h('button',{class:'btn sm',type:'button',on:{click:()=>{prefs.resetModules();drawMods();toast('已恢复默认布局');}}},icon('refresh-cw','sm'),'恢复默认')},list);
 modules.id='set-modules';modules.classList.add('set-sec');

 // 系统参数（只读）
 const sys=panel({title:'系统参数',sub:'只读，修改需运维调整服务配置'},skLines(3));
 sys.id='set-system';sys.classList.add('set-sec');
 load('/v1/admin/system').then(x=>{
  if(!ctx.isCurrent())return;
  const kv=(k,v,cls)=>h('div',null,h('span',{text:k}),h('b',{class:cls||null,text:v}));
  sys.body.replaceChildren(h('div',{class:'kv'},
   kv('默认每日额度',fmt(x.defaultDailyTokens)+' Token'),kv('额度上限',compact(x.maxDailyTokens)+' Token'),
   kv('模型',x.model||'—','mono'),kv('服务版本',x.version?'v'+x.version:'—','mono'),
   kv('用量存储',x.store==='mysql'?'MySQL':x.store==='memory'?'内存（仅开发）':x.store||'—'),
   kv('AI 调用频率',x.perMinute?x.perMinute+' 次 / 分钟 / 账号':'—'),kv('后台接口频率',x.adminPerMinute+' 次 / 分钟'),
   kv('统计口径','北京时间 · 最近 '+x.maxRangeDays+' 天')));
 }).catch(e=>{if(ctx.isCurrent())sys.body.replaceChildren(alertBar(e.message));});

 page.append(h('div',{class:'set-grid'},nav,h('div',{class:'grid'},h('div',{class:'span-12'},appearance),h('div',{class:'span-12'},modules),h('div',{class:'span-12'},sys))));
 if(['appearance','modules','system'].includes(ctx.arg))requestAnimationFrame(()=>ctx.isCurrent()&&moveToSection(ctx.arg));
}

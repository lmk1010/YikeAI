// 通用组件：toast、模态表单、确认框、抽屉、骨架屏、空状态、错误条、分段控件、开关、弹出菜单、分页。
import {h,clear,icon,fmt} from './dom.js';

// ---------- toast ----------
export function toast(msg,kind='ok'){
 let box=document.querySelector('.toasts');
 if(!box)document.body.append(box=h('div',{class:'toasts',role:'status','aria-live':'polite'}));
 const t=h('div',{class:'toast'+(kind==='error'?' error':'')},icon(kind==='error'?'circle-alert':'circle-check'),h('span',{class:'grow',text:msg}));
 box.append(t);
 setTimeout(()=>{t.classList.add('out');setTimeout(()=>t.remove(),220);},kind==='error'?6000:3200);
}

// ---------- 浮层管理：Esc 关闭最上层、焦点归还 ----------
const layers=[];
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&layers.length){e.preventDefault();layers.at(-1)();}});
function pushLayer(close){layers.push(close);return ()=>{const i=layers.indexOf(close);if(i>=0)layers.splice(i,1);};}

// ---------- 模态表单 ----------
// fields: [{name,label,type,value,options,placeholder,autocomplete,validate(v,all)->错误文本|''，ok 文本}]
export function modal({title,lead,fields=[],okText='确定',danger=false,iconName,onSubmit,extra,wide=false,after}){
 const back=document.activeElement;
 const err=h('p',{class:'form-error',role:'alert'});
 const ok=h('button',{class:'btn '+(danger?'danger':'primary'),type:'submit',text:okText});
 const inputs={},msgs={};
 const body=h('div',{class:'modal-body'},lead?h('p',{class:'lead',text:lead}):null,extra||null);
 for(const f of fields){
  let input;
  if(f.type==='select')input=h('select',{class:'select',name:f.name},f.options.map(([v,l])=>h('option',{value:v,text:l,selected:v===f.value})));
  else if(f.type==='checks'){
   // 多选：值为选中的 key 数组
   input=h('div',{class:'check-chips',role:'group','aria-label':f.label,dataset:{kind:'checks'}},f.options.map(([v,l])=>h('label',{class:'check-chip'},
    h('input',{class:'check',type:'checkbox',value:v,checked:(f.value||[]).includes(v)}),h('span',{text:l}))));
  }
  else if(f.type==='textarea')input=h('textarea',{class:'input textarea',name:f.name,rows:'3',maxlength:f.maxlength||null,placeholder:f.placeholder||null,spellcheck:'false'},f.value??'');
  else input=h('input',{class:'input',name:f.name,type:f.type||'text',value:f.value??null,placeholder:f.placeholder||null,autocomplete:f.autocomplete||'off',inputmode:f.inputmode||null,spellcheck:'false'});
  inputs[f.name]=input;
  const msg=msgs[f.name]=h('span',{class:'field-msg',text:f.hint||''});
  const meter=f.meter?h('div',{class:'pw-meter'},h('i'),h('i'),h('i'),h('i')):null;
  input.addEventListener('input',()=>{validate(f.name,true);if(meter)meter.className='pw-meter s'+strength(input.value);});
  input.addEventListener('blur',()=>validate(f.name,false));
  input.addEventListener('change',()=>f.onChange?.(values(),inputs));
  body.append(h(f.type==='checks'?'div':'label',{class:'field'+(f.half?' half':'')},h('span',{text:f.label}),input,meter,msg));
 }
 const touched=new Set();
 function values(){const v={};for(const [k,i] of Object.entries(inputs))v[k]=i.dataset.kind==='checks'?[...i.querySelectorAll('input:checked')].map(x=>x.value):i.value;return v;}
 function validate(name,typing){
  const f=fields.find(x=>x.name===name);if(!f?.validate)return true;
  const v=values(),e=f.validate(v[name],v);
  if(!typing||touched.has(name)||!e)touched.add(name);
  const show=touched.has(name)&&v[name]!=='';
  inputs[name].classList.toggle('invalid',!!e&&show);
  msgs[name].className='field-msg'+(e&&show?' err':(!e&&v[name]!==''&&f.okText?' ok':''));
  msgs[name].textContent=e&&show?e:(!e&&v[name]!==''&&f.okText?f.okText:(f.hint||''));
  // 依赖字段（如确认密码）跟着重新校验
  for(const g of fields)if(g.dependsOn===name&&touched.has(g.name))validate(g.name,true);
  return !e;
 }
 if(after)body.append(after);
 body.append(err);
 const form=h('form',{class:'modal'+(wide?' wide':''),role:'dialog','aria-modal':'true','aria-label':title,novalidate:true},
  h('div',{class:'modal-head'},iconName?h('span',{class:'ico-chip '+(danger?'bad':'accent')},icon(iconName)):null,h('h2',{text:title}),
   h('button',{class:'icon-btn sm',type:'button','aria-label':'关闭',on:{click:()=>close()}},icon('x'))),
  body,
  h('div',{class:'modal-foot'},h('button',{class:'btn',type:'button',text:'取消',on:{click:()=>close()}}),ok));
 const wrap=h('div',{class:'modal-wrap'},h('div',{class:'scrim',on:{click:()=>close()}}),form);
 const pop=pushLayer(close);
 function close(){pop();wrap.remove();back?.focus?.();}
 form.addEventListener('submit',async e=>{
  e.preventDefault();err.textContent='';
  let good=true;for(const f of fields){touched.add(f.name);if(!validate(f.name,false))good=false;}
  if(!good){err.textContent='请先修正标红的内容';return;}
  ok.disabled=true;
  try{await onSubmit(values());close();}
  catch(x){err.textContent=x.message||'操作失败';}
  finally{ok.disabled=false;}
 });
 document.body.append(wrap);
 (Object.values(inputs)[0]||ok).focus();
 return {close};
}
export const confirmBox=({title,text,okText='确定',danger=true,iconName='triangle-alert',onSubmit})=>modal({title,lead:text,okText,danger,iconName,onSubmit});
export function strength(pw){
 if(!pw)return 0;let n=0;
 if(pw.length>=12)n++;if(pw.length>=16)n++;
 if(/[a-z]/.test(pw)&&/[A-Z]/.test(pw))n++;if(/\d/.test(pw)&&/[^A-Za-z0-9]/.test(pw))n++;
 return Math.max(1,Math.min(4,n));
}

// ---------- 抽屉 ----------
export function drawer({label,onClose}){
 const back=document.activeElement;
 const head=h('div',{class:'drawer-head'}),body=h('div',{class:'drawer-body'});
 const el=h('aside',{class:'drawer',role:'dialog','aria-modal':'true','aria-label':label,tabindex:'-1'},head,body);
 const scrim=h('div',{class:'scrim',on:{click:()=>close()}});
 const pop=pushLayer(close);
 function close(){pop();el.remove();scrim.remove();onClose?.();back?.focus?.();}
 document.body.append(scrim,el);el.focus();
 return {head,body,close,el};
}

// ---------- 骨架、空状态、错误 ----------
export const skLines=(n=4)=>h('div',null,Array.from({length:n},(_,i)=>{const l=h('div',{class:'sk sk-line'});l.style.width=(92-i*13%40)+'%';return l;}));
export const skChart=(height=220)=>{const d=h('div',{class:'sk sk-chart'});d.style.height=height+'px';return d;};
export const skBlock=()=>h('div',{class:'sk sk-block'});
export function empty(kind,title,text,small){
 return h('div',{class:'empty'+(small?' sm':'')},h('img',{src:'/admin/assets/empty/empty-'+kind+'.webp',alt:'',width:small?104:150,height:small?98:140}),h('b',{text:title}),text?h('span',{text}):null);
}
export function alertBar(message,onRetry){
 return h('div',{class:'alert',role:'alert'},icon('circle-alert'),h('span',{text:message}),h('span',{class:'spacer'}),
  onRetry?h('button',{class:'btn sm',type:'button',on:{click:onRetry}},icon('refresh-cw','sm'),'重试'):null);
}

// ---------- 控件 ----------
export function seg(options,value,onChange,label){
 const el=h('div',{class:'seg',role:'group','aria-label':label||null});
 const render=v=>{for(const b of el.children)b.setAttribute('aria-pressed',String(b.dataset.v===String(v)));};
 for(const [v,l] of options)el.append(h('button',{type:'button',text:l,dataset:{v:String(v)},on:{click:()=>{render(v);onChange(v);}}}));
 render(value);return el;
}
export function toggle(checked,onChange,label){
 const b=h('button',{class:'switch',type:'button',role:'switch','aria-checked':String(!!checked),'aria-label':label});
 b.addEventListener('click',e=>{e.stopPropagation();onChange(b.getAttribute('aria-checked')!=='true',b);});
 return b;
}
// invert：数值上升是坏事（失败率、延迟）时颜色反转，箭头方向保持真实
export function delta(c,invert){
 const tone=c.dir==='flat'?'flat':(c.dir==='up')!==!!invert?'up':'down';
 return h('span',{class:'delta '+tone},c.dir!=='flat'?icon(c.dir==='up'?'arrow-up':'arrow-down','sm'):null,c.text);
}
export function meter(rate,cls){
 const r=Math.max(0,Math.min(1,Number(rate)||0));
 const k=cls||(rate>=1?'bad':rate>=0.8?'warn':'');
 const i=h('i');i.style.width=(r*100)+'%';
 return h('div',{class:'meter '+k,role:'meter','aria-valuemin':'0','aria-valuemax':'100','aria-valuenow':String(Math.round(r*100))},i);
}

// ---------- 弹出菜单 ----------
// anchor 需在 position:relative 容器内；点击外部或 Esc 关闭
export function popover(anchor,build,{cls='',align='right'}={}){
 const host=anchor.parentElement;
 if(host.querySelector(':scope > .pop')){host.querySelector(':scope > .pop').remove();return null;}
 const el=h('div',{class:'pop '+cls+(align==='right'?' right':'')});
 build(el,()=>close());
 host.append(el);
 if(!el.style.top)el.style.top=(anchor.offsetTop+anchor.offsetHeight+6)+'px';
 const outside=e=>{if(!el.contains(e.target)&&!anchor.contains(e.target))close();};
 const pop=pushLayer(close);
 setTimeout(()=>document.addEventListener('mousedown',outside));
 function close(){pop();document.removeEventListener('mousedown',outside);el.remove();anchor.focus?.();}
 return {el,close};
}
export const menuItem=(iconName,text,onClick,danger)=>h('button',{class:'item'+(danger?' danger':''),type:'button',on:{click:onClick}},icon(iconName),h('span',{text}));

// ---------- 分页 ----------
export function pager(total,page,size,onPage){
 const pages=Math.max(1,Math.ceil(total/size));
 const el=h('div',{class:'pager'},h('span',{text:'共 '+fmt(total)+' 条'}),h('span',{class:'spacer'}));
 const btn=(label,p,cur,dis,aria)=>h('button',{class:'pg',type:'button','aria-current':cur?'page':null,disabled:dis,'aria-label':aria||null,on:{click:()=>onPage(p)}},label);
 el.append(btn(icon('chevron-left','sm'),page-1,false,page<=1,'上一页'));
 const nums=new Set([1,pages,page-1,page,page+1].filter(p=>p>=1&&p<=pages));
 let last=0;for(const p of [...nums].sort((a,b)=>a-b)){if(p-last>1)el.append(h('span',{text:'…'}));el.append(btn(String(p),p,p===page,false));last=p;}
 el.append(btn(icon('chevron-right','sm'),page+1,false,page>=pages,'下一页'));
 return el;
}
export function panel({title,sub,tools,cls='',bodyCls=''},...body){
 const b=h('div',{class:'panel-body '+bodyCls},...body);
 const el=h('section',{class:'panel '+cls},title?h('div',{class:'panel-head'},h('div',null,h('h3',{text:title}),sub?h('div',{class:'sub',text:sub}):null),h('span',{class:'spacer'}),tools||null):null,b);
 el.body=b;return el;
}
export function setBody(p,...kids){clear(p.body);for(const k of kids)if(k)p.body.append(k);}

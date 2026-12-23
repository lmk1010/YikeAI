'use strict';
/* 易客 v6 自绘组件：确认框（替代 window.confirm）与插画。
 * 确认框用 <dialog>：打开时渠道官方页会自动让位（shell-channel 检测 dialog[open]）。 */
(()=>{
 const el=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!=null)n.textContent=text;return n;};
 let open=null;
 // message 可含换行：第一段为正文，后续以「· 」开头的行显示为要点。
 function confirm(message,{title='',ok='确定',cancel='取消',danger=false}={}){
  if(open)open.close('cancel');
  return new Promise(resolve=>{
   const d=el('dialog','yk-confirm');d.setAttribute('role','alertdialog');
   const lines=String(message||'').split('\n').map(s=>s.trim()).filter(Boolean);
   const head=title||lines.shift()||'';
   const h=el('h2','yk-confirm-title',head);h.id='yk-confirm-title-'+Date.now();d.setAttribute('aria-labelledby',h.id);
   const body=el('div','yk-confirm-body');
   const points=lines.filter(l=>/^[·•]/.test(l)),text=lines.filter(l=>!/^[·•]/.test(l));
   for(const t of text)body.append(el('p','',t));
   if(points.length){const ul=el('ul','yk-confirm-points');for(const p of points)ul.append(el('li','',p.replace(/^[·•]\s*/,'')));body.append(ul);}
   const foot=el('footer','yk-confirm-foot');
   const no=el('button','btn ghost',cancel);no.type='button';no.value='cancel';
   const yes=el('button','btn '+(danger?'danger':'primary'),ok);yes.type='button';yes.value='ok';
   no.onclick=()=>d.close('cancel');yes.onclick=()=>d.close('ok');
   foot.append(no,yes);d.append(h);if(body.childElementCount)d.append(body);d.append(foot);
   d.addEventListener('close',()=>{if(open===d)open=null;d.remove();resolve(d.returnValue==='ok');document.dispatchEvent(new Event('yike:overlay-closed'));},{once:true});
   d.addEventListener('cancel',()=>{d.returnValue='cancel';});
   document.body.append(d);open=d;d.showModal();yes.focus();
  });
 }
 // 插画：空状态与状态提示统一用小易形象 / 立体图标，不用线框图标。
 const ART={wave:'yi-wave',ok:'yi-ok',think:'yi-think',sleep:'yi-sleep',duty:'st-duty',off:'st-off',wait:'st-wait',safe:'st-safe',credit:'ic-credit'};
 function art(kind,size=96){const img=new Image();img.src='assets/v6/'+(ART[kind]||ART.ok)+'.webp';img.alt='';img.className='yk-art';img.decoding='async';img.style.height=size+'px';img.draggable=false;return img;}
 // 空状态：插画 + 一句标题 + 可选一个动作。不放解释性文字。
 function empty({art:kind='ok',title,action,size=96,cls=''}={}){
  const box=el('div','yk-empty'+(cls?' '+cls:''));box.append(art(kind,size),el('strong','',title||''));if(action)box.append(action);return box;
 }
 // 表单校验：拦下浏览器自带的英文气泡（Please fill out this field），改为字段下方一行中文提示。
 const nameOf=f=>{const lab=f.labels?.[0]?.textContent||f.getAttribute('aria-label')||'';return lab.replace(/[（(].*$/,'').trim();};
 function messageOf(f){const v=f.validity,n=nameOf(f);
  if(v.valueMissing)return f.type==='checkbox'?'请勾选'+(n?'「'+n+'」':'此项'):(f.tagName==='SELECT'?'请选择':'请填写')+(n||'这一项');
  if(v.customError)return f.validationMessage;
  if(v.tooShort)return (n||'内容')+'至少 '+f.minLength+' 个字';
  if(v.tooLong)return (n||'内容')+'最多 '+f.maxLength+' 个字';
  if(v.typeMismatch)return f.type==='email'?'邮箱格式不对':f.type==='url'?'网址格式不对':(n||'内容')+'格式不对';
  if(v.patternMismatch)return f.title||(n||'内容')+'格式不对';
  if(v.rangeUnderflow)return (n||'数值')+'不能小于 '+f.min;
  if(v.rangeOverflow)return (n||'数值')+'不能大于 '+f.max;
  if(v.stepMismatch||v.badInput)return '请输入有效的'+(n||'数值');
  return '请检查'+(n||'这一项');}
 let tipSeq=0,focusedThisRound=false;
 function clearTip(f){const id=f.dataset.ykTip;if(!id)return;document.getElementById(id)?.remove();delete f.dataset.ykTip;f.removeAttribute('aria-invalid');
  const d=(f.getAttribute('aria-describedby')||'').split(' ').filter(x=>x&&x!==id).join(' ');if(d)f.setAttribute('aria-describedby',d);else f.removeAttribute('aria-describedby');}
 function showTip(f,text){
  let tip=f.dataset.ykTip&&document.getElementById(f.dataset.ykTip);
  if(!tip){tip=el('small','yk-field-error');tip.id='yk-tip-'+(++tipSeq);tip.setAttribute('role','alert');
   const wrap=f.closest('.auth-field');if(wrap)wrap.after(tip);else if(f.parentElement?.tagName==='LABEL')f.parentElement.append(tip);else f.after(tip);
   f.dataset.ykTip=tip.id;f.setAttribute('aria-describedby',((f.getAttribute('aria-describedby')||'')+' '+tip.id).trim());}
  tip.textContent=text;f.setAttribute('aria-invalid','true');}
 document.addEventListener('invalid',e=>{const f=e.target;if(!(f instanceof HTMLElement)||!('validity' in f))return;e.preventDefault();showTip(f,messageOf(f));
  if(!focusedThisRound){focusedThisRound=true;queueMicrotask(()=>{focusedThisRound=false;});try{f.focus({preventScroll:false});}catch{}}},true);
 for(const t of ['input','change'])document.addEventListener(t,e=>{const f=e.target;if(f?.dataset?.ykTip&&f.validity?.valid)clearTip(f);else if(f?.dataset?.ykTip)document.getElementById(f.dataset.ykTip).textContent=messageOf(f);},true);
 document.addEventListener('reset',e=>{for(const f of e.target.querySelectorAll?.('[data-yk-tip]')||[])clearTip(f);},true);
 document.addEventListener('close',e=>{if(e.target instanceof HTMLDialogElement)for(const f of e.target.querySelectorAll('[data-yk-tip]'))clearTip(f);},true);
 window.ykUI=Object.freeze({confirm,art,empty});
})();

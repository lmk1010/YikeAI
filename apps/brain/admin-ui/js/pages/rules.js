// 计费规则（AI 算力，单位「次」）：左侧编辑（各用途每次扣几次、图片识别加扣、欢迎语计费开关、预警阈值；长对话档位收进「高级」，默认不启用），
// 右侧即时预估（用最近 30 天成功调用按新规则重算：每 1 万次调用约扣多少次、构成、各套餐每期约可调用次数）。保存需填原因并进审计。
import {h,icon,fmt,compact,debounce,when} from '../dom.js';
import {api,load,invalidate} from '../api.js';
import {panel,seg,toggle,toast,modal,skLines,alertBar} from '../ui.js';
import {donut} from '../charts.js';

export function render(ctx){
 const {page}=ctx;
 let saved=null,defaults=null,meta=null,draft=null;
 const editor=panel({title:'AI 算力规则',sub:'调用成功后按「次」扣减；失败的调用不扣；不按 token 计量',cls:'span-7'},skLines(10));
 const prev=panel({title:'即时预估',sub:'按最近 30 天的真实调用重算',cls:'span-5 sticky-panel self-start'},skLines(6));
 page.append(h('div',{class:'grid'},editor,prev));

 async function fetch(fresh){
  if(fresh)invalidate();
  try{const r=await load('/v1/admin/billing/rules',{fresh});if(!ctx.isCurrent())return;
   saved=r.rules;defaults=r.defaults;meta=r;draft=structuredClone(saved);drawEditor();preview();}
  catch(x){if(ctx.isCurrent())editor.body.replaceChildren(alertBar(x.message,()=>fetch(true)));}
 }
 const dirty=()=>JSON.stringify(draft)!==JSON.stringify(saved);
 let saveBtn,resetBtn,dirtyMark,errBox,syncEgRef=null;
 editor.body.addEventListener('input',()=>syncEgRef?.());
 function numField(label,get,set,{suffix,min=0,max=1000,step=1,pct=false}={}){
  const input=h('input',{class:'input',type:'text',inputmode:pct?'decimal':'numeric',value:pct?String(Math.round(get()*1000)/10):String(get()),'aria-label':label});
  input.addEventListener('input',()=>{
   const raw=input.value.trim(),n=Number(raw);
   const ok=raw!==''&&Number.isFinite(n)&&n>=min&&n<=max&&(pct||Number.isInteger(n/step*1)&&Number.isInteger(n));
   input.classList.toggle('invalid',!ok);
   if(ok){set(pct?Math.round(n*10)/1000:n);changed();}else changed(true);
  });
  return h('label',{class:'num-field'},h('span',{text:label}),h('div',{class:'suffix'},input,suffix?h('em',{text:suffix}):null));
 }
 const PURPOSE_HINT={reply:'每条回复；带图另加扣',summary:'每次生成摘要',triage:'默认 0，不扣',welcome:'欢迎语走模型时'};
 function drawEditor(){
  const d=draft;
  const sec=(ic,title,...kids)=>h('div',{class:'rule-sec'},h('h4',null,icon(ic,'sm'),title),...kids);
  const tiers=h('div');
  const drawTiers=()=>{
   tiers.replaceChildren(...d.tiers.map((x,i)=>h('div',{class:'tier-row'},h('span',{text:'超过'}),
    numField('第 '+(i+1)+' 档阈值',()=>x.overTokens,v=>{x.overTokens=v;},{suffix:'token',min:1000,max:1000000}),h('span',{text:'加扣'}),
    numField('第 '+(i+1)+' 档加扣',()=>x.add,v=>{x.add=v;},{suffix:'次'}),
    h('button',{class:'icon-btn sm',type:'button','aria-label':'删除这一档',on:{click:()=>{d.tiers.splice(i,1);drawTiers();changed();}}},icon('trash-2','sm')))),
    d.tiers.length<5?h('button',{class:'btn sm',type:'button',on:{click:()=>{const last=d.tiers.at(-1);d.tiers.push({overTokens:last?last.overTokens+8000:16000,add:(last?.add||0)+1});drawTiers();changed();}}},icon('plus','sm'),'添加一档'):null);
   for(const r of tiers.querySelectorAll('.num-field>span'))r.classList.add('sr-only');
  };
  drawTiers();
  const purposes=meta.purposes||[{key:'reply',name:'AI 回复'},{key:'summary',name:'会话摘要'},{key:'triage',name:'会话分拣'},{key:'welcome',name:'欢迎语（走模型时）'}];
  const welcomeOff=()=>d.welcomeBilling===false;
  const purposeFields=purposes.map(p=>{const f=numField(p.name,()=>d.purposes[p.key],v=>{d.purposes[p.key]=v;},{suffix:'次'});
   f.append(h('small',{class:'nf-hint',text:PURPOSE_HINT[p.key]||''}));if(p.key==='welcome')f.classList.add('welcome-field');return f;});
  const welcomeField=purposeFields[purposes.findIndex(p=>p.key==='welcome')];
  const syncWelcome=()=>{if(!welcomeField)return;welcomeField.classList.toggle('off',welcomeOff());const hint=welcomeField.querySelector('.nf-hint');if(hint)hint.textContent=welcomeOff()?'已关闭计费，不扣次数':PURPOSE_HINT.welcome;};
  const sw=toggle(!welcomeOff(),(on,b)=>{d.welcomeBilling=on;b.setAttribute('aria-checked',String(on));swText.textContent=on?'已开启':'已关闭';syncWelcome();changed();},'欢迎语计费');
  sw.dataset.act='welcome-billing';
  const swText=h('b',{class:'sw-state',text:welcomeOff()?'已关闭':'已开启'});
  syncWelcome();
  const imgEg=h('small',{class:'nf-hint'});
  const syncEg=()=>{imgEg.textContent=d.image.mode==='call'?'例：带图回复 = 回复 '+d.purposes.reply+' + 加扣 '+d.image.add+' = '+(d.purposes.reply+d.image.add)+' 次':'例：带 2 张图的回复 = '+d.purposes.reply+' + 2 × '+d.image.add+' = '+(d.purposes.reply+2*d.image.add)+' 次';};
  syncEg();
  const adv=h('details',{class:'rule-adv',open:d.tiers.length>0},h('summary',null,icon('chevron-right','sm'),h('span',{text:'高级：长对话加扣（兼容旧版，默认不启用）'}),d.tiers.length?h('span',{class:'badge warn',text:'已启用 '+d.tiers.length+' 档'}):h('span',{class:'badge muted',text:'未启用'})),
   h('p',{class:'muted',text:'易客与智客一致，按「次」计费、不按 token 计量。仅为兼容旧规则保留：本次 prompt + 回复的 token 超过阈值时加扣，取命中的最高一档。'}),tiers);
  dirtyMark=h('span',{class:'row muted',hidden:true},h('i',{class:'dirty-dot'}),'有未保存的修改');
  errBox=h('span',{class:'form-error'});
  resetBtn=h('button',{class:'btn',type:'button',on:{click:()=>{draft=structuredClone(saved);drawEditor();preview();}}},'撤销修改');
  saveBtn=h('button',{class:'btn primary',type:'button',dataset:{act:'save-rules'},on:{click:save}},icon('check','sm'),'保存规则');
  editor.body.replaceChildren(
   sec('zap','每次调用扣几次',h('div',{class:'rule-grid'},...purposeFields)),
   sec('message-square','欢迎语计费',h('div',{class:'switch-row'},sw,h('div',{class:'grow'},h('div',null,'欢迎语计费 ',swText),h('small',{class:'muted',text:'关闭后欢迎语走模型时不扣次数。'})))),
   sec('scan-eye','图片识别加扣',h('div',{class:'rule-grid'},
    h('div',{class:'num-field'},h('span',{text:'计法'}),seg([['call','每次带图调用'],['image','按图片张数']],d.image.mode,v=>{d.image.mode=v;syncEg();changed();},'识图计法')),
    numField('加扣',()=>d.image.add,v=>{d.image.add=v;},{suffix:'次'})),imgEg),
   sec('triangle-alert','预警',h('div',{class:'rule-grid'},
    numField('算力不足线（每期算力的）',()=>d.lowBalanceRatio,v=>{d.lowBalanceRatio=v;},{suffix:'%',pct:true,min:0,max:100}),
    numField('无周期发放时的不足线',()=>d.lowBalanceMin,v=>{d.lowBalanceMin=v;},{suffix:'次',max:10000000}),
    numField('即将到期提醒',()=>d.expiringDays,v=>{d.expiringDays=v;},{suffix:'天',min:1,max:90}))),
   h('div',{class:'rule-sec'},adv),
   h('div',{class:'rule-foot'},dirtyMark,errBox,h('span',{class:'spacer'}),
    h('span',{class:'muted',text:meta.custom?'上次修改 '+when(meta.updatedAt):'当前为默认规则'}),
    h('button',{class:'btn ghost',type:'button',on:{click:()=>{draft=structuredClone(defaults);drawEditor();changed();}}},'恢复默认'),resetBtn,saveBtn));
  syncEgRef=syncEg;
  changed();
 }
 let invalid=false;
 function changed(bad=false){
  invalid=bad||!!editor.body.querySelector('.input.invalid');
  const dt=dirty();
  if(dirtyMark)dirtyMark.hidden=!dt;
  if(saveBtn)saveBtn.disabled=!dt||invalid;if(resetBtn)resetBtn.disabled=!dt;
  if(!invalid)previewSoon();
 }
 const previewSoon=debounce(()=>preview(),250);
 let seq=0;
 async function preview(){
  const my=++seq;
  try{
   const r=await api('/v1/admin/billing/rules/preview',{json:{rules:draft}});
   if(my!==seq||!ctx.isCurrent())return;
   errBox.textContent='';
   const parts=[{label:'基础扣次',value:r.parts.base,cls:'c1'},{label:'图片识别加扣',value:r.parts.image,cls:'c3'},...(r.parts.long?[{label:'长对话加扣',value:r.parts.long,cls:'c2'}]:[])];
   prev.body.replaceChildren(
    h('div',{class:'est'},h('span',{class:'k-label',text:'每 1 万次 AI 调用约扣'}),h('div',{class:'big num'},fmt(r.perTenK),h('small',{text:'次'})),
     h('span',{class:'per'},'平均每次调用扣 ',h('b',{class:'num',text:String(r.perCall)}),' 次 · ',r.synthetic?h('span',{class:'muted',text:'暂无历史调用，按典型构成估算'}):h('span',{class:'muted',text:'样本 '+fmt(r.sampleCalls)+' 次成功调用'}))),
    r.perTenK?donut({items:parts,center:{big:compact(r.perTenK),small:'次 / 万次调用'},size:150}):null,
    h('table',{class:'est-plans'},h('thead',null,h('tr',null,h('th',{text:'套餐'}),h('th',{class:'r',text:'每期算力'}),h('th',{class:'r',text:'约可调用'}),h('th',{class:'r',text:'折合每月'}))),
     h('tbody',null,r.plans.map(p=>{const u=p.cycle==='year'?'年':'月',per=p.callsPerPeriod??p.callsPerMonth;
      return h('tr',null,h('td',{text:p.name}),h('td',{class:'r num'},fmt(p.quota??p.monthlyPoints),h('small',{class:'muted',text:' 次 / '+u})),
       h('td',{class:'r num'},h('b',{text:per==null?'不限':fmt(per)}),h('small',{class:'muted',text:' 次 / '+u})),
       h('td',{class:'r num muted',text:p.callsPerMonth==null?'—':fmt(p.callsPerMonth)}));}))));
  }catch(x){if(my===seq&&errBox)errBox.textContent=x.message;}
 }
 function save(){
  const lines=diffLines(saved,draft);
  modal({title:'保存计费规则',iconName:'calculator',okText:'保存并生效',lead:'保存后 10 秒内对所有新调用生效，已扣的次数不追溯。',
   extra:h('div',{class:'list'},lines.map(l=>h('div',{class:'list-row'},h('span',{class:'ico-chip c2 xs-chip'},icon('sliders-horizontal','sm')),h('div',{class:'grow'},h('b',{text:l[0]}),h('small',{text:l[1]})),h('span'),h('span')))),
   fields:[{name:'reason',label:'修改原因（必填，进审计）',type:'textarea',maxlength:200,validate:v=>v.trim().length<2?'请填写原因':''}],
   onSubmit:async v=>{await api('/v1/admin/billing/rules',{json:{rules:draft,reason:v.reason.trim()}});toast('计费规则已保存');fetch(true);}});
 }
 fetch(false);
}
function diffLines(a,b){
 const out=[],P={reply:'AI 回复',summary:'会话摘要',triage:'会话分拣',welcome:'欢迎语'};
 for(const k of Object.keys(P))if(a.purposes[k]!==b.purposes[k])out.push([P[k]+'每次扣次',(a.purposes[k]??0)+' → '+b.purposes[k]+' 次']);
 if(a.welcomeBilling!==b.welcomeBilling)out.push(['欢迎语计费',(a.welcomeBilling===false?'关闭':'开启')+' → '+(b.welcomeBilling===false?'关闭':'开启')]);
 if(a.image.mode!==b.image.mode||a.image.add!==b.image.add)out.push(['图片识别加扣',(a.image.mode==='call'?'每次 ':'每张 ')+a.image.add+' → '+(b.image.mode==='call'?'每次 ':'每张 ')+b.image.add+' 次']);
 if(JSON.stringify(a.tiers)!==JSON.stringify(b.tiers))out.push(['长对话加扣（高级）',(a.tiers.map(t=>'>'+fmt(t.overTokens)+' +'+t.add).join('，')||'未启用')+' → '+(b.tiers.map(t=>'>'+fmt(t.overTokens)+' +'+t.add).join('，')||'未启用')]);
 if(a.lowBalanceRatio!==b.lowBalanceRatio)out.push(['算力不足线',Math.round(a.lowBalanceRatio*1000)/10+'% → '+Math.round(b.lowBalanceRatio*1000)/10+'%']);
 if(a.lowBalanceMin!==b.lowBalanceMin)out.push(['无周期发放时的不足线',a.lowBalanceMin+' → '+b.lowBalanceMin+' 次']);
 if(a.expiringDays!==b.expiringDays)out.push(['即将到期提醒',a.expiringDays+' 天 → '+b.expiringDays+' 天']);
 return out.length?out:[['没有改动','']];
}

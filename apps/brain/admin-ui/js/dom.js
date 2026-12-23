// DOM 与格式化工具。安全约定：只用 createElement / textContent 构建界面，不拼接 HTML；
// 不设置 style 属性（需要动态尺寸时用 CSSOM：el.style.width = ...）。
export const SVG_NS='http://www.w3.org/2000/svg';
export const $=sel=>document.querySelector(sel);

// h('div',{class:'x',text:'...',on:{click}},...children)
export function h(tag,props,...kids){
 const el=document.createElement(tag);
 if(props)for(const [k,v] of Object.entries(props)){
  if(v==null||v===false)continue;
  if(k==='class')el.className=v;
  else if(k==='text')el.textContent=String(v);
  else if(k==='on')for(const [ev,fn] of Object.entries(v))el.addEventListener(ev,fn);
  else if(k==='style')throw Error('禁止内联样式');
  else if(k==='dataset')Object.assign(el.dataset,v);
  else if(v===true)el.setAttribute(k,'');
  else el.setAttribute(k,String(v));
 }
 return append(el,kids);
}
export function append(el,kids){
 for(const k of kids.flat(Infinity)){if(k==null||k===false)continue;el.append(k instanceof Node?k:document.createTextNode(String(k)));}
 return el;
}
// SVG 元素：只设置几何与 class 等表现属性，不设置 style
export function s(tag,attrs,...kids){
 const el=document.createElementNS(SVG_NS,tag);
 for(const [k,v] of Object.entries(attrs||{})){if(v==null||v===false)continue;if(k==='style')throw Error('禁止内联样式');el.setAttribute(k,String(v));}
 for(const k of kids.flat(Infinity))if(k!=null&&k!==false)el.append(k instanceof Node?k:document.createTextNode(String(k)));
 return el;
}
export const clear=el=>{while(el.firstChild)el.removeChild(el.firstChild);return el;};
export function icon(name,cls=''){
 const svg=s('svg',{class:'icon '+cls,'aria-hidden':'true',focusable:'false'});
 svg.append(s('use',{href:'/admin/icons.svg#'+name}));
 return svg;
}

// ---------- 头像：按用户 id 稳定分配 12 张插画之一 ----------
const AVATARS=12;
export function avatarIndex(key){let x=2166136261;for(const c of String(key||''))x=Math.imul(x^c.charCodeAt(0),16777619)>>>0;return x%AVATARS+1;}
export function avatar(key,size='',alt=''){
 return h('img',{class:'avatar '+size,src:'/admin/assets/avatars/a'+String(avatarIndex(key)).padStart(2,'0')+'.webp',alt,width:size==='lg'?56:size==='sm'?28:size==='xs'?22:36,height:size==='lg'?56:size==='sm'?28:size==='xs'?22:36,loading:'lazy',decoding:'async'});
}

// ---------- 格式化 ----------
const nf=new Intl.NumberFormat('zh-CN');
export const fmt=n=>nf.format(Math.round(Number(n)||0));
const trim1=x=>String(Math.round(x*10)/10);
export function compact(n){n=Number(n)||0;const a=Math.abs(n);if(a>=1e8)return trim1(n/1e8)+'亿';if(a>=1e4)return trim1(n/1e4)+'万';return fmt(n);}
export function compactParts(n){n=Number(n)||0;const a=Math.abs(n);if(a>=1e8)return [trim1(n/1e8),'亿'];if(a>=1e4)return [trim1(n/1e4),'万'];return [fmt(n),''];}
export const pct=(r,d=1)=>{const v=(Number(r)||0)*100;return (d?v.toFixed(d).replace(/\.0+$/,''):Math.round(v))+'%';};
export const ms=v=>{v=Number(v)||0;return v>=1000?(Math.round(v/100)/10)+' s':Math.round(v)+' ms';};
const dtf=new Intl.DateTimeFormat('zh-CN',{timeZone:'Asia/Shanghai',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hour12:false});
const tf=new Intl.DateTimeFormat('zh-CN',{timeZone:'Asia/Shanghai',hour:'2-digit',minute:'2-digit',hour12:false});
const df=new Intl.DateTimeFormat('zh-CN',{timeZone:'Asia/Shanghai',month:'long',day:'numeric',weekday:'short'});
export const when=t=>t?dtf.format(new Date(t)):'—';
export const clock=t=>tf.format(new Date(t));
export const dayLabel=t=>df.format(new Date(t));
export const shortDate=d=>{const [,m,dd]=d.split('-');return Number(m)+'/'+Number(dd);};
export function ago(t){
 if(!t)return '从未';
 const d=Date.now()-t,m=Math.round(d/60000);
 if(d<0||m<1)return '刚刚';if(m<60)return m+' 分钟前';
 const hr=Math.round(m/60);if(hr<24)return hr+' 小时前';
 const dd=Math.round(hr/24);if(dd<30)return dd+' 天前';
 return when(t).slice(0,10);
}
export const bjDay=t=>Math.floor((t+8*3600000)/86400000);
export function change(cur,prev){
 if(!prev)return cur?{dir:'up',text:'新增'}:{dir:'flat',text:'持平'};
 const r=(cur-prev)/prev;if(Math.abs(r)<0.005)return {dir:'flat',text:'0%'};
 return {dir:r>0?'up':'down',text:(r>0?'+':'')+(Math.abs(r)>=10?Math.round(r*100):(r*100).toFixed(1))+'%'};
}
export function debounce(fn,ms=200){let t;return (...a)=>{clearTimeout(t);t=setTimeout(()=>fn(...a),ms);};}
export const PURPOSE={reply:'回复起草',triage:'会话分拣',summary:'摘要总结',welcome:'欢迎语'};
export const ERROR_TEXT={upstream_timeout:'模型超时',upstream_error:'模型异常',upstream_busy:'模型繁忙',rate_limited:'频率限制',quota_exceeded:'额度用尽',
 upstream_invalid:'返回无效',busy:'服务繁忙',ai_unavailable:'未配置',server_error:'服务错误'};
export const shopName=id=>id==null?'未指定店铺':id;
// 审计动作：[动词, 图标, 色调]
export const ACTIONS={'user.create':['新建了账号','user-plus','accent'],'user.enable':['启用了','user-check','good'],'user.disable':['停用了','user-x','bad'],
 'user.revoke':['强制下线了','power','warn'],'user.reset_password':['重置了密码：','key-round','c7'],'quota.set':['调整了额度：','coins','c2'],'quota.clear':['恢复了默认额度：','coins','c3'],
 // 商业
 'team.create':['新建了团队','building-2','accent'],'team.profile':['修改了团队资料：','pencil','c7'],'team.limits':['调整了团队额度：','sliders-horizontal','c2'],
 'team.subscribe':['变更了套餐：','package','accent'],'team.renew':['续费了','calendar-clock','good'],'team.status':['变更了团队状态：','pause','warn'],
 'points.adjust':['调整了算力：','wallet','c2'],'addon.grant':['开通了附加项：','ticket','c3'],'member.set':['设置了团队成员','users','c7'],'member.remove':['移出了团队成员','user-minus','warn'],
 'shop.unbind':['解绑了店铺：','link-2-off','warn'],'plan.create':['新增了套餐','package','accent'],'plan.update':['修改了套餐','package','c7'],'plan.delete':['删除了套餐','trash-2','bad'],
 'addon.create':['新增了附加项','ticket','accent'],'addon.update':['修改了附加项','ticket','c7'],'addon.delete':['删除了附加项','trash-2','bad'],
 'rules.update':['修改了计费规则','calculator','c2'],'ledger.export':['导出了算力流水','download',''],'device.kick':['踢下线了电脑：','power','warn']};
export const ACTION_NAME={'user.create':'新建账号','user.enable':'启用账号','user.disable':'停用账号','user.revoke':'强制下线','user.reset_password':'重置密码','quota.set':'设置额度','quota.clear':'恢复默认额度',
 'team.create':'新建团队','team.profile':'团队资料','team.limits':'团队额度','team.subscribe':'变更套餐','team.renew':'续费','team.status':'团队状态','points.adjust':'调整算力','addon.grant':'开通附加项',
 'member.set':'设置成员','member.remove':'移出成员','shop.unbind':'解绑店铺','plan.create':'新增套餐','plan.update':'修改套餐','plan.delete':'删除套餐',
 'addon.create':'新增附加项','addon.update':'修改附加项','addon.delete':'删除附加项','rules.update':'计费规则','ledger.export':'导出流水','device.kick':'踢下线电脑'};

// 审计目标：账号名，或团队 / 套餐 / 附加项名称
export const auditTarget=e=>e.targetUsername||e.detail?.teamName||e.detail?.name||e.detail?.addonName||'';
// 商业审计的一句话摘要
export function bizDetail(e){
 const d=e.detail||{};
 switch(e.action){
  case 'points.adjust':return (d.delta>0?'+':'')+fmt(d.delta)+' 次'+(d.reason?' · '+d.reason:'');
  case 'device.kick':return (d.deviceName||'电脑 #'+(d.deviceId??''))+(d.teamName?' · '+d.teamName:'');
  case 'addon.grant':return (d.addonName||'')+(d.count>1?' × '+d.count:'')+(d.orderNo?' · '+d.orderNo:'');
  case 'team.subscribe':return (d.previousPlanId||'')+' → '+(d.planId||'')+(d.months?' · '+d.months+' 个月':'');
  case 'team.renew':return d.months+' 个月'+(d.orderNo?' · '+d.orderNo:'');
  case 'team.status':return (d.status==='paused'?'暂停':'恢复')+(d.reason?' · '+d.reason:'');
  case 'team.limits':return d.reason||'';
  case 'team.create':return d.planId?'开通 '+d.planId+(d.trialDays?' · 体验 '+d.trialDays+' 天':''):'';
  case 'member.set':return (d.username||'')+' · '+({owner:'所有者',admin:'管理员',agent:'客服'}[d.role]||'');
  case 'member.remove':return d.username||'';
  case 'shop.unbind':return d.shopName||'';
  case 'rules.update':return d.reason||'';
  case 'ledger.export':return d.rows!=null?fmt(d.rows)+' 条':'';
  default:return '';
 }
}
// ---------- 商业 ----------
// 金额：分 → ¥；null 表示面议
export const yuan=c=>c==null?'面议':'¥'+(c%100?(c/100).toFixed(2):fmt(c/100));
export const TEAM_STATUS={trial:['体验','c7'],active:['有效','good'],expired:['已过期','bad'],paused:['已暂停','warn']};
export const TEAM_ROLE={owner:'所有者',admin:'管理员',agent:'客服'};
export const LEDGER_TYPE={grant:['周期发放','c3','calendar-clock'],consume:['调用消费','c2','zap'],topup:['加购算力','c1','ticket'],adjust:['人工调整','c7','sliders-horizontal'],expire:['过期清零','muted','hourglass']};
export const BUCKET={monthly:'本期',addon:'加购',both:'本期 + 加购'};
export const PLATFORM={douyin:'抖店',pdd:'拼多多',taobao:'淘宝',jd:'京东',kuaishou:'快手',xhs:'小红书',wechat:'微信小店'};
export const ADDON_KIND={points:'算力包',shops:'加店铺',seats:'加子账号'};
// 不限 / 数值
export const lim=v=>v==null?'不限':fmt(v);
export const daysLeft=t=>t==null?null:Math.ceil((t-Date.now())/86400000);
export const dateOnly=t=>t?when(t).slice(0,10):'—';
// AI 算力：单位「次」；套餐 / 团队周期
export const times=n=>fmt(n)+' 次';
export const CYCLE={month:['月付','月'],year:['年付','年']};
export const cycleUnit=c=>(CYCLE[c]||CYCLE.month)[1];
// 套餐价格：[主文本, 后缀]。体验套餐显示天数；有价格说明且无价时显示说明；年付按年价
export function planPrice(p){
 if(!p)return ['—',''];
 if(p.trialDays)return [p.priceText||'免费',p.trialDays+' 天体验'];
 if(p.priceCents==null)return [p.priceText||'面议',''];
 if(!p.priceCents&&p.priceText)return [p.priceText,''];
 return [yuan(p.priceCents),'/ '+cycleUnit(p.cycle)];
}
// 每期算力：「6,000 次 / 月」；null 不限
export const quotaText=p=>p.quota==null?'不限':fmt(p.quota)+' 次 / '+(p.trialDays?'体验期':cycleUnit(p.cycle));
// 服务项：易客没有对应软件能力，只作为套餐权益展示——soon「即将支持」、service「服务项」（人工）
export const serviceBadge=(s,withName)=>h('span',{class:'badge svc '+(s.kind==='soon'?'soon':'service'),title:s.kind==='soon'?'易客尚未提供该能力':'人工服务，不是软件能力'},
 icon(s.kind==='soon'?'hourglass':'headset','sm'),withName?s.name+' · '+s.kindName:s.kindName);

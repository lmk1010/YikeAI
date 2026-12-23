// 界面偏好（主题、主色、密度、侧栏、概览模块顺序、通知已读时间）存 localStorage。
// 只存这些非敏感的界面设置；登录令牌由 api.js 管理，从不进入本文件。
const KEY='yike_admin_prefs';
export const ACCENTS=[['ark','方舟紫'],['blue','海蓝'],['teal','湖青'],['green','翠绿'],['amber','琥珀'],['rose','玫红'],['violet','紫罗兰'],['slate','石墨']];
export const MODULES=[
 ['kpi','核心指标'],['biz','商业指标'],['trend','调用与 Token 趋势'],['mix','用途 / 店铺占比'],['hourly','按小时分布'],
 ['health','成功率与延迟'],['quota','额度预警'],['activity','最近动态'],['ranking','账号排行'],
];
const DEFAULTS={theme:'light',accent:'ark',density:'standard',collapsed:false,modules:MODULES.map(([id])=>({id,on:true})),seenAt:0,range:30};
let prefs=read();
function read(){
 let raw={};try{raw=JSON.parse(localStorage.getItem(KEY)||'{}')||{};}catch{}
 const p={...DEFAULTS};
 if(['system','light','dark'].includes(raw.theme))p.theme=raw.theme;
 if(ACCENTS.some(([k])=>k===raw.accent))p.accent=raw.accent;
 if(['standard','compact'].includes(raw.density))p.density=raw.density;
 p.collapsed=raw.collapsed===true;
 if(Number.isFinite(raw.seenAt))p.seenAt=raw.seenAt;
 if([7,30,90].includes(raw.range))p.range=raw.range;
 if(Array.isArray(raw.modules)){
  const known=new Set(MODULES.map(([id])=>id)),seen=new Set(),list=[];
  for(const m of raw.modules)if(m&&known.has(m.id)&&!seen.has(m.id)){seen.add(m.id);list.push({id:m.id,on:m.on!==false});}
  for(const [id] of MODULES)if(!seen.has(id))list.push({id,on:true});
  p.modules=list;
 }
 return p;
}
export const get=k=>prefs[k];
export function set(k,v){prefs={...prefs,[k]:v};try{localStorage.setItem(KEY,JSON.stringify(prefs));}catch{}apply();listeners.forEach(fn=>fn(k,v));}
export function resetModules(){set('modules',DEFAULTS.modules.map(m=>({...m})));}
const listeners=new Set();
export const onChange=fn=>{listeners.add(fn);return ()=>listeners.delete(fn);};

const mq=matchMedia('(prefers-color-scheme: dark)');
export const resolvedTheme=()=>prefs.theme==='system'?(mq.matches?'dark':'light'):prefs.theme;
export function apply(){
 const root=document.documentElement;
 root.dataset.theme=resolvedTheme();
 root.dataset.accent=prefs.accent;
 root.dataset.density=prefs.density;
}
mq.addEventListener('change',()=>{if(prefs.theme==='system'){apply();listeners.forEach(fn=>fn('theme',prefs.theme));}});

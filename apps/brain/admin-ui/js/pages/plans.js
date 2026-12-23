// 套餐：横向对比矩阵（每列一个套餐，行 = 价格与周期 / 每期 AI 算力（次）/ 店铺 / 电脑 / 子账号 / 商品与详情页学习 / 能力开关 / 服务项 / 运营），
// 列头可编辑、删除；下方为附加项表。数值全部来自后台，不写死；种子数据与官网 apps/site/assets/config.js 一致。
// 服务项（指纹防关联、专员配置等）只是套餐属性，易客没有对应软件能力：一律带「即将支持」/「服务项」标识，不当作已实现能力打勾。
import {h,icon,fmt,yuan,ADDON_KIND,CYCLE,cycleUnit,planPrice,serviceBadge} from '../dom.js';
import {api,load,invalidate} from '../api.js';
import {panel,toast,modal,confirmBox,skLines,empty,alertBar} from '../ui.js';

const yuanToCents=v=>{const s=String(v).replace(/[,\s¥]/g,'');if(s==='')return null;return /^\d{1,7}(\.\d{1,2})?$/.test(s)?Math.round(Number(s)*100):NaN;};
const intOrBlank=v=>{const s=String(v??'').replace(/[,\s]/g,'');if(s==='')return null;return /^\d{1,9}$/.test(s)?Number(s):NaN;};
const centsText=c=>c==null?'':String(c/100);
export function render(ctx){
 const {page}=ctx;
 let data=null;
 const matrix=panel({title:'套餐对比',sub:'点列头的铅笔修改；AI 算力按「次」计，改动对新开通与下一周期生效',cls:'span-12',bodyCls:'flush',
  tools:h('button',{class:'btn primary sm',type:'button',dataset:{act:'create-plan'},on:{click:()=>editPlan(null)}},icon('circle-plus','sm'),'新增套餐')},skLines(10));
 const addons=panel({title:'附加项',sub:'加购算力包、店铺、子账号；在团队详情里开通',cls:'span-12',bodyCls:'flush',
  tools:h('button',{class:'btn sm',type:'button',on:{click:()=>editAddon(null)}},icon('circle-plus','sm'),'新增附加项')},skLines(5));
 page.append(h('div',{class:'grid'},matrix,addons));

 async function fetch(fresh){
  if(fresh)invalidate();
  try{data=await load('/v1/admin/plans',{fresh});if(!ctx.isCurrent())return;drawMatrix();drawAddons();}
  catch(x){if(ctx.isCurrent())matrix.body.replaceChildren(alertBar(x.message,()=>fetch(true)));}
 }
 function drawMatrix(){
  const plans=data.plans;
  if(!plans.length){matrix.body.replaceChildren(empty('data','还没有套餐','点「新增套餐」'));return;}
  const g=h('div',{class:'plan-matrix'});g.style.setProperty('--cols',String(plans.length));
  const hot=plans.filter(p=>p.listed).reduce((a,b)=>(b.teams>(a?.teams??-1)?b:a),null)?.id;
  const cls=p=>(p.listed?'':'col-off ')+(p.id===hot?'col-hot':'');
  const cell=(p,...kids)=>h('div',{class:cls(p)},...kids);
  const line=(label,fn)=>{g.append(h('div',{class:'lbl'},label));for(const p of plans)g.append(cell(p,fn(p)));};
  const dash=()=>h('span',{class:'faint',text:'—'});
  const unl=()=>h('span',{class:'badge muted',text:'不限'});
  const limCell=(v,unit)=>v==null?unl():h('span',{class:'num',text:fmt(v)+(unit?' '+unit:'')});
  // 列头
  g.append(h('div',{class:'head corner'},h('span',{class:'muted',text:plans.length+' 个套餐'})));
  for(const p of plans){
   const [main,suffix]=planPrice(p);
   g.append(h('div',{class:'head '+cls(p)},
    h('div',{class:'p-name'},h('span',{text:p.name}),p.listed?null:h('span',{class:'badge muted',text:'未上架'}),p.id===hot?h('span',{class:'badge admin',text:'在用最多'}):null),
    h('div',{class:'p-desc',text:p.description||''}),
    h('div',{class:'p-price num'},main,suffix?h('small',{text:suffix}):null),
    h('div',{class:'p-tools'},h('button',{class:'icon-btn sm',type:'button','aria-label':'编辑 '+p.name,title:'编辑',on:{click:()=>editPlan(p)}},icon('pencil','sm')),
     h('button',{class:'icon-btn sm',type:'button','aria-label':'删除 '+p.name,title:p.teams?'有团队在用，不能删除':'删除',disabled:p.teams>0,on:{click:()=>removePlan(p)}},icon('trash-2','sm')))));
  }
  g.append(h('div',{class:'grp',text:'价格与周期'}));
  line('计费周期',p=>p.trialDays?h('span',{class:'badge c7',text:'体验 · '+p.trialDays+' 天'}):h('span',{class:'badge '+(p.cycle==='year'?'admin':'outline'),text:CYCLE[p.cycle]?.[0]||'月付'}));
  line('折合每月',p=>p.cycle==='year'&&p.priceCents>0&&!p.trialDays?h('span',{class:'num muted',text:'≈ '+yuan(Math.round(p.priceCents/12/100)*100)+' / 月'}):dash());
  g.append(h('div',{class:'grp',text:'AI 算力与额度'}));
  line(['每期算力',h('small',{class:'muted',text:'次'})],p=>p.quota==null?h('span',{class:'big num',text:'不限'}):h('span',{class:'q-cell'},h('b',{class:'big num',text:fmt(p.quota)}),h('small',{class:'muted',text:'次 / '+(p.trialDays?'体验期':cycleUnit(p.cycle))})));
  line('店铺',p=>limCell(p.maxShops,'家'));
  line('电脑登录',p=>limCell(p.maxDevices,'台'));
  line('员工子账号',p=>p.maxSubAccounts===0?h('span',{class:'muted',text:'仅主账号'}):limCell(p.maxSubAccounts,'个'));
  line('商品学习',p=>limCell(p.maxProducts,'个'));
  line('详情页学习',p=>limCell(p.maxDetailPages,'页'));
  g.append(h('div',{class:'grp',text:'能力开关'}));
  for(const f of data.features)line(f.name,p=>p.features.includes(f.key)?h('span',{class:'yes','aria-label':'含'},icon('check')):h('span',{class:'no','aria-label':'不含'},icon('x','sm')));
  g.append(h('div',{class:'grp'},'服务项',h('small',{class:'grp-note',text:'易客暂无对应软件能力，仅作为套餐权益展示'})));
  for(const s of data.services||[])line([h('span',{text:s.name}),h('small',{class:'svc-kind '+s.kind,text:s.kindName})],p=>p.services?.includes(s.key)?serviceBadge(s):dash());
  g.append(h('div',{class:'grp',text:'运营'}));
  line('上架',p=>h('span',{class:'badge '+(p.listed?'good':'muted'),text:p.listed?'上架':'下架'}));
  line('在用团队',p=>h('b',{class:'num',text:fmt(p.teams)}));
  line('编号 / 排序',p=>h('span',{class:'mono muted',text:p.id+' · '+p.sort}));
  matrix.body.replaceChildren(g);
 }
 function drawAddons(){
  const list=data.addons;
  if(!list.length){addons.body.replaceChildren(empty('data','还没有附加项','',true));return;}
  addons.body.replaceChildren(h('div',{class:'table-wrap'},h('table',{class:'table'},
   h('thead',null,h('tr',null,h('th',{text:'名称'}),h('th',{text:'类型'}),h('th',{text:'数量'}),h('th',{text:'价格'}),h('th',{text:'有效期'}),h('th',{text:'状态'}),h('th',{class:'r',text:''}))),
   h('tbody',null,list.map(a=>h('tr',null,
    h('td',null,h('div',{class:'who'},h('span',{class:'ico-chip '+(a.kind==='points'?'c3':a.kind==='shops'?'c2':'c7')},icon(a.kind==='points'?'zap':a.kind==='shops'?'store':'users','sm')),h('div',null,h('b',{text:a.name}),h('small',{class:'mono',text:a.id})))),
    h('td',null,h('span',{class:'badge',text:ADDON_KIND[a.kind]})),
    h('td',{class:'num',text:a.kind==='points'?fmt(a.quantity)+' 次':'+'+fmt(a.quantity)+(a.kind==='shops'?' 家':' 个')}),
    h('td',null,h('b',{class:'num',text:yuan(a.priceCents)}),a.unit?h('small',{class:'muted',text:' / '+a.unit}):null),
    h('td',{text:a.kind!=='points'?'随订阅周期':a.validityDays?a.validityDays+' 天':'永不过期'}),
    h('td',null,h('span',{class:'badge '+(a.listed?'good':'muted'),text:a.listed?'上架':'下架'})),
    h('td',{class:'r'},h('div',{class:'row'},h('button',{class:'icon-btn sm',type:'button','aria-label':'编辑',on:{click:()=>editAddon(a)}},icon('pencil','sm')),
     h('button',{class:'icon-btn sm',type:'button','aria-label':'删除',on:{click:()=>confirmBox({title:'删除附加项「'+a.name+'」？',text:'已开通给团队的算力与名额不受影响。',okText:'删除',iconName:'trash-2',
      onSubmit:async()=>{await api('/v1/admin/addons/'+a.id,{method:'DELETE'});toast('已删除');fetch(true);}})}},icon('trash-2','sm'))))))))));
 }

 function editPlan(p){
  const n=v=>v==null?'':String(v);
  const intRule=(max,label)=>v=>{const x=intOrBlank(v);return Number.isNaN(x)||x>max?label+'需为 0–'+fmt(max)+' 的整数，留空 = 不限':'';};
  const svcLabel=s=>s.name+'（'+s.kindName+'）';
  modal({title:p?'编辑套餐 · '+p.name:'新增套餐',iconName:'package',okText:'保存',wide:true,
   lead:p?'改动立即生效：能力开关对下一次调用生效；算力与各项上限在团队下个周期按新值发放。':'AI 算力按「次」计：每次 AI 回复 1 次，带图另加 1 次。上限留空 = 不限。',
   fields:[
    ...(p?[]:[{name:'id',label:'编号（可选）',half:true,placeholder:'如 std-plus，留空自动生成',validate:v=>v&&!/^[a-z0-9][a-z0-9-]{1,31}$/.test(v)?'2–32 位小写字母、数字或短横线':''}]),
    {name:'name',label:'名称',half:!p,value:p?.name,validate:v=>!v.trim()?'请填写名称':v.trim().length>32?'不超过 32 字':''},
    {name:'description',label:'适用说明',half:!p,value:p?.description||'',placeholder:'如 有客服小组的多店商家'},
    {name:'cycle',label:'计费周期',type:'select',half:true,value:p?.cycle||'month',options:(data.cycles||[{key:'month',name:'月付'},{key:'year',name:'年付'}]).map(c=>[c.key,c.name+(c.key==='year'?'（一年一个次数池）':'（每月发放）')])},
    {name:'price',label:'价格（元 / 期）',half:true,value:p?centsText(p.priceCents):'',placeholder:'留空 = 面议',inputmode:'decimal',hint:'月付填月价，年付填年价',validate:v=>Number.isNaN(yuanToCents(v))?'请输入金额，最多两位小数':''},
    {name:'quota',label:'每期 AI 算力（次）',half:true,value:n(p?.quota),placeholder:'留空 = 不限',inputmode:'numeric',hint:'月付为每月次数，年付为每年次数',validate:intRule(100000000,'每期算力')},
    {name:'priceText',label:'价格说明',half:true,value:p?.priceText||'',placeholder:'如 按需报价 / 免费'},
    {name:'trialDays',label:'体验天数',half:true,value:n(p?.trialDays),placeholder:'非体验套餐留空',inputmode:'numeric',hint:'填写即为体验套餐（只有一个周期）',validate:v=>{const x=intOrBlank(v);return Number.isNaN(x)||x===0||x>365?'1–365，非体验套餐留空':'';}},
    {name:'maxShops',label:'店铺上限',half:true,value:n(p?.maxShops),placeholder:'留空 = 不限',inputmode:'numeric',validate:intRule(100000,'店铺上限')},
    {name:'maxDevices',label:'电脑登录上限',half:true,value:n(p?.maxDevices),placeholder:'留空 = 不限',inputmode:'numeric',validate:intRule(100000,'电脑登录上限')},
    {name:'maxSubAccounts',label:'员工子账号上限',half:true,value:n(p?.maxSubAccounts),placeholder:'留空 = 不限',inputmode:'numeric',hint:'不含主账号；0 = 仅主账号',validate:intRule(100000,'子账号上限')},
    {name:'maxProducts',label:'商品学习上限',half:true,value:n(p?.maxProducts),placeholder:'留空 = 不限',inputmode:'numeric',validate:intRule(10000000,'商品学习上限')},
    {name:'maxDetailPages',label:'详情页学习上限',half:true,value:n(p?.maxDetailPages),placeholder:'留空 = 不限',inputmode:'numeric',validate:intRule(10000000,'详情页学习上限')},
    {name:'features',label:'能力开关',type:'checks',value:p?.features||['autoReply','agentTools','vision','offlineAlert'],options:data.features.map(f=>[f.key,f.name])},
    {name:'services',label:'服务项（仅展示，易客暂无对应软件能力）',type:'checks',value:p?.services||[],options:(data.services||[]).map(s=>[s.key,svcLabel(s)])},
    {name:'listed',label:'上架',type:'select',half:true,value:p?String(p.listed):'true',options:[['true','上架（可开通）'],['false','下架（已开通的不受影响）']]},
    {name:'sort',label:'排序（小的在前）',half:true,value:String(p?.sort??50),inputmode:'numeric',validate:v=>/^-?\d{1,6}$/.test(v.trim())?'':'请输入整数'}],
   onSubmit:async v=>{
    const body={name:v.name.trim(),description:v.description.trim()||null,cycle:v.cycle,priceCents:yuanToCents(v.price),priceText:v.priceText.trim()||null,quota:intOrBlank(v.quota),
     maxShops:intOrBlank(v.maxShops),maxDevices:intOrBlank(v.maxDevices),maxSubAccounts:intOrBlank(v.maxSubAccounts),maxProducts:intOrBlank(v.maxProducts),maxDetailPages:intOrBlank(v.maxDetailPages),
     trialDays:intOrBlank(v.trialDays),features:v.features,services:v.services,listed:v.listed==='true',sort:Number(v.sort.trim())};
    if(p)await api('/v1/admin/plans/'+p.id,{json:body});else await api('/v1/admin/plans',{json:{...body,id:v.id.trim()||null}});
    toast(p?'已保存「'+body.name+'」':'已新增套餐「'+body.name+'」');fetch(true);
   }});
 }
 function removePlan(p){
  confirmBox({title:'删除套餐「'+p.name+'」？',text:'只能删除没有团队在用的套餐。若只是不想再卖，改为「下架」即可。',okText:'删除',iconName:'trash-2',
   onSubmit:async()=>{await api('/v1/admin/plans/'+p.id,{method:'DELETE'});toast('已删除');fetch(true);}});
 }
 function editAddon(a){
  modal({title:a?'编辑附加项 · '+a.name:'新增附加项',iconName:'ticket',okText:'保存',wide:true,fields:[
   ...(a?[]:[{name:'id',label:'编号（可选）',half:true,placeholder:'留空自动生成',validate:v=>v&&!/^[a-z0-9][a-z0-9-]{1,31}$/.test(v)?'2–32 位小写字母、数字或短横线':''}]),
   {name:'kind',label:'类型',type:'select',half:true,value:a?.kind||'points',options:Object.entries(ADDON_KIND)},
   {name:'name',label:'名称',half:!a,value:a?.name,validate:v=>!v.trim()?'请填写名称':v.trim().length>32?'不超过 32 字':''},
   {name:'quantity',label:'数量（次数 / 个数）',half:true,value:a?String(a.quantity):'',inputmode:'numeric',validate:v=>{const x=intOrBlank(v);return !x||x>10000000?'1–10,000,000':'';}},
   {name:'price',label:'价格（元）',half:true,value:a?centsText(a.priceCents):'',placeholder:'留空 = 面议',inputmode:'decimal',validate:v=>Number.isNaN(yuanToCents(v))?'请输入金额':''},
   {name:'unit',label:'计价单位',half:true,value:a?.unit||'',placeholder:'如 包、店 / 月'},
   {name:'validityDays',label:'有效天数（仅算力包）',half:true,value:a?.validityDays==null?'':String(a.validityDays),placeholder:'留空 = 永不过期',inputmode:'numeric',
    validate:v=>{const x=intOrBlank(v);return Number.isNaN(x)||x===0||x>3650?'1–3650，留空永不过期':'';}},
   {name:'listed',label:'上架',type:'select',half:true,value:a?String(a.listed):'true',options:[['true','上架'],['false','下架']]},
   {name:'sort',label:'排序',half:true,value:String(a?.sort??50),inputmode:'numeric',validate:v=>/^-?\d{1,6}$/.test(v.trim())?'':'请输入整数'}],
   onSubmit:async v=>{
    const body={kind:v.kind,name:v.name.trim(),quantity:intOrBlank(v.quantity),priceCents:yuanToCents(v.price),unit:v.unit.trim()||null,validityDays:v.kind==='points'?intOrBlank(v.validityDays):null,listed:v.listed==='true',sort:Number(v.sort.trim())};
    if(a)await api('/v1/admin/addons/'+a.id,{json:body});else await api('/v1/admin/addons',{json:{...body,id:v.id.trim()||null}});
    toast('已保存「'+body.name+'」');fetch(true);
   }});
 }
 fetch(false);
}

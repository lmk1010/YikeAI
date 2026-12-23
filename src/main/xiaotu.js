'use strict';
// 小途「车主渠道」客户端（kyx-ai src/carOwner/，POST /xt/car-owner/reply）。
// 内部店铺先用：配置了密钥就让小途按店铺客服身份起草抖店买家的回复；没配置时完全不生效，走原来的易客云。
// 密钥不进仓库：环境变量 YIKE_XIAOTU_SECRET，或本机数据目录下 xiaotu.json（{"secret":"…","platforms":["douyin"]}）。
const fs=require('node:fs'),path=require('node:path'),{createHash}=require('node:crypto');

const DEFAULT_ORIGIN='https://oa.liantucn.com';
let cached=null;
function config(dir){
 if(cached&&cached.dir===dir&&Date.now()-cached.at<60000)return cached.value;
 let file={};
 try{if(dir)file=JSON.parse(fs.readFileSync(path.join(dir,'xiaotu.json'),'utf8'))||{};}catch{file={};}
 const secret=String(process.env.YIKE_XIAOTU_SECRET||file.secret||'');
 const origin=String(process.env.YIKE_XIAOTU_ORIGIN||file.origin||DEFAULT_ORIGIN).replace(/\/+$/,'');
 const platforms=Array.isArray(file.platforms)&&file.platforms.length?file.platforms.map(String):['douyin'];
 const value={secret,origin,platforms};
 cached={dir,at:Date.now(),value};
 return value;
}
function enabled(dir,platform){const c=config(dir);return c.secret.length>=24&&c.platforms.includes(platform)&&/^https:\/\//.test(c.origin);}

const clip=(v,n)=>String(v==null?'':v).slice(0,n);
/**
 * @param {{dir:string, shop:{id:string,name:string,platform:string}, chatId:string, buyerName?:string,
 *   messages:Array<{role:string,text:string}>, knowledge?:Array<{title:string,body:string}>, products?:Array<{name:string,price?:string,id?:string}>}} p
 * @returns {Promise<{text:string, handoff:{summary:string}|null}>}
 */
async function reply({dir,shop,chatId,buyerName,messages,knowledge=[],products=[],fetchImpl=fetch,timeoutMs=45000}){
 const c=config(dir);
 // 买家只传本机算出的不可逆标识，不传平台里的买家 ID。
 const buyerId=createHash('sha256').update(JSON.stringify(['yike-buyer',shop.id,chatId])).digest('hex').slice(0,40);
 const turns=messages.filter(m=>m&&typeof m.text==='string'&&m.text.trim()).slice(-30).map(m=>({role:m.role==='buyer'?'buyer':'seller',text:clip(m.text,2000)}));
 const body={platform:shop.platform,shop:{id:clip(shop.id,64),name:clip(shop.name,60)},buyer:{id:buyerId,name:clip(buyerName,40)},messages:turns,
  knowledge:knowledge.slice(0,12).map(k=>({title:clip(k.title,80),body:clip(k.body,1500)})).filter(k=>k.title&&k.body),
  products:products.slice(0,20).map(p=>({name:clip(p.name,100),price:clip(p.price,40),id:clip(p.id,40)})).filter(p=>p.name)};
 const res=await fetchImpl(c.origin+'/xt/car-owner/reply',{method:'POST',redirect:'error',signal:AbortSignal.timeout(timeoutMs),
  headers:{'content-type':'application/json','x-car-owner-secret':c.secret},body:JSON.stringify(body)});
 if(!res.ok){const e=new Error(res.status===403?'小途未授权':res.status===404?'小途未开通车主渠道':'小途暂时异常（'+res.status+'）');e.status=res.status;throw e;}
 const data=await res.json();
 if(!data?.ok)throw new Error('小途没有给出回复');
 return {text:clip(data.text,800).trim(),handoff:data.handoff&&typeof data.handoff==='object'?{summary:clip(data.handoff.summary,400)}:null};
}
module.exports={config,enabled,reply,_reset:()=>{cached=null;}};

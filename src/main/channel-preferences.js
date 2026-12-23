'use strict';
// Only typed local workflow preferences. No remote endpoint, credentials or executable text is accepted.
const DEFAULT_WORDS='人工,转人工,投诉,差评,12315,举报,律师,赔偿';
const defaults=Object.freeze({automaticDraft:true,knowledgeRequired:false,ticketCategory:'other',autoReply:false,welcomeEnabled:false,welcome:'',avoidHuman:true,handoffRules:true,handoffWords:DEFAULT_WORDS,fundAuto:false,autoTransfer:false});
const categories=new Set(['other','refund','shipping','address']);
const WELCOME_MAX=200;
function cleanWelcome(v){if(typeof v!=='string')throw Error('欢迎语无效。');const t=v.replace(/\r\n?/g,'\n').trim();if(t.length>WELCOME_MAX||/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(t))throw Error('欢迎语最多 '+WELCOME_MAX+' 字。');return t;}
function cleanWords(v){if(typeof v!=='string')throw Error('转人工触发词无效。');const list=[...new Set(v.normalize('NFKC').split(/[,，、\s]+/u).map(x=>x.trim()).filter(Boolean))];if(list.length>40||list.some(x=>x.length>20))throw Error('触发词最多 40 个，每个不超过 20 字。');return list.join(',');}
function matchHandoff(rules,text){const t=String(text||'').normalize('NFKC');return (rules.handoffWords||'').split(',').find(w=>w&&t.includes(w))||null;}
function read(state={}){const p=state.replyPreferences||{};return {automaticDraft:p.automaticDraft!==false,knowledgeRequired:p.knowledgeRequired===true,ticketCategory:categories.has(p.ticketCategory)?p.ticketCategory:'other',
 autoReply:p.autoReply===true,welcomeEnabled:p.welcomeEnabled===true,welcome:typeof p.welcome==='string'?p.welcome.slice(0,WELCOME_MAX):'',avoidHuman:p.avoidHuman!==false,handoffRules:p.handoffRules!==false,handoffWords:typeof p.handoffWords==='string'?p.handoffWords:DEFAULT_WORDS,fundAuto:p.fundAuto===true,autoTransfer:p.autoTransfer===true,cloud:state.cloud===true};}
function update(state,patch){
 if(!patch||typeof patch!=='object'||Array.isArray(patch)||!Object.keys(patch).length||Object.keys(patch).some(k=>!Object.hasOwn(defaults,k)&&k!=='cloud'))throw Error('无法识别的渠道设置。');
 for(const [key,value] of Object.entries(patch)){
  if(key==='ticketCategory'){if(!categories.has(value))throw Error('无效的渠道设置。');}
  else if(key==='welcome')patch.welcome=cleanWelcome(value);
  else if(key==='handoffWords')patch.handoffWords=cleanWords(value);
  else if(typeof value!=='boolean')throw Error('无效的渠道设置。');
 }
 const next={...read(state),...patch};
 if(next.welcomeEnabled&&!next.welcome)throw Error('请先填写欢迎语，再开启。');
 state.replyPreferences={automaticDraft:next.automaticDraft,knowledgeRequired:next.knowledgeRequired,ticketCategory:next.ticketCategory,autoReply:next.autoReply,welcomeEnabled:next.welcomeEnabled,welcome:next.welcome,avoidHuman:next.avoidHuman,handoffRules:next.handoffRules,handoffWords:next.handoffWords,fundAuto:next.fundAuto,autoTransfer:next.autoTransfer};
 state.cloud=next.cloud;return next;
}
// 接待模式（由现有开关推导，不新增存储字段）：auto 自主接待 / assist AI 辅助 / manual 纯人工。
function modeOf(state={}){const r=state&&state.replyPreferences?read(state):state;return r.autoReply?'auto':(r.automaticDraft===false?'manual':'assist');}
module.exports={defaults,read,update,matchHandoff,modeOf,WELCOME_MAX};

'use strict';
// Only fixed codes, bucketed counts and booleans cross from the shop page into a shareable diagnostic.
// The fields in order: recognized rows, visible rows, selected rows, row identities, exact target rows, visible messages.
// U = unchecked, 0 = none, 1 = one, M = two or more.
// PDD-2 adds pane and per-message ownership (M = partial/conflicting), exact equality between them,
// a reciprocal visible selection link, and pane/request attribute equality (not proof of the request's provenance).
// Do not attach raw errors, URLs, values, text or identifiers.
const rows=Object.freeze({
 ORIGINAL_REF_UNRESOLVED:'旧会话记录没有可核对的官方标识，请到官方后台查看当前会话',
 ROWS_UNRECOGNIZED:'当前页面没有识别到会话列表行，请确认已打开客服会话页',
 ROWS_HIDDEN:'会话列表行不可见，请显示列表再试',
 ACTIVE_ROW_MISSING:'没能从官方列表核对哪条会话已打开；如果聊天已显示，请复制诊断信息',
 ACTIVE_ROWS_MULTIPLE:'当前列表同时显示多条选中会话，请保留一条后再试',
 UNSUPPORTED_ROW:'当前选中行不是可核对的买家会话',
 ROW_ID_MISSING:'当前会话行没有可核对的官方买家标识',
 ROW_IDS_CONFLICT:'当前会话行的官方标识互相冲突',
 ROW_ID_INVALID:'当前会话行的官方标识无效',
 ACTIVE_NOT_REQUESTED:'官方页面当前打开的会话与原记录不同，请核对后再试',
 ROW_ID_DUPLICATED:'同一官方标识出现在多条可见会话行，无法区分',
 TARGET_ROW_MISSING:'没有找到原记录对应的会话行',
 TARGET_ROWS_MULTIPLE:'原记录同时匹配多条会话行'
});
const panes=Object.freeze({
 MESSAGES_NOT_VISIBLE:'当前没有可核对的消息行，请等待消息载入',
 PANE_OWNER_MISSING:'消息区没有可核对的归属标识',
 PANE_OWNER_MISMATCH:'消息区归属与当前会话不一致',
 PANES_AMBIGUOUS:'当前存在多个无法区分的消息区',
 PANE_OLD_MESSAGES:'消息区仍保留先前会话内容，请等待官方页面刷新',
 PANE_NOT_STABLE:'消息区还在更新，请稍后重试'
});
const other=Object.freeze({
 VIEW_NOT_CURRENT:'当前显示的拼多多官方后台尚未连接，或页面已切换。请在本店后台打开会话后重试。',
 VIEW_CHANGED:'当前显示的拼多多页面已切换，请重新打开会话后再试。',
 SHOP_NOT_CONNECTED:'请先在渠道浏览器中登录该店官方后台。',
 OFFICIAL_DRAFT_PRESENT:'已保留官方页面中的草稿，请先处理草稿再重试。',
 ACTIVE_CHANGED:'会话选择已变化，请重新读取。',
 ADAPTER_UNAVAILABLE:'当前官方页面未就绪，请重新打开店铺后台后再试。',
 UNEXPECTED_RESULT:'未能核对这条会话，请刷新官方页面后重试。'
});
const fields=['rows','visible','selected','identities','targets','messages'];
const paneFields=['paneOwner','messageOwner','ownersAgree','selectionLink','requestedMatches'];
const stages=new Set(['HISTORY','BACKGROUND','PREVIEW']);
const scopes=new Set(['SHOP','VISIBLE','NONE','CHANGED']);
const codes=new Set([...Object.keys(rows),...Object.keys(panes),...Object.keys(other)]);
function countChar(n){return n===0?'0':n===1?'1':n===2?'M':'U';}
function diagnostic(stage,scope,value){
 const actualStage=stages.has(stage)?stage:'HISTORY',actualScope=scopes.has(scope)?scope:'NONE';
 const reason=value?.reason,code=codes.has(reason)?reason:'UNEXPECTED_RESULT';
 const parts=[value?.paneChecked===true?'PDD-2':'PDD-1',actualStage,actualScope,code,fields.map(k=>countChar(value?.[k])).join('')];
 if(parts[0]==='PDD-2')parts.push(paneFields.map((k,i)=>{const v=value?.[k];return i>1&&v===2?'U':countChar(v);}).join(''));
 return {code,token:parts.join('|')};
}
function validToken(value){
 if(typeof value!=='string'||value.length>100)return false;
 const m=/^(PDD-[12])\|([A-Z]+)\|([A-Z]+)\|([A-Z_]+)\|([U01M]{6})(?:\|([U01M]{2}[U01]{3}))?$/u.exec(value);
 return !!m&&m[0]===value&&(m[1]==='PDD-2')===!!m[6]&&stages.has(m[2])&&scopes.has(m[3])&&codes.has(m[4]);
}
function readError(stage,scope,value){
 const {code,token}=diagnostic(stage,scope,value);
 let message;
 if(stage==='BACKGROUND'&&scope==='SHOP'&&code!=='ADAPTER_UNAVAILABLE')
  message='官方页面未就绪或不在这条会话，未自动切换。';
 else if(Object.hasOwn(rows,code))message='无法唯一核对买家：'+rows[code]+'。未读取或发送。';
 else if(Object.hasOwn(panes,code))message=(stage==='PREVIEW'?'无法核对消息区：':'尚未确认这条会话的消息区：')+panes[code]+'。未读取或发送。';
 else message=other[code];
 return Error(message+' ['+token+']');
}
module.exports={readError,validToken};

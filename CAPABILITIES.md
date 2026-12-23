# 能力清单（由 scripts/capabilities.js 生成）

> 每个条目对应 vendor 里的一段脚本。`全局` 是它挂在 window 上的入口，`标签` 是它打印的日志，`依赖` 是它需要宿主提供的契约。

## pdd（19 段）

| 脚本 | 大小 | 全局对象 | 日志标签 | 依赖 |
|---|---|---|---|---|
| `040-script.js` | 1517 | — | ,msg:<br>,before:before,msg:<br>,before: | — |
| `041-script.js` | 957 | — | ,status_code:-1,msg: | — |
| `098-window..js` | 1425 | __pddChatUids | 前两个 UID： | — |
| `099-window..js` | 1047 | — | ,index:-1,count:0,currentUid: | 队列 q.next() |
| `100-window..js` | 1430 | — | ,index:-1,count:0,currentUid: | 队列 q.next() |
| `101-window..js` | 1018 | — | — | 队列 q.next() |
| `102-window..js` | 3730 | — | review: | 队列 q.next() |
| `103-window..js` | 1170 | — | — | 队列 q.next() |
| `104-window..js` | 3386 | — | argue: | 队列 q.next() |
| `105-window..js` | 5336 | __zkPddPositionQueue | pending:<br>):{ok:false,reason:<br>)return {ok:false,reason: | 队列 q.next() |
| `106-window..js` | 1931 | — | — | 队列 q.next() |
| `107-window..js` | 486 | — | — | 队列 q.next() |
| `109-window..js` | 2308 | — | ,reason: | 队列 q.next() |
| `110-window..js` | 520 | — | — | 队列 q.next() |
| `111-window..js` | 1715 | — | — | 队列 q.next() |
| `112-window..js` | 5473 | — | +stamp,filtered:load().has(uid+ | 队列 q.next() |
| `117-window..js` | 26655 | — | 。可选：<br>原因匹配到多个，请改传 value：<br>缺少 Amount（单位：元） | XHR、拼多多内部接口 |
| `118-window..js` | 795 | __pddAftersaleCommandState | , message:  | — |
| `127-script.js` | 21317 | — | OK:cached<br>) : <br>【演练】将关闭:  | MutationObserver |

## douyin（18 段）

| 脚本 | 大小 | 全局对象 | 日志标签 | 依赖 |
|---|---|---|---|---|
| `042-script.js` | 793 | — | — | XHR |
| `043-script.js` | 677 | — | — | XHR |
| `059-window..js` | 3023 | __pigeonWebpackRequire | — | pigeon webpack |
| `060-window..js` | 6160 | __pigeonWebpackRequire<br>__zkAqbDiag | ${buyerId}::${name || <br>${buyerId}::${name}<br>${buyerId}:: | pigeon webpack |
| `061-window..js` | 2487 | — | 已发送无刷新会话切换： | XHR |
| `062-window..js` | 5254 | — | ,source:<br>,selector: | pigeon webpack |
| `063-window..js` | 2517 | — | ,selector: | pigeon webpack |
| `064-window..js` | 2381 | — | ,selector: | pigeon webpack |
| `065-window..js` | 1548 | — | ,selector:<br>)return {ok:false,reason: | pigeon webpack |
| `066-window..js` | 1632 | — | };return {ok:true,reason:<br>,selector: | pigeon webpack |
| `067-window..js` | 4572 | __pigeonWebpackRequire<br>__zkDdPositionQueue | ,selector: | pigeon webpack |
| `068-window..js` | 880 | — | — | — |
| `071-window..js` | 1232 | — | — | pigeon webpack |
| `072-window..js` | 316 | — | — | pigeon webpack |
| `079-window..js` | 2559 | — | ,key:<br>,cache:null,lastAll: | — |
| `080-script.js` | 2469 | — | — | — |
| `081-window..js` | 2195 | __zkDd<br>__zkDdOk | +(m&&m.store?1:0)+<br>+(m&&m.im?1:0)+ | — |
| `092-window..js` | 912 | __ddRemark | ,credentials:<br>,headers:{ | — |

## xhs（6 段）

| 脚本 | 大小 | 全局对象 | 日志标签 | 依赖 |
|---|---|---|---|---|
| `028-qf.js` | 1699 | __qfJarvisIm<br>__zhikeXhsImSdk | — | — |
| `029-window..js` | 8430 | __qfJarvisIm<br>__zhikeXhsSessionQueue | ,status:<br>,map:{},error:<br>),error:st.error|| | — |
| `033-script.js` | 412 | — | — | XHR |
| `035-window..js` | 2255 | __zhikeQianfanTransferLast | — | — |
| `046-window..js` | 2816 | __codexXhsStaffStatusResult | ,status:<br>,http:0,msg:<br>,raw: | — |
| `152-window..js` | 2238 | __zhikeVideoPinia | — | — |

## kuaishou（3 段）

| 脚本 | 大小 | 全局对象 | 日志标签 | 依赖 |
|---|---|---|---|---|
| `045-window..js` | 2168 | __codexKsStatusResult | ,error_msg:<br>,hasFalcon:0,raw:<br>)?1:0;params.set( | — |
| `052-window..js` | 7378 | __zhikeKuaishouSessionQueue | +exact:<br>::active:<br>};}return {ok:false,reason: | — |
| `135-window..js` | 812 | __zhikeLoginCaptureKs | opacity: 1; | — |

## taobao（2 段）

| 脚本 | 大小 | 全局对象 | 日志标签 | 依赖 |
|---|---|---|---|---|
| `116-window..js` | 3029 | __pddChangeAddressState | , stage: <br>, message: <br>修改地址失败: | XHR、拼多多内部接口 |
| `119-window..js` | 686 | — | — | XHR、拼多多内部接口 |

## jd（2 段）

| 脚本 | 大小 | 全局对象 | 日志标签 | 依赖 |
|---|---|---|---|---|
| `012-window..js` | 2904 | __jdListSnap<br>__jdPendingDiagnostics<br>__jdPendingQueue | ERR: | — |
| `015-window..js` | 160 | — | )):{ok:false,reason: | — |

## wechat（2 段）

| 脚本 | 大小 | 全局对象 | 日志标签 | 依赖 |
|---|---|---|---|---|
| `146-script.js` | 1302 | — | — | — |
| `151-window..js` | 5976 | __zhikeVideoPinia<br>__zhikeVideoSessionQueue | pending:<br>),method:<br>};}return {ok:false,reason: | — |

## common（69 段）

| 脚本 | 大小 | 全局对象 | 日志标签 | 依赖 |
|---|---|---|---|---|
| `004-script.js` | 813 | — | — | — |
| `005-window..js` | 1622 | — | ).replace(/:im\.customer:/g,<br>,inline:<br>ERR: | — |
| `006-script.js` | 523 | — | — | — |
| `007-script.js` | 535 | — | — | — |
| `008-script.js` | 773 | — | — | — |
| `009-script.js` | 1078 | — | — | — |
| `010-script.js` | 1749 | — | , inline:  | — |
| `011-script.js` | 1112 | — | ERR:no-refresh<br>OK:clicked | — |
| `014-window..js` | 427 | — | — | — |
| `016-script.js` | 1264 | — | — | — |
| `017-script.js` | 2192 | — | ,inline:<br>ERR:nopanel<br>ERR:noinput | — |
| `018-script.js` | 520 | — | — | — |
| `021-window..js` | 659 | __jdSendResult | ERR:no-customer<br>,status:<br>ERR:createMessage-null | — |
| `022-window..js` | 1192 | __jdOrigInputClick<br>__jdBlockedClick<br>__jdRestoreClick<br>__jdRestoreTimer | ERR:no-foot<br>ERR:no-tool:<br>ERR:no-such-tool | — |
| `023-window..js` | 1325 | __jdMediaB64 | ERR:no-input<br>ERR:no-data<br>,{bubbles:true}));return  | — |
| `024-script.js` | 1026 | — | — | — |
| `025-script.js` | 1134 | — | — | — |
| `026-script.js` | 493 | — | authToken:<br>|accessToken:<br>|bUserId: | — |
| `030-window..js` | 768 | __zhikeQianfanSwitch | — | — |
| `031-qf.js` | 5452 | — | ,reason:<br>,activeCid:activeCid||<br>,name:r=== | — |
| `034-script.js` | 920 | — | — | — |
| `036-script.js` | 896 | — | — | — |
| `037-script.js` | 1515 | — | ,{key:<br>,code: | — |
| `049-window..js` | 2478 | __codexSphKfStatusResult | ,raw:<br>,credentials:<br>,cache: | — |
| `051-window..js` | 6072 | __codexTgcStatusResult | ,directErrorCode:<br>,requestPending:0,degradeReason:<br>,final:null,http:0,msg: | — |
| `053-script.js` | 1814 | — | — | — |
| `055-window..js` | 3210 | — | — | — |
| `056-script.js` | 902 | — | .ant-table-cell:first-child | — |
| `057-script.js` | 622 | — | — | — |
| `058-window..js` | 498 | — | — | — |
| `073-window..js` | 3315 | — | , inline: <br>已真实点击店铺行:<br>没有找到店铺: | — |
| `076-script.js` | 3601 | — | , inline:  | — |
| `082-script.js` | 2477 | — | ,last:<br>,from:<br>,count:0,filter: | — |
| `083-script.js` | 2544 | — | ,{bubbles:true}));return  | — |
| `084-script.js` | 421 | — | — | — |
| `087-script.js` | 1930 | — | color:#0a0 | — |
| `088-script.js` | 602 | — | — | — |
| `089-script.js` | 559 | — | — | — |
| `090-script.js` | 1268 | — | label:nth-child(6)<br>|filled: | — |
| `093-script.js` | 412 | — | — | — |
| `094-script.js` | 518 | — | — | — |
| `095-script.js` | 411 | — | — | — |
| `108-script.js` | 828 | — | — | — |
| `113-script.js` | 572 | — | — | — |
| `114-window..js` | 1292 | __pddAddressResult | — | — |
| `115-script.js` | 3228 | — | , inline:  | — |
| `120-window..js` | 6833 | __zhikeLittlePayState | , message: <br>, errorCode: <br>, orderSn:  | — |
| `121-window..js` | 637 | — | — | — |
| `122-script.js` | 430 | — | — | — |
| `124-script.js` | 1070 | — | — | — |
| `125-script.js` | 1061 | — | — | — |
| `126-script.js` | 488 | — | — | — |
| `130-window..js` | 4336 | __zhikeQianfanBridgeLite | tab:getAllLogin<br>,osVersion:<br>,platform: | csBridge |
| `131-script.js` | 1137 | — | — | — |
| `132-window..js` | 578 | __zhikeLoginCapturePdd | — | — |
| `133-window..js` | 1555 | __zhikeLoginCaptureDy | ,keepalive:true,mode: | — |
| `134-window..js` | 483 | __zhikeLoginCaptureJd | — | — |
| `136-window..js` | 450 | — | — | — |
| `137-window..js` | 2969 | — | tab:getAllLogin<br>,osVersion:<br>,platform: | csBridge |
| `138-window..js` | 6090 | __zhikeTgcApi<br>__zhikeTgcApiReady<br>__zhikeTgcApiVersion | ,raw:x.responseText||<br>,q,{input:{types:[<br>],state: | XHR |
| `139-window..js` | 1335 | __zkDownloadToastId<br>__zkDownloadActiveName<br>__zkDownloadToastUpdatedAt | — | — |
| `140-window..js` | 593 | — | — | — |
| `144-script.js` | 822 | — | — | — |
| `145-window..js` | 919 | — | — | — |
| `147-script.js` | 785 | — | — | — |
| `148-script.js` | 554 | — | — | — |
| `150-script.js` | 876 | — | — | — |
| `153-window..js` | 2246 | __zhikeVideoPinia | — | — |
| `154-window..js` | 660 | — | — | — |

共 121 段；跳过 5 段（原型/窗口劫持）。
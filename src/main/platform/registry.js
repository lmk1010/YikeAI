'use strict';
const path=require('node:path'),{pathToFileURL}=require('node:url');
const mockUrl=()=>pathToFileURL(path.join(__dirname,'../../../fixtures/pdd-mock.html')).href;

/**
 * 平台入口。url 用官方登录/工作台地址，domain 用于导航白名单。
 * 改动这里的 URL 前先在渠道窗口实测能打开，否则会被 allowedTop 拦掉。
 */
const platforms={
 pdd:{name:'拼多多',url:'https://mms.pinduoduo.com/chat-merchant/',domain:'pinduoduo.com'},
 douyin:{name:'抖音小店',url:'https://fxg.jinritemai.com/login/common',domain:'jinritemai.com'},
 xsd:{name:'抖音小时达',url:'https://jsls.jinritemai.com/im/shop/main/workspace',domain:'jinritemai.com'},
 xhs:{name:'小红书',url:'https://ark.xiaohongshu.com/login',domain:'xiaohongshu.com'},
 kuaishou:{name:'快手小店',url:'https://s.kwaixiaodian.com/',domain:'kwaixiaodian.com'},
 taobao:{name:'淘宝／千牛',url:'https://qn.taobao.com/home.htm',domain:'taobao.com'},
 // 直接进咚咚工作台（客服消息页）；未登录时它会跳京东登录页，登录后回到这里。
 jd:{name:'京东／京麦',url:'https://dongdong.jd.com/',domain:'jd.com'},
 wechat:{name:'微信小店',url:'https://channels.weixin.qq.com/platform',domain:'weixin.qq.com'}
};
for(const [id,p] of Object.entries(platforms))Object.assign(p,{id,mockUrl});
module.exports=platforms;

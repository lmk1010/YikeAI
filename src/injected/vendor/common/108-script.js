/*
 * vendor: 来自智客AI v3.0.75 的注入脚本（逆向提取，仅内部研究用）
 * 原始片段: 108-script.js (828 字符)
 * 分组: common
 * 由 scripts/vendorize.js 自动导入，请勿手工修改。
 */
setTimeout(function(){
    // 第一步：商品推荐
    let c = Array.from(document.querySelectorAll('li.bar-item')).find(t=>t.innerText.trim()==='商品推荐');
    c&&c.click();
    setTimeout(function(){
        // 第二步：浏览足迹
        let d = Array.from(document.querySelectorAll('div.one-category')).find(t=>t.innerText.trim()==='浏览足迹');
        d&&d.click();
        setTimeout(function(){
            // 第三步：最新订单
            let a = Array.from(document.querySelectorAll('li.bar-item')).find(t=>t.innerText.trim()==='最新订单');
            a&&a.click();
            setTimeout(function(){
                // 第四步：个人订单
                let b = Array.from(document.querySelectorAll('li.order-panel-second-bar')).find(t=>t.innerText.trim()==='个人订单');
                b&&b.click();
            },400);
        },400);
    },400);
},400)
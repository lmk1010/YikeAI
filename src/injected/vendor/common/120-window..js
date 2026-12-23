/*
 * vendor: 来自智客AI v3.0.75 的注入脚本（逆向提取，仅内部研究用）
 * 原始片段: 120-window..js (6833 字符)
 * 分组: common
 * 由 scripts/vendorize.js 自动导入，请勿手工修改。
 */
(async function(){
    var id = 'lp-' + Date.now() + '-' + Math.floor(Math.random() * 100000);
    var state = { id: id, status: 'running', message: '', errorCode: '', orderSn: '__ORDER__', amount: '__AMOUNT__' };
    window.__zhikeLittlePayState = state;
    function sleep(ms){ return new Promise(function(r){ setTimeout(r, ms); }); }
    function visible(el){
        if(!el) return false;
        var r = el.getBoundingClientRect();
        var s = getComputedStyle(el);
        return r.width > 0 && r.height > 0 && s.display !== 'none' && s.visibility !== 'hidden' && s.opacity !== '0';
    }
    function text(el){ return String((el && (el.innerText || el.textContent)) || '').replace(/\s+/g, ' ').trim(); }
    function all(sel, root){ return Array.from((root || document).querySelectorAll(sel)).filter(visible); }
    function exact(root, labels){
        if(!root) return false;
        var nodes = Array.from(root.querySelectorAll('button, .el-button, [role="button"], span')).filter(visible);
        for(var i=0;i<labels.length;i++){
            for(var j=0;j<nodes.length;j++){ if(text(nodes[j])===labels[i]){ nodes[j].click(); return true; } }
        }
        return false;
    }
    function findOrderDialog(){ return all('.el-dialog').filter(function(el){ return text(el).indexOf('选择打款订单') >= 0 && el.querySelector('.order-item'); })[0] || null; }
    function findPayDialog(){ return all('.el-dialog').filter(function(el){ return text(el).indexOf('打款金额') >= 0 && el.querySelector('input, textarea'); })[0] || null; }
    function findPermissionBox(){ return all('.el-message-box').filter(function(el){ var t=text(el); return t.indexOf('没有店铺管理员权限') >= 0 || t.indexOf('客服配额中进行货款打款额度授权') >= 0; })[0] || null; }
    function closePay(){
        var pay=findPayDialog();
        if(pay){ var footer=pay.querySelector('.dialog-footer'); if(!exact(footer,['取消','取 消'])){ var c=pay.querySelector('.el-dialog__headerbtn, .el-icon-close'); if(c)c.click(); } }
    }
    function fail(code,msg){ state.status='failed'; state.errorCode=code; state.message=msg; }
    function success(msg){ state.status='success'; state.message=msg; }
    async function waitFor(fn, timeout){
        var end=Date.now()+timeout;
        while(Date.now()<end){ var hit=fn(); if(hit) return hit; await sleep(300); }
        return null;
    }
    try{
        var orderDialog=findOrderDialog();
        if(!orderDialog){
            var payButton=all('.centerTools .text-btn').filter(function(el){ return text(el)==='小额打款'; })[0];
            if(!payButton){ payButton=all('span,button,div').filter(function(el){ return text(el)==='小额打款'; }).sort(function(a,b){ var x=a.getBoundingClientRect(), y=b.getBoundingClientRect(); return x.width*x.height-y.width*y.height; })[0]; }
            if(!payButton) throw new Error('没有找到小额打款按钮');
            payButton.click();
            orderDialog=await waitFor(findOrderDialog, 15000);
        }
        if(!orderDialog) throw new Error('没有出现选择打款订单弹窗');
        var items=all('.order-item',orderDialog);
        var target=items.filter(function(el){ return text(el).indexOf('__ORDER__') >= 0; })[0];
        if(!target) throw new Error('订单列表没有目标订单号');
        var select=target.querySelector('.btn-select') || target.querySelector('.button-input-secondary') || target;
        select.click();
        var pay=await waitFor(findPayDialog, 15000);
        if(!pay) throw new Error('没有打开小额打款表单');
        var typeMap={Freight:'补运费',freight:'补运费','补运费':'补运费',difference:'补差价','补差价':'补差价',other:'其他','其他':'其他'};
        var typeText=typeMap['__TYPE__'] || '__TYPE__' || '其他';
        var radios=all('.el-radio',pay);
        var radio=radios.filter(function(el){ return text(el).indexOf(typeText) >= 0; })[0];
        if(!radio) throw new Error('没有找到打款类型');
        radio.click();
        var formItems=Array.from(pay.querySelectorAll('.el-form-item'));
        var amountItem=formItems.filter(function(el){ return text(el).indexOf('打款金额') >= 0; })[0];
        var amountInput=amountItem && amountItem.querySelector('input');
        if(!amountInput) throw new Error('没有找到打款金额输入框');
        var inputSetter=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set;
        inputSetter.call(amountInput,'__AMOUNT__');
        amountInput.dispatchEvent(new Event('input',{bubbles:true}));
        amountInput.dispatchEvent(new Event('change',{bubbles:true}));
        amountInput.focus(); amountInput.blur();
        var remarkItem=formItems.filter(function(el){ return text(el).indexOf('给消费者留言') >= 0; })[0];
        var remarkInput=remarkItem && remarkItem.querySelector('textarea');
        if(remarkInput){ var taSetter=Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value').set; taSetter.call(remarkInput,'__REMARK__'); remarkInput.dispatchEvent(new Event('input',{bubbles:true})); remarkInput.dispatchEvent(new Event('change',{bubbles:true})); }
        await sleep(400);
        if(String(amountInput.value) !== '__AMOUNT__') throw new Error('打款金额没有写入');
        var footer=pay.querySelector('.dialog-footer');
        if(!exact(footer,['确认'])) throw new Error('没有找到确认按钮');
        var handled={};
        for(var i=0;i<50;i++){
            await sleep(400);
            var permission=findPermissionBox();
            if(permission){
                exact(permission,['取消','关闭']);
                closePay();
                fail('NO_STORE_ADMIN_PERMISSION','当前账号没有店铺管理员权限');
                state.closed=true;
                return;
            }
            var visibleText=all('button,.el-button,[role="button"],span').map(text);
            if(visibleText.some(function(t){return t.indexOf('手机验证')>=0;})){ fail('SMS_REQUIRED','需要人工输入手机验证码'); return; }
            if(visibleText.some(function(t){return t.indexOf('账户余额不足')>=0 || t.indexOf('微信充值')>=0 || t.indexOf('去充值')>=0;})){ closePay(); fail('RECHARGE_REQUIRED','账户余额不足，需要充值'); state.closed=true; return; }
            if(!handled.continue && visibleText.indexOf('继续提交')>=0){ var cb=all('button,.el-button,[role="button"],span').filter(function(el){return text(el)==='继续提交';})[0]; if(cb){cb.click();handled.continue=true;continue;} }
            if(!handled.confirm && visibleText.indexOf('确认打款')>=0){ var db=all('button,.el-button,[role="button"],span').filter(function(el){return text(el)==='确认打款';})[0]; if(db){db.click();handled.confirm=true;continue;} }
            var ok=all('.el-message--success').filter(function(el){return text(el).indexOf('已发起小额打款申请')>=0;})[0];
            if(ok){ success('已发起小额打款申请'); return; }
            if(!findPayDialog()){ success('小额打款流程已结束'); return; }
        }
        fail('SUBMIT_TIMEOUT','等待小额打款结果超时');
    }catch(e){ fail('ACTION_ERROR',String(e && e.message || e)); }
})()
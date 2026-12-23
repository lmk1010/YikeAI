/*
 * vendor: 来自智客AI v3.0.75 的注入脚本（逆向提取，仅内部研究用）
 * 原始片段: 116-window..js (3029 字符)
 * 分组: taobao
 * 由 scripts/vendorize.js 自动导入，请勿手工修改。
 */
(async function(){
    var payload = __PAYLOAD__;
    var uid = Number('__UID__');
    var state = { status: 'running', stage: 'init', message: '', orderSn: payload.order_sn };
    window.__pddChangeAddressState = state;
    function sleep(ms){ return new Promise(function(r){ setTimeout(r, ms); }); }
    async function post(url, body){
        var response = await fetch(url, {
            method: 'POST',
            credentials: 'include',
            headers: {
                'Accept': 'application/json, text/plain, */*',
                'Content-Type': 'application/json;charset=UTF-8',
                'X-Requested-With': 'XMLHttpRequest'
            },
            body: JSON.stringify(body)
        });
        var raw = await response.text();
        var data = {};
        try { data = JSON.parse(raw || '{}'); } catch (e) { data = { raw: raw }; }
        if (!response.ok) throw new Error('HTTP ' + response.status + ':' + raw.slice(0, 300));
        return { data: data, raw: raw };
    }
    try {
        state.stage = 'update';
        var updateResult = await post('/pasta/order/updateAddress', payload);
        if (!updateResult.data || updateResult.data.success !== true) {
            throw new Error('修改地址失败:' + updateResult.raw.slice(0, 500));
        }
        state.stage = 'confirm';
        var confirmResult = await post('/latitude/order/addressConfirm/send', {
            uid: uid,
            update: true,
            orderSn: payload.order_sn
        });
        if (!confirmResult.data || confirmResult.data.success !== true || confirmResult.data.result !== true) {
            throw new Error('地址已修改，但发送买家确认卡失败:' + confirmResult.raw.slice(0, 500));
        }
        state.stage = 'verify';
        var detailBody = {
            order_sn: payload.order_sn,
            receiver_info: ['mobile', 'name', 'address'],
            biz_code: 'chat',
            scene_code: 'mall_customer_wait_shipping_sign'
        };
        var verified = false;
        var detailResult = null;
        for (var i = 0; i < 4; i++) {
            detailResult = await post('/fopen/order/detail', detailBody);
            var detail = detailResult.data && detailResult.data.result;
            if (detail && Number(detail.province_id) === Number(payload.province_id) && Number(detail.city_id) === Number(payload.city_id) && Number(detail.district_id) === Number(payload.district_id)) {
                verified = true;
                break;
            }
            await sleep(500);
        }
        if (!verified) throw new Error('地址已修改、确认卡已发送，但回读校验失败');
        state.status = 'success';
        state.stage = 'done';
        state.message = '修改地址成功并已发送买家确认卡';
        state.updateResult = updateResult.data;
        state.confirmResult = confirmResult.data;
        state.detailResult = detailResult && detailResult.data;
    } catch (e) {
        state.status = 'failed';
        state.message = String(e && e.message || e);
    }
})()
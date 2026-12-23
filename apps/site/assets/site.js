/* 易客官网：菜单、联系方式与备案号、价格表与算力估算、产品页目录高亮。只用 textContent 写入。 */
(function () {
  'use strict';
  var C = window.YIKE_SITE || {};
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  function el(tag, cls, text) { var n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; }
  var fmt = function (n) { return typeof n === 'number' ? n.toLocaleString('zh-CN') : String(n); };

  // 手机菜单
  var top = $('.top'), btn = $('.menu-btn');
  if (top && btn) btn.addEventListener('click', function () {
    var open = top.classList.toggle('open'); btn.setAttribute('aria-expanded', open ? 'true' : 'false');
  });

  // 联系方式：没有填写时保留页面里的「即将公布」
  var ct = C.contact || {}, rows = [['邮箱', ct.email], ['电话', ct.phone], ['微信', ct.wechat], ['时间', ct.hours]].filter(function (r) { return r[1]; });
  $$('[data-contact]').forEach(function (box) {
    if (!rows.length) return;
    var dl = el('dl');
    rows.forEach(function (r) { var d = el('div'); d.appendChild(el('dt', null, r[0])); d.appendChild(el('dd', null, r[1])); dl.appendChild(d); });
    var pending = $('.pending', box); if (pending) pending.replaceWith(dl); else box.appendChild(dl);
  });
  var icp = $('#icp'); if (icp && C.icp) { icp.textContent = C.icp; icp.hidden = false; }

  // 价格表
  var table = $('#plans');
  if (table && C.plans) {
    var cycle = 'month';
    var render = function () {
      table.textContent = '';
      var cg = el('colgroup'); cg.appendChild(el('col', 'first')); C.plans.forEach(function () { cg.appendChild(el('col')); }); table.appendChild(cg);
      var thead = el('thead'), hr = el('tr'); hr.appendChild(el('th'));
      C.plans.forEach(function (p) {
        var th = el('th', p.recommend ? 'rec' : ''); th.scope = 'col';
        var name = el('div', 'pname', p.name); if (p.recommend) name.appendChild(el('span', 'tag tag-ok', '推荐'));
        th.appendChild(name); th.appendChild(el('div', 'pfor', p.for));
        var price = el('div', 'price'), sub = el('div', 'price-sub');
        if (p.month == null) { price.textContent = p.priceText; if (p.priceSub && /^\//.test(p.priceSub)) price.appendChild(el('small', null, p.priceSub)); else sub.textContent = p.priceSub || ''; }
        else if (cycle === 'month') { price.textContent = '¥' + fmt(p.month); price.appendChild(el('small', null, '/ 月')); sub.textContent = '年付 ¥' + fmt(Math.round(p.month * 12 * C.yearly)) + ' / 年'; }
        else { price.textContent = '¥' + fmt(Math.round(p.month * C.yearly)); price.appendChild(el('small', null, '/ 月')); sub.textContent = '按年付 ¥' + fmt(Math.round(p.month * 12 * C.yearly)) + '，原价 ¥' + fmt(p.month) + ' / 月'; }
        th.appendChild(price); th.appendChild(sub);
        var a = el('a', 'btn ' + (p.recommend ? 'btn-primary' : 'btn-line'), p.cta); a.href = '#contact'; th.appendChild(a);
        hr.appendChild(th);
      });
      thead.appendChild(hr); table.appendChild(thead);
      var tb = el('tbody');
      C.rows.forEach(function (r) {
        var tr = el('tr');
        if (r.group) { tr.className = 'group'; var g = el('th', null, r.group); g.scope = 'rowgroup'; tr.appendChild(g); C.plans.forEach(function () { tr.appendChild(el('td')); }); tb.appendChild(tr); return; }
        var th = el('th', null, r.name); th.scope = 'row'; tr.appendChild(th);
        C.plans.forEach(function (p, i) {
          var v = r.key ? p[r.key] : r.vals[i], td = el('td', p.recommend ? 'rec' : '');
          if (v === true) { td.appendChild(el('span', 'yes', '✓')); td.lastChild.setAttribute('aria-label', '包含'); }
          else if (v === false) { td.appendChild(el('span', 'no', '—')); td.lastChild.setAttribute('aria-label', '不包含'); }
          else { td.textContent = fmt(v) + (typeof v === 'number' && r.unit ? ' ' + r.unit : ''); if (r.big) td.classList.add('big'); }
          tr.appendChild(td);
        });
        tb.appendChild(tr);
      });
      table.appendChild(tb);
      // 手机：每个套餐一段，避免横向滚动的宽表
      var m = $('#plans-m');
      if (m) {
        m.textContent = '';
        var common = C.rows.filter(function (r) { return !r.group && !r.key && r.vals.every(function (v) { return v === true; }); });
        if (common.length) m.appendChild(el('p', 'pm-common', '所有套餐都包含：' + common.map(function (r) { return r.name; }).join('、') + '。'));
        C.plans.forEach(function (p, i) {
          var sec = el('section', 'pm' + (p.recommend ? ' rec' : '')), hd = el('div', 'pm-head');
          var nm = el('h3', 'pname', p.name); if (p.recommend) nm.appendChild(el('span', 'tag tag-ok', '推荐')); hd.appendChild(nm);
          var th = $$('th', table.tHead)[i + 1]; hd.appendChild(th.querySelector('.price').cloneNode(true)); hd.appendChild(th.querySelector('.price-sub').cloneNode(true));
          sec.appendChild(hd);
          var dl = el('dl');
          C.rows.forEach(function (r) {
            if (r.group) return;
            var v = r.key ? p[r.key] : r.vals[i];
            if (v === false || common.indexOf(r) >= 0) return;
            var row = el('div'); row.appendChild(el('dt', null, r.name));
            row.appendChild(el('dd', null, v === true ? '✓' : fmt(v) + (typeof v === 'number' && r.unit ? ' ' + r.unit : ''))); dl.appendChild(row);
          });
          sec.appendChild(dl);
          var a = el('a', 'btn ' + (p.recommend ? 'btn-primary' : 'btn-line'), p.cta); a.href = '#contact'; sec.appendChild(a);
          m.appendChild(sec);
        });
      }
    };
    render();
    $$('.bill button').forEach(function (b) {
      b.addEventListener('click', function () {
        cycle = b.dataset.cycle; $$('.bill button').forEach(function (x) { x.setAttribute('aria-pressed', x === b ? 'true' : 'false'); }); render();
      });
    });
    var yr = $('#yearly-off'); if (yr) yr.textContent = (Math.round(C.yearly * 100) / 10) + ' 折';
  }

  // 算力规则表
  var rate = $('#rate');
  if (rate && C.points) {
    C.points.forEach(function (p) {
      var tr = el('tr'), td = el('td'); td.appendChild(el('b', null, p.name)); td.appendChild(el('div', 'note', p.desc)); tr.appendChild(td);
      tr.appendChild(el('td', p.cost ? '' : 'zero', p.cost ? '计 ' + p.cost + ' 次' : '不扣算力')); rate.appendChild(tr);
    });
  }
  var addons = $('#addons');
  if (addons && C.addons) {
    C.addons.forEach(function (a) {
      var tr = el('tr'); tr.appendChild(el('td', null, a.name)); var p = el('td', 'p', '¥' + a.price); p.appendChild(el('span', 'note', ' ' + a.unit)); tr.appendChild(p); tr.appendChild(el('td', 'note', a.note)); addons.appendChild(tr);
    });
  }

  // 算力估算：每日买家 × 每位回复轮次 × 30，图片消息按识图单价
  var calc = $('#calc');
  if (calc && C.points) {
    var cost = {}; C.points.forEach(function (p) { cost[p.id] = p.cost; });
    var paid = (C.plans || []).filter(function (p) { return typeof p.perMonth === 'number'; });
    var upd = function () {
      var buyers = Math.max(0, +$('#c-buyers').value || 0), turns = Math.max(0, +$('#c-turns').value || 0), img = Math.min(100, Math.max(0, +$('#c-img').value || 0)) / 100;
      var n = buyers * turns * 30, pts = Math.round(n * cost.reply + n * img * cost.image + buyers * 30 * (cost.welcome || 0));
      $('#c-res').textContent = fmt(pts);
      var fit = paid.filter(function (p) { return p.points >= pts; })[0];
      $('#c-fit').textContent = fit ? '建议：' + fit.name + '（' + fit.power + '）' : '用量很大：定制版或叠加算力包';
    };
    $$('input', calc).forEach(function (i) { i.addEventListener('input', upd); }); upd();
  }

  // 产品页目录高亮
  var toc = $$('.subnav a');
  if (toc.length && 'IntersectionObserver' in window) {
    var map = {}; toc.forEach(function (a) { map[a.getAttribute('href').slice(1)] = a; });
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (e) { if (e.isIntersecting) { toc.forEach(function (a) { a.classList.remove('on'); }); var a = map[e.target.id]; if (a) a.classList.add('on'); } });
    }, { rootMargin: '-30% 0px -60% 0px' });
    Object.keys(map).forEach(function (id) { var s = document.getElementById(id); if (s) io.observe(s); });
  }

  // 首屏：气泡关键词轮换（减少动态效果时不轮换）
  var bt = $('.bubble-t');
  if (bt && !(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches)) {
    var words = (bt.getAttribute('data-words') || '').split(',').filter(Boolean), wi = 0;
    if (words.length > 1) setInterval(function () {
      bt.classList.add('out');
      setTimeout(function () { wi = (wi + 1) % words.length; bt.textContent = words[wi]; bt.classList.remove('out'); }, 280);
    }, 2600);
  }
  // 首屏：产品页签（键盘左右切换）
  var tabs = $$('.ptabs [role=tab]');
  function pick(t, focus) {
    tabs.forEach(function (x) { var on = x === t; x.setAttribute('aria-selected', on ? 'true' : 'false'); x.tabIndex = on ? 0 : -1; var p = document.getElementById(x.getAttribute('aria-controls')); if (p) p.hidden = !on; });
    if (focus) t.focus();
  }
  tabs.forEach(function (t, i) {
    t.addEventListener('click', function () { pick(t); });
    t.addEventListener('keydown', function (e) { var d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0; if (d) { e.preventDefault(); pick(tabs[(i + d + tabs.length) % tabs.length], true); } });
  });

  // 顶栏：滚动后加轻阴影
  var top = $('.top');
  if (top) { var onS = function () { top.classList.toggle('scrolled', window.scrollY > 8); }; window.addEventListener('scroll', onS, { passive: true }); onS(); }
  // 滚动浮现：区块标题、截图、要点依次出现（不支持 IO 或减少动态时直接显示）
  var rm = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!rm && 'IntersectionObserver' in window) {
    var targets = $$('main section .sec-head, main section .stage, main section .feats > *, main section .stats > *, main section .logos > *, main section .table-box, main section .plans-box, main section .shot:not(.hero2 .shot)');
    targets.forEach(function (t, i) { t.classList.add('reveal'); t.style.transitionDelay = ((i % 4) * 70) + 'ms'; });
    var ro = new IntersectionObserver(function (es) { es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('in'); ro.unobserve(e.target); } }); }, { rootMargin: '0px 0px -8% 0px' });
    targets.forEach(function (t) { ro.observe(t); });
  }
})();

(function () {
  'use strict';
  var TRADERS = window.WB_TRADERS || [];
  var GUIDE = window.WB_MODEL_ADD_GUIDE || { steps: [], note: '' };
  var MODES = window.WB_MODES || [];
  var $ = function (s) { return document.querySelector(s); };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]; }); };

  function modeOf(p) {
    return (p.modeIds || []).map(function (id) {
      return MODES.filter(function (m) { return m.id === id; })[0];
    }).filter(Boolean);
  }
  function renderGuide() {
    var el = $('#modelGuide');
    if (!el) return;
    el.innerHTML = GUIDE.steps.map(function (s, i) {
      return '<div class="cf"><b>' + String(i + 1).padStart(2, '0') + ' / ' +
        ['语料', '提炼', '档案', '配置', '验证'][i] + '</b><span>' + esc(s) + '</span></div>';
    }).join('') + '<div class="guide-note">' + esc(GUIDE.note) + '</div>';
  }
  function renderIntro(p) {
    var el = $('#modelIntro'), badge = $('#modelBadge');
    if (!p) {
      badge.textContent = '未选择';
      el.innerHTML = '<div class="model-hint">从上方下拉框选择交易者档案。一个交易者对应一个选股模式：展示从公开发帖中学到的决策闭环、量化映射、原文依据与能力边界；模式内的观察视角只是同一套规则的筛选角度。</div>';
      $('#modelProfile').innerHTML = '';
      return;
    }
    badge.textContent = p.badge;
    var modes = modeOf(p);
    el.innerHTML = '<div class="mi-title">' + esc(p.name) + '</div>' +
      '<div class="mi-meta">语料 / 来源：' + esc(p.corpus) + '　·　' + esc(p.source) + '</div>' +
      '<p>' + esc(p.summary) + '</p>' +
      (modes.length ? '<div class="mi-modes">对应选股模式：' + modes.map(function (m) {
        return '<span class="chip">' + esc(m.name) + '</span>';
      }).join('') + '</div>' : '') +
      (modes.length && modes[0].views ? '<div class="mi-modes">内含观察视角：' + modes[0].views.map(function (v) {
        return '<span class="chip">' + esc(v.name) + '</span>';
      }).join('') + '　（共用同一综合分）' + '</div>' : '');
  }
  function renderProfile(p) {
    var box = $('#modelProfile');
    if (!p) { box.innerHTML = ''; return; }
    var isTrader = p.type === 'trader';
    var html = '<div class="panel"><div class="panel-head"><h3>决策闭环</h3><span class="muted">' +
      (isTrader ? '先判周期，再决定出不出手' : '口径 → 阈值 → 权重 → 结果') + '</span></div><div class="flow-big">' +
      (p.flow || []).map(function (f, i) {
        return '<div class="fb"><b>' + (i + 1) + '</b><h4>' + esc(f.t) + '</h4><p>' + esc(f.d) + '</p></div>';
      }).join('') + '</div></div>';
    html += '<div class="panel"><div class="panel-head"><h3>量化映射表</h3><span class="muted">规则 → 代码条件 → ' +
      (isTrader ? '原文依据' : '口径说明') + '</span></div><div class="rule-table">' +
      (p.rules || []).map(function (r) {
        return '<div class="rule-row"><div class="rk">' + esc(r.k) + '</div><div class="rv">' + esc(r.v) + '</div><div class="rq">' + esc(r.q) + '</div></div>';
      }).join('') + '</div></div>';
    var nodeRules = window.WB_NODES && window.WB_NODES.rules;
    if (isTrader && nodeRules && nodeRules.length) {
      html += '<div class="panel"><div class="panel-head"><h3>进出场节点</h3><span class="muted">分数只决定看谁，节点决定何时进出 · 日线可量化代理</span></div>' +
        '<p style="font-size:12px;color:var(--dim);margin-bottom:12px">' + esc((MODES[0] || {}).scoreNote || '') + '</p><div class="rule-table">' +
        nodeRules.map(function (r) {
          return '<div class="rule-row"><div class="rk">' + esc(r.type + ' · ' + r.k) + '</div><div class="rv">' + esc(r.v) + '<br><span style="color:var(--amber)">→ ' + esc(r.a) + '</span></div><div class="rq">' + esc(r.q) + '</div></div>';
        }).join('') + '</div></div>';
    }
    if (isTrader && (p.quotes || []).length) {
      html += '<div class="panel"><div class="panel-head"><h3>原帖摘录</h3><span class="muted">学习语料中的代表性表述</span></div>' +
        (p.quotes || []).map(function (q) { return '<div class="quote-box">' + esc(q) + '</div>'; }).join('') + '</div>';
    }
    html += '<div class="panel warn-panel"><div class="panel-head"><h3>能力边界</h3></div>' +
      (p.boundary || []).map(function (b) { return '<p>' + esc(b) + '</p>'; }).join('') + '</div>';
    box.innerHTML = html;
  }
  function select(id) {
    var p = TRADERS.filter(function (x) { return x.id === id; })[0] || null;
    renderIntro(p); renderProfile(p);
    try { localStorage.setItem('anbei-model-profile', id || ''); } catch (e) {}
    var btn = $('#modelGoScan');
    if (btn) btn.disabled = !p;
  }
  function init() {
    var sel = $('#modelSelect');
    if (!sel) return;
    sel.innerHTML = '<option value="">— 请选择交易模式 —</option>' +
      TRADERS.map(function (p) {
        return '<option value="' + esc(p.id) + '">' + esc(p.name) + ' · ' + esc(p.badge) + '</option>';
      }).join('');
    var c = $('#modelCount');
    if (c) c.textContent = TRADERS.length + ' 份档案';
    renderGuide();
    var saved = '';
    try { saved = localStorage.getItem('anbei-model-profile') || ''; } catch (e) {}
    // 默认不展开任何人的规则；只有用户明确选择后才展示。
    sel.value = '';
    select('');
    sel.onchange = function () { select(sel.value); };
    $('#modelGoScan').onclick = function () {
      var p = TRADERS.filter(function (x) { return x.id === sel.value; })[0];
      if (!p) return;
      var id = (p.modeIds || [])[0];
      if (window.AnbeiSmart && window.AnbeiSmart.selectMode && id) window.AnbeiSmart.selectMode(id);
      else if (window.__wbGoto) window.__wbGoto('smart', 'scan');
    };
  }
  init();
  window.WorkbenchModels = { select: select, profiles: TRADERS };
})();

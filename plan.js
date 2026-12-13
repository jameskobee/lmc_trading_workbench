(function () {
  'use strict';
  var $ = function (s) { return document.querySelector(s); };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]; }); };
  var n = function (v) { return Number(v) || 0; };
  var clamp = function (v, a, b) { return Math.max(a, Math.min(b, v)); };
  var fx = function (v, d) { return n(v).toFixed(d == null ? 2 : d); };
  var pf = function (v) { return (v > 0 ? '+' : '') + fx(v, 2) + '%'; };

  // 各模式的风控/目标倍数：以 ATR14% 为单位，越进攻止损越紧、目标越远。
  var CFG = {
    anbei:    { stop: 1.6, target: 3.2, style: '容量趋势', exit: '跌破 MA20、反抽不过前高、板块共振瓦解或走弱即减仓' },
    strict:   { stop: 1.3, target: 3.6, style: '极强势', exit: 'RPS 回落、跌破 MA20 或放量滞涨时退出' },
    breakout: { stop: 1.2, target: 4.0, style: '突破进攻', exit: '突破失败回到箱体、跌破突破位或量能衰竭时退出' },
    steady:   { stop: 1.8, target: 2.6, style: '容量稳健', exit: '跌破 MA20/MA60、相对强度走弱时减仓' },
    resist:   { stop: 1.0, target: 2.2, style: '抗跌防守', exit: '抗跌系数转负、补跌或大盘企稳后切换风格' },
    custom:   { stop: 1.5, target: 3.0, style: '自定义', exit: '按自定义指标条件失效、跌破止损线或风险标记增加时退出' }
  };
  var state = { code: '', mode: '', s: null, live: null, liveState: '未刷新' };

  function modeName(id) {
    var m = (window.WB_MODES || []).filter(function (x) { return x.id === id; })[0];
    return m ? m.name : '自定义模式';
  }
  function defaultMode() {
    try { return (window.AnbeiSmart && window.AnbeiSmart.currentMode) || 'custom'; }
    catch (e) { return 'custom'; }
  }
  function indicators(code) {
    var x = (window.MARKET || []).filter(function (v) { return v.c === code; })[0];
    return (x && x.i) || {};
  }
  function marketEmotion() {
    try { return n(((window.KPL_INSIGHTS || {}).cycle || {}).current.score) || 50; }
    catch (e) { return 50; }
  }
  function marketPhase() {
    try { return ((window.KPL_INSIGHTS || {}).cycle || {}).current.phase || '—'; }
    catch (e) { return '—'; }
  }

  // 腾讯公开行情脚本注入，与首页指数同一通道；失败时保留快照价并明确标注。
  function fetchLive(code, done) {
    var sc = document.createElement('script');
    var finished = false;
    function finish(v) {
      if (finished) return; finished = true;
      clearTimeout(tid);
      if (sc.parentNode) sc.parentNode.removeChild(sc);
      done(v);
    }
    var tid = setTimeout(function () { finish(null); }, 6000);
    sc.src = 'https://qt.gtimg.cn/q=' + code + '&_=' + Date.now();
    sc.charset = 'gbk';
    sc.onload = function () {
      try {
        var line = window['v_' + code], p = String(line || '').split('~');
        if (p.length < 35 || !n(p[3])) return finish(null);
        finish({ price: n(p[3]), prev: n(p[4]), open: n(p[5]), pct: n(p[32]),
          high: n(p[33]), low: n(p[34]), turnover: n(p[38]), volRatio: n(p[49]),
          amount: n(p[37]), time: p[30] || '' });
      } catch (e) { finish(null); }
    };
    sc.onerror = function () { finish(null); };
    document.body.appendChild(sc);
  }
  function liveTime(t) {
    var s = String(t || '');
    return s.length >= 14 ? s.slice(4, 6) + '-' + s.slice(6, 8) + ' ' + s.slice(8, 10) + ':' + s.slice(10, 12) + ':' + s.slice(12, 14) : '—';
  }

  function compute() {
    var s = state.s || {}, ix = indicators(state.code);
    var mode = state.mode || 'custom', c = CFG[mode] || CFG.custom;
    var live = state.live;
    var base = live && live.price ? live.price : n(s.price);
    if (!base) return null;
    var atr = clamp(n(ix.atr14pct) || 3, 1.2, 12);
    var dist = n(ix.distMa20);
    var ma20 = dist > -50 ? base / (1 + dist / 100) : base;
    var hdist = n(ix.high250Dist);
    var high250 = hdist > -60 ? base / (1 + hdist / 100) : base * 1.02;
    var stopPct = clamp(atr * c.stop, 2.5, 14);
    var stop = clamp(Math.max(ma20 * 0.99, base * (1 - stopPct / 100)), base * 0.82, base * 0.985);
    var pullLo = Math.max(ma20, base * (1 - 0.7 * atr / 100));
    var pullHi = base * (1 - 0.15 * atr / 100);
    if (pullHi < pullLo) pullHi = pullLo;
    var breakout = Math.max(high250 * 1.002, base * 1.008);
    var target1 = base * (1 + c.target * atr / 100);
    var target2 = base * (1 + (c.target + 1.8) * atr / 100);
    var pos = 20;
    if (n(ix.riskCount) >= 2) pos -= 8;
    if (n(ix.riskCount) >= 4) pos -= 5;
    var mkt = marketEmotion();
    if (mkt < 35) pos -= 8; else if (mkt > 65) pos += 5;
    if (n(ix.emotionScore) < 35) pos -= 4;
    pos = clamp(pos, 5, 35);
    var risk = (stop / base - 1) * 100;
    var reward = (target1 / base - 1) * 100;
    return {
      base: base, atr: atr, ma20: ma20, high250: high250, stop: stop, stopPct: stopPct,
      pullLo: pullLo, pullHi: pullHi, breakout: breakout,
      target1: target1, target2: target2, pos: pos, cfg: c,
      risk: risk, reward: reward, rr: reward / Math.max(Math.abs(risk), .1),
      ix: ix, mkt: mkt, dist: dist, mode: mode
    };
  }

  function line(label, value, sub, tone) {
    return '<div class="pl-line"><div class="pl-k">' + esc(label) + '</div><div class="pl-v ' + (tone || '') + '">' + esc(value) + '</div>' +
      '<div class="pl-s">' + esc(sub || '') + '</div></div>';
  }
  function render() {
    var box = $('#planBox');
    if (!box || !state.s) return;
    var p = compute();
    if (!p) { box.innerHTML = ''; return; }
    var ix = p.ix, mode = p.mode;
    var modes = (window.WB_MODES || []);
    var live = state.live;
    var liveHtml = live ?
      '<div class="pl-live on"><b>实时行情已连接</b><span>现价 ' + fx(live.price) + ' · ' + pf(live.pct) + '</span>' +
      '<span>高 ' + fx(live.high) + ' / 低 ' + fx(live.low) + '</span><span>换手 ' + fx(live.turnover) + '% · 量比 ' + fx(live.volRatio) + '</span>' +
      '<span class="muted">腾讯公开行情 · ' + esc(liveTime(live.time)) + '</span></div>' :
      '<div class="pl-live"><b>实时接口未连通</b><span>使用最近交易日快照价 ' + fx(p.base) + ' 推演</span>' +
      '<span class="muted">网络恢复后重新打开详情即可刷新</span></div>';
    var drift = live && n(state.s.price) ? (live.price / n(state.s.price) - 1) * 100 : 0;
    var basis = [
      ['ATR14 波动', fx(p.atr, 2) + '%', '止损与目标以日均波幅为单位'],
      ['距 MA20', pf(p.dist), 'MA20 ≈ ' + fx(p.ma20)],
      ['RPS 50/120/250', [n(state.s.rps50), n(state.s.rps120), n(state.s.rps250)].join(' / '), '相对强度百分位'],
      ['RSI14 / ADX14', fx(ix.rsi14, 1) + ' / ' + fx(ix.adx14, 1), '超买与趋势强度'],
      ['量比 / 风控标记', fx(ix.volRatio, 2) + ' / ' + fx(ix.riskCount, 0), '量能与风险计数'],
      ['市场情绪', p.mkt + ' 分', '当前阶段：' + marketPhase()]
    ];
    var modeObj = modes.filter(function (m) { return m.id === mode; })[0];
    var notes = (modeObj && modeObj.ruleNotes) || [];
    box.innerHTML = '<div class="plan-head"><div><h3>模式交易计划</h3><span class="muted">按所选模式 + 个股实时状态推演</span></div>' +
      '<select id="planMode" aria-label="选择推演模式">' + modes.map(function (m) {
        return '<option value="' + esc(m.id) + '"' + (m.id === mode ? ' selected' : '') + '>' + esc(m.name) + '</option>';
      }).join('') + '</select></div>' +
      liveHtml + (Math.abs(drift) > 1.5 ? '<div class="pl-drift">实时价较快照偏移 ' + pf(drift) + '，已按实时价重算全部价位。</div>' : '') +
      '<div class="pl-grid">' +
      '<div class="pl-block buy"><h4>买点</h4>' +
        line('回踩买点', fx(p.pullLo) + ' ~ ' + fx(p.pullHi), '回踩不破 MA20 且缩量企稳') +
        line('突破买点', fx(p.breakout), '放量站上前高 ' + fx(p.high250) + ' 再介入') +
        line('不追高原则', '≤ ' + fx(p.base * 1.02), '超过现价 2% 不追，等回踩') +
      '</div>' +
      '<div class="pl-block sell"><h4>卖点 / 目标</h4>' +
        line('第一减仓位', fx(p.target1), '约 ' + pf((p.target1 / p.base - 1) * 100) + ' · 减 1/3') +
        line('第二减仓位', fx(p.target2), '约 ' + pf((p.target2 / p.base - 1) * 100) + ' · 再减 1/3') +
        line('形态退出', p.cfg.exit, '模式规则触发即执行') +
      '</div>' +
      '<div class="pl-block stop"><h4>止损与仓位</h4>' +
        line('止损线', fx(p.stop), pf(p.risk) + ' · 跌破无条件离场') +
        line('结构保护', fx(p.ma20 * 0.99), 'MA20 下方 1% 为结构失效位') +
        line('建议仓位', p.pos + '%', '单票上限，按风险与情绪调整') +
        line('盈亏比', p.rr.toFixed(2) + ' : 1', '第一目标 / 止损幅度') +
      '</div></div>' +
      '<div class="pl-detail"><div class="pl-sub"><b>推演依据</b><div class="pl-chips">' +
        basis.map(function (b) { return '<span class="chip">' + esc(b[0]) + '：' + esc(b[1]) + '</span>'; }).join('') +
      '</div></div>' +
      '<div class="pl-sub"><b>依据指标</b><div class="pl-basis">' + basis.map(function (b) {
        return '<div><span>' + esc(b[0]) + '</span><b>' + esc(b[1]) + '</b><small>' + esc(b[2]) + '</small></div>';
      }).join('') + '</div></div>' +
      (notes.length ? '<div class="pl-sub"><b>模式规则</b><p>' + esc(notes.join(' · ')) + '</p></div>' : '') +
      '<div class="pulse-note">以上为由公开日线指标（ATR、MA20、RPS、量能、风险标记）与公开实时行情按固定公式生成的规则化推演，'
      + '用于研究复盘与风险预算，不代表任何交易者的实际判断，也不构成投资建议或买卖指令。'
      + '当前推演模式：<b>' + esc(modeName(mode)) + '</b>（' + esc(p.cfg.style) + '）。</div></div>';
    var sel = $('#planMode');
    if (sel) sel.onchange = function () { state.mode = sel.value; render(); };
  }

  function show(s, code) {
    state.code = code; state.s = s; state.mode = defaultMode(); state.live = null;
    render();
    fetchLive(code, function (v) { state.live = v; state.liveState = v ? '已连接' : '快照'; if (state.code === code) render(); });
  }
  window.WorkbenchPlan = { show: show, render: render, state: state };
})();

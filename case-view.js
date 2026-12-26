/*
 * 复盘习题页：以飞亚达（sz000026）2026-12-14 ~ 12-24 为固定案例，
 * 把「分数高就买、第二天就卖」的问题拆成：分数口径、节点确认、持有纪律、退出纪律、数据新鲜度。
 * 节点状态一律由 WB_NODES.state() 计算，与智能选股结果共用同一套规则，不另立口径。
 */
(function () {
  'use strict';
  var CASE = window.WB_CASE, NODES = window.WB_NODES;
  var $ = function (s) { return document.querySelector(s); };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]; }); };
  var fx = function (v, d) { return v == null ? '—' : (+v).toFixed(d == null ? 2 : d); };
  var sign = function (v) { return v == null ? '—' : (v > 0 ? '+' : '') + fx(v) + '%'; };
  if (!CASE || !NODES) return;

  function nodeOf(d) {
    if (d.stale) return {
      code: 'stale', label: '数据未更新', tone: 'wait',
      action: '榜单仍是 ' + d.generated.slice(0, 10) + ' 收盘，不可作为新决策依据',
      why: ['该交易日未生成新快照，线上沿用上一交易日榜单', '12-18 收盘 ' + fx(d.c) + ' 元（' + sign(d.chg) + '），但分数与排名未刷新',
        '数据新鲜度是节点确认的前提：先确认榜单日期，再谈买卖'], ids: []
    };
    return NODES.state({ i: d.i, ma: d.i.aboveMa20, r20: d.i.r20, nh: d.i.new250, vc: d.i.vcp });
  }
  var STATES = CASE.days.map(nodeOf);

  function chart() {
    var days = CASE.days, W = 680, H = 250, L = 46, R = 46, T = 18, B = 34;
    var pw = W - L - R, ph = H - T - B;
    var pMin = 25, pMax = 32, sMin = 45, sMax = 100;
    var X = function (i) { return L + pw * i / (days.length - 1); };
    var YP = function (v) { return T + ph * (pMax - v) / (pMax - pMin); };
    var YS = function (v) { return T + ph * (sMax - v) / (sMax - sMin); };
    var path = function (fn, key) {
      return days.map(function (d, i) {
        var v = key === 'p' ? d.c : (key === 'sc' ? d.sc : d.legacy);
        return v == null ? '' : (v == null ? '' : (i === 0 || (key === 'lg' && days[i - 1].legacy == null) ? 'M' : 'L') + X(i).toFixed(1) + ' ' + fn(v).toFixed(1));
      }).filter(Boolean).join(' ');
    };
    // legacy 线可能因 None 断开，分段绘制
    var lg = '', pen = false;
    days.forEach(function (d, i) {
      if (d.legacy == null) { pen = false; return; }
      lg += (pen ? 'L' : 'M') + X(i).toFixed(1) + ' ' + YS(d.legacy).toFixed(1) + ' ';
      pen = true;
    });
    var grid = '';
    [25, 27, 29, 31].forEach(function (v) { grid += '<line x1="' + L + '" y1="' + YP(v) + '" x2="' + (W - R) + '" y2="' + YP(v) + '" stroke="var(--edge2)"/><text x="' + (L - 8) + '" y="' + (YP(v) + 4) + '" text-anchor="end" fill="var(--faint)" font-size="10">' + v + '</text>'; });
    [50, 70, 90, 100].forEach(function (v) { grid += '<text x="' + (W - R + 8) + '" y="' + (YS(v) + 4) + '" fill="var(--faint)" font-size="10">' + v + '</text>'; });
    var marks = days.map(function (d, i) {
      var s = STATES[i], col = s.code === 'entry' ? 'var(--down)' : (s.code === 'exit' ? 'var(--up)' : 'var(--faint)');
      return '<circle cx="' + X(i) + '" cy="' + YP(d.c) + '" r="4" fill="' + col + '" stroke="var(--panel)" stroke-width="2"/>';
    }).join('');
    var labels = days.map(function (d, i) {
      return '<text x="' + X(i) + '" y="' + (H - 10) + '" text-anchor="middle" fill="var(--faint)" font-size="10">' + d.d.slice(5) + '</text>';
    }).join('');
    return '<svg viewBox="0 0 ' + W + ' ' + H + '" width="100%" style="display:block">' +
      grid + '<path d="' + path(YP, 'p') + '" fill="none" stroke="var(--up)" stroke-width="2.4" stroke-linejoin="round"/>' +
      '<path d="' + path(YS, 'sc') + '" fill="none" stroke="var(--blue)" stroke-width="2" stroke-linejoin="round"/>' +
      '<path d="' + lg + '" fill="none" stroke="var(--amber)" stroke-width="1.8" stroke-dasharray="5 4"/>' +
      marks + labels + '</svg>';
  }

  function table() {
    return '<div class="case-table-wrap"><table class="case-table"><thead><tr>' +
      '<th>日期</th><th>开</th><th>高</th><th>低</th><th>收</th><th>涨跌</th>' +
      '<th>真源分</th><th>全市场</th><th>前端旧分</th><th>前端排名</th><th>节点</th></tr></thead><tbody>' +
      CASE.days.map(function (d, i) {
        var s = STATES[i];
        return '<tr data-case-day="' + i + '" class="' + (s.code === 'entry' ? 'cs-entry' : (s.code === 'exit' ? 'cs-exit' : '')) + '">' +
          '<td><b>' + d.d.slice(5) + '</b><small>周' + d.w + '</small></td>' +
          '<td>' + fx(d.o) + '</td><td>' + fx(d.h) + '</td><td>' + fx(d.l) + '</td>' +
          '<td><b>' + fx(d.c) + '</b></td>' +
          '<td class="' + (d.chg > 0 ? 'up' : (d.chg < 0 ? 'down' : '')) + '">' + sign(d.chg) + '</td>' +
          '<td class="cs-sc">' + d.sc + '</td><td>第 ' + d.rankAll + '</td>' +
          '<td class="cs-lg">' + (d.legacy == null ? '过滤' : d.legacy) + '</td>' +
          '<td>' + (d.legacyRank == null ? '—' : '第 ' + d.legacyRank) + '</td>' +
          '<td><span class="ns ns-' + s.tone + '">' + s.label + '</span>' + (d.stale ? '<small>沿用</small>' : '') + '</td></tr>';
      }).join('') + '</tbody></table></div>';
  }

  function detail(i) {
    var d = CASE.days[i], s = STATES[i];
    return '<div class="case-detail-head"><b>' + d.full + '（周' + d.w + '）</b>' +
      '<span class="ns ns-' + s.tone + '">' + s.label + '</span>' +
      '<span class="muted">收盘 ' + fx(d.c) + ' 元 · ' + sign(d.chg) + ' · 真源分 ' + d.sc + '（全市场第 ' + d.rankAll + ' / 精选池第 ' + d.rankPool + '）</span></div>' +
      '<div class="case-detail-body"><div><h4>为什么是这个节点</h4><ul>' +
      s.why.map(function (w) { return '<li>' + esc(w) + '</li>'; }).join('') + '</ul></div>' +
      '<div><h4>该做什么</h4><p class="case-action">' + esc(s.action) + '</p>' +
      '<p class="muted">快照生成：' + esc(d.generated) + (d.stale ? '　（当日未推送，线上沿用旧榜单）' : '') + '</p></div></div>';
  }

  function rules() {
    var groups = ['进场', '持有', '出场', '观察'];
    return groups.map(function (g) {
      var rs = NODES.rules.filter(function (r) { return r.type === g; });
      return '<div class="case-rule-col"><h4>' + g + '规则</h4>' + rs.map(function (r) {
        return '<div class="case-rule"><div class="cr-k">' + esc(r.k) + '</div>' +
          '<div class="cr-v">' + esc(r.v) + '</div>' +
          '<div class="cr-q">' + esc(r.q) + '</div>' +
          '<div class="cr-a">→ ' + esc(r.a) + '</div></div>';
      }).join('') + '</div>';
    }).join('');
  }

  function render() {
    var box = $('#caseRoot');
    if (!box) return;
    var S = CASE.summary;
    box.innerHTML =
      '<div class="section-intro"><div><h3>' + esc(CASE.title) + '</h3>' +
      '<p>' + esc(CASE.name) + '（' + CASE.code.toUpperCase() + '）· ' + esc(CASE.sector) + ' · ' + esc(CASE.range) + ' · 共 ' + CASE.days.length + ' 个交易日</p></div>' +
      '<span class="badge">分数唯一真源：total_score</span></div>' +
      '<div class="case-kpi">' +
      '<div><span>区间涨幅</span><b class="up">+' + S.gainPct + '%</b><small>' + fx(S.priceFrom) + ' → ' + fx(S.priceTo) + ' 元</small></div>' +
      '<div><span>12-17 起涨幅</span><b class="up">+' + S.gainFrom1217 + '%</b><small>榜单第 1 次日至今</small></div>' +
      '<div><span>真源分峰值</span><b>' + S.scorePeak + '</b><small>12-17，全市场第 2</small></div>' +
      '<div><span>前端旧分峰值</span><b class="cs-lg">' + S.legacyPeak + '</b><small>12-17，前端第 1 / 129</small></div>' +
      '</div>' +
      '<div class="panel"><div class="panel-head"><h3>价格与分数：三条线讲的是三件事</h3><span class="muted">点击表格任一行查看当日判据</span></div>' +
      chart() +
      '<div class="case-legend"><span><i style="background:var(--up)"></i>收盘价（左轴，元）</span>' +
      '<span><i style="background:var(--blue)"></i>真源分 total_score（右轴）</span>' +
      '<span><i style="background:var(--amber)"></i>前端旧口径 legacyScore（右轴，已下线）</span>' +
      '<span><i style="background:var(--down)"></i>进场节点</span><span><i style="background:var(--up);outline:1px solid var(--ink)"></i>出场节点</span></div>' +
      table() + '<div class="case-detail" id="caseDetail">' + detail(3) + '</div></div>' +
      '<div class="panel"><div class="panel-head"><h3>进出场节点规则（与智能选股结果共用）</h3><span class="muted">日线可量化代理 · 主观节点需人工确认</span></div>' +
      '<div class="case-rules">' + rules() + '</div>' +
      '<p class="case-note">语料中「封板/炸板、席位表态、情绪一致性、多主线同步续强、抱团高潮」等节点属盘中主观判断，日线指标无法表达，本层不假装能算出来；量化代理只用于把「不能买 / 可以试错 / 拿住 / 该走了」说清楚。</p></div>' +
      '<div class="panel"><div class="panel-head"><h3>这道题的答案</h3><span class="muted">用这只股票把选股体系补完整</span></div>' +
      '<div class="case-answer">' +
      '<div><b>01 · 分数不是买点</b><p>12-17 晚前端榜单给 92 分、第 1 名，真源分是 73、全市场第 2。但当天冲高 29.77 回落收 27.76，收盘位于当日振幅的 24.7%，是「分歧」不是「转强」。节点层判定「待确认，只看不买」。</p></div>' +
      '<div><b>02 · 先确认数据新鲜度</b><p>12-18 是交易日却没有推送新快照，线上还挂着 12-17 的榜单。用隔了一天、且口径不同的分数做买入决策，等于把「观察优先级」误当成「明日买入指令」。</p></div>' +
      '<div><b>03 · 进场看弱转强，不看排名</b><p>12-21 低开下探 26.60 后拉到 29.00（+6.62%），收盘位于当日 87.9%、量比 1.08、创新高且未破 MA20 —— 这才是语料里「先分歧，再转强」「反包新高」的节点，判定为「可试错，首笔小仓」。</p></div>' +
      '<div><b>04 · 回踩不破均线就拿住</b><p>12-22、12-23 连跌两日（-1.83%、-1.02%），收盘都在当日低位，但 aboveMa20 始终为 1、无风险标记。节点层判定「持有观察」。用户「第二天就卖了」正是把回踩当成了逻辑破坏。</p></div>' +
      '<div><b>05 · 涨停当天的正确动作是落袋</b><p>12-24 一字收 31.00 创 250 日新高，但 20 日涨幅已达 56%、触发风险标记、收盘位置 100%。三条出场纪律同时亮起：高潮落袋，而不是追进去。从 12-21 试错到今天兑现约 +6.9%，错过的是持有段，不是今天的涨停。</p></div>' +
      '</div></div>';
    var rows = box.querySelectorAll('[data-case-day]');
    Array.prototype.forEach.call(rows, function (tr) {
      tr.onclick = function () {
        Array.prototype.forEach.call(rows, function (r) { r.classList.remove('sel'); });
        tr.classList.add('sel');
        $('#caseDetail').innerHTML = detail(+tr.dataset.caseDay);
      };
    });
    var hit = box.querySelector('[data-case-day="3"]');
    if (hit) hit.classList.add('sel');
  }

  window.WorkbenchCase = { render: render, nodeOf: nodeOf };
  render();
})();

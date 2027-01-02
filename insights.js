(function () {
  'use strict';
  var D = window.KPL_INSIGHTS || {};
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var state = {
    date: D.date || '--',
    strengthSel: '', tagSel: '', loaded: false,
    rangeStart: 30, rangeEnd: 39
  };
  var S = D.strength || { sectors: [], weights: [] };
  var IV = D.interval || { dates: [], daily: [], formula: '' };
  var CY = D.cycle || { series: [], current: {}, turns: [], phases: [] };
  var TG = D.tags || { defs: [], stocks: [], date: '--' };

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]; }); }
  function n(v) { return Number(v) || 0; }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function yi(v) { return (n(v) / 1e8).toFixed(2); }
  function pct(v) { var x = n(v); return (x > 0 ? '+' : '') + x.toFixed(2) + '%'; }
  function cls(v) { return n(v) > 0 ? 'up' : (n(v) < 0 ? 'down' : 'flat'); }
  function timeText(v) { var s = String(Math.round(n(v))).padStart(6, '0'); return s.slice(0, 2) + ':' + s.slice(2, 4); }
  function isLimitUp(p) {
    var pv = n(p && p.pct), code = String((p && p.code) || ''), name = String((p && p.name) || '');
    var th = name.indexOf('ST') >= 0 ? 4.8 : (/^(sz30|sh688)/.test(code) ? 19.4 : 9.7);
    return pv >= th || !!(p && p.isZt);
  }
  function ztBold(p, text) {
    return '<b class="' + (isLimitUp(p) ? 'zt-name' : '') + '">' + esc(text || (p && p.name) || '') + '</b>';
  }
  function statCard(k, v, s, c) {
    return '<div class="pulse-stat"><div class="k">' + esc(k) + '</div><div class="v ' + (c || '') + '">' + esc(v) + '</div><div class="s">' + esc(s || '') + '</div></div>';
  }
  function toneColor(t) {
    return { hot: 'var(--up)', amber: 'var(--amber)', blue: 'var(--blue)', cool: 'var(--down)' }[t] || 'var(--dim)';
  }
  function detail(code) { if (window.AnbeiDetail) window.AnbeiDetail(code); }

  // ---------------- 概览 ----------------
  function renderOverview() {
    $('#insightDate').textContent = state.date + ' 快照';
    $('#insightStats').innerHTML = [
      statCard('标签定义', TG.defs.length, '形态 / 梯队 / 特色 3 类', 'blue'),
      statCard('带标签个股', TG.stocks.filter(function (s) { return s.tags.length; }).length, '涨停 / 炸板池画像', 'hot'),
      statCard('强度覆盖题材', S.sectors.length, '9 维加权自主复刻', 'blue'),
      statCard('席位分类', (D.seats || {}).total || 0, '机构 / 北向 / 游资 / 营业部', 'amber')
    ].join('');
    $('#insightAlgoNote').innerHTML = '<b>五类算法的自主等价实现</b><br>' +
      '① 板块强度：' + esc(S.weights.map(function (w) { return w.name + ' ' + w.weight + '%'; }).join(' · ')) + '<br>' +
      '② 区间强度：' + esc(IV.formula) + '<br>' +
      '③ 情绪周期：涨停广度 / 连板高度 / 上涨占比 / 量能 / 回撤 / 权重的 6 维打分 + 3 日斜率状态机（冰点→修复→发酵→高潮→退潮）<br>' +
      '④ 量能预测：近 5 日与 20 日均量趋势外推的三档情景<br>' +
      '⑤ 竞价与大单：开盘涨幅、封板资金占成交额、龙虎榜净买占成交额代理<br>' +
      '<span class="muted">以上均为自行设计的公开数据算法，参数与权重不是开盘啦官方口径。</span>';
    $('#strengthFormula').textContent = S.weights.length + ' 维加权 · 自主归一化';
    $('#proxyNote').textContent = (D.proxy || {}).note || '';
    $('#insightDisclaimer').textContent = D.disclaimer || '';
  }

  // ---------------- 板块强度 ----------------
  function renderStrength() {
    var rows = S.sectors;
    if (!state.strengthSel && rows[0]) state.strengthSel = rows[0].name;
    var top = n(rows[0] && rows[0].score) || 1;
    $('#strengthList').innerHTML = rows.slice(0, 20).map(function (t, i) {
      return '<div class="strength-row' + (t.name === state.strengthSel ? ' on' : '') + '" data-s="' + esc(t.name) + '">' +
        '<span class="sr">' + (i + 1) + '</span><div class="sn"><b>' + esc(t.name) + '</b><span><i class="zt-cnt">' + t.ztCount + ' 涨停</i> · ' + t.maxLbc + ' 板 · ' + esc(t.leader || '') + '</span></div>' +
        '<span class="st"><i style="width:' + (t.score / top * 100) + '%"></i></span><span class="sv">' + t.score + '</span></div>';
    }).join('') || '<div class="empty-state">暂无强度数据。</div>';
    $$('#strengthList .strength-row').forEach(function (el) {
      el.onclick = function () { state.strengthSel = el.dataset.s; renderStrength(); };
    });
    var t = rows.filter(function (x) { return x.name === state.strengthSel; })[0] || rows[0];
    if (!t) { $('#strengthDetail').innerHTML = '<div class="empty-state">暂无强度数据。</div>'; return; }
    $('#strengthDetail').innerHTML = '<h4>' + esc(t.name) + ' <span class="big-score">' + t.score + '</span></h4>' +
      '<div class="td-sub">强度分 = 9 个归一化维度加权；领涨 ' + esc(t.leader || '—') + ' · 封板资金 ' + yi(t.fund) + ' 亿</div>' +
      '<div class="factor-list">' + Object.keys(t.parts).map(function (k) {
        return '<div class="factor-row"><span class="fl">' + esc(k) + '</span><span class="ft"><i style="width:' + t.parts[k] + '%"></i></span><span class="fv">' + t.parts[k] + '</span></div>';
      }).join('') + '</div>' +
      '<div class="dt-label">涨停梯队 <span>' + (t.stocks || []).length + ' 只 · 红字为涨停</span></div>' +
      '<div class="mini-stocks">' + (t.stocks || []).map(function (p) {
        return '<div class="mini-stock" data-code="' + esc(p.code) + '">' + ztBold(p) + '<span>' + p.lbc + ' 板</span><span class="' + cls(p.pct) + '">' + pct(p.pct) + '</span></div>';
      }).join('') + '</div>' +
      '<div class="td-actions"><button id="applyStrength" class="btn-primary">按此题材运行自定义选股</button></div>';
    $$('#strengthDetail .mini-stock').forEach(function (el) { el.onclick = function () { detail(el.dataset.code); }; });
    $('#applyStrength').onclick = function () {
      if (window.AnbeiSmart && window.AnbeiSmart.applyTheme) {
        window.AnbeiSmart.applyTheme(t.name, (t.stocks || []).map(function (p) { return p.code; }));
      }
    };
  }

  // ---------------- 区间强度时间轴 ----------------
  function aggregate(a, b) {
    var map = {}, days = b - a + 1;
    for (var i = a; i <= b; i++) {
      (IV.daily[i] ? IV.daily[i].items : []).forEach(function (it) {
        var m = map[it.s] || (map[it.s] = { s: it.s, sum: 0, days: 0, growth: 1, amount: 0, net: 0, limitUp: 0, pctSum: 0 });
        m.sum += n(it.strength); m.days++; m.growth *= (1 + n(it.pct) / 100);
        m.amount += n(it.amount); m.net += n(it.net); m.limitUp += n(it.limitUp); m.pctSum += n(it.pct);
      });
    }
    return Object.keys(map).map(function (k) {
      var m = map[k];
      return { s: k, score: Math.round(m.sum / m.days + m.days / days * 10),
        avgStrength: Math.round(m.sum / m.days), pct: (m.growth - 1) * 100,
        avgPct: m.pctSum / m.days, days: m.days, amount: m.amount, net: m.net, limitUp: m.limitUp };
    }).sort(function (x, y) { return y.score - x.score; });
  }
  function renderInterval() {
    var st = $('#rangeStart'), en = $('#rangeEnd');
    st.max = en.max = Math.max(0, IV.dates.length - 1);
    var a = clamp(state.rangeStart, 0, IV.dates.length - 1), b = clamp(state.rangeEnd, a, IV.dates.length - 1);
    state.rangeStart = a; state.rangeEnd = b;
    st.value = a; en.value = b;
    $('#intervalRange').textContent = (IV.dates[a] || '--') + ' → ' + (IV.dates[b] || '--') + ' · ' + (b - a + 1) + ' 个交易日';
    $('#quickRanges').innerHTML = [
      { n: '近 5 日', d: 5 }, { n: '近 10 日', d: 10 }, { n: '近 20 日', d: 20 }, { n: '全部', d: IV.dates.length }
    ].map(function (q) {
      return '<button class="chip" data-days="' + q.d + '">' + q.n + '</button>';
    }).join('');
    $$('#quickRanges .chip').forEach(function (c) {
      c.onclick = function () { state.rangeEnd = IV.dates.length - 1; state.rangeStart = Math.max(0, state.rangeEnd - n(c.dataset.days) + 1); renderInterval(); };
    });
    var bars = [];
    for (var i = a; i <= b; i++) {
      var items = (IV.daily[i] || {}).items || [];
      var avg = items.length ? items.reduce(function (s, x) { return s + n(x.strength); }, 0) / items.length : 0;
      bars.push('<i style="height:' + clamp(avg, 3, 100) + '%" title="' + esc(IV.dates[i]) + ' 平均强度 ' + avg.toFixed(1) + '"></i>');
    }
    $('#intervalChart').innerHTML = '<div class="chart-bars">' + bars.join('') + '</div>' +
      '<div class="chart-legend"><span>' + esc(IV.dates[a]) + '</span><span>柱高 = 当日全行业平均强度</span><span>' + esc(IV.dates[b]) + '</span></div>';
    var rows = aggregate(a, b).slice(0, 15);
    $('#intervalTable').innerHTML = '<table class="ptable"><thead><tr><th>#</th><th>行业</th><th class="num">区间强度</th>' +
      '<th class="num">区间涨幅</th><th class="num">涨停数</th><th class="num">区间成交</th><th class="num">净额代理</th><th>上榜天数</th></tr></thead><tbody>' +
      rows.map(function (r, i) {
        return '<tr><td>' + (i + 1) + '</td><td><span class="nm">' + esc(r.s) + '</span></td>' +
          '<td class="num blue">' + r.score + '</td><td class="num ' + cls(r.pct) + '">' + pct(r.pct) + '</td>' +
          '<td class="num">' + r.limitUp + '</td><td class="num">' + yi(r.amount) + ' 亿</td>' +
          '<td class="num ' + cls(r.net) + '">' + yi(r.net) + ' 亿</td><td>' + r.days + ' / ' + (b - a + 1) + '</td></tr>';
      }).join('') + '</tbody></table>';
  }
  function bindInterval() {
    ['rangeStart', 'rangeEnd'].forEach(function (id) {
      var el = $('#' + id);
      if (!el) return;
      el.oninput = function () {
        if (id === 'rangeStart') { state.rangeStart = n(el.value); if (state.rangeStart > state.rangeEnd) state.rangeEnd = state.rangeStart; }
        else { state.rangeEnd = n(el.value); if (state.rangeEnd < state.rangeStart) state.rangeStart = state.rangeEnd; }
        renderInterval();
      };
    });
  }

  // ---------------- 情绪周期 & 量能预测 ----------------
  var PHASE_COLOR = { 冰点: 'var(--down)', 修复: 'var(--blue)', 发酵: 'var(--amber)', 高潮: 'var(--up)', 退潮: 'var(--dim)' };
  function renderCycle() {
    var cur = CY.current || {};
    $('#cyclePhase').textContent = '当前：' + (cur.phase || '--') + ' · ' + cur.score + ' 分';
    $('#cycleChart').innerHTML = '<div class="chart-bars cycle-bars">' + (CY.series || []).map(function (x) {
      return '<i style="height:' + clamp(n(x.score), 3, 100) + '%;background:' + (PHASE_COLOR[x.phase] || 'var(--blue)') +
        '" title="' + esc(x.date) + ' ' + x.score + ' 分 · ' + esc(x.phase) + '"></i>';
    }).join('') + '</div><div class="chart-legend"><span>' + esc((CY.series[0] || {}).date) + '</span><span>柱高=情绪分 · 颜色=周期阶段</span><span>' + esc((CY.series[CY.series.length - 1] || {}).date) + '</span></div>' +
      '<div class="phase-legend">' + (CY.phases || []).map(function (p) {
        return '<span><i style="background:' + PHASE_COLOR[p] + '"></i>' + p + '</span>';
      }).join('') + '</div>';
    $('#cycleTurns').innerHTML = '<div class="turns-title">近期阶段拐点</div>' + (CY.turns || []).map(function (t) {
      return '<div class="turn-row"><span>' + esc(t.date) + '</span><b>' + esc(t.from) + '</b> → <b style="color:' + (PHASE_COLOR[t.to] || '') + '">' + esc(t.to) + '</b></div>';
    }).join('') || '<div class="muted">暂无拐点。</div>';
    var v = D.volumeForecast || {};
    $('#volumeState').textContent = '上证指数 · '+(v.state || '--') + ' · 量比 ' + n(v.ratio).toFixed(2);
    $('#volumeForecast').innerHTML = '<div class="vf-big">' + yi(v.mid) + '<small> 亿（中值情景）</small></div>' +
      '<div class="vf-bars">' + [
        ['保守', v.low], ['中值', v.mid], ['放量', v.high]
      ].map(function (g, i) {
        return '<div class="vf-row"><span>' + g[0] + '</span><span class="track"><i style="width:' + clamp(n(g[1]) / Math.max(n(v.high), 1) * 100, 5, 100) + '%;opacity:' + (.5 + i * .2) + '"></i></span><b>' + yi(g[1]) + ' 亿</b></div>';
      }).join('') + '</div>' +
      '<div class="vf-meta">近 5 日均量 ' + yi(v.avg5) + ' 亿 · 20 日基准 ' + yi(v.avg20Base) + ' 亿 · 最新一日 ' + yi(v.last) + ' 亿</div>' +
      '<div class="pulse-note">' + esc(v.note || '') + '</div>';
  }

  // ---------------- 标签体系 ----------------
  function renderTags() {
    var groups = ['形态', '梯队', '特色'];
    // 每个标签的涨停家数（从画像股中统计盘中实际涨停的）
    var ztByTag = {};
    TG.stocks.forEach(function (s) {
      if (!isLimitUp(s)) return;
      (s.tags || []).forEach(function (t) { ztByTag[t] = (ztByTag[t] || 0) + 1; });
    });
    $('#tagCloud').innerHTML = groups.map(function (g) {
      var defs = TG.defs.filter(function (d) { return d.group === g; })
        .sort(function (a, b) { return (ztByTag[b.name] || b.count) - (ztByTag[a.name] || a.count) || b.count - a.count; });
      return '<div class="tag-group"><div class="tg-title">' + g + '标签 <small>按热度排序</small></div><div class="tg-items">' +
        defs.map(function (d) {
          return '<button class="tag-chip' + (state.tagSel === d.name ? ' on' : '') + '" data-tag="' + esc(d.name) +
            '" style="--tc:' + toneColor(d.tone) + '" title="' + esc(d.desc) + '">' + esc(d.name) +
            '<span class="chip-hot"><i>' + (ztByTag[d.name] || 0) + '</i>涨停</span></button>';
        }).join('') + '</div></div>';
    }).join('') + '<button id="tagClear" class="preset-btn">显示全部</button>';
    $$('#tagCloud .tag-chip').forEach(function (b) {
      b.onclick = function () { state.tagSel = b.dataset.tag; renderTags(); };
    });
    $('#tagClear').onclick = function () { state.tagSel = ''; renderTags(); };
    var list = state.tagSel ? TG.stocks.filter(function (s) { return s.tags.indexOf(state.tagSel) >= 0; }) : TG.stocks;
    var def = TG.defs.filter(function (d) { return d.name === state.tagSel; })[0];
    $('#tagFilterHint').textContent = state.tagSel ? ('已筛选：' + state.tagSel + ' · ' + list.length + ' 只') : ('共 ' + TG.stocks.length + ' 只画像股');
    $('#tagStocks').innerHTML = list.slice(0, 40).map(function (s) {
      return '<div class="tag-stock' + (isLimitUp(s) ? ' on' : '') + '" data-code="' + esc(s.code) + '"><div>' + ztBold(s) +
        '<span class="code">' + esc(s.code.toUpperCase()) + '</span><span class="tag-sector">' + esc(s.hybk || s.sector || '') + '</span></div>' +
        '<span class="lbc">' + s.lbc + ' 板</span><span class="fund">' + yi(s.fund) + ' 亿</span>' +
        '<div class="tag-line">' + s.tags.slice(0, 4).map(function (t) {
          var dd = TG.defs.filter(function (x) { return x.name === t; })[0];
          return '<i style="color:' + toneColor(dd ? dd.tone : '') + '">' + esc(t) + '</i>';
        }).join('') + '</div></div>';
    }).join('') || '<div class="empty-state">该标签暂无命中股票。</div>';
    $$('#tagStocks .tag-stock').forEach(function (el) { el.onclick = function () { detail(el.dataset.code); }; });
    var sectorMap = {};
    list.forEach(function (s) {
      var k = s.hybk || s.sector || '其他';
      var g = sectorMap[k] || (sectorMap[k] = { name: k, total: 0, zt: 0 });
      g.total++; if (isLimitUp(s)) g.zt++;
    });
    var sectorRows = Object.keys(sectorMap).map(function (k) { return sectorMap[k]; })
      .sort(function (a, b) { return b.zt - a.zt || b.total - a.total; }).slice(0, 20);
    $('#tagDetail').innerHTML = '<h4>' + esc(state.tagSel || '标签口径说明') + '</h4>' +
      '<div class="td-sub">' + esc(def ? def.desc : '全部标签均按公开日线 OHLCV、涨跌停池与龙虎榜席位名称自主判定，点击标签查看相关板块股票，点击股票可打开详情。') + '</div>' +
      '<div class="td-metrics">' + [
        ['命中股票', list.length + ' 只'], ['其中涨停', list.filter(isLimitUp).length + ' 只'],
        ['平均连板', (list.length ? (list.reduce(function (a, s) { return a + n(s.lbc); }, 0) / list.length).toFixed(1) : 0) + ' 板'],
        ['涉及板块', sectorRows.length + ' 个']
      ].map(function (g) { return '<div class="g"><div class="k">' + g[0] + '</div><div class="v">' + esc(g[1]) + '</div></div>'; }).join('') + '</div>' +
      (sectorRows.length ? '<div class="dt-label">相关板块 <span>点板块跳转题材库</span></div><div class="tag-sectors">' +
        sectorRows.map(function (g) {
          return '<button class="tag-sector-chip" data-sector="' + esc(g.name) + '">' + esc(g.name) + '<i class="zt-cnt">' + g.zt + ' 涨停</i><small>' + g.total + ' 只</small></button>';
        }).join('') + '</div>' : '') +
      (state.tagSel ? '<div class="td-actions"><button id="applyTag" class="btn-primary">按此标签运行自定义选股</button></div>' : '') +
      '<div class="pulse-note">标签为自主定义的形态/梯队/特色代理口径，同名的开盘啦官方标签由研究团队人工维护，二者不等价。</div>';
    $$('#tagDetail .tag-sector-chip').forEach(function (b) {
      b.onclick = function () {
        location.hash = 'themes';
        if (window.WorkbenchPulse && window.WorkbenchPulse.activate) window.WorkbenchPulse.activate('themes');
        var target = (window.WorkbenchPulse && window.WorkbenchPulse.state.themes || []).filter(function (t) { return t.name === b.dataset.sector; })[0];
        if (target && window.WorkbenchPulse.state) window.WorkbenchPulse.state.selectedTheme = target.name;
      };
    });
    if (state.tagSel && $('#applyTag')) {
      $('#applyTag').onclick = function () {
        if (window.AnbeiSmart && window.AnbeiSmart.applyTag) window.AnbeiSmart.applyTag(state.tagSel, list.map(function (s) { return s.code; }));
      };
    }
  }

  // ---------------- 竞价/大单代理 ----------------
  function renderProxy() {
    var P = D.proxy || {};
    var blocks = [
      { title: '竞价强度代理', sub: '按开盘涨幅', rows: (P.auction || []).slice(0, 10).map(function (r) {
        return [r.name, pct(r.openPct), '振幅 ' + r.amp + '%', r.code]; }) },
      { title: '封单 / 大单净量代理', sub: '封板资金占成交额', rows: (P.bigOrder || []).slice(0, 10).map(function (r) {
        return [r.name, r.fundRatio + '%', yi(r.fund) + ' 亿', r.code]; }) },
      { title: '龙虎榜净买占比', sub: '净买额 / 成交额', rows: (P.lhbRatio || []).slice(0, 10).map(function (r) {
        return [r.name, r.ratio + '%', yi(r.net) + ' 亿', r.code]; }) }
    ];
    $('#proxyGrid').innerHTML = blocks.map(function (b) {
      return '<div class="proxy-block"><h4>' + b.title + '</h4><div class="pb-sub">' + b.sub + '</div>' +
        b.rows.map(function (r, i) {
          return '<div class="proxy-row" data-code="' + esc(r[3]) + '"><span>' + (i + 1) + '</span><b>' + esc(r[0]) + '</b><em class="up">' + esc(r[1]) + '</em><small>' + esc(r[2]) + '</small></div>';
        }).join('') + '</div>';
    }).join('');
    $$('#proxyGrid .proxy-row').forEach(function (el) { el.onclick = function () { detail(el.dataset.code); }; });
  }

  // ---------------- 席位分类 ----------------
  function renderSeats() {
    var X = D.seats || {}, sum = X.summary || [];
    $('#seatTotal').textContent = (X.total || 0) + ' 条买入席位';
    $('#seatSummary').innerHTML = sum.map(function (s) {
      return '<div class="seat-chip"><b>' + esc(s.type) + '</b><span>' + s.count + ' 席</span><span>净买 ' + yi(s.net) + ' 亿</span></div>';
    }).join('');
    $('#seatRows').innerHTML = (X.rows || []).slice(0, 18).map(function (r) {
      return '<div class="seat-type-row" data-code="' + esc(r.code) + '"><div><b>' + esc(r.name) + '</b><span>' + esc(r.type) + '</span></div>' +
        '<div class="std">' + esc(r.dept) + '</div><em class="' + cls(r.net) + '">' + yi(r.net) + ' 亿</em></div>';
    }).join('') + '<div class="pulse-note">' + esc(X.note || '') + '</div>';
    $$('#seatRows .seat-type-row').forEach(function (el) { el.onclick = function () { detail(el.dataset.code); }; });
  }

  // ---------------- 涨停发酵时间轴 ----------------
  function renderTimeline() {
    var T = D.timeline || {}, slots = T.slots || [];
    var max = Math.max.apply(null, slots.map(function (s) { return n(s.zt); }).concat([1]));
    $('#timelineSlots').innerHTML = slots.map(function (s) {
      return '<div class="slot-row"><span>' + esc(s.slot) + '</span><span class="track"><i style="width:' + (s.zt / max * 100) + '%"></i></span>' +
        '<b>' + s.zt + '</b><small>' + (s.top || []).map(function (t) { return esc(t[0]); }).join(' / ') + '</small></div>';
    }).join('');
    $('#timelineStocks').innerHTML = (T.stocks || []).slice(0, 14).map(function (s) {
      return '<div class="tl-stock" data-code="' + esc(s.code) + '"><span>' + timeText(s.time) + '</span><b>' + esc(s.name) + '</b>' +
        '<small>' + esc(s.hybk) + ' · ' + s.lbc + ' 板</small></div>';
    }).join('');
    $$('#timelineStocks .tl-stock').forEach(function (el) { el.onclick = function () { detail(el.dataset.code); }; });
  }

  function renderAll() {
    renderOverview(); renderStrength(); renderInterval(); renderCycle();
    renderTags(); renderProxy(); renderSeats(); renderTimeline();
  }
  function activate(k) {
    if (k !== 'insights' || state.loaded) return;
    state.loaded = true;
    bindInterval(); renderAll();
  }
  var hash = (location.hash || '').replace('#', '');
  if (hash === 'insights') activate('insights');
  window.WorkbenchInsights = { activate: activate, state: state };
})();

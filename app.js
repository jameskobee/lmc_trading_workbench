(function () {
  'use strict';
  var D = window.WB_DATA || { stocks: [] };
  var STOCKS = D.stocks || [];
  var poolByCode = new Map(STOCKS.map(s => [s.code, s]));
  var marketByCode = new Map((window.MARKET || []).map(s => [s.c, s]));
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var fmt = function (n, d) { return Number(n || 0).toFixed(d == null ? 2 : d); };
  var cls = function (v) { return v > 0 ? 'up' : (v < 0 ? 'down' : 'flat'); };
  var sign = function (v, d) { return (v > 0 ? '+' : '') + fmt(v, d == null ? 2 : d); };

  // ---------- 主题 ----------
  $('#themeBtn').innerHTML = '<svg viewBox="0 0 24 24"><path d="M12 3a9 9 0 1 0 9 9 7 7 0 0 1-9-9Z"/></svg>';
  $('#refreshBtn').innerHTML = '<svg viewBox="0 0 24 24"><path d="M20 11a8 8 0 1 0-2 6m2-6V5m0 6h-6"/></svg>';
  function currentTheme() { return document.documentElement.getAttribute('data-theme') === 'light' ? 'light' : 'dark'; }
  // 工具模块是同源 iframe，各有独立的 data-theme 变量体系；切换时逐个同步，避免"外壳亮、里面暗"。
  function syncFrameTheme(t) {
    $$('iframe').forEach(function (f) {
      try {
        var d = f.contentDocument;
        if (d && d.documentElement) {
          d.documentElement.setAttribute('data-theme', t);
          d.documentElement.style.colorScheme = t;
        }
        if (f.contentWindow) f.contentWindow.postMessage({ type: 'wb-theme', theme: t }, '*');
      } catch (e) {}
    });
  }
  // 模块就绪后主动上报 wb-ready，此时补发当前主题；切换时也会立即广播。
  window.addEventListener('message', function (e) {
    if (e.data && e.data.type === 'wb-ready') syncFrameTheme(currentTheme());
  });
  function setTheme(t, persist) {
    document.documentElement.setAttribute('data-theme', t);
    if (persist) { try { localStorage.setItem('anbei-theme', t); } catch (e) {} }
    syncFrameTheme(t);
    renderAll();
  }
  $('#themeBtn').onclick = function () { setTheme(currentTheme() === 'light' ? 'dark' : 'light', true); };
  var frame = $('#toolFrame');
  if (frame) frame.addEventListener('load', function () { syncFrameTheme(currentTheme()); });
  $('#refreshBtn').onclick = function () { loadIndexes(true); };

  // ---------- 导航 ----------
  function switchSmartTab(k) {
    var panelIds = $$('.smart-panel').map(function (p) { return p.id.replace('smart-panel-', ''); });
    var target = panelIds.indexOf(k) >= 0 ? k : 'scan';
    $$('#smartTabs button').forEach(function (b) { b.classList.toggle('on', b.dataset.smartTab === target); });
    $$('.smart-panel').forEach(function (p) { p.classList.toggle('on', p.id === 'smart-panel-' + target); });
    if (target === 'picker') renderPicker();
    if (target === 'watch') renderWatch();
    if (window.WorkbenchPulse) window.WorkbenchPulse.activate(target);
    if (window.WorkbenchInsights) window.WorkbenchInsights.activate(target);
  }
  window.__wbGoto = function (k, smartTab) { goto(k, smartTab); };
  function goto(k, smartTab) {
    if (k === 'simulation') k = 'quant';
    if (k === 'tools') k = 'smart';
    if (k === 'tool') { openTool(currentTool); return; }
    $$('#nav button').forEach(function (b) { b.classList.toggle('on', b.dataset.k === k && k !== 'tool'); });
    $$('.view').forEach(function (v) { v.classList.toggle('on', v.id === 'view-' + k); });
    if (k === 'smart') switchSmartTab(smartTab || 'scan');
    window.scrollTo({ top: 0, behavior: 'smooth' });
    var targetHash = k === 'smart' ? '#' + (smartTab || 'smart') : '#' + k;
    if (location.hash !== targetHash) history.replaceState(null, '', targetHash);
  }
  $$('#nav button').forEach(function (b) {
    b.onclick = function () {
      if (b.dataset.k === 'tool') openTool(b.dataset.tool);
      else goto(b.dataset.k);
    };
  });
  $$('[data-goto]').forEach(function (b) {
    b.onclick = function () {
      if (b.dataset.goto === 'tool') openTool(b.dataset.tool || 'cockpit');
      else goto(b.dataset.goto, b.dataset.smartTarget);
    };
  });
  $$('#smartTabs button').forEach(function (b) { b.onclick = function () { switchSmartTab(b.dataset.smartTab); }; });
  $('#brand').onclick = function () { goto('home'); };

  // ---------- 工具模块 ----------
  var TOOLS = [
    { id: 'cockpit', name: '市场看板', icon: '▦', desc: '指数、板块、资金流全景，判断当前市场温度' },
    { id: 'tracker', name: '国家队跟踪', icon: '◈', desc: '跟踪主力与机构资金动向、持仓变化' },
    { id: 'jin10', name: '金十增强', icon: '◉', desc: '财经快讯与实时资讯增强' },
    { id: 'chan', name: '缠论看盘', icon: '⌁', desc: '缠论结构化看盘与买卖点辅助' },
    { id: 'daily', name: '智能分析', icon: '✦', desc: '每日智能复盘与个股分析' },
    { id: 'pattern', name: '诊断个股', icon: '◎', desc: '输入个股代码做多维诊断' },
    { id: 'race', name: '双龙戏珠', icon: '◆', desc: '强势股 / 龙头对比筛选' }
  ];
  var currentTool = 'cockpit';
  function openTool(id) {
    currentTool = id;
    var t = TOOLS.filter(function (x) { return x.id === id; })[0] || TOOLS[0];
    var src = 'modules/' + t.id + '.html';
    if ($('#toolFrame').getAttribute('src') !== src) $('#toolFrame').src = src;
    $$('.view').forEach(function (v) { v.classList.toggle('on', v.id === 'view-tool'); });
    $$('#nav button').forEach(function (b) { b.classList.toggle('on', b.dataset.k === 'tool' && b.dataset.tool === t.id); });
    window.scrollTo({ top: 0, behavior: 'auto' });
    var hash = '#tool/' + t.id;
    if (location.hash !== hash) history.replaceState(null, '', hash);
  }
  // ---------- 时钟 ----------
  var clockFormat = new Intl.DateTimeFormat('zh-CN', { timeZone:'Asia/Shanghai', hourCycle:'h23', hour:'2-digit', minute:'2-digit', second:'2-digit' });
  function tick() { $('#clock').textContent = clockFormat.format(new Date()); }
  tick(); setInterval(tick, 1000);

  // ---------- 迷你走势线 ----------
  function sparkline(series, w, h, up) {
    if (!series || series.length < 2) return '';
    var vals = series.map(function (p) { return Array.isArray(p) ? p[1] : p; });
    var min = Math.min.apply(null, vals), max = Math.max.apply(null, vals);
    var rng = max - min || 1, pad = 3;
    var pts = vals.map(function (v, i) {
      return (pad + i * (w - 2 * pad) / (vals.length - 1)) + ',' + (h - pad - (v - min) / rng * (h - 2 * pad));
    }).join(' ');
    var col = up ? 'var(--up)' : 'var(--down)';
    var area = 'M' + pts.replace(/ /g, ' L') + ' L' + (w - pad) + ',' + h + ' L' + pad + ',' + h + ' Z';
    return '<svg class="spark" viewBox="0 0 ' + w + ' ' + h + '" preserveAspectRatio="none">' +
      '<path d="' + area + '" fill="' + col + '" opacity="0.10"/>' +
      '<polyline points="' + pts + '" fill="none" stroke="' + col + '" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"/></svg>';
  }

  // ---------- 指数（腾讯实时 + 本地K线兜底） ----------
  var IDX = [
    { key: 'sh000001', name: '上证指数' },
    { key: 'sz399001', name: '深证成指' },
    { key: 'sz399006', name: '创业板指' },
    { key: 'sh000688', name: '科创50' },
    { key: 'sh000300', name: '沪深300' },
    { key: 'sz399905', name: '中证500' }
  ];
  var idxData = [];

  var quoteStatus = '指数加载中…';
  function loadIndexes(manual) {
    // 用 images 跨域探测腾讯实时行情（gb2312 不敏感，取数字字段）
    var keys = IDX.map(function (x) { return x.key; }).join(',');
    var url = 'https://qt.gtimg.cn/q=' + keys + '&_=' + Date.now();
    var sc = document.createElement('script');
    sc.src = url;
    sc.charset = 'gbk';
    sc.onload = function () {
      try {
        idxData = [];
        IDX.forEach(function (meta) {
          var line = window['v_' + meta.key];
          if (!line) return;
          var p = line.split('~');
          var price = parseFloat(p[3]), pct = parseFloat(p[32]);
          if (!(price > 0) || !Number.isFinite(pct)) return;
          idxData.push({name:meta.name, price:price, pct:pct, time:p[30] || ''});
        });
        var stamp = idxData[0] && idxData[0].time;
        quoteStatus = !idxData.length ? '指数暂不可用' : /^\d{12}/.test(stamp)
          ? '指数 ' + stamp.slice(4,6) + '/' + stamp.slice(6,8) + ' ' + stamp.slice(8,10) + ':' + stamp.slice(10,12) : '主要指数';
        renderIndexes();
      } catch (e) { console.warn('index parse', e); }
      sc.remove();
    };
    function unavailable() {
      quoteStatus = idxData.length ? '指数刷新失败 · 上次报价' : '指数暂不可用';
      renderIndexes();
    }
    sc.onerror = function () { sc.remove(); unavailable(); };
    document.body.appendChild(sc);
    if (manual) { quoteStatus = '正在刷新指数…'; renderIndexes(); }
    setTimeout(function () { if (sc.isConnected) { sc.remove(); unavailable(); } }, 8000);
  }

  function renderIndexes() {
    $('#heroIndexes').innerHTML = idxData.slice(0, 3).map(function (c) {
      return '<span>' + c.name + ' <b>' + fmt(c.price) + '</b> <b class="' + cls(c.pct) + '">' + sign(c.pct) + '%</b></span>';
    }).join('');
    $('#snap-date').textContent = quoteStatus;
  }

  // ---------- 选股池 ----------
  var state = { style: '全部', cond: '全部', sort: 'score', q: '' };
  var STYLES = ['全部', '趋势核心', '容量中军', '突破先锋', '长周期强势', '观察'];
  var CONDS = [
    { k: '全部', f: function () { return true; } },
    { k: '严格三线红', f: function (s) { return s.rps50 >= 95 && s.rps120 >= 95 && s.rps250 >= 95; } },
    { k: '三线红', f: function (s) { return s.rps50 >= 87 && s.rps120 >= 87 && s.rps250 >= 87; } },
    { k: '创新高', f: function (s) { return s.newHigh; } },
    { k: 'VCP', f: function (s) { return s.vcp; } },
    { k: '板块共振', f: function (s) { return s.sectorRed >= 2; } },
    { k: '抗跌', f: function (s) { return s.resist > 1; } }
  ];
  var SORTS = [
    { k: 'score', n: '综合分', f: function (a, b) { return b.score - a.score; } },
    { k: 'rps', n: 'RPS250', f: function (a, b) { return b.rps250 - a.rps250; } },
    { k: 'trend', n: '趋势分', f: function (a, b) { return b.trend - a.trend; } },
    { k: 'resist', n: '抗跌分', f: function (a, b) { return b.resist - a.resist; } },
    { k: 'change', n: '当日涨幅', f: function (a, b) { return b.change - a.change; } }
  ];

  function buildFilters() {
    $('#styleChips').innerHTML = STYLES.map(function (s) {
      return '<button class="chip' + (s === state.style ? ' on' : '') + '" data-v="' + s + '">' + s + '</button>';
    }).join('');
    $('#condChips').innerHTML = CONDS.map(function (c) {
      return '<button class="chip' + (c.k === state.cond ? ' on' : '') + '" data-v="' + c.k + '">' + c.k + '</button>';
    }).join('');
    $('#sortChips').innerHTML = SORTS.map(function (s) {
      return '<button class="chip' + (s.k === state.sort ? ' on' : '') + '" data-v="' + s.k + '">' + s.n + '</button>';
    }).join('');
    $$('#styleChips .chip').forEach(function (b) { b.onclick = function () { state.style = b.dataset.v; refreshFilters(); renderPicker(); }; });
    $$('#condChips .chip').forEach(function (b) { b.onclick = function () { state.cond = b.dataset.v; refreshFilters(); renderPicker(); }; });
    $$('#sortChips .chip').forEach(function (b) { b.onclick = function () { state.sort = b.dataset.v; refreshFilters(); renderPicker(); }; });
  }
  function refreshFilters() { buildFilters(); }

  function filtered() {
    var cond = CONDS.filter(function (c) { return c.k === state.cond; })[0] || CONDS[0];
    var sort = SORTS.filter(function (s) { return s.k === state.sort; })[0] || SORTS[0];
    var q = state.q.trim().toLowerCase();
    var list = STOCKS.filter(function (s) {
      if (state.style !== '全部' && s.style !== state.style) return false;
      if (!cond.f(s)) return false;
      if (q && (s.code + s.name + s.sector + s.theme).toLowerCase().indexOf(q) < 0) return false;
      return true;
    }).sort(sort.f);
    return list;
  }

  function cardHtml(s) {
    var up = s.change >= 0;
    var tags = [];
    if (s.rps50 >= 95 && s.rps120 >= 95 && s.rps250 >= 95) tags.push('<span class="tag hot">严格三线红</span>');
    else if (s.rps50 >= 87 && s.rps120 >= 87 && s.rps250 >= 87) tags.push('<span class="tag hot">三线红</span>');
    if (s.newHigh) tags.push('<span class="tag">创新高</span>');
    if (s.vcp) tags.push('<span class="tag">VCP</span>');
    if (s.sectorRed >= 2) tags.push('<span class="tag rps">' + s.sector + '共振</span>');
    if (s.resist > 1) tags.push('<span class="tag">抗跌</span>');
    var starred = isWatch(s.code);
    return '<div class="card" data-code="' + s.code + '">' +
      '<div class="card-top"><div><span class="card-name">' + s.name + '</span><span class="card-code">' + s.code.toUpperCase() + '</span></div>' +
      '<div style="display:flex;align-items:center;gap:8px"><span class="card-style">' + (s.style || '—') + '</span>' +
      '<button class="star' + (starred ? ' on' : '') + '" data-star="' + s.code + '" title="自选">★</button></div></div>' +
      '<div class="card-price"><span class="p">' + fmt(s.price) + '</span><span class="c ' + cls(s.change) + '">' + sign(s.change) + '%</span></div>' +
      sparkline(s.kline, 300, 38, up).replace('class="spark"', 'class="spark spark-sm"') +
      '<div class="tags">' + tags.join('') + '</div>' +
      '<div class="metrics"><span>RPS50 <b>' + s.rps50 + '</b></span><span>120 <b>' + s.rps120 + '</b></span><span>250 <b>' + s.rps250 + '</b></span><span>抗跌 <b>' + s.resist + '</b></span></div>' +
      '<div class="card-foot"><div><span class="score-big">' + s.score + '</span><span class="score-lbl">综合分</span></div>' +
      '<div class="reason">' + s.reason + '</div></div></div>';
  }
  function bindCards(root) {
    $$('.card', root).forEach(function (c) {
      c.onclick = function (e) {
        if (e.target.dataset.star) return;
        openDetail(c.dataset.code);
      };
    });
    $$('[data-star]', root).forEach(function (b) {
      b.onclick = function (e) { e.stopPropagation(); toggleWatch(b.dataset.star); };
    });
  }
  function renderPicker() {
    var list = filtered();
    $('#resultN').textContent = list.length;
    $('#resultHint').textContent = '当前：' + state.style + ' / ' + state.cond + ' / 按' + (SORTS.filter(function (s) { return s.k === state.sort; })[0] || {}).n;
    $('#stockGrid').innerHTML = list.map(cardHtml).join('') || '<div class="empty-state">没有符合条件的股票，试试放宽筛选。</div>';
    bindCards($('#stockGrid'));
  }
  $('#searchInput').oninput = function (e) { state.q = e.target.value; renderPicker(); };
  $('#resetBtn').onclick = function () { state = { style: '全部', cond: '全部', sort: 'score', q: '' }; $('#searchInput').value = ''; refreshFilters(); renderPicker(); };

  // ---------- 自选 ----------
  function getWatch() { try { return JSON.parse(localStorage.getItem('anbei-watch') || '[]'); } catch (e) { return []; } }
  function isWatch(code) { return getWatch().indexOf(code) >= 0; }
  function toggleWatch(code) {
    var w = getWatch(), i = w.indexOf(code);
    if (i >= 0) w.splice(i, 1); else w.push(code);
    try { localStorage.setItem('anbei-watch', JSON.stringify(w)); } catch (e) {}
    renderWatch(); renderPicker(); renderHome();
  }
  function renderWatch() {
    var w = getWatch();
    $('#watchN').textContent = w.length + ' 只';
    $('#watchTabN').textContent = w.length;
    var list = w.map(lookupStock).filter(Boolean);
    $('#watchGrid').innerHTML = list.map(cardHtml).join('');
    bindCards($('#watchGrid'));
    $('#watchEmpty').style.display = list.length ? 'none' : 'block';
  }

  // ---------- 详情抽屉 ----------
  function openDetail(code) {
    var s = lookupStock(code);
    if (!s) return;
    var up = s.change >= 0;
    var ix = s.indicators || {};
    var bars = [
      { n: 'RPS250', v: s.rps250, m: 100 },
      { n: '趋势分', v: s.trend, m: 100 },
      { n: '龙头分', v: s.leader, m: 100 },
      { n: '节点分', v: s.node, m: 100 },
      { n: '抗跌', v: Math.min(100, Math.round(s.resist * 30)), m: 100 }
    ];
    if (ix.emotionScore != null) bars.push({ n: '情绪分', v: ix.emotionScore, m: 100 });
    bars = bars.map(function (b) {
      return '<div class="dbar"><span class="lbl">' + b.n + '</span><span class="track"><i style="width:' + Math.min(100, b.v / b.m * 100) + '%"></i></span><span class="val">' + b.v + '</span></div>';
    }).join('');
    $('#drawerContent').innerHTML =
      '<div class="dh-name">' + s.name + '<span class="dh-code">' + s.code.toUpperCase() + '</span> ' +
      '<button class="star' + (isWatch(s.code) ? ' on' : '') + '" data-star="' + s.code + '" style="font-size:22px;vertical-align:middle">★</button></div>' +
      '<div class="dh-price ' + cls(s.change) + '">' + fmt(s.price) + ' <span style="font-size:15px">' + sign(s.change) + '%</span></div>' +
      '<div class="dh-score"><b>' + s.score + '</b><span>综合分 · ' + (s.style || '—') + '</span></div>' +
      window.ScoreView.detail(code) +
      '<div class="dsec"><h4>模式命中依据</h4><div class="dreason">' + s.reason + '<br><span class="muted">行业：' + (s.sector || s.theme || '—') + '　板块共振：' + s.sectorRed + ' 家　市值：' + s.nmc + ' 亿</span></div></div>' +
      (s.kline?.length ? '<div class="dsec"><h4>90 日走势</h4>' + sparkline(s.kline, 500, 150, up).replace('class="spark"', 'class="dchart"') + '</div>' : '') +
      '<div class="dsec"><h4>辅助指标（不直接相加）</h4>' + bars + '</div>' +
      '<div class="dsec"><h4>关键指标</h4><div class="dgrid">' + [
        ['RPS50', s.rps50], ['RPS120', s.rps120], ['RPS250', s.rps250],
        ['抗跌系数', s.resist], ['量比', s.volRatio], ['换手%', s.turnover],
        ['20日涨幅%', s.r20], ['50日涨幅%', s.r50],
        ['RSI14', ix.rsi14], ['KDJ-J', ix.kdjJ], ['MACD柱%', ix.macdHistPct], ['ADX14', ix.adx14],
        ['ATR14%', ix.atr14pct], ['MFI14', ix.mfi14], ['OBV动能%', ix.obvSlope20],
        ['120日涨幅%', ix.ret120], ['250日涨幅%', ix.ret250], ['情绪分', ix.emotionScore], ['风控标记', ix.riskCount]
      ].filter(function (g) { return g[1] != null; }).map(function (g) { return '<div class="g"><div class="k">' + g[0] + '</div><div class="v">' + g[1] + '</div></div>'; }).join('') + '</div></div>' +
      '<div class="dsec"><h4>风险提示</h4><div class="dreason">' + (s.risk === '无' ? '无显著风险标记。' : s.risk) + '　情绪类指标为日线代理，不含竞价、封单与逐笔盘口。</div></div>';
    $('.drawer-body').scrollTop = 0;
    $('#drawer').classList.add('open');
    $('#drawer').setAttribute('aria-hidden', 'false');
    if (window.WorkbenchPlan) window.WorkbenchPlan.show(s, code);
    var star = $('#drawerContent [data-star]');
    star.onclick = function () { toggleWatch(star.dataset.star); star.classList.toggle('on'); };
  }
  function closeDetail() { $('#drawer').classList.remove('open'); $('#drawer').setAttribute('aria-hidden', 'true'); }
  $$('[data-close]').forEach(function (b) { b.onclick = closeDetail; });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeDetail(); });

  // 暴露给智能选股模块
  function lookupStock(code) {
    var stock = poolByCode.get(code);
    if (stock) return stock;
    var x = marketByCode.get(code);
    if (!x) return null;
    return {
          code: x.c, name: x.n, theme: x.s, sector: x.s, style: '智能选股',
          price: x.p, change: x.ch, rps50: x.r50, rps120: x.r120, rps250: x.r250,
          trend: x.tr, leader: x.ld, node: x.nd, score: x.sc, newHigh: !!x.nh, vcp: !!x.vc,
          resist: x.rs, sectorRed: x.sr, risk: '智能选股标的，非池内深度分析',
          reason: '智能选股模式命中', volRatio: x.vr, turnover: x.i ? x.i.turnover : 0, aboveMa20: x.ma ? 1 : 0,
          r20: x.r20, r50: x.i ? null : 0, nmc: x.nmc, kline: [], indicators: x.i || {}
    };
  }
  window.AnbeiDetail = openDetail;
  window.AnbeiToggleWatch = function (code) { toggleWatch(code); };
  window.AnbeiAddWatch = function (codes) {
    var w = getWatch();
    codes.forEach(function (c) { if (w.indexOf(c) < 0) w.push(c); });
    try { localStorage.setItem('anbei-watch', JSON.stringify(w)); } catch (e) {}
    renderWatch();
    goto('smart', 'watch');
  };

  // ---------- 首页 ----------
  function renderBreadth() {
    var rows = (window.MARKET || []).filter(function (s) { return Number.isFinite(s.ch); });
    $('#sample').textContent = rows.length.toLocaleString() + ' 只 · 扫描于 ' + (D.generated || '—');
    var groups = new Map(), bins = Array(11).fill(0), rising = 0;
    rows.forEach(function (s) {
      var v = Math.abs(s.ch);
      var band = v >= 7 ? 5 : v >= 5 ? 4 : v >= 3 ? 3 : v >= 1 ? 2 : 1;
      bins[5 + Math.sign(s.ch) * band]++;
      if (s.ch > 0) rising++;
      if (!s.s) return;
      var g = groups.get(s.s) || {name:s.s, sum:0, count:0};
      g.count++; g.sum += s.ch;
      groups.set(s.s, g);
    });
    var labels = ['≤−7','−7~−5','−5~−3','−3~−1','−1~0','平盘','0~1','1~3','3~5','5~7','≥7'];
    var peak = Math.max.apply(null, bins) || 1;
    $('#breadthChart').innerHTML = rows.length ? '<div class="totals"><span>下跌 <b class="down">' +
      (rows.length - rising - bins[5]).toLocaleString() + '</b></span><span>平盘 <b>' + bins[5] +
      '</b></span><span>上涨 <b class="up">' + rising.toLocaleString() + '</b></span></div>' +
      '<div class="histogram" aria-label="涨跌幅分布，单位为百分比">' + bins.map(function (n,i) {
        return '<div><b>' + n + '</b><i class="' + cls(i-5) + '" style="height:' + (n/peak*74) +
          '%"></i><span>' + labels[i] + '</span></div>';
      }).join('') + '</div><div class="axis">涨跌幅 (%)</div>' : '暂无扫描数据';
    var leaders = Array.from(groups.values()).filter(function (g) { return g.count >= 10; })
      .sort(function (a,b) { return b.sum/b.count - a.sum/a.count; }).slice(0,6);
    $('#sectors').innerHTML = leaders.map(function (g,i) {
      var avg = g.sum/g.count;
      return '<div><small>0' + (i+1) + '</small><strong>' + g.name + '</strong><span>' + g.count +
        ' 只</span><b class="' + cls(avg) + '">' + sign(avg) + '%</b></div>';
    }).join('') || '暂无板块数据';
  }

  function renderHome() {
    $('#universeN').textContent = D.universe || '—';
    $('#pickN').textContent = STOCKS.length;
    $('#scanTime').textContent = D.generated || '--';
    $('#statRow').innerHTML = [
      ['全市场扫描', (D.universe || 0).toLocaleString()], ['精选股票池', STOCKS.length],
      ['三线红', D.threeRed ?? '—'], ['严格三线红', D.strictRed ?? '—']
    ].map(function (x) { return '<div>' + x[0] + '<b>' + x[1] + '</b></div>'; }).join('');
    var top = STOCKS.slice().sort(function (a, b) { return b.score - a.score; }).slice(0, 6);
    $('#homePicks').innerHTML = '<div class="pick-head"><span>股票</span><span>风格</span><span>近 20 日</span><span>价格</span><span>涨跌幅</span><span>评分</span></div>' +
      top.map(function (s) {
        var line = (s.kline || []).slice(-20);
        return '<button class="mini-pick" data-code="' + s.code + '"><strong>' + s.name +
          '<small>' + s.code.toUpperCase() + '</small></strong><span>' + (s.style || '—') +
          '</span><span>' + (sparkline(line, 100, 26, line.length && line[line.length-1][1] >= line[0][1]) || '—') +
          '</span><b>' + fmt(s.price) + '</b><b class="' + cls(s.change) + '">' + sign(s.change) +
          '%</b><b>' + s.score + '</b></button>';
      }).join('');
    $$('#homePicks .mini-pick').forEach(function (c) { c.onclick = function () { openDetail(c.dataset.code); }; });
  }

  // ---------- 启动 ----------
  function renderAll() { renderIndexes(); renderPicker(); renderWatch(); renderHome(); }
  renderBreadth();
  buildFilters();
  renderAll();
  loadIndexes(false);
  setInterval(function () { loadIndexes(false); }, 60000);
  var hash = (location.hash || '').replace('#', '');
  if (hash.indexOf('stock/') === 0) {
    goto('smart', 'picker');
    openDetail(hash.split('/')[1]);
  } else if (hash.indexOf('tool/') === 0) {
    openTool(hash.split('/')[1]);
  } else if (['picker', 'model', 'case', 'watch', 'themes', 'sentiment', 'lhb', 'insights'].indexOf(hash) >= 0) {
    goto('smart', hash);
  } else if (['home', 'smart', 'simulation', 'quant'].indexOf(hash) >= 0) goto(hash);
})();

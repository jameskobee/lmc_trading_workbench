(function () {
  'use strict';
  var SNAP = window.PULSE_SNAPSHOT || {};
  var MARKET = window.MARKET || [];
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var TABS = ['themes', 'sentiment', 'lhb'];
  var state = {
    date: SNAP.date || '--', prevDate: SNAP.prevDate || '--', dates: SNAP.dates || [],
    zt: (SNAP.zt || []).slice(), dt: (SNAP.dt || []).slice(), zb: (SNAP.zb || []).slice(),
    prevZt: (SNAP.prevZt || []).slice(), concepts: (SNAP.concepts || []).slice(),
    fund: (SNAP.fund || []).slice(), lhb: (SNAP.lhb || []).slice(), seats: SNAP.seats || {},
    themes: (SNAP.themes || []).slice(), history: (SNAP.history || []).slice(),
    prevPremium: SNAP.prevPremium || { avg: 0, win: 0, count: 0 },
    sources: SNAP.sources || [], generated: SNAP.generated || '--',
    live: false, status: '本地快照', selectedTheme: (SNAP.themes || [])[0] ? SNAP.themes[0].name : '',
    fundSort: 'net'
  };
  var activeTab = '', loaded = false, timer = null, refreshing = false;

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]; }); }
  function n(v) { return Number(v) || 0; }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function band(v, a, b) { return clamp((n(v) - a) / (b - a) * 100, 0, 100); }
  function yi(v) { return (n(v) / 1e8).toFixed(2); }
  function pct(v, d) { var x = n(v); return (x > 0 ? '+' : '') + x.toFixed(d == null ? 2 : d) + '%'; }
  function cls(v) { return n(v) > 0 ? 'up' : (n(v) < 0 ? 'down' : 'flat'); }
  function cdate(s) { return String(s || '').replace(/-/g, ''); }
  function maxLbc(arr) { return arr.reduce(function (a, p) { return Math.max(a, n(p.lbc)); }, 0); }
  function timeText(v) { var s = String(Math.round(n(v))).padStart(6, '0'); return s.slice(0, 2) + ':' + s.slice(2, 4); }

  function jsonp(url, param) {
    return new Promise(function (resolve) {
      var cb = '__wbp_' + Date.now() + '_' + Math.floor(Math.random() * 1e5);
      var sc = document.createElement('script'), done = false;
      function finish(v) {
        if (done) return; done = true;
        try { delete window[cb]; } catch (e) { window[cb] = null; }
        clearTimeout(tid); if (sc.parentNode) sc.parentNode.removeChild(sc);
        resolve(v);
      }
      var tid = setTimeout(function () { finish(null); }, 9000);
      window[cb] = function (d) { finish(d); };
      sc.src = url + '&' + param + '=' + cb;
      sc.onerror = function () { finish(null); };
      document.head.appendChild(sc);
    });
  }
  function pool(kind, date) {
    var ep = { zt: 'getTopicZTPool', dt: 'getTopicDTPool', zb: 'getTopicZBPool' }[kind];
    var url = 'https://push2ex.eastmoney.com/' + ep +
      '?ut=7eea3edcaed734bea9cbfc24409ed989&dpt=wz.ztzt&Pageindex=0&pagesize=300&sort=fbt%3Aasc&date=' + date;
    return jsonp(url, 'cb').then(function (o) {
      var arr = ((o && o.data && o.data.pool) || []);
      return arr.map(function (p) {
        var c = String(p.c || '');
        return { code: (n(p.m) === 1 ? 'sh' : 'sz') + c, num: c, name: p.n || '',
          price: n(p.p) / 1000, pct: n(p.zdp), amount: n(p.amount), lbc: n(p.lbc),
          fund: n(p.fund), fbt: n(p.fbt), lbt: n(p.lbt), zbc: n(p.zbc), hybk: p.hybk || '其他',
          ztp: n(p.ztp) / 1000, zf: n(p.zf) };
      });
    });
  }
  function loadConcepts() {
    return new Promise(function (resolve) {
      var sc = document.createElement('script'), done = false;
      function finish(v) { if (done) return; done = true; clearTimeout(tid); if (sc.parentNode) sc.parentNode.removeChild(sc); resolve(v); }
      var tid = setTimeout(function () { finish(null); }, 9000);
      sc.src = 'https://vip.stock.finance.sina.com.cn/q/view/newFLJK.php?param=class&_t=' + Date.now();
      sc.onload = function () {
        try {
          var d = window.S_Finance_bankuai_class || {}, rows = [];
          Object.keys(d).forEach(function (k) {
            var p = String(d[k]).split(',');
            if (p.length < 13) return;
            rows.push({ key: k, name: p[1], count: n(p[2]), price: n(p[3]), pct: n(p[5]),
              amount: n(p[7]), leaderCode: p[8], leaderPct: n(p[9]), leader: p[12] });
          });
          rows.sort(function (a, b) { return b.pct - a.pct; });
          finish(rows.slice(0, 60));
        } catch (e) { finish(null); }
      };
      sc.onerror = function () { finish(null); };
      document.head.appendChild(sc);
    });
  }
  function loadLhb(date) {
    var filter = encodeURIComponent("(TRADE_DATE='" + date + "')");
    var url = 'https://datacenter-web.eastmoney.com/api/data/v1/get?reportName=RPT_DAILYBILLBOARD_DETAILS' +
      '&columns=ALL&pageSize=100&pageNumber=1&sortColumns=SECURITY_CODE%2CTRADE_DATE&sortTypes=1%2C-1' +
      '&source=WEB&client=WEB&filter=' + filter;
    return jsonp(url, 'callback').then(function (o) {
      var rows = (o && o.result && o.result.data) || [];
      var out = rows.map(function (r) {
        var c = String(r.SECURITY_CODE || ''), secu = String(r.SECUCODE || '');
        return { code: (secu.slice(-2) === 'SH' || c.indexOf('6') === 0 ? 'sh' : 'sz') + c, num: c,
          name: r.SECURITY_NAME_ABBR || '', date: String(r.TRADE_DATE || '').slice(0, 10),
          close: n(r.CLOSE_PRICE), pct: n(r.CHANGE_RATE), turnover: n(r.TURNOVERRATE),
          net: n(r.BILLBOARD_NET_AMT), buy: n(r.BILLBOARD_BUY_AMT), sell: n(r.BILLBOARD_SELL_AMT),
          deal: n(r.BILLBOARD_DEAL_AMT), amount: n(r.ACCUM_AMOUNT), ratio: n(r.DEAL_NET_RATIO),
          reason: r.EXPLANATION || '', explain: r.EXPLAIN || '' };
      });
      out.sort(function (a, b) { return b.net - a.net; });
      return out.slice(0, 60);
    });
  }
  function fundCodes() {
    var codes = [], seen = {};
    var byAmount = MARKET.slice().sort(function (a, b) { return n((b.i || {}).amountYi) - n((a.i || {}).amountYi); }).slice(0, 90);
    byAmount.forEach(function (x) { if (!seen[x.c]) { seen[x.c] = 1; codes.push(x.c); } });
    state.zt.forEach(function (p) { if (!seen[p.code]) { seen[p.code] = 1; codes.push(p.code); } });
    return codes.slice(0, 140);
  }
  function loadFund() {
    var secids = fundCodes().map(function (c) { return (c.indexOf('sh') === 0 ? '1.' : '0.') + c.slice(2); }).join(',');
    var fields = 'f2,f3,f6,f12,f14,f62';
    var nodes = ['7', '20', '40', '82'];
    function attempt(i) {
      if (i >= nodes.length) return Promise.resolve(null);
      var url = 'https://' + nodes[i] + '.push2.eastmoney.com/api/qt/ulist.np/get?fltt=2&secids=' +
        encodeURIComponent(secids).replace(/%2C/g, ',').replace(/%2E/g, '.') + '&fields=' + fields;
      return jsonp(url, 'cb').then(function (o) {
        var diff = (o && o.data && o.data.diff) || [];
        if (!diff.length) return attempt(i + 1);
        return diff.map(function (d) {
          var num = String(d.f12 || '');
          return { code: (num.indexOf('6') === 0 || num.indexOf('9') === 0 ? 'sh' : 'sz') + num,
            name: d.f14 || '', price: n(d.f2), pct: n(d.f3), amount: n(d.f6), mainNet: n(d.f62) };
        }).sort(function (a, b) { return b.mainNet - a.mainNet; }).slice(0, 100);
      }).catch(function () { return attempt(i + 1); });
    }
    return attempt(0);
  }
  function sectorMetrics() {
    var out = {};
    for (var i = 0; i < MARKET.length; i++) {
      var x = MARKET[i], s = x.s || '其他';
      if (!out[s] && x.i) out[s] = x.i;
    }
    return out;
  }
  function buildThemes(zt, concepts) {
    var groups = {}, metrics = sectorMetrics();
    zt.forEach(function (p) { var k = p.hybk || '其他'; (groups[k] = groups[k] || []).push(p); });
    return Object.keys(groups).map(function (name) {
      var ps = groups[name], match = null;
      for (var i = 0; i < concepts.length; i++) {
        var c = concepts[i];
        if (c.name === name) { match = c; break; }
        if (!match && name && (name.indexOf(c.name) >= 0 || c.name.indexOf(name) >= 0)) match = c;
      }
      var ix = metrics[name] || {};
      return { name: name, ztCount: ps.length, maxLbc: maxLbc(ps),
        fund: ps.reduce(function (a, p) { return a + n(p.fund); }, 0),
        amount: ps.reduce(function (a, p) { return a + n(p.amount); }, 0),
        pct: match ? match.pct : null, concept: match ? match.name : '',
        leader: match ? match.leader : ps.slice().sort(function (a, b) { return b.lbc - a.lbc || b.fund - a.fund; })[0].name,
        sectorBreadth: ix.sectorBreadth, sectorRps: ix.sectorRps, sectorRed: ix.sectorRed,
        sectorUpRatio: ix.sectorUpRatio, firstLimit: Math.min.apply(null, ps.map(function (p) { return n(p.fbt) || 1e9; })),
        stocks: ps.slice().sort(function (a, b) { return b.lbc - a.lbc || b.fund - a.fund; }).slice(0, 8).map(function (p) {
          return { code: p.code, name: p.name, lbc: p.lbc, pct: p.pct, fund: p.fund, fbt: p.fbt };
        }) };
    }).sort(function (a, b) { return b.ztCount - a.ztCount || b.maxLbc - a.maxLbc || b.fund - a.fund; });
  }
  function refreshLive(manual) {
    if (refreshing) return Promise.resolve(false);
    refreshing = true;
    state.status = '正在连接公开行情接口…';
    updateSource();
    var results = {}, date = state.date, day = cdate(date);
    function mark(k, p) { return Promise.resolve(p).then(function (v) { if (v) results[k] = v; return v; }).catch(function () { return null; }); }
    return Promise.all([
      mark('zt', pool('zt', day)), mark('dt', pool('dt', day)), mark('zb', pool('zb', day)),
      mark('concepts', loadConcepts()), mark('lhb', loadLhb(date)), mark('fund', loadFund())
    ]).then(function () {
      var hits = Object.keys(results).length;
      if (results.zt) state.zt = results.zt;
      if (results.dt) state.dt = results.dt;
      if (results.zb) state.zb = results.zb;
      if (results.concepts) state.concepts = results.concepts;
      if (results.lhb) state.lhb = results.lhb;
      if (results.fund && results.fund.length) state.fund = results.fund;
      state.themes = buildThemes(state.zt, state.concepts.length ? state.concepts : (SNAP.concepts || []));
      if (!state.themes.some(function (t) { return t.name === state.selectedTheme; })) state.selectedTheme = state.themes[0] ? state.themes[0].name : '';
      state.live = hits > 0;
      state.status = hits >= 4 ? '实时接口已连接 · ' + hits + '/6 项刷新' :
        hits ? '部分实时接口可用 · ' + hits + '/6 项刷新，其余保留快照' :
        (manual ? '实时接口暂不可用 · 显示最新交易日快照' : '实时接口暂不可用 · 自动使用本地快照');
      refreshing = false; renderAll(); return state.live;
    });
  }

  function statCard(k, v, s, color) {
    return '<div class="pulse-stat"><div class="k">' + esc(k) + '</div><div class="v ' + (color || '') + '">' + esc(v) + '</div><div class="s">' + esc(s || '') + '</div></div>';
  }
  function renderCommon() {
    var ztN = state.zt.length, zbN = state.zb.length, maxB = maxLbc(state.zt);
    var seal = ztN + zbN ? 100 * ztN / (ztN + zbN) : 0;
    var last = state.history[state.history.length - 1] || {};
    $('#themeDate').textContent = state.date;
    $('#sentimentDate').textContent = state.date + ' 收盘口径';
    $('#lhbDate').textContent = state.date;
    $('#themeStats').innerHTML = [
      statCard('热门题材', state.themes.length, '涨停池行业聚合', 'blue'),
      statCard('涨停总数', ztN, state.date, 'hot'),
      statCard('最高连板', maxB + ' 板', '涨停池连板数', 'blue'),
      statCard('炸板数', zbN, '封板率 ' + seal.toFixed(1) + '%', 'cool')
    ].join('');
    $('#sentimentStats').innerHTML = [
      statCard('上涨家数', n(last.up).toLocaleString(), '本地日线全市场统计', 'hot'),
      statCard('下跌家数', n(last.down).toLocaleString(), '上涨占比 ' + n(last.upRatio).toFixed(1) + '%', 'cool'),
      statCard('涨停 / 跌停', ztN + ' / ' + state.dt.length, '真实涨跌停池', 'hot'),
      statCard('炸板 / 封板率', zbN + ' / ' + seal.toFixed(1) + '%', '炸板池与涨停池', 'blue'),
      statCard('最高连板', maxB + ' 板', '涨停池最高梯队', 'blue'),
      statCard('大幅回撤', n(last.bigDown), '单日跌幅 ≤ -5% 的代理口径', 'cool'),
      statCard('权重表现', pct(last.weight, 2), '前100大流通市值加权', ''),
      statCard('昨日涨停溢价', pct(state.prevPremium.avg, 2), '次日胜率 ' + n(state.prevPremium.win).toFixed(1) + '%', state.prevPremium.avg >= 0 ? 'hot' : 'cool')
    ].join('');
    var fundRows = getFundRows(), totalNet = state.lhb.reduce(function (a, r) { return a + n(r.net); }, 0);
    $('#lhbStats').innerHTML = [
      statCard('资金强度榜', fundRows.length, fundRows[0] && fundRows[0].proxy ? '封板资金代理' : '公开主力净额', 'blue'),
      statCard('龙虎榜上榜', state.lhb.length, '交易所盘后明细', 'blue'),
      statCard('榜单净买合计', yi(totalNet) + ' 亿', '买入额减卖出额', totalNet >= 0 ? 'hot' : 'cool'),
      statCard('最高单股净买', yi(state.lhb[0] ? state.lhb[0].net : 0) + ' 亿', state.lhb[0] ? state.lhb[0].name : '—', 'hot')
    ].join('');
  }

  function renderThemes() {
    var rows = state.themes;
    $('#themeList').innerHTML = rows.map(function (t, i) {
      return '<div class="theme-row' + (t.name === state.selectedTheme ? ' on' : '') + '" data-theme="' + esc(t.name) + '">' +
        '<span class="tr-rank">' + (i + 1) + '</span>' +
        '<div><div class="tr-name">' + esc(t.name) + '</div><div class="tr-sub">' + esc(t.concept || ('领涨 ' + t.leader)) +
        (t.sectorRed != null ? ' · 共振 ' + t.sectorRed + ' 家' : '') + '</div></div>' +
        '<span class="tr-num">' + t.ztCount + ' 停</span><span class="tr-lbc">' + t.maxLbc + ' 板</span>' +
        '<span class="tr-fund">' + yi(t.fund) + ' 亿</span></div>';
    }).join('') || '<div class="empty-state">暂无题材数据。</div>';
    $$('#themeList .theme-row').forEach(function (el) {
      el.onclick = function () { state.selectedTheme = el.dataset.theme; renderThemes(); };
    });
    var t = rows.filter(function (x) { return x.name === state.selectedTheme; })[0] || rows[0];
    if (!t) { $('#themeDetail').innerHTML = '<div class="empty-state">暂无题材数据。</div>'; return; }
    var metrics = [
      ['涨停个数', t.ztCount + ' 只'], ['最高连板', t.maxLbc + ' 板'], ['封板资金', yi(t.fund) + ' 亿'],
      ['板块涨幅', t.pct == null ? '—' : pct(t.pct)], ['板块RPS', t.sectorRps == null ? '—' : t.sectorRps],
      ['均线宽度', t.sectorBreadth == null ? '—' : t.sectorBreadth + '%'],
      ['三线红共振', t.sectorRed == null ? '—' : t.sectorRed + ' 家'],
      ['板块上涨占比', t.sectorUpRatio == null ? '—' : t.sectorUpRatio + '%'],
      ['最早封板', t.firstLimit && t.firstLimit < 1e9 ? timeText(t.firstLimit) : '—']
    ];
    $('#themeDetail').innerHTML = '<h4>' + esc(t.name) + '</h4><div class="td-sub">' + esc(t.concept ? ('关联概念：' + t.concept) : '涨停池行业分类') +
      ' · 代表股：' + esc(t.leader) + '</div><div class="td-metrics">' +
      metrics.map(function (g) { return '<div class="g"><div class="k">' + g[0] + '</div><div class="v">' + esc(g[1]) + '</div></div>'; }).join('') + '</div>' +
      '<div class="theme-stocks">' + t.stocks.map(function (p) {
        return '<div class="theme-stock" data-code="' + esc(p.code) + '"><div><b>' + esc(p.name) + '</b><span class="code">' + esc(p.code.toUpperCase()) + '</span></div>' +
          '<span class="lbc">' + p.lbc + ' 板</span><span class="fund">' + yi(p.fund) + ' 亿</span></div>';
      }).join('') + '</div><div class="td-actions"><button id="applyThemeBtn" class="btn-primary">按此题材运行自定义选股</button>' +
      '<button id="openThemeLeader" class="btn-ghost sm">查看代表股</button></div>';
    $$('#themeDetail .theme-stock').forEach(function (el) {
      el.onclick = function () { if (window.AnbeiDetail) window.AnbeiDetail(el.dataset.code); };
    });
    $('#applyThemeBtn').onclick = function () {
      if (window.AnbeiSmart && window.AnbeiSmart.applyTheme) {
        var codes = state.zt.filter(function (p) { return (p.hybk || '其他') === t.name; }).map(function (p) { return p.code; });
        if (!codes.length) codes = t.stocks.map(function (p) { return p.code; });
        window.AnbeiSmart.applyTheme(t.name, codes);
      }
    };
    $('#openThemeLeader').onclick = function () { if (t.stocks[0] && window.AnbeiDetail) window.AnbeiDetail(t.stocks[0].code); };
    $('#conceptList').innerHTML = state.concepts.slice(0, 24).map(function (c) {
      return '<div class="concept-row"><div><div class="cr-name">' + esc(c.name) + '</div><div class="cr-lead">领涨 ' +
        esc(c.leader || '—') + ' · ' + esc(c.count) + ' 只</div></div><span class="cr-num ' + cls(c.pct) + '">' + pct(c.pct) +
        '</span><span class="cr-pct">' + yi(c.amount) + ' 亿</span></div>';
    }).join('');
    $('#themeSource').textContent = '公开涨跌停池与概念行情聚合 · ' + state.date;
  }

  function emotionScore() {
    var last = state.history[state.history.length - 1] || {}, ztN = state.zt.length, zbN = state.zb.length;
    var seal = ztN + zbN ? 100 * ztN / (ztN + zbN) : 0;
    var parts = {
      涨停广度: band(ztN, 10, 80), 连板高度: band(maxLbc(state.zt), 2, 7), 封板质量: seal,
      涨跌家数: n(last.upRatio), 量能变化: band(last.volumeRatio, .7, 1.35),
      亏钱效应: 100 - band(last.bigDown, 20, 150), 权重表现: band(last.weight, -2, 2),
      昨日溢价: band(state.prevPremium.avg, -2, 4)
    };
    var weights = { 涨停广度: .18, 连板高度: .14, 封板质量: .13, 涨跌家数: .13, 量能变化: .09,
      亏钱效应: .12, 权重表现: .11, 昨日溢价: .10 };
    var score = 0, total = 0;
    Object.keys(parts).forEach(function (k) { score += parts[k] * weights[k]; total += weights[k]; });
    return { score: Math.round(score / (total || 1)), parts: parts, seal: seal, last: last };
  }
  function renderSentiment() {
    var e = emotionScore(), s = e.score, phase, trend;
    var recent = state.history.slice(-6, -1);
    var avgZt = recent.length ? recent.reduce(function (a, h) { return a + n(h.limitUp); }, 0) / recent.length : 0;
    trend = n(e.last.limitUp) > avgZt * 1.15 ? '升温' : (n(e.last.limitUp) < avgZt * .85 ? '降温' : '走平');
    if (s >= 76) phase = '高潮 / 主升';
    else if (s >= 62) phase = '发酵 / 修复';
    else if (s >= 46) phase = '混沌 / 轮动';
    else if (s >= 30) phase = '退潮 / 分歧';
    else phase = '冰点 / 防守';
    var color = s >= 62 ? 'var(--up)' : (s >= 40 ? 'var(--amber)' : 'var(--down)');
    $('#emotionGauge').innerHTML = '<div class="gauge-ring" style="background:conic-gradient(' + color + ' 0 ' + s + '%,var(--panel2) ' + s + '% 100%)">' +
      '<div class="gr-in"><b>' + s + '</b><span>情绪综合分</span></div></div>' +
      '<div class="gauge-copy"><div class="phase" style="color:' + color + '">' + phase + ' · ' + trend + '</div>' +
      '<p>综合涨停广度、连板高度、封板率、涨跌家数、量能、大幅回撤、权重表现与昨日涨停溢价。分数为研究用代理值，不等同于开盘啦官方情绪指标。</p>' +
      '<p class="muted">封板率 ' + e.seal.toFixed(1) + '%　·　上涨占比 ' + n(e.last.upRatio).toFixed(1) + '%　·　量能比 ' + n(e.last.volumeRatio).toFixed(2) + '</p></div>';
    var hist = state.history.slice(-30), maxZt = Math.max.apply(null, hist.map(function (h) { return n(h.limitUp); }).concat([1]));
    $('#historyChart').innerHTML = '<div class="chart-bars">' + hist.map(function (h) {
      var hp = Math.max(3, n(h.limitUp) / maxZt * 100), op = clamp(n(h.upRatio), 5, 100);
      return '<i style="height:' + hp + '%;opacity:' + (.35 + op / 160) + '" title="' + esc(h.date) + ' 涨停 ' + h.limitUp + ' · 上涨占比 ' + h.upRatio + '%"></i>';
    }).join('') + '</div><div class="chart-legend"><span>' + esc(hist[0] ? hist[0].date : '') + '</span><span>柱高=涨停数 · 透明度=上涨占比</span><span>' + esc(hist[hist.length - 1] ? hist[hist.length - 1].date : '') + '</span></div>';
    var groups = {};
    state.zt.forEach(function (p) { var k = n(p.lbc); groups[k] = (groups[k] || 0) + 1; });
    var keys = Object.keys(groups).map(Number).sort(function (a, b) { return b - a; });
    var maxG = Math.max.apply(null, keys.map(function (k) { return groups[k]; }).concat([1]));
    $('#lbcLadder').innerHTML = keys.map(function (k) {
      return '<div class="ladder-row"><span class="lb">' + (k >= 2 ? k + ' 连板' : '首板') + '</span>' +
        '<span class="track"><i style="width:' + (groups[k] / maxG * 100) + '%"></i></span><span class="n">' + groups[k] + '</span></div>';
    }).join('') || '<div class="empty-state">暂无连板梯队。</div>';
    $('#emotionFactors').innerHTML = Object.keys(e.parts).map(function (k) {
      return '<div class="factor-row"><span class="fl">' + esc(k) + '</span><span class="ft"><i style="width:' + e.parts[k] + '%"></i></span><span class="fv">' + Math.round(e.parts[k]) + '</span></div>';
    }).join('');
  }

  function getFundRows() {
    if (state.fund.length) return state.fund.map(function (r) { return { code: r.code, name: r.name, pct: r.pct, amount: r.amount, mainNet: r.mainNet, proxy: false }; });
    return state.zt.map(function (p) { return { code: p.code, name: p.name, pct: p.pct, amount: p.amount, mainNet: p.fund, proxy: true, lbc: p.lbc, hybk: p.hybk }; });
  }
  var SORTS = [
    { k: 'net', n: '主力净额', f: function (a, b) { return b.mainNet - a.mainNet; } },
    { k: 'pct', n: '涨幅', f: function (a, b) { return b.pct - a.pct; } },
    { k: 'amount', n: '成交额', f: function (a, b) { return b.amount - a.amount; } }
  ];
  function renderLhb() {
    $('#fundSortChips').innerHTML = SORTS.map(function (s) {
      return '<button class="chip' + (s.k === state.fundSort ? ' on' : '') + '" data-sort="' + s.k + '">' + s.n + '</button>';
    }).join('');
    $$('#fundSortChips .chip').forEach(function (b) {
      b.onclick = function () { state.fundSort = b.dataset.sort; renderLhb(); };
    });
    var sort = SORTS.filter(function (s) { return s.k === state.fundSort; })[0] || SORTS[0];
    var rows = getFundRows().sort(sort.f).slice(0, 30), proxy = rows[0] && rows[0].proxy;
    $('#fundTable').innerHTML = '<table class="ptable"><thead><tr><th>#</th><th>股票</th><th class="num">涨跌幅</th>' +
      '<th class="num">' + (proxy ? '封板资金' : '主力净额') + '</th><th class="num">成交额</th><th>' + (proxy ? '题材 / 连板' : '资金口径') + '</th></tr></thead><tbody>' +
      rows.map(function (r, i) {
        return '<tr data-code="' + esc(r.code) + '"><td>' + (i + 1) + '</td><td><span class="nm">' + esc(r.name) + '</span><span class="cd">' + esc(r.code.toUpperCase()) + '</span></td>' +
          '<td class="num ' + cls(r.pct) + '">' + pct(r.pct) + '</td><td class="num ' + (r.mainNet >= 0 ? 'up' : 'down') + '">' + yi(r.mainNet) + ' 亿</td>' +
          '<td class="num">' + yi(r.amount) + ' 亿</td><td>' + (proxy ? esc(r.hybk || '—') + ' · ' + r.lbc + '板' : '公开主力净流入') + '</td></tr>';
      }).join('') + '</tbody></table>';
    $$('#fundTable tbody tr').forEach(function (tr) {
      tr.onclick = function () { if (window.AnbeiDetail) window.AnbeiDetail(tr.dataset.code); };
    });
    $('#fundNote').textContent = proxy ?
      '当前展示涨停池封板资金代理榜：公开编号节点实时主力净额暂未连通。数值为涨停封单资金，并非开盘啦「区间主力净额 / 大单透视」；点击股票可打开工作台详情。' :
      '资金榜来自东方财富公开编号节点行情的当日主力净流入字段，按当前排序展示重点股票；不含开盘啦官方时间轴数据与大单逐笔明细，自主复刻的区间强度时间轴见「独家标签」页。';
    $('#lhbTable').innerHTML = '<table class="ptable"><thead><tr><th>#</th><th>股票</th><th class="num">涨跌幅</th><th class="num">净买额</th>' +
      '<th class="num">买入额</th><th class="num">卖出额</th><th class="num">换手</th><th>上榜原因</th></tr></thead><tbody>' +
      state.lhb.slice(0, 40).map(function (r, i) {
        return '<tr data-num="' + esc(r.num) + '"><td>' + (i + 1) + '</td><td><span class="nm">' + esc(r.name) + '</span><span class="cd">' + esc(r.code.toUpperCase()) + '</span></td>' +
          '<td class="num ' + cls(r.pct) + '">' + pct(r.pct) + '</td><td class="num ' + (r.net >= 0 ? 'up' : 'down') + '">' + yi(r.net) + ' 亿</td>' +
          '<td class="num">' + yi(r.buy) + ' 亿</td><td class="num">' + yi(r.sell) + ' 亿</td><td class="num">' + n(r.turnover).toFixed(1) + '%</td>' +
          '<td class="reason" title="' + esc(r.reason) + '">' + esc(r.reason) + '</td></tr>';
      }).join('') + '</tbody></table>';
    $$('#lhbTable tbody tr').forEach(function (tr) {
      tr.onclick = function () { showSeats(tr.dataset.num); };
    });
  }
  function showSeats(num) {
    var r = state.lhb.filter(function (x) { return x.num === num; })[0];
    var seats = state.seats[num] || [];
    var el = $('#seatDetail');
    el.className = 'seat-detail show';
    el.innerHTML = '<h4>' + esc(r ? r.name : num) + ' · 买入席位前五</h4>' +
      (seats.length ? '<div class="seat-row" style="border-top:0;color:var(--dim)"><span>营业部 / 席位</span><span class="num">买入</span><span class="num">卖出</span><span class="num">净额</span></div>' +
        seats.map(function (s) {
          return '<div class="seat-row"><span>' + esc(s.dept) + '</span><span class="num">' + yi(s.buy) + '亿</span><span class="num">' + yi(s.sell) + '亿</span><span class="num ' + (s.net >= 0 ? 'up' : 'down') + '">' + yi(s.net) + '亿</span></div>';
        }).join('') : '<div class="muted">该股暂无席位快照，可点击「刷新实时数据」后重试。</div>') +
      '<div class="pulse-note">席位来自东方财富数据中心公开买入席位明细；机构专用、陆股通专用需结合买卖双向金额判断，不能直接等同建仓。</div>';
  }

  function updateSource() {
    var el = $('#pulseSourceNote');
    if (!el) return;
    el.innerHTML = '<b>' + esc(state.status) + '</b>　·　快照生成：' + esc(state.generated) + '　·　交易日：' + esc(state.date) +
      '<br>数据来源：' + esc((state.sources || []).join('、')) +
      '<br>功能参考开盘啦的题材库、市场情绪、龙虎榜及其独家标签/算法形态，均以公开接口、公开日线自主等价复刻（见「独家标签」页）；不含官方专有参数、特色标签库、逐笔竞价或大单透视数据。所有指标仅供个人研究，不构成投资建议。';
  }
  function renderAll() { renderCommon(); renderThemes(); renderSentiment(); renderLhb(); updateSource(); }

  function activate(k) {
    if (TABS.indexOf(k) < 0) { clearInterval(timer); timer = null; activeTab = ''; return; }
    activeTab = k; renderAll();
    if (!loaded) { loaded = true; refreshLive(false); }
    clearInterval(timer);
    timer = setInterval(function () { if (TABS.indexOf(activeTab) >= 0) refreshLive(false); }, 60000);
  }
  if ($('#pulseRefresh')) $('#pulseRefresh').onclick = function () { refreshLive(true); };
  renderAll();
  var hash = (location.hash || '').replace('#', '');
  if (TABS.indexOf(hash) >= 0) activate(hash);
  window.WorkbenchPulse = { activate: activate, refresh: refreshLive, state: state };
})();

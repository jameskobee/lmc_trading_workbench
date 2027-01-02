(function () {
  'use strict';
  var SNAP = window.PULSE_SNAPSHOT || {};
  var MARKET = window.MARKET || [];
  var THS = window.THS_SNAPSHOT || {};
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var TABS = ['themes', 'sentiment', 'lhb'];
  // 交易日推进：每日更新会重建 ths-snapshot.js 并写入真实最新交易日，
  // 取它与快照日期的较大者，让题材库/情绪/龙虎榜跟随当天数据，而非锁死在打包日。
  var initDate = (THS.date && THS.date > (SNAP.date || '')) ? THS.date : (SNAP.date || '--');
  var state = {
    date: initDate, prevDate: SNAP.prevDate || '--', dates: SNAP.dates || [],
    zt: (SNAP.zt || []).slice(), dt: (SNAP.dt || []).slice(), zb: (SNAP.zb || []).slice(),
    prevZt: (SNAP.prevZt || []).slice(), concepts: (SNAP.concepts || []).slice(),
    fund: (SNAP.fund || []).slice(), lhb: (SNAP.lhb || []).slice(), seats: SNAP.seats || {},
    themes: (SNAP.themes || []).slice(), history: (SNAP.history || []).slice(),
    ths: (THS.zt || []).slice(), thsDate: THS.date || '',
    prevPremium: SNAP.prevPremium || { avg: 0, win: 0, count: 0 },
    sources: SNAP.sources || [], generated: SNAP.generated || '--',
    live: false, status: '本地快照', selectedTheme: (SNAP.themes || [])[0] ? SNAP.themes[0].name : '',
    fundSort: 'net', themeSort: 'heat'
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
  // 涨停判定：主板 9.7%、创业板/科创 19.4%、ST 4.8%（按涨幅代理）
  function isLimitUp(p) {
    var pv = n(p && (p.pct != null ? p.pct : p.ch));
    var code = String((p && (p.code || p.c)) || ''), name = String((p && (p.name || p.n)) || '');
    var th = name.indexOf('ST') >= 0 ? 4.8 : (/^(sz30|sh688)/.test(code) ? 19.4 : 9.7);
    return pv >= th;
  }
  function ztBold(p, text) {
    return '<b class="' + (isLimitUp(p) ? 'zt-name' : '') + '">' + esc(text || (p && (p.name || p.n)) || '') + '</b>';
  }
  // 行业板块 → 全市场成分股（来自本地日线快照，按当日涨幅降序）
  var SECTOR_STOCKS = (function () {
    var m = {};
    MARKET.forEach(function (x) {
      if(WB_SCORES.history.at(-1).stale?.[x.c])return;
      Boards.labels(x.c).filter(Boolean).forEach(s=>{
        (m[s] = m[s] || []).push({code:x.c,name:x.n,pct:n(x.ch),price:n(x.p),r50:n(x.r50),r120:n(x.r120),r250:n(x.r250),ma:!!x.ma});
      });
    });
    Object.keys(m).forEach(function (k) { m[k].sort(function (a, b) { return b.pct - a.pct; }); });
    return m;
  })();
  function relatedStocks(name, ztStocks) {
    const hits=new Set(ztStocks.map(x=>x.code));
    var rows=(SECTOR_STOCKS[name]||[]).map(x=>({...x,isZt:hits.has(x.code)}));
    return rows.sort(function (a, b) { return (b.isZt ? 1 : 0) - (a.isZt ? 1 : 0) || b.pct - a.pct; });
  }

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
  // 同花顺涨停池：reason_type 字段是真实市场概念题材名（如 DeepSeek概念/华为昇腾/量子科技），
  // 支持跨域读取。用于把题材名从"行业板块"升级为"市场概念"，与开盘啦题材命名口径一致。
  function loadTHS(date) {
    var d = String(date || '').replace(/-/g, '');
    var url = 'https://data.10jqka.com.cn/dataapi/limit_up/limit_up_pool?page=1&limit=200' +
      '&field=199112,10,9001,330323,330324,330325,9002,330329,133971,133970,1968584,3475914,9003,9004' +
      '&filter=HS,GEM2STAR&order_field=330324&order_type=0&date=' + d;
    return fetch(url, { credentials: 'omit' }).then(function (r) { return r.ok ? r.json() : null; }).then(function (o) {
      var info = (o && o.data && o.data.info) || [];
      if (!info.length) return null;
      function lbc(h) { var m = String(h || '').match(/(\d+)板/); return m ? n(m[1]) : 1; }
      return info.map(function (x) {
        var code = String(x.code || '');
        var mk = /^[69]/.test(code) ? 'sh' : (/^[48]/.test(code) ? 'bj' : 'sz');
        return { code: mk + code, num: code, name: x.name || '',
          pct: n(x.change_rate), lbc: lbc(x.high_days), hd: x.high_days || '',
          fund: n(x.order_amount), fbt: n(x.first_limit_up_time),
          reason: String(x.reason_type || '').replace(/＋/g, '+') };
      });
    }).catch(function () { return null; });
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
    for (const [s,rows] of Object.entries(SECTOR_STOCKS)) {
      const avg=fn=>Math.round(10*rows.reduce((sum,x)=>sum+fn(x),0)/rows.length)/10;
      out[s]={sectorBreadth:avg(x=>x.ma?100:0),sectorRps:avg(x=>x.r250),
        sectorRed:rows.filter(x=>Math.min(x.r50,x.r120,x.r250)>=87).length,
        sectorUpRatio:avg(x=>x.pct>0?100:0),pct:avg(x=>x.pct)};
    }
    return out;
  }
  // 题材家族：把细分概念归入母题材，形成开盘啦式「母题材 → 子题材」缩进层级。
  // 只有当母题材当日确实出现在涨停原因中才建立层级，避免凭空捏造。
  var THEME_FAMILIES = [
    { parent: '大消费', children: ['乳业','饮品','饮料','零售','百货零售','复合调味品','中华老字号','景区运营','非遗文旅','沙县小吃','食品','餐饮','旅游','消费','新消费','首店经济'] },
    { parent: 'DeepSeek概念', children: ['DeepSeek','DeepSeek拟IPO','参股','DeepSeek产业链'] },
    { parent: '量子科技', children: ['后量子密码','抗量子密码','量子计算','量子通信'] },
    { parent: '人形机器人', children: ['机器人','机器人概念','灵巧手','减速器','丝杠','PEEK材料'] },
    { parent: '华为昇腾', children: ['华为','鸿蒙','海思','昇腾','华为汽车','华为鸿蒙','华为海思'] },
    { parent: '商业航天', children: ['卫星互联网','航天','火箭','低空经济'] },
    { parent: '国企改革', children: ['央企','国企','国资','地方国资','资产注入','重组'] }
  ];
  function familyParent(name) {
    for (var i = 0; i < THEME_FAMILIES.length; i++) {
      var f = THEME_FAMILIES[i];
      if (f.children.some(function (c) { return name === c || name.indexOf(c) >= 0 || c.indexOf(name) >= 0; })) return f.parent;
    }
    return null;
  }
  function splitReason(s) {
    return String(s || '').replace(/＋/g, '+').split('+').map(function (x) { return x.trim(); }).filter(Boolean);
  }
  function conceptPct(name, concepts) {
    for (var i = 0; i < concepts.length; i++) {
      var c = concepts[i];
      if (c.name === name) return n(c.pct);
      if (name && (name.indexOf(c.name) >= 0 || c.name.indexOf(name) >= 0)) return n(c.pct);
    }
    return 0;
  }
  // 用同花顺涨停原因构建"市场概念题材"（与开盘啦题材口径一致）；无数据时退回行业板块口径。
  function buildThemes(zt, concepts) {
    var metrics = sectorMetrics(), byName = {};
    var source = (state.ths && state.ths.length) ? state.ths : null;
    if (source) {
      source.forEach(function (p) {
        splitReason(p.reason).forEach(function (name) {
          var g = byName[name] = byName[name] || { name: name, ps: [], tokens: {} };
          g.ps.push(p);
        });
      });
    } else {
      zt.forEach(function (p) {
        var name = Boards.industry(p.code);
        var g = byName[name] = byName[name] || { name: name, ps: [], tokens: {} };
        g.ps.push(p);
      });
    }
    var raw = Object.keys(byName).map(function (name) {
      var g = byName[name], ps = g.ps;
      var ix = metrics[name] || {};
      var fund = ps.reduce(function (a, p) { return a + n(p.fund); }, 0);
      var amount = ps.reduce(function (a, p) { return a + n(p.amount || (p.price || 0) * 1e5); }, 0);
      var lbc = maxLbc(ps);
      var first = Math.min.apply(null, ps.map(function (p) { return n(p.fbt) || 1e9; }));
      var cpct = ix.pct;
      // 概念板块涨幅无匹配时，用成分涨停股当日平均涨幅作为代理（开盘啦"涨幅"列口径的公开近似）
      var proxyPct = ps.reduce(function (a, p) { return a + n(p.pct); }, 0) / (ps.length || 1);
      var dispPct = cpct ?? proxyPct;
      // 开盘啦式热度：涨停家数 46%（主导）+ 连板高度 14% + 封板资金 16% + 涨幅 10% + 三线红共振 7% + 成交 7%
      // 连板高度封顶到 5 板计权，避免单只高标把弱题材顶到榜首
      var heat = band(ps.length, 1, 10) * .46 + band(Math.min(lbc, 5), 1, 5) * .14 + band(fund / 1e7, .5, 30) * .16 +
        band(dispPct, 0, 12) * .10 + band(n(ix.sectorRed), 0, 30) * .07 + band(amount / 1e8, 1, 40) * .07;
      var stocks = ps.slice().sort(function (a, b) { return b.lbc - a.lbc || b.fund - a.fund; }).map(function (p) {
        return { code: p.code, name: p.name, lbc: p.lbc, pct: p.pct, fund: p.fund, fbt: p.fbt,
          price: p.price || 0, reason: p.reason || '', isZt: true };
      });
      // 小表格分组：用该题材个股的其它涨停原因作为二级分组（如 大消费 → 乳业 / 饮品）
      var sub = {}, others = {};
      ps.forEach(function (p) {
        splitReason(p.reason).forEach(function (t) {
          if (t === name) return;
          others[t] = (others[t] || 0) + 1;
        });
      });
      Object.keys(others).sort(function (a, b) { return others[b] - others[a]; }).slice(0, 12).forEach(function (t) { sub[t] = []; });
      ps.forEach(function (p) {
        var toks = splitReason(p.reason).filter(function (t) { return t !== name && sub[t] != null; });
        var key = toks[0] || '其他';
        (sub[key] = sub[key] || []).push(p);
      });
      var groups = Object.keys(sub).filter(function (k) { return sub[k].length; }).map(function (k) {
        return { name: k, stocks: sub[k].map(function (p) {
          return { code: p.code, name: p.name, lbc: p.lbc, pct: p.pct, fund: p.fund, isZt: true };
        }) };
      }).sort(function (a, b) { return b.stocks.length - a.stocks.length; });
      var hot = ps.length >= 4 || heat >= 72 ? '持续火爆' : (ps.length >= 2 || heat >= 55 ? '火爆' : '');
      return { name: name, ztCount: ps.length, maxLbc: lbc, heat: Math.round(heat), fund: fund, amount: amount,
        pct: dispPct, pctProxy: cpct==null, concept: name, leader: stocks[0] ? stocks[0].name : '—',
        sectorBreadth: ix.sectorBreadth, sectorRps: ix.sectorRps, sectorRed: ix.sectorRed,
        sectorUpRatio: ix.sectorUpRatio, firstLimit: first, stocks: stocks, groups: groups,
        parent: familyParent(name), hot: hot,
        related: relatedStocks(name, stocks) };
    });
    // 仅保留有 2+ 涨停或热度过线的题材，贴近开盘啦"热门题材榜"口径
    var rows = raw.filter(function (t) { return t.ztCount >= 2 || t.heat >= 50; });
    rows.sort(function (a, b) { return b.heat - a.heat || b.ztCount - a.ztCount || b.maxLbc - a.maxLbc || b.fund - a.fund; });
    // 标注子题材，供列表缩进渲染；母题材缺失时子题材提升为独立题材
    rows.forEach(function (t) {
      t.isChild = !!(t.parent && rows.some(function (x) { return x.name === t.parent && x !== t; }));
    });
    return rows;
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
      mark('concepts', loadConcepts()), mark('lhb', loadLhb(date)), mark('fund', loadFund()), mark('ths', loadTHS(date))
    ]).then(function () {
      var hits = Object.keys(results).length;
      if (results.zt) state.zt = results.zt;
      if (results.dt) state.dt = results.dt;
      if (results.zb) state.zb = results.zb;
      if (results.concepts) state.concepts = results.concepts;
      if (results.ths && results.ths.length) { state.ths = results.ths; state.thsDate = state.date; }
      if (results.lhb) state.lhb = results.lhb;
      if (results.fund && results.fund.length) state.fund = results.fund;
      state.themes = buildThemes(state.zt, state.concepts.length ? state.concepts : (SNAP.concepts || []));
      if (!state.themes.some(function (t) { return t.name === state.selectedTheme; })) state.selectedTheme = state.themes[0] ? state.themes[0].name : '';
      state.live = hits > 0;
      state.status = hits >= 5 ? '实时接口已连接 · ' + hits + '/7 项刷新' :
        hits ? '部分实时接口可用 · ' + hits + '/7 项刷新，其余保留快照' :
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
      statCard('热门题材', state.themes.length, '按热度排序 · 含涨停家数', 'blue'),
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
    // 按热度 / 按涨幅排序（开盘啦顶部排序口径）
    var rows = state.themes.slice();
    if (state.themeSort === 'pct') rows.sort(function (a, b) { return n(b.pct) - n(a.pct) || b.heat - a.heat; });
    var sortHtml = '<div class="theme-sort">排序：<button class="ts-btn' + (state.themeSort === 'heat' ? ' on' : '') + '" data-sort="heat">按热度</button>' +
      '<span class="ts-sep">|</span><button class="ts-btn' + (state.themeSort === 'pct' ? ' on' : '') + '" data-sort="pct">按涨幅</button></div>';
    var parentIdx = 0;
    var listHtml = rows.map(function (t, i) {
      var childCls = t.isChild ? ' child' : '';
      var branch = t.isChild ? '<span class="tr-branch">└</span>' : '<span class="tr-branch"></span>';
      var rank = t.isChild ? '<span class="tr-rank"></span>' : '<span class="tr-rank">' + (++parentIdx) + '.</span>';
      var hotTag = t.hot ? '<span class="tr-hot">' + esc(t.hot) + '</span>' : '';
      return '<div class="theme-row' + childCls + (t.name === state.selectedTheme ? ' on' : '') + '" data-theme="' + esc(t.name) + '">' +
        rank + branch +
        '<div class="tr-main"><div class="tr-name"><span class="tr-name-t">' + esc(t.name) + '</span><span class="tr-ztn">' + t.ztCount + '个涨停</span>' + hotTag + '</div>' +
        '<div class="tr-sub">领涨 ' + esc(t.leader) + ' · ' + (t.maxLbc >= 2 ? t.maxLbc + ' 连板 · ' : '') + '热度 ' + n(t.heat) + '</div></div>' +
        '<span class="tr-pct ' + cls(t.pct) + '">' + (t.pct == null ? '—' : pct(t.pct)) + '</span></div>';
    }).join('') || '<div class="empty-state">暂无题材数据。</div>';
    $('#themeList').innerHTML = sortHtml + listHtml;
    $$('#themeList .ts-btn').forEach(function (b) {
      b.onclick = function (e) { e.stopPropagation(); state.themeSort = b.dataset.sort; renderThemes(); };
    });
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
    // 开盘啦式「小表格」：按二级分组（如 大消费 → 乳业 / 饮品）列出个股，涨停红字
    var groups = (t.groups && t.groups.length) ? t.groups : [{ name: '涨停个股', stocks: t.stocks }];
    var tableHtml = groups.map(function (g) {
      var cells = g.stocks.map(function (p) {
        return '<div class="stk-cell" data-code="' + esc(p.code) + '" title="' + esc(p.name + ' ' + p.lbc + '板') + '">' + ztBold(p) + '</div>';
      }).join('');
      return '<div class="mini-row"><div class="mini-gname">' + esc(g.name) + '</div><div class="mini-cells">' + cells + '</div></div>';
    }).join('');
    var relRows = (t.related || []).slice(0, 40).map(function (p) {
      return '<div class="sector-stock' + (p.isZt ? ' on' : '') + '" data-code="' + esc(p.code) + '">' +
        '<span class="ss-name">' + ztBold(p) + '</span><span class="ss-code">' + esc(p.code.toUpperCase()) + '</span>' +
        '<span class="ss-pct ' + cls(p.pct) + '">' + pct(p.pct) + '</span>' +
        '<span class="ss-tag">' + (p.isZt ? '涨停' : (n(p.r50) >= 87 ? 'RPS强' : '')) + '</span></div>';
    }).join('');
    $('#themeDetail').innerHTML = '<div class="td-head"><h4>' + esc(t.name) + (t.pct != null ? '<span class="td-pct ' + cls(t.pct) + '">' + pct(t.pct) + '</span>' : '') + '</h4>' +
      (t.hot ? '<span class="heat-pill">' + esc(t.hot) + '</span>' : '') + '</div>' +
      '<div class="td-sub">涨停 ' + t.ztCount + ' 只 · 代表股 ' + esc(t.leader) + ' · 热度 ' + n(t.heat) + ' · 板块涨幅' + (t.pctProxy ? '(成分涨停股代理)' : '') + ' · 交易日 ' + esc(state.thsDate || state.date) + '</div>' +
      '<div class="mini-table"><div class="mini-table-title">' + esc(t.name) + '<span>涨停原因分组 · 红字为涨停</span></div>' + tableHtml + '</div>' +
      '<div class="dt-label">关键指标 <span>公开涨停池 + 本地日线聚合</span></div>' +
      '<div class="td-metrics">' + metrics.map(function (g) { return '<div class="g"><div class="k">' + g[0] + '</div><div class="v">' + esc(g[1]) + '</div></div>'; }).join('') + '</div>' +
      '<div class="dt-label">同花顺同名板块 <span>'+Boards.fetched+' · 最多显示 40 只</span></div>' +
      '<div class="sector-stocks">' + (relRows || '<div class="empty-state">暂无板块成分股。</div>') + '</div>' +
      '<div class="td-actions"><button id="applyThemeBtn" class="btn-primary">按此题材运行自定义选股</button>' +
      '<button id="openThemeLeader" class="btn-ghost sm">查看代表股</button></div>';
    $$('#themeDetail .stk-cell, #themeDetail .sector-stock').forEach(function (el) {
      el.onclick = function () { if (window.AnbeiDetail) window.AnbeiDetail(el.dataset.code); };
    });
    $('#applyThemeBtn').onclick = function () {
      if (window.AnbeiSmart && window.AnbeiSmart.applyTheme) {
        var codes = (t.related.length?t.related:t.stocks).map(function (p) { return p.code; });
        if (!codes.length) codes = state.zt.filter(function (p) { return (p.hybk || '其他') === t.name; }).map(function (p) { return p.code; });
        window.AnbeiSmart.applyTheme(t.name, codes);
      }
    };
    $('#openThemeLeader').onclick = function () { if (t.stocks[0] && window.AnbeiDetail) window.AnbeiDetail(t.stocks[0].code); };
    $('#conceptList').innerHTML = state.concepts.slice(0, 24).map(function (c) {
      return '<div class="concept-row"><div><div class="cr-name">' + esc(c.name) + '</div><div class="cr-lead">领涨 ' +
        esc(c.leader || '—') + ' · ' + esc(c.count) + ' 只</div></div><span class="cr-num ' + cls(c.pct) + '">' + pct(c.pct) +
        '</span><span class="cr-pct">' + yi(c.amount) + ' 亿</span></div>';
    }).join('');
    $('#themeSource').textContent = '同花顺涨停原因(市场概念) + 公开涨跌停池聚合 · ' + (state.thsDate || state.date);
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
  // 首次加载用本地快照重建题材（快照自身没有 related/heat 字段）
  state.themes = buildThemes(state.zt, state.concepts.length ? state.concepts : (SNAP.concepts || []));
  renderAll();
  var hash = (location.hash || '').replace('#', '');
  if (TABS.indexOf(hash) >= 0) activate(hash);
  window.WorkbenchPulse = { activate: activate, refresh: refreshLive, state: state };
})();

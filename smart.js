(function () {
  'use strict';
  var MARKET = window.MARKET || [];
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var fmt = function (n, d) { return Number(n || 0).toFixed(d == null ? 2 : d); };
  var clamp = function (v, lo, hi) { return Math.max(lo, Math.min(hi, v)); };
  var STORAGE = 'workbench-custom-indicators-v3';

  // 模式配置由 modes.js 提供；以后新增交易者模式只需追加配置。
  var MODES = (window.WB_MODES || []).slice();
  if (!MODES.length) MODES = [{ id: 'custom', name: '自定义模式', badge: 'DIY', desc: '全指标自定义', custom: true }];

  var GROUPS = [
    { k: 'trend', n: '趋势与均线', icon: '↗' },
    { k: 'momentum', n: '动量与振荡', icon: '∿' },
    { k: 'volume', n: '量价与资金', icon: '▥' },
    { k: 'volatility', n: '波动与风险', icon: '◌' },
    { k: 'pattern', n: '形态与突破', icon: '◇' },
    { k: 'relative', n: '相对强弱与板块', icon: '⌁' },
    { k: 'emotion', n: '情绪与交易热度', icon: '✦', proxy: true },
    { k: 'risk', n: '流动性与风控', icon: '◈' }
  ];

  // k=字段 g=分类 n=名称 a/b=允许范围 rec=启用时推荐区间 step/unit/desc/proxy
  function d(k, g, n, a, b, rec, step, unit, desc, proxy) {
    return { k: k, g: g, n: n, min: a, max: b, rec: rec, step: step || 1, unit: unit || '', desc: desc || '', proxy: !!proxy };
  }
  var B = [0, 1];
  var INDICATORS = [
    // 趋势与均线
    d('aboveMa5', 'trend', '站上 MA5', 0, 1, [1, 1], 1, '', '收盘价高于5日均线'),
    d('aboveMa10', 'trend', '站上 MA10', 0, 1, [1, 1], 1, '', '收盘价高于10日均线'),
    d('aboveMa20', 'trend', '站上 MA20', 0, 1, [1, 1], 1, '', '收盘价高于20日均线'),
    d('aboveMa60', 'trend', '站上 MA60', 0, 1, [1, 1], 1, '', '收盘价高于60日均线'),
    d('aboveMa120', 'trend', '站上 MA120', 0, 1, [1, 1], 1, '', '收盘价高于120日均线'),
    d('aboveMa250', 'trend', '站上 MA250', 0, 1, [1, 1], 1, '', '收盘价高于250日均线，数据不足时不入选'),
    d('maAlign', 'trend', '均线多头排列', 0, 1, [1, 1], 1, '', 'MA20 > MA60 > MA120 且价格在MA20上方'),
    d('ma20Slope', 'trend', 'MA20 斜率', -20, 30, [0, 12], .1, '%', 'MA20 近5日变化率'),
    d('ma60Slope', 'trend', 'MA60 斜率', -12, 15, [0, 8], .1, '%', 'MA60 近5日变化率'),
    d('distMa20', 'trend', '偏离 MA20', -30, 70, [-5, 20], .5, '%', '价格相对MA20的乖离程度'),
    d('distMa60', 'trend', '偏离 MA60', -60, 90, [0, 45], .5, '%', '价格相对MA60的乖离程度'),
    d('distMa250', 'trend', '偏离 MA250', -80, 200, [0, 100], 1, '%', '价格相对年线的乖离程度'),
    d('high250Dist', 'trend', '距250日高点', -100, 0, [-15, 0], 1, '%', '越接近0越靠近一年高点'),
    d('low250Dist', 'trend', '距250日低点', 0, 500, [15, 300], 1, '%', '相对一年低点的涨幅'),
    d('adx14', 'trend', 'ADX(14)', 0, 100, [20, 80], 1, '', '趋势强度，不区分方向'),
    d('diSpread', 'trend', 'DMI 多空差', -100, 100, [0, 60], 1, '', '+DI 减 -DI'),
    // 动量与振荡
    d('rps20', 'momentum', 'RPS20', 0, 100, [85, 100], 1, '', '20日涨幅全市场百分位'),
    d('rps50', 'momentum', 'RPS50', 0, 100, [85, 100], 1, '', '50日涨幅全市场百分位'),
    d('rps120', 'momentum', 'RPS120', 0, 100, [85, 100], 1, '', '120日涨幅全市场百分位'),
    d('rps250', 'momentum', 'RPS250', 0, 100, [85, 100], 1, '', '250日涨幅全市场百分位'),
    d('ret5', 'momentum', '5日涨幅', -40, 80, [0, 25], .5, '%', '近5个交易日收益率'),
    d('ret10', 'momentum', '10日涨幅', -40, 120, [0, 35], .5, '%', '近10个交易日收益率'),
    d('r20', 'momentum', '20日涨幅', -60, 180, [-5, 50], .5, '%', '近20个交易日收益率'),
    d('ret60', 'momentum', '60日涨幅', -80, 400, [0, 100], 1, '%', '近60个交易日收益率'),
    d('ret120', 'momentum', '120日涨幅', -90, 400, [0, 180], 1, '%', '近120个交易日收益率'),
    d('ret250', 'momentum', '250日涨幅', -90, 450, [0, 300], 1, '%', '近250个交易日收益率，数据不足时不入选'),
    d('rsi6', 'momentum', 'RSI6', 0, 100, [50, 90], 1, '', '短周期相对强弱'),
    d('rsi14', 'momentum', 'RSI14', 0, 100, [50, 80], 1, '', '经典相对强弱'),
    d('rsi24', 'momentum', 'RSI24', 0, 100, [45, 75], 1, '', '长周期相对强弱'),
    d('kdjK', 'momentum', 'KDJ-K', 0, 100, [50, 90], 1, '', '随机指标K值'),
    d('kdjD', 'momentum', 'KDJ-D', 0, 100, [40, 85], 1, '', '随机指标D值'),
    d('kdjJ', 'momentum', 'KDJ-J', -50, 150, [20, 110], 1, '', '随机指标J值'),
    d('macdDif', 'momentum', 'MACD DIF', -80, 50, [0, 20], .1, '', '12/26日指数均线差，受股价绝对值影响'),
    d('macdDea', 'momentum', 'MACD DEA', -80, 50, [0, 20], .1, '', 'DIF的9日平滑'),
    d('macdHistPct', 'momentum', 'MACD 柱/价格', -15, 20, [0, 6], .1, '%', 'MACD柱占收盘价比例，便于跨股票比较'),
    d('macdGold', 'momentum', 'MACD 金叉', 0, 1, [1, 1], 1, '', '当日DIF上穿DEA'),
    d('cci14', 'momentum', 'CCI(14)', -300, 500, [0, 250], 5, '', '商品通道指标'),
    d('wr14', 'momentum', '威廉指标', -100, 0, [-50, 0], 1, '', '越接近0越强'),
    d('bias6', 'momentum', 'BIAS6', -25, 35, [-5, 12], .5, '%', '6日乖离率'),
    d('bias12', 'momentum', 'BIAS12', -30, 55, [-5, 20], .5, '%', '12日乖离率'),
    d('bias24', 'momentum', 'BIAS24', -40, 80, [-5, 35], .5, '%', '24日乖离率'),
    // 量价与资金
    d('volRatio', 'volume', '5/20日量比', 0, 5, [1.1, 2.5], .05, '', '5日均量 / 20日均量'),
    d('volRatio1', 'volume', '当日量比', 0, 25, [1, 4], .05, '', '当日成交量 / 前5日均量'),
    d('turnover', 'volume', '换手率', 0, 60, [1, 20], .1, '%', '当日换手率'),
    d('amountYi', 'volume', '成交额', 0, 250, [1, 100], .1, '亿', '当日成交额'),
    d('obvSlope20', 'volume', 'OBV 动能', -100, 100, [0, 80], 1, '%', '20日方向成交量占比'),
    d('mfi14', 'volume', 'MFI(14)', 0, 100, [45, 90], 1, '', '量价资金流指标'),
    d('cmf20', 'volume', 'CMF(20)', -1, 1, [0, .7], .01, '', '蔡金资金流指标'),
    d('pvCorr20', 'volume', '量价相关', -1, 1, [-.2, .9], .01, '', '20日收盘价与成交量相关系数'),
    // 波动与风险
    d('atr14pct', 'volatility', 'ATR14', 0, 25, [1.5, 7], .1, '%', '真实波幅占价格比例'),
    d('bollPctB', 'volatility', '布林 %B', -30, 150, [40, 110], 1, '', '价格在布林带中的相对位置'),
    d('bollWidth', 'volatility', '布林带宽', 0, 200, [3, 30], 1, '%', '布林开口宽度'),
    d('hv20', 'volatility', '20日历史波动率', 0, 250, [10, 60], 1, '%', '年化历史波动率'),
    d('maxDd20', 'volatility', '20日最大回撤', 0, 80, [0, 18], 1, '%', '近20日峰值到谷值跌幅'),
    d('maxDd60', 'volatility', '60日最大回撤', 0, 100, [0, 30], 1, '%', '近60日峰值到谷值跌幅'),
    d('amp5', 'volatility', '5日平均振幅', 0, 25, [1, 9], .1, '%', '近5日高低价振幅均值'),
    // 形态与突破
    d('vcp', 'pattern', 'VCP 波动收缩', 0, 1, [1, 1], 1, '', '波动逐段收窄并接近前高'),
    d('new20', 'pattern', '创20日新高', 0, 1, [1, 1], 1, '', '收盘价创20日新高'),
    d('new60', 'pattern', '创60日新高', 0, 1, [1, 1], 1, '', '收盘价创60日新高'),
    d('new120', 'pattern', '创120日新高', 0, 1, [1, 1], 1, '', '收盘价创120日新高'),
    d('new250', 'pattern', '创250日新高', 0, 1, [1, 1], 1, '', '收盘价创250日新高'),
    d('breakout20', 'pattern', '箱体突破', 0, 1, [1, 1], 1, '', '突破前20日收盘高点'),
    d('closePos', 'pattern', '收盘位置', 0, 100, [55, 100], 1, '%', '收盘价在当日高低区间中的位置'),
    d('upperShadow', 'pattern', '上影线', 0, 20, [0, 4], .1, '%', '上影线占前收盘比例'),
    d('lowerShadow', 'pattern', '下影线', 0, 20, [0, 8], .1, '%', '下影线占前收盘比例'),
    d('gapPct', 'pattern', '跳空缺口', -12, 12, [-3, 6], .1, '%', '开盘相对前收盘'),
    d('pvDiverge', 'pattern', '量价背离', 0, 1, [0, 0], 1, '', '创新高但OBV动能转弱'),
    // 相对强弱与板块
    d('resist', 'relative', '抗跌系数', -10, 10, [.5, 5], .1, '', '大盘下跌日平均相对表现'),
    d('rel20', 'relative', '20日超额收益', -60, 180, [0, 80], .5, '%', '个股20日涨幅减大盘同期'),
    d('beta60', 'relative', 'Beta60', -3, 5, [.3, 2], .05, '', '相对上证指数的60日贝塔'),
    d('corr60', 'relative', '大盘相关度', -1, 1, [-.2, 1], .05, '', '与上证指数60日收益相关系数'),
    d('sectorRed', 'relative', '板块三线红', 0, 10, [2, 7], 1, '家', '同行业三线红家数'),
    d('sectorRet20', 'relative', '板块20日收益', -30, 30, [0, 15], .1, '%', '同行业股票20日涨幅均值'),
    d('sectorBreadth', 'relative', '板块均线宽度', 0, 100, [30, 100], 1, '%', '同行业站上主要均线占比'),
    d('sectorRps', 'relative', '板块RPS均值', 0, 100, [40, 100], 1, '', '同行业RPS250均值'),
    d('sectorUpRatio', 'relative', '板块上涨占比', 0, 100, [45, 100], 1, '%', '同行业当日上涨股票占比'),
    // 情绪与交易热度：全部是日线代理指标
    d('upDays5', 'emotion', '5日阳线率', 0, 100, [60, 100], 1, '%', '近5日上涨天数占比', true),
    d('upDays10', 'emotion', '10日阳线率', 0, 100, [50, 100], 1, '%', '近10日上涨天数占比', true),
    d('upDays20', 'emotion', '20日阳线率', 0, 100, [45, 100], 1, '%', '近20日上涨天数占比', true),
    d('streak', 'emotion', '连涨/连跌天数', -15, 15, [0, 8], 1, '', '正数连涨，负数连跌', true),
    d('limitUp5', 'emotion', '5日涨停次数', 0, 6, [1, 5], 1, '次', '按板块涨跌幅阈值估算的近似涨停', true),
    d('limitUp20', 'emotion', '20日涨停次数', 0, 12, [1, 9], 1, '次', '日线涨幅阈值代理，非真实封板', true),
    d('limitDown20', 'emotion', '20日跌停次数', 0, 10, [0, 0], 1, '次', '日线跌幅阈值代理', true),
    d('bigUp5', 'emotion', '5日大阳线', 0, 6, [1, 5], 1, '次', '单日涨幅 ≥5%', true),
    d('bigDown5', 'emotion', '5日大阴线', 0, 6, [0, 1], 1, '次', '单日跌幅 ≤-5%', true),
    d('emotionScore', 'emotion', '综合情绪分', 0, 100, [55, 100], 1, '', '阳线率/动量/量能/涨停/板块宽度合成', true),
    // 流动性与风控
    d('nmc', 'risk', '流通市值', 0, 30000, [50, 10000], 10, '亿', '流通市值'),
    d('mktcapYi', 'risk', '总市值', 0, 35000, [100, 20000], 10, '亿', '总市值'),
    d('price', 'risk', '股价', 0, 2000, [5, 300], 1, '', '最新收盘价'),
    d('dayChange', 'risk', '当日涨跌幅', -25, 25, [-5, 9], .1, '%', '行情快照当日涨跌幅'),
    d('riskCount', 'risk', '风控标记数', 0, 5, [0, 0], 1, '项', '涨幅过大/跌破均线/量能异常等')
  ];
  var BY_KEY = {};
  INDICATORS.forEach(function (f) { BY_KEY[f.k] = f; });

  var DEFAULT_ON = { rps50: [85, 100], rps120: [85, 100], rps250: [85, 100], aboveMa20: [1, 1], resist: [.8, 8], sectorRed: [2, 7], r20: [-50, 50] };
  var openGroups = { trend: true, momentum: true };
  var custom = { filters: {} };
  var currentMode = MODES[0].id;
  var currentView = '';
  var lastResults = [], totalResults = 0, activeDefs = [], runTimer = null;

  function getMode() { return MODES.filter(function (m) { return m.id === currentMode; })[0] || MODES[0]; }
  function getViews() { return getMode().views || []; }
  function activeView() { return getViews().filter(function (v) { return v.id === currentView; })[0] || null; }
  function activeParams() { var v = activeView(); return (v && v.params) || getMode().params || {}; }

  function freshState() {
    var f = {};
    INDICATORS.forEach(function (x) { f[x.k] = { on: false, lo: x.rec[0], hi: x.rec[1] }; });
    Object.keys(DEFAULT_ON).forEach(function (k) {
      if (!f[k]) return;
      f[k] = { on: true, lo: DEFAULT_ON[k][0], hi: DEFAULT_ON[k][1] };
    });
    return { filters: f, theme: '', themeCodes: [], themeType: '', touched: false };
  }
  function updateThemeBadge() {
    var el = $('#themeBadge'), btn = $('#clearTheme');
    if (!el || !btn) return;
    if (custom.theme) {
      el.hidden = false; btn.hidden = false;
      el.textContent = '当前' + (custom.themeType || '题材') + '范围：' + custom.theme +
        ' · 优先筛选该范围内股票' + (custom.themeCodes.length ? '（' + custom.themeCodes.length + ' 只）' : '');
    } else { el.hidden = true; btn.hidden = true; }
  }

  function loadState() {
    custom = freshState();
    try {
      var saved = JSON.parse(localStorage.getItem(STORAGE) || 'null');
      if (saved && saved.filters) {
        INDICATORS.forEach(function (x) {
          var s = saved.filters[x.k];
          if (!s) return;
          custom.filters[x.k] = {
            on: !!s.on,
            lo: Number.isFinite(+s.lo) ? clamp(+s.lo, x.min, x.max) : x.rec[0],
            hi: Number.isFinite(+s.hi) ? clamp(+s.hi, x.min, x.max) : x.rec[1]
          };
        });
      }
      if (saved && typeof saved.theme === 'string') custom.theme = saved.theme;
      if (saved && typeof saved.themeType === 'string') custom.themeType = saved.themeType;
      if (saved && Array.isArray(saved.themeCodes)) custom.themeCodes = saved.themeCodes.slice(0, 100);
      custom.touched = saved && saved.touched === undefined ? true : !!(saved && saved.touched);
    } catch (e) {}
    updateThemeBadge();
  }
  function saveState() { try { localStorage.setItem(STORAGE, JSON.stringify(custom)); } catch (e) {} }
  function getActiveDefs() { return INDICATORS.filter(function (f) { return custom.filters[f.k].on; }); }

  function buildModeList() {
    $('#modeList').innerHTML = MODES.map(function (m) {
      return '<div class="mode-item' + (m.id === currentMode ? ' on' : '') + '" data-mode="' + m.id + '">' +
        '<div class="mh"><span>' + m.name + '</span><span class="mbadge">' + (m.badge || '模式') + '</span></div>' +
        '<div class="md">' + (m.desc || '') + '</div>' +
        (m.source ? '<div class="mode-source">依据：' + m.source + '</div>' : '') + '</div>';
    }).join('');
    $$('#modeList .mode-item').forEach(function (el) {
      el.onclick = function () { chooseMode(el.dataset.mode); };
    });
  }
  // 视角是同一模式内的筛选角度，切换视角不改变模式、也不改变分数。
  function buildViewList() {
    var box = $('#modeViews');
    if (!box) return;
    var views = getViews();
    if (currentMode === 'custom' || !views.length) { box.innerHTML = ''; box.hidden = true; return; }
    box.hidden = false;
    box.innerHTML = '<span class="view-label">观察视角</span>' +
      '<button class="view-chip' + (currentView ? '' : ' on') + '" data-view="">模式底线</button>' +
      views.map(function (v) {
        return '<button class="view-chip' + (v.id === currentView ? ' on' : '') + '" data-view="' + v.id +
          '" title="' + (v.desc || '') + '">' + v.name + '</button>';
      }).join('');
    $$('#modeViews .view-chip').forEach(function (el) {
      el.onclick = function () { chooseView(el.dataset.view); };
    });
  }
  function modeLabel() {
    var v = activeView();
    return '当前：' + getMode().name + (v ? ' · ' + v.name : '');
  }
  function chooseView(id) {
    currentView = id || '';
    buildViewList();
    $('#smartMode').textContent = modeLabel();
    runScan();
  }
  function chooseMode(id) {
    if (!MODES.filter(function (m) { return m.id === id; })[0]) return;
    currentMode = id;
    buildModeList();
    buildViewList();
    var isCustom = currentMode === 'custom';
    $('.smart-layout').classList.toggle('custom-active', isCustom);
    $('#customBox').classList.toggle('show', isCustom);
    $('#smartMode').textContent = modeLabel();
    if (isCustom) buildCustomRules();
    runScan();
  }
  function selectMode(id) {
    chooseMode(id);
    var tab = $('#smartTabs [data-smart-tab=scan]');
    if (tab) tab.click();
  }

  function groupActiveCount(g) { return INDICATORS.filter(function (f) { return f.g === g && custom.filters[f.k].on; }).length; }

  function buildCustomRules() {
    $('#customIndicatorCount').textContent = INDICATORS.length + ' 项指标 · ' + GROUPS.length + ' 大类别 · 全部由日线数据计算';
    $('#customRules').innerHTML = GROUPS.map(function (g) {
      var list = INDICATORS.filter(function (f) { return f.g === g.k; });
      var active = groupActiveCount(g.k);
      return '<section class="indicator-group' + (openGroups[g.k] ? ' open' : '') + '" data-group="' + g.k + '">' +
        '<button class="ig-head" type="button"><span class="ig-caret">▶</span><span class="ig-title">' + g.icon + ' ' + g.n + '</span>' +
        '<span class="ig-count">' + list.length + ' 项</span>' + (active ? '<span class="ig-active">' + active + ' 启用</span>' : '') + '</button>' +
        '<div class="ig-body">' + list.map(function (f) {
          var s = custom.filters[f.k];
          return '<div class="indicator-row' + (s.on ? ' on' : '') + '" data-k="' + f.k + '">' +
            '<div class="indicator-info"><label class="indicator-label"><input type="checkbox" data-toggle="' + f.k + '"' + (s.on ? ' checked' : '') + '>' +
            '<span>' + f.n + '</span>' + (f.proxy ? '<span class="proxy">日线代理</span>' : '') + '</label>' +
            '<div class="indicator-desc" title="' + f.desc + '">' + f.desc + '</div></div>' +
            '<div class="indicator-controls"><input type="number" data-bound="lo" data-k="' + f.k + '" min="' + f.min + '" max="' + f.max + '" step="' + f.step + '" value="' + s.lo + '"' + (s.on ? '' : ' disabled') + '>' +
            '<span>~</span><input type="number" data-bound="hi" data-k="' + f.k + '" min="' + f.min + '" max="' + f.max + '" step="' + f.step + '" value="' + s.hi + '"' + (s.on ? '' : ' disabled') + '>' +
            '<span class="unit">' + f.unit + '</span></div></div>';
        }).join('') + '</div></section>';
    }).join('');
    updateActiveCount();
    $$('#customRules .ig-head').forEach(function (b) {
      b.onclick = function () {
        var sec = b.parentNode, g = sec.dataset.group;
        sec.classList.toggle('open'); openGroups[g] = sec.classList.contains('open');
      };
    });
    $$('#customRules [data-toggle]').forEach(function (inp) {
      inp.onchange = function () {
        var k = inp.dataset.toggle; custom.filters[k].on = inp.checked; custom.touched = true; saveState();
        var row = $('#customRules .indicator-row[data-k="' + k + '"]');
        row.classList.toggle('on', inp.checked);
        $$('input[type=number]', row).forEach(function (n) { n.disabled = !inp.checked; });
        updateActiveCount(); queueRun();
      };
    });
    $$('#customRules input[type=number]').forEach(function (inp) {
      inp.onchange = function () {
        var f = BY_KEY[inp.dataset.k], s = custom.filters[f.k], bound = inp.dataset.bound;
        var v = parseFloat(inp.value); if (!Number.isFinite(v)) v = s[bound];
        v = clamp(v, f.min, f.max);
        s[bound] = v;
        if (s.lo > s.hi) { if (bound === 'lo') s.hi = v; else s.lo = v; }
        var row = inp.parentNode.parentNode;
        $$('input[type=number]', row).forEach(function (n) { n.value = s[n.dataset.bound]; });
        custom.touched = true; saveState(); queueRun();
      };
    });
  }

  function updateActiveCount() {
    $('#customActiveCount').textContent = getActiveDefs().length + ' 项启用';
    $$('#customRules .indicator-group').forEach(function (sec) {
      var n = groupActiveCount(sec.dataset.group), el = $('.ig-active', sec);
      if (n && !el) $('.ig-head', sec).insertAdjacentHTML('beforeend', '<span class="ig-active">' + n + ' 启用</span>');
      else if (n && el) el.textContent = n + ' 启用';
      else if (!n && el) el.remove();
    });
  }
  function queueRun() { clearTimeout(runTimer); runTimer = setTimeout(runScan, 220); }

  function setOnly(map) {
    INDICATORS.forEach(function (f) { custom.filters[f.k].on = false; });
    Object.keys(map).forEach(function (k) {
      if (!custom.filters[k]) return;
      custom.filters[k] = { on: true, lo: map[k][0], hi: map[k][1] };
    });
    custom.touched = true; saveState(); buildCustomRules(); runScan();
  }
  function bindPresets() {
    $('#customReset').onclick = function () { custom = freshState(); saveState(); updateThemeBadge(); buildCustomRules(); runScan(); };
    $('#customClear').onclick = function () { setOnly({}); };
    $('#clearTheme').onclick = function () { clearTheme(); };
    $('#presetTrend').onclick = function () {
      setOnly({ rps50: [85, 100], rps120: [85, 100], rps250: [85, 100], maAlign: [1, 1], aboveMa20: [1, 1], r20: [-5, 50], new120: [1, 1], volRatio: [1.1, 2.8], atr14pct: [1, 12], maxDd60: [0, 30], sectorRed: [1, 7], emotionScore: [35, 100] });
    };
    $('#presetSteady').onclick = function () {
      setOnly({ rps50: [80, 100], rps120: [80, 100], rps250: [80, 100], maAlign: [1, 1], ma20Slope: [0, 12], r20: [-10, 35], atr14pct: [1, 7], hv20: [5, 55], maxDd60: [0, 22], resist: [0, 8], nmc: [100, 30000], amountYi: [1, 200], riskCount: [0, 0] });
    };
    $('#presetEmotion').onclick = function () {
      setOnly({ rps20: [80, 100], ret5: [0, 50], upDays5: [60, 100], limitUp20: [1, 9], volRatio1: [1, 8], turnover: [2, 50], emotionScore: [55, 100], sectorUpRatio: [45, 100], closePos: [55, 100], bigDown5: [0, 0], riskCount: [0, 1] });
    };
  }

  function within(i, f) {
    var s = custom.filters[f.k], v = i[f.k];
    return v != null && v >= s.lo && v <= s.hi;
  }
  // 自定义模式：只按启用的指标区间做硬筛选，不参与打分。
  function passFilters(x) {
    var i = x.i || {};
    if (custom.theme) {
      var inTheme = (custom.themeCodes || []).indexOf(x.c) >= 0 ||
        (custom.themeType !== '标签' && x.s === custom.theme);
      if (!inTheme) return false;
    }
    var list = getActiveDefs().map(function (f) { return [f.k, custom.filters[f.k].lo, custom.filters[f.k].hi]; });
    for (var j = 0; j < list.length; j++) {
      var v = i[list[j][0]];
      if (v == null || v < list[j][1] || v > list[j][2]) return false;
    }
    return true;
  }

  // 彼岸模式与各视角：沿用规则表底线做筛选，同样不参与打分。
  function passParams(x, p) {
    var rpsMin = p.rps != null ? p.rps : 50;
    if (x.r50 < rpsMin || x.r120 < rpsMin || x.r250 < rpsMin) return false;
    if (p.aboveMa && !x.ma) return false;
    if (p.newHigh && !x.nh) return false;
    if (p.vcp && !x.vc) return false;
    if (p.resist && x.rs < p.resist) return false;
    if (p.sectorRed && x.sr < p.sectorRed) return false;
    if (p.maxR20 && x.r20 > p.maxR20) return false;
    if (p.minCap && x.nmc < p.minCap) return false;
    return true;
  }

  // 唯一分数真源：market_scan.py 的 total_score，经 enrich_workbench.py 写入 market.js 的 sc。
  // 所有模式、视角与自定义条件都只读这一个分数，前端不再按权重重算。
  function scoreStock(x, m) {
    var ok = m.custom ? passFilters(x) : passParams(x, activeParams());
    return ok ? x.sc : null;
  }

  function runScan() {
    var m = getMode(), res = [];
    activeDefs = m.custom ? getActiveDefs() : [];
    for (var i = 0; i < MARKET.length; i++) {
      var s = scoreStock(MARKET[i], m);
      if (s != null) res.push({ x: MARKET[i], score: s });
    }
    res.sort(function (a, b) { return b.score - a.score; });
    totalResults = res.length;
    lastResults = res.slice(0, 60);
    renderResults();
    var v = activeView();
    var notes = (v && v.ruleNotes) || m.ruleNotes || [];
    var cond = m.custom ? (activeDefs.length + ' 项自定义条件') : (notes.slice(0, 3).join(' / ') || '模式底线规则');
    if (v) cond = '视角「' + v.name + '」· ' + cond;
    if (m.custom && custom.theme) {
      cond += ' · ' + (custom.themeType || '题材') + '范围：' + custom.theme;
      if (!totalResults) cond += '（条件叠加后无命中，可放宽阈值或清除范围）';
    }
    $('#scanMeta').innerHTML = '扫描 ' + MARKET.length.toLocaleString() + ' 只 · 入选 ' + totalResults + ' 只 · ' + cond +
      (m.source ? '<br>模式依据：' + m.source : '') +
      '<br>综合分：彼岸模式总分（total_score，全站唯一口径）· 只决定观察优先级，不是买入信号' +
      (window.WB_NODES ? '<br>节点状态：退出/落袋 · 可试错 · 持有观察 · 待确认（与「复盘习题」页同一套进出场规则）' : '');
  }

  function valueText(v, f) {
    if (f.step >= 1 && f.min >= -100 && f.max <= 500) return String(Math.round(v * 10) / 10);
    return String(Math.round(v * 100) / 100);
  }
  function renderResults() {
    $('#smartResultN').textContent = totalResults;
    $('#smartCount').textContent = totalResults ? '按综合分排序 · 显示前 ' + lastResults.length + ' 只' : '无入选';
    var w = [];
    try { w = JSON.parse(localStorage.getItem('anbei-watch') || '[]'); } catch (e) {}
    $('#smartResults').innerHTML = lastResults.map(function (r, i) {
      var x = r.x, I = x.i || {}, tags = [];
      if (x.r50 >= 95 && x.r120 >= 95 && x.r250 >= 95) tags.push('严格三线红');
      else if (x.r50 >= 87 && x.r120 >= 87 && x.r250 >= 87) tags.push('三线红');
      if (x.nh) tags.push('新高');
      if (x.vc) tags.push('VCP');
      if (x.rs > 1) tags.push('抗跌' + fmt(x.rs, 1));
      if (x.sr >= 2) tags.push(x.s + '共振');
      var hits = activeDefs.slice(0, 3).map(function (f) { return f.n + ' ' + valueText(I[f.k], f) + f.unit; });
      return '<div class="sr-card" data-code="' + x.c + '"><span class="sr-rank">' + (i + 1) + '</span>' +
        '<div><div class="sr-name">' + x.n + ' <span style="color:var(--faint);font-size:11px;font-family:var(--num)">' + x.c.toUpperCase() + '</span></div>' +
        '<div class="sr-meta">RPS ' + x.r50 + '/' + x.r120 + '/' + x.r250 + '　·　' + (tags.slice(0, 3).join(' · ') || '自定义模式命中') + '</div>' +
        (window.WB_NODES ? '<div class="sr-node"><span class="ns ns-' + window.WB_NODES.state(x).tone + '">' +
          window.WB_NODES.state(x).label + '</span><span>' + window.WB_NODES.state(x).action + '</span></div>' : '') +
        (hits.length ? '<div class="match-line">命中：' + hits.join(' · ') + '</div>' : '') + '</div>' +
        '<button class="sr-star' + (w.indexOf(x.c) >= 0 ? ' on' : '') + '" data-smart-star="' + x.c + '" title="加入/取消自选">★</button>' +
        '<div class="sr-score">' + r.score + '<small>分</small></div></div>';
    }).join('') || '<div class="empty-state" style="padding:40px 10px">当前条件无股票入选，试试放宽阈值或停用部分指标。</div>';
    $$('#smartResults .sr-card').forEach(function (c) {
      c.onclick = function (e) { if (!e.target.dataset.smartStar && window.AnbeiDetail) window.AnbeiDetail(c.dataset.code); };
    });
    $$('#smartResults [data-smart-star]').forEach(function (b) {
      b.onclick = function (e) {
        e.stopPropagation();
        if (window.AnbeiToggleWatch) window.AnbeiToggleWatch(b.dataset.smartStar);
        b.classList.toggle('on');
      };
    });
    var line = $('#smartRuleLine');
    if (line) {
      if (activeDefs.length) {
        line.textContent = '启用条件：' + activeDefs.slice(0, 14).map(function (f) {
          var s = custom.filters[f.k]; return f.n + '[' + valueText(s.lo, f) + ',' + valueText(s.hi, f) + f.unit + ']';
        }).join(' · ') + (activeDefs.length > 14 ? ' …' : '');
      } else line.textContent = '当前为彼岸模式规则；切到「自定义模式」可启用 ' + INDICATORS.length + ' 项分类指标。';
    }
  }

  function applyScope(name, codes, type) {
    custom.theme = name || '';
    custom.themeCodes = (codes || []).slice(0, 100);
    custom.themeType = type || '题材';
    // 首次从题材/标签页进入时，默认条件偏「容量趋势」，叠加范围可能过严；自动切到较宽的组合。
    if (!custom.touched) {
      INDICATORS.forEach(function (f) { custom.filters[f.k].on = false; });
      var preset = { rps20: [50, 100], r20: [-25, 100], riskCount: [0, 2], emotionScore: [25, 100], sectorUpRatio: [20, 100] };
      Object.keys(preset).forEach(function (k) {
        custom.filters[k] = { on: true, lo: preset[k][0], hi: preset[k][1] };
      });
      custom.touched = true;
      buildCustomRules();
    }
    saveState(); updateThemeBadge();
    var modeBtn = $('#modeList [data-mode=custom]');
    if (currentMode !== 'custom' && modeBtn) modeBtn.click();
    else runScan();
    var tab = $('#smartTabs [data-smart-tab=scan]');
    if (tab) tab.click();
  }
  function applyTheme(name, codes) { applyScope(name, codes, '题材'); }
  function applyTag(name, codes) { applyScope(name, codes, '标签'); }
  function clearTheme() {
    custom.theme = ''; custom.themeCodes = []; custom.themeType = '';
    saveState(); updateThemeBadge();
    if (currentMode === 'custom') runScan();
  }

  // 初始化
  if ($('#modeList')) {
    loadState();
    buildModeList();
    buildViewList();
    buildCustomRules();
    bindPresets();
    $('#smartUniverse').textContent = MARKET.length.toLocaleString();
    $('#runScan').onclick = runScan;
    $('#addAllWatch').onclick = function () {
      if (window.AnbeiAddWatch) window.AnbeiAddWatch(lastResults.map(function (r) { return r.x.c; }));
    };
    var initCustom = currentMode === 'custom';
    $('.smart-layout').classList.toggle('custom-active', initCustom);
    $('#customBox').classList.toggle('show', initCustom);
    $('#smartMode').textContent = modeLabel();
    runScan();
  }

  window.AnbeiSmart = {
    run: runScan, modes: MODES, indicators: INDICATORS,
    applyTheme: applyTheme, applyTag: applyTag, clearTheme: clearTheme,
    selectMode: selectMode, get currentMode() { return currentMode; },
    get currentView() { return currentView; },
    get views() { return getViews(); },
    get custom() { return custom; }
  };
})();

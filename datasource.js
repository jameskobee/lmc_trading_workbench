/* 数据源与更新面板：展示并管理本工作台完全自主的数据链路。 */
(function () {
  'use strict';
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var esc = function (v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]; }); };
  var S = { status: null, tab: 'live', available: false, poll: null, busy: false };

  // 静态托管（无 /api 后端）时的内嵌清单：与 server.py 的公开接口/模块说明保持同源描述。
  var STATIC_INFO = {
    liveUpstreams: [
      { host: 'qt.gtimg.cn', usage: '腾讯实时行情（指数快照、市场看板、金十增强）' },
      { host: 'web.ifzq.gtimg.cn / ifzq.gtimg.cn', usage: '腾讯日 K 线与分时（缠论看盘、诊断个股、智能分析）' },
      { host: 'smartbox.gtimg.cn', usage: '腾讯代码联想（诊断个股搜索）' },
      { host: 'push2ex.eastmoney.com', usage: '东方财富涨跌停 / 炸板池（题材库、市场情绪）' },
      { host: 'datacenter-web.eastmoney.com', usage: '东方财富龙虎榜明细与买入席位（实时龙虎榜）' },
      { host: '*.push2.eastmoney.com', usage: '东方财富编号节点行情（主力资金榜、区间强度）' },
      { host: 'push2his.eastmoney.com', usage: '东方财富历史行情' },
      { host: 'np-weblist.eastmoney.com', usage: '东方财富快讯（金十增强）' },
      { host: 'vip.stock.finance.sina.com.cn', usage: '新浪概念板块 / 行业资金（市场看板、题材库）' },
      { host: 'xnews.jin10.com / flash-api.jin10.com', usage: '金十快讯（金十增强）' },
      { host: 'api-one-wscn.awtmt.com', usage: '华尔街见闻快讯（市场看板、金十增强）' },
      { host: 'api.binance.com / api.exchange.coinbase.com', usage: '加密资产行情（市场看板）' },
      { host: 'fred.stlouisfed.org', usage: '美债收益率（市场看板）' },
      { host: 'mp-api.app.workbuddy.host', usage: 'WorkBuddy 免密钥大模型（AI 对话，可选）' }
    ],
    moduleNotes: [
      { module: '首页 / 市场看板 / 金十增强', kind: '实时直连', desc: '指数、快讯、全球资产与板块资金由浏览器直连腾讯、金十、华尔街见闻、东方财富等公开接口，分钟级刷新。' },
      { module: '缠论看盘 / 诊断个股', kind: '实时直连', desc: '日 K 线与分时数据直连腾讯 web.ifzq.gtimg.cn，代码联想直连 smartbox.gtimg.cn，打开即用最新行情。' },
      { module: '智能选股（题材 / 情绪 / 龙虎榜 / 独家标签）', kind: '实时直连 + 快照回退', desc: '优先直连东方财富 / 新浪公开接口；接口失败时回退到随站点发布的快照，两条链路都不依赖任何第三方工作台。' },
      { module: '国家队跟踪', kind: '历史研究快照', desc: 'ETF 份额来自上交所官方归档与深交所规模快照，由本地整理为静态样本（当前为 2026-12-11 口径），不参与自动刷新。' },
      { module: '智能分析（每日复盘）', kind: '历史研究快照', desc: '页面内嵌 2026-12-11 收盘复盘样本；其中 K 线部分仍直连腾讯实时接口。' },
      { module: '双龙戏珠', kind: '本地规则演示', desc: '基于本地规则与内置样本推演，不请求外部行情，也不依赖任何第三方工作台。' }
    ]
  };

  function staticStatus() {
    var pulse = window.PULSE_SNAPSHOT || {}, ins = window.KPL_INSIGHTS || {};
    var snaps = [
      { file: 'pulse-data.js', label: '题材库 / 市场情绪 / 实时龙虎榜', date: pulse.date, generated: pulse.generated,
        desc: '东方财富涨跌停池、龙虎榜与买入席位、新浪概念板块，配合本地日线缓存生成的回退快照。' },
      { file: 'insights-data.js', label: '独家标签 / 板块强度 / 情绪周期', date: ins.date, generated: ins.generated,
        desc: '在题材快照与本地日线之上自主复刻 9 维板块强度、40 日区间强度、情绪周期与个股形态标签。' },
      { file: 'market.js / data.js', label: '全市场日线指标与精选池', date: null, generated: null,
        desc: 'RPS / 三线红 / 91 项日线指标与精选股票池，低频重算后随站点版本发布。' }
    ];
    return {
      service: 'workbench-static', static: true,
      declaration: '当前为静态托管模式：实时行情由浏览器直连公开接口获取，本地快照为站点发布时版本。',
      liveUpstreams: STATIC_INFO.liveUpstreams, moduleNotes: STATIC_INFO.moduleNotes,
      snapshots: snaps,
      groups: [], auto: { enabled: false, inSession: false, runs: 0 },
      refresh: { running: false, queue: [], last: null, log: [] }
    };
  }

  var ICON = '<svg viewBox="0 0 24 24"><ellipse cx="12" cy="5.5" rx="7.5" ry="3"/><path d="M4.5 5.5v6c0 1.7 3.4 3 7.5 3s7.5-1.3 7.5-3v-6M4.5 11.5v6c0 1.7 3.4 3 7.5 3s7.5-1.3 7.5-3v-6"/></svg>';
  var btn = $('#dataBtn');
  if (btn) btn.innerHTML = ICON;

  function api(path, opt) {
    return fetch(path, opt).then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.json();
    });
  }

  function markStatic() {
    var rb = $('#dsRefresh'); if (rb) rb.textContent = '刷新实时行情';
    var f = $('.footer');
    if (f) f.textContent = '工作台 · 实时行情由浏览器直连公开接口自主获取，快照随站点发布，不依赖任何第三方工作台 · 仅供个人研究，不构成投资建议';
  }

  function setDeclare(st) {
    var el = $('#dsDeclare');
    if (!el) return;
    if (!st || st.static) {
      el.className = 'ds-declare warn';
      el.innerHTML = '<b>静态托管模式 · 零第三方工作台依赖</b><br>' +
        '页面由静态服务器提供，实时行情仍由浏览器直连下列公开接口获取，不经过任何中间服务；' +
        '仅「本地快照自动重跑」与数据源监控需要后端，静态部署下快照为发布时版本。<br>' +
        '<span class="ds-dim">GitHub Pages / 任意静态托管均适用此模式；如需交易时段自动刷新快照，可改用自有服务器完整服务版（server.py + Nginx 反代）。</span>';
      return;
    }
    el.className = 'ds-declare';
    el.innerHTML = '<b>独立运行 · 零第三方工作台依赖</b><br>' + esc(st.declaration) +
      '<br><span class="ds-dim">' + esc(st.referenceOnly) + '</span>' +
      '<br><span class="ds-meta">服务时间 ' + esc(st.serverTime) + ' · 直连公开接口 ' + st.liveUpstreams.length + ' 组 · 本地快照 ' + st.groups.length + ' 组</span>';
  }

  function setState(st) {
    var el = $('#dsState');
    if (!el) return;
    if (!st || st.static) {
      el.innerHTML = '静态托管 · 实时行情直连中<br><span>快照为发布时版本，本机定时刷新未启用</span>';
      el.className = 'ds-state warn'; return;
    }
    var r = st.refresh, a = st.auto;
    var txt = r.running ? '正在刷新：' + (r.queue || []).join(' + ') :
      (r.last ? '上次刷新 ' + r.last.at + ' · ' + (r.last.ok ? '成功' : '部分失败') + ' · ' + r.last.seconds + 's' : '尚未刷新');
    var auto = '自动刷新 ' + (a.enabled ? (a.inSession ? '开启 · 交易时段运行中' : '开启 · 非交易时段待命') : '已关闭');
    el.innerHTML = esc(txt) + '<br><span>' + esc(auto) + (a.runs ? ' · 本轮已触发 ' + a.runs + ' 次' : '') + '</span>';
    el.className = 'ds-state' + (r.running ? ' busy' : '');
  }

  function renderLive(st) {
    return '<div class="ds-sec-title">浏览器直连的公开行情接口 <span>分钟 / 秒级，无需任何中间服务</span></div>' +
      '<div class="ds-live">' + st.liveUpstreams.map(function (u, i) {
        return '<div class="ds-live-row"><span class="ds-idx">' + String(i + 1).padStart(2, '0') + '</span>' +
          '<div><b>' + esc(u.host) + '</b><span>' + esc(u.usage) + '</span></div></div>';
      }).join('') + '</div>' +
      '<div class="ds-note">以上接口由本机浏览器直接请求（JSONP / 公开 JSON），不经任何第三方工作台转发；' +
      '单个接口临时不可用时，前端自动回退到本机最近一次快照，不会导致页面空白。</div>';
  }

  function renderSnapshotStatic(st) {
    var html = '<div class="ds-sec-title">随站点发布的本地快照 <span>静态托管 · 不会自动重跑</span></div>';
    st.snapshots.forEach(function (s) {
      html += '<div class="ds-card"><div class="ds-card-head"><div><h4>' + esc(s.label) + '</h4>' +
        '<span class="ds-kind">' + esc(s.file) + '</span></div></div>' +
        '<p class="ds-desc">' + esc(s.desc) + '</p>' +
        '<div class="ds-file"><span>数据日 ' + esc(s.date || '—') + ' · 生成 ' + esc(s.generated || '随版本发布') + '</span></div>' +
        '<div class="ds-card-foot">静态托管不运行后端脚本，需更新时重新生成快照并上传</div></div>';
    });
    html += '<div class="ds-note">实时行情不依赖这些快照：浏览器优先直连公开接口，接口失败时才回退到上方快照。' +
      '快照重新生成方式：本地运行 <code>python server.py</code> 的完整服务版并触发刷新，再把生成的文件上传覆盖。</div>';
    html += '<div class="ds-sec-title" style="margin-top:18px">各模块数据性质 <span>实时与历史样本分开看</span></div>';
    html += '<div class="ds-modules">' + (st.moduleNotes || []).map(function (m) {
      return '<div class="ds-module"><div><b>' + esc(m.module) + '</b><span class="ds-kind">' + esc(m.kind) + '</span></div>' +
        '<p>' + esc(m.desc) + '</p></div>';
    }).join('') + '</div>';
    return html;
  }

  function renderSnapshot(st) {
    if (st.static) return renderSnapshotStatic(st);
    var html = '<div class="ds-sec-title">本机快照与刷新策略 <span>由本机脚本重跑公开接口生成</span></div>';
    st.groups.forEach(function (g) {
      var outs = g.outputs.map(function (o) {
        if (!o.exists) return '<div class="ds-file missing"><b>' + esc(o.file) + '</b><span>文件缺失</span></div>';
        return '<div class="ds-file' + (o.stale ? ' stale' : '') + '"><b>' + esc(o.file) + '</b>' +
          '<span>数据日 ' + esc(o.dataDate || '—') + ' · 生成 ' + esc(o.generated || o.mtime) + ' · ' + o.sizeKB + ' KB</span>' +
          '<span>' + (o.stale ? '待更新（已 ' + o.ageMin + ' 分钟）'
            : (o.overdue && !o.session ? '非交易时段 · 下次开盘自动更新' : '新鲜（' + o.ageMin + ' 分钟前）')) + '</span></div>';
      }).join('');
      html += '<div class="ds-card"><div class="ds-card-head"><div><h4>' + esc(g.label) + '</h4>' +
        '<span class="ds-kind">' + esc(g.kind) + '</span></div>' +
        '<button class="btn-ghost sm" data-ds-group="' + esc(g.id) + '">刷新此组</button></div>' +
        '<p class="ds-desc">' + esc(g.desc) + '</p>' + outs +
        '<div class="ds-card-foot">' +
        (g.auto ? '交易时段每 ' + g.intervalMin + ' 分钟自动刷新' : '低频重任务，仅手动触发（耗时数分钟）') +
        (g.lastSuccess ? ' · 上次成功 ' + esc(g.lastSuccess) : ' · 本次会话尚未成功刷新') +
        '</div></div>';
    });
    html += '<div class="ds-note">自动刷新只在周一至周五 09:15–18:30 生效（覆盖盘后龙虎榜更新），' +
      '非交易时段不发起无效请求；失败时保留上一份快照，不影响页面使用。' +
      '关闭自动刷新：启动时设置 <code>WB_AUTO_REFRESH=0</code>。</div>';
    html += '<div class="ds-sec-title" style="margin-top:18px">各模块数据性质 <span>实时与历史样本分开看</span></div>';
    html += '<div class="ds-modules">' + (st.moduleNotes || []).map(function (m) {
      return '<div class="ds-module"><div><b>' + esc(m.module) + '</b><span class="ds-kind">' + esc(m.kind) + '</span></div>' +
        '<p>' + esc(m.desc) + '</p></div>';
    }).join('') + '</div>';
    return html;
  }

  function renderLog(st) {
    if (st.static) return '<div class="ds-sec-title">更新日志 <span>静态托管</span></div>' +
      '<div class="ds-empty">静态托管模式不运行本机刷新脚本，因此没有刷新日志。实时行情由浏览器直连公开接口获取。</div>';
    var rows = (st.refresh.log || []).slice().reverse();
    return '<div class="ds-sec-title">更新日志 <span>最近 ' + rows.length + ' 条</span></div>' +
      (rows.length ? '<div class="ds-log">' + rows.map(function (r) {
        var tone = /^[×]/.test(r.line) ? 'bad' : (/^[√]/.test(r.line) ? 'good' : '');
        return '<div class="ds-log-row ' + tone + '"><span>' + esc(r.at.slice(11)) + '</span><span>' + esc(r.line) + '</span></div>';
      }).join('') + '</div>' : '<div class="ds-empty">暂无刷新记录。点击「立即刷新实时快照」试一次。</div>');
  }

  function render() {
    var st = S.status;
    var body = $('#dsBody');
    if (!body) return;
    if (!st) { st = staticStatus(); S.status = st; }
    body.innerHTML = S.tab === 'live' ? renderLive(st) : (S.tab === 'snapshot' ? renderSnapshot(st) : renderLog(st));
    $$('[data-ds-group]', body).forEach(function (b) {
      b.onclick = function () { doRefresh([b.dataset.dsGroup]); };
    });
  }

  function loadStatus() {
    return api('/api/status').then(function (st) {
      S.status = st; S.available = true;
      setDeclare(st); setState(st); render();
      return st;
    }).catch(function () {
      S.status = staticStatus(); S.available = false;
      markStatic();
      setDeclare(S.status); setState(S.status); render();
      return null;
    });
  }

  function doRefresh(groups) {
    if (S.busy) return;
    if (!S.available) {
      // 静态托管：没有 /api/refresh，改为直连刷新实时行情，不重跑本地快照脚本。
      var se = $('#dsState');
      if (window.WorkbenchPulse && window.WorkbenchPulse.refresh) {
        try { window.WorkbenchPulse.refresh(false); } catch (e) {}
      }
      if (se) se.innerHTML = '已直连刷新实时行情<br><span>静态托管下不重跑本地快照脚本</span>';
      return;
    }
    S.busy = true;
    var el = $('#dsState');
    if (el) el.textContent = '正在提交刷新任务…';
    api('/api/refresh', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ groups: groups || ['auto'], manual: true })
    }).then(function (r) {
      if (!r.ok) throw new Error(r.message || '提交失败');
      loadStatus();
      var t = setInterval(function () {
        loadStatus().then(function (st) {
          if (st && !st.refresh.running) {
            clearInterval(t); S.busy = false;
            if (st.refresh.last && st.refresh.last.ok) {
              var e = $('#dsState');
              if (e) e.innerHTML = '刷新完成 · 点「重新载入页面」应用最新快照<br><span>本次耗时 ' + st.refresh.last.seconds + 's</span>';
            }
          }
        });
      }, 2000);
    }).catch(function (e) {
      S.busy = false;
      if (el) el.textContent = '刷新失败：' + e.message;
    });
  }

  function open() {
    $('#dsPanel').classList.add('open');
    $('#dsPanel').setAttribute('aria-hidden', 'false');
    loadStatus();
    clearInterval(S.poll);
    S.poll = setInterval(function () { if (S.status) loadStatus(); }, 15000);
  }
  function close() {
    $('#dsPanel').classList.remove('open');
    $('#dsPanel').setAttribute('aria-hidden', 'true');
    clearInterval(S.poll); S.poll = null;
  }
  if (btn) btn.onclick = open;
  $$('[data-ds-close]').forEach(function (b) { b.onclick = close; });
  $$('#dsTabs button').forEach(function (b) {
    b.onclick = function () {
      S.tab = b.dataset.dsTab;
      $$('#dsTabs button').forEach(function (x) { x.classList.toggle('on', x === b); });
      render();
    };
  });
  if ($('#dsRefresh')) $('#dsRefresh').onclick = function () { doRefresh(['auto']); };
  if ($('#dsReload')) $('#dsReload').onclick = function () { location.reload(); };
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') close(); });

  // 顶栏「刷新行情」追加一层：同时直连刷新题材/情绪/龙虎榜，并触发本机快照刷新
  var rb = $('#refreshBtn');
  if (rb) rb.addEventListener('click', function () {
    if (window.WorkbenchPulse && window.WorkbenchPulse.refresh) {
      try { window.WorkbenchPulse.refresh(false); } catch (e) {}
    }
    if (S.available) doRefresh(['auto']);
  });

  // 启动探活：确认是否跑在自主数据服务上
  api('/api/health').then(function () { loadStatus(); }).catch(function () {
    S.available = false; S.status = staticStatus();
    markStatic();
  });
  window.WorkbenchDataSource = { open: open, close: close, refresh: doRefresh, status: function () { return S.status; } };
})();

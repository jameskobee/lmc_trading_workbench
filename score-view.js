/* 只读评分档案，客户端不重算权重。 */
(function () {
  'use strict';
  const snapshot = window.WB_SCORES;
  const active = snapshot.releases.find(r => r.version === snapshot.version);
  const latest = snapshot.history.at(-1);
  const esc = value => String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
  const signed = n => n > 0 ? '+' + n : String(n);

  function rules(release) {
    return release.rules.map(([name, cap, note]) =>
      '<div class="score-rule"><b>' + esc(name) + '<small>' + (cap == null ? '扣减' : cap + ' 分') +
      '</small></b><span>' + esc(note) + '</span></div>').join('');
  }

  function guide() {
    const releases = snapshot.releases.filter(r => r.day <= latest.day).reverse();
    return '<details class="score-guide"><summary>评分说明与版本　v' + esc(active.version) +
      '</summary><p>南京路彼岸 · 选股条件决定入选范围，综合分决定排序。先合计各项并扣除风险分，再限制在 0～100，保留一位小数后取整，恰好居中时取偶数。</p>' +
      releases.map((r,i) => '<details class="score-release"' + (i ? '' : ' open') + '><summary>v' +
        esc(r.version) + ' · ' + esc(r.day) + (i ? '' : ' 起生效 · 当前') + '</summary><p>' + esc(r.change) +
        '</p><p>依据　' + esc(r.source) + '</p>' + rules(r) + '</details>').join('') +
      '<p>早期发布记录未登记公式版本。历史分保留当时口径，跨版本比较时需留意规则变化。</p></details>';
  }

  function history(code) {
    const rows = snapshot.history.map(d => ({
      value:d.scores[code], day:d.day, version:d.replayed?.[code] || d.version,
      source:d.replayed?.[code] ? 'replay' : d.source
    }));
    const changes = rows.map((row,i) => {
      const prev = rows[i-1]?.value;
      return prev == null || row.value == null ? null : row.value - prev;
    });
    const net = rows.at(-1).value - rows[0].value;
    const replay = rows.some(r => r.source === 'replay');
    const cells = rows.map((r,i) => {
      const delta = changes[i], v = r.value;
      const source = r.source === 'published' ? '发布' : r.source === 'replay' ? '回算' : '扫描';
      return '<div class="score-day"><time>' + r.day.slice(5).replace('-', '/') +
        '</time><div class="score-track"><i style="height:' + (v ?? 0) + '%"></i></div><b>' +
        (v ?? '—') + '</b><span class="' + (delta > 0 ? 'up' : delta < 0 ? 'down' : 'flat') +
        '">' + (delta == null ? '—' : signed(delta)) + '</span><small>' + (v == null ? '缺失' : source) +
        '</small><small>' + (r.version ? 'v' + esc(r.version) : '未登记') + '</small></div>';
    }).join('');
    return '<section class="score-week"><div class="panel-head"><h3>近 7 个交易日</h3><span>' +
      (Number.isFinite(net) ? '首尾变化 ' + signed(net) + ' 分' : '记录不完整') +
      '</span></div><div class="score-days">' + cells +
      '</div><p>粗体为当日分数，下方为较前一交易日变化。缺失不补零。' +
      (replay ? '回算使用截至当日的日线和现有样本、板块，可能与当时结果有差异。' : '') + '</p></section>';
  }

  function detail(code) {
    const values = snapshot.parts[code];
    if (!values) return '<p>本次扫描没有该股的评分明细。</p>' + history(code);
    const stale = latest.stale?.[code];
    const risks = snapshot.risks[code] || [];
    return '<div class="score-detail">' + (stale ? '<p>该股最近行情为 ' + esc(stale) + '，本次评分使用旧行情。</p>' : '') +
      history(code) + '<h3>当日得分构成 · v' + esc(active.version) + '</h3>' +
      active.rules.map(([name,cap,note],i) => '<details class="score-factor"><summary>' + esc(name) +
        '<b>' + Number(values[i].toFixed(2)) + (cap ? ' / ' + cap : '') +
        '</b></summary><p>' + esc(note) + '</p></details>').join('') +
      (risks.length ? '<p>扣分原因　' + esc(risks.join('、')) + '</p>' : '') +
      '<p>合计 ' + Number(values.reduce((a,b) => a+b,0).toFixed(2)) + ' 分，限幅取整后 ' +
      latest.scores[code] + ' 分。点击分项查看算法。</p>' + guide() + '</div>';
  }

  document.getElementById('scoreGuide').innerHTML = guide();
  window.ScoreView = {detail};
})();

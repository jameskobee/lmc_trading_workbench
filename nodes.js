/*
 * 进出场节点层（南京路彼岸模式）。
 *
 * 关键口径：综合分 total_score 是全市场横截面的相对强度排序，只决定「看谁」，
 * 不决定「什么时候买、什么时候卖」。买入必须另有节点确认，卖出必须有纪律触发。
 * 本层从彼岸语料里挑出可以用日线指标表达的部分做成可量化代理；
 * 语料中大量「盘中主观、需人工确认」的节点（封板/炸板、席位表态、情绪一致性、
 * 多主线同步续强、抱团高潮）无法由日线代理，一律不假装能算出来。
 *
 * 数据输入：market.js 每只股票的 x 与 x.i（91 项日线指标），不引入第二套分数。
 * 输出只是「状态 + 触发理由 + 建议动作」，不产生新分数、不改动 total_score。
 */
(function () {
  'use strict';
  var N = function (v, d) { return v == null ? (d == null ? 0 : d) : +v; };
  var f1 = function (v) { return (Math.round(+v * 10) / 10).toFixed(1); };

  // 规则目录：k=触发条件，v=代码中的量化代理，q=语料依据，a=建议动作
  var RULES = [
    { id: 'exit-ma', type: '出场', k: '跌破均线', v: 'aboveMa20 < 1', q: '「跌破均线卖、反抽不过再卖」/「走弱我就剁掉，保证净值安全」', a: '退出，不留恋反抽' },
    { id: 'exit-r20', type: '出场', k: '短期涨幅过大', v: 'r20 > 50', q: '「20 日涨幅 > 50% 直接扣分 / 剔除」/「这市场高潮就是最大的风险」', a: '减仓或落袋，不新开仓' },
    { id: 'exit-risk', type: '出场', k: '风险标记 / 逻辑不被认可', v: 'riskCount >= 1 或 resist < -1.5', q: '「即使市场是错的，你也要跟着一起错……逻辑不被认可就纠错卖出」', a: '纠错减仓' },
    { id: 'exit-climax', type: '出场', k: '抱团高潮落袋', v: 'closePos >= 95 且创 250 日新高 且 r20 >= 45', q: '「高潮+量化买尽+无人做强更强接力，该落袋落袋」', a: '兑现，不追加速' },
    { id: 'entry-shape', type: '进场', k: '先分歧再转强', v: '站上 MA20 + 创新高/VCP/箱体突破 + closePos >= 55 + 0.8 <= volRatio <= 2.2', q: '「不追高开、不追一字、不追直线拉升；先分歧，再转强」/「首次加强看不开板」', a: '首笔小仓试错，T+1 前先接受隔夜风险' },
    { id: 'entry-pullback', type: '进场', k: '回踩买点', v: '回踩不破 MA20 且缩量企稳', q: '「回踩不破 MA20 且缩量企稳」/「我等的是恐慌的一致」', a: '观察区不是挂单抄底区，等承接再介入' },
    { id: 'hold-keep', type: '持有', k: '回踩不破均线', v: 'aboveMa20 >= 1 且连跌中且 closePos < 55 且未触发出场', q: '「我都是平铺拿波段的」/「没有利润垫就难拿住连续加速」', a: '持有观察，不在回踩里砍仓' },
    { id: 'hold-vol', type: '持有', k: '量能后出', v: 'volRatio 为前置观察，不作为买卖触发', q: '「量能的表现是后出的，是马后炮了……用多主线同步续强做前置」', a: '等多主线共振，不因缩量单独动作' },
    { id: 'wait-node', type: '观察', k: '确认 ≠ 开仓', v: '分数高但形态/收盘位置/量能未满足进场条件', q: '「核心身份只能解释为什么观察，不能推出明天可以买」「确认不等于开仓；错过不等于做错」', a: '只加入观察，不设必须买的任务' }
  ];

  var LEGEND = [
    { code: 'exit', label: '退出 / 落袋', tone: 'sell', action: '触发出场纪律，减仓或兑现' },
    { code: 'entry', label: '可试错', tone: 'buy', action: '节点确认，首笔小仓试错' },
    { code: 'hold', label: '持有观察', tone: 'hold', action: '回踩不破均线，拿住不砍' },
    { code: 'wait', label: '待确认', tone: 'wait', action: '只看不买，等节点成立' },
    { code: 'stale', label: '数据未更新', tone: 'wait', action: '榜单非当日，不可作为新决策依据' }
  ];

  function state(x) {
    var I = x.i || {};
    var aboveMa20 = I.aboveMa20 != null ? +I.aboveMa20 : (x.ma != null ? +x.ma : 1);
    var r20 = I.r20 != null ? +I.r20 : N(x.r20);
    var risk = N(I.riskCount);
    var resist = I.resist != null ? +I.resist : N(x.rs);
    var vol = I.volRatio != null ? +I.volRatio : N(x.vr);
    var pos = N(I.closePos, 50);
    var nh = I.new250 != null ? +I.new250 : N(x.nh);
    var vcp = I.vcp != null ? +I.vcp : N(x.vc);
    var brk = N(I.breakout20);
    var streak = N(I.streak);
    var why = [], ids = [];

    // 1) 出场纪律优先：任何一条成立都不再讨论进场。
    if (aboveMa20 < 1) { why.push('跌破 MA20 → 退出'); ids.push('exit-ma'); }
    if (r20 > 50) { why.push('20 日涨幅 ' + f1(r20) + '% 过大 → 退出'); ids.push('exit-r20'); }
    if (risk >= 1) { why.push('触发风险标记 → 纠错减仓'); ids.push('exit-risk'); }
    if (resist < -1.5) { why.push('抗跌系数 ' + f1(resist) + ' 转负/补跌 → 切换风格'); ids.push('exit-risk'); }
    if (pos >= 95 && nh && r20 >= 45) { why.push('加速高潮 → 抱团落袋'); ids.push('exit-climax'); }
    if (why.length) return { code: 'exit', label: '退出 / 落袋', tone: 'sell', action: '触发出场纪律，减仓或兑现', why: why, ids: ids };

    // 2) 进场节点：形态成立 + 收盘转强 + 量能未过热 + 无过热/破位。
    var shape = nh || vcp || brk;
    var volOk = vol >= 0.8 && vol <= 2.2;
    if (aboveMa20 >= 1 && r20 <= 50 && risk === 0 && resist > -1.5 && shape && pos >= 55 && volOk) {
      return {
        code: 'entry', label: '可试错', tone: 'buy', action: '节点确认，首笔小仓试错', ids: ['entry-shape', 'entry-pullback'],
        why: ['站上 MA20 且无风险标记', '创新高 / VCP / 箱体突破成立',
          '收盘位于当日高位 ' + f1(pos) + '%、量比 ' + f1(vol) + ' 未过热 → 分歧转强确认',
          '首笔小仓试错，T+1 前先接受隔夜失效风险']
      };
    }

    // 3) 持有观察：回踩不破均线，别在回踩里砍仓。
    if (aboveMa20 >= 1 && streak < 0 && pos < 55 && resist > -1.5) {
      return {
        code: 'hold', label: '持有观察', tone: 'hold', action: '回踩不破均线，拿住不砍', ids: ['hold-keep', 'hold-vol'],
        why: ['回踩中但未破 MA20（连跌 ' + Math.abs(streak) + ' 日）',
          '收盘位于当日低位 ' + f1(pos) + '% → 观察承接，不在回踩里砍仓',
          '量能是后出指标，等多主线同步续强做前置']
      };
    }

    // 4) 其余一律「待确认」：分数高不等于可以买。
    var w = ['综合分只决定观察优先级，不是买入信号'];
    if (shape) w.push('有形态但收盘位于当日低位 ' + f1(pos) + '% → 分歧未转强');
    else w.push('无新高 / VCP / 突破形态 → 节点未成立');
    if (vol < 0.8) w.push('量比 ' + f1(vol) + ' 偏弱 → 不追缩量强');
    if (resist <= 0) w.push('抗跌系数 ' + f1(resist) + ' ≤ 0 → 需人工确认');
    w.push('确认不等于开仓；错过不等于做错');
    return { code: 'wait', label: '待确认', tone: 'wait', action: '只看不买，等节点成立', why: w, ids: ['wait-node'] };
  }

  window.WB_NODES = { state: state, rules: RULES, legend: LEGEND };
})();

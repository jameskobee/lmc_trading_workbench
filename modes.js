/*
 * 可插拔选股模式配置。
 *
 * 模式分两类，避免整套选股体系被单一交易者绑定：
 *   trader:'anbei'  → 交易者模式：从该交易者的公开发帖提炼，规则与原文依据见 traders.js
 *   trader:''        → 中性量化模式：通用指标口径，不归属任何交易者，可自由组合成自定义模式
 *
 * 后续学习新交易者时：
 *   1) 在 traders.js 追加一份学习档案（语料范围、决策闭环、规则表、边界、原文摘录）
 *   2) 在 WB_MODES 追加 trader:'<新id>' 的模式，写清 params / weights / filters / groupWeights
 * 现有指标不足以表达新规则时，再扩展 xueqiu-analysis/enrich_workbench.py 重算 market.js。
 */
window.WB_MODES = [
  {
    id: 'anbei', name: '南京路彼岸模式', badge: '交易者', trader: 'anbei',
    desc: '以三线红为底线，创新高/VCP/抗跌/板块共振加权，复刻「容量趋势票」主线（含 12-13 卡位/恐慌低吸、12-14 首次加强/先后手、12-15 趋势≠势/破局验证与板块趋势≠抱团、12-16 风格转化判据/缩量打地鼠做T、12-17 铺路期若隐若现建仓/惯性套利反向、12-18~21 纠错纪律/破局新周期/隔日反包两策略/熊市忌杠杆新要点提示）',
    source: '依据 3980 条发帖 + 156 条评论区本人发言提炼（更新至 2026-12-21）；见《南京路彼岸交易模式分析》',
    ruleNotes: ['RPS 50/120/250 三线红', '创新高 / VCP 波动收缩', '大盘下跌日抗跌', '同板块三线红共振', 'RPS领先=机构主推t链', '板块RPS找卡位/补涨（情绪节点需人工确认）', '恐慌一致处低吸（不可量化，人工判断）', '首次加强看不开板、强更强套利是后手（盘中主观，人工确认）', '看空一致=反向利好、争跨年入场券（主观节点，人工确认）', '平铺拿波段、抱团要纯不带后排（不可量化）', '有趋势≠有势，破局靠弱封→弱转强→破7验证（主观推演，人工确认）', '杀投机壮大趋势、板块趋势≠抱团（主观定性，人工确认）', '先手=退出的流动性（不可量化）', '风格转化多信号判据、机构重仓股指数比平均股价领先（观察口径，节点将近需人工确认）', '缩量→量化内卷、打地鼠只做日内主动+不够强必做T（盘中主观，人工确认）', '情绪只看不做、只做机构票、情绪等破局再考虑（主观节点，人工确认）', '机构铺路期若隐若现时拿最好、利润垫才拿得住连续加速（主观节点，人工确认，非个股推荐）', '看空一致+盘中定点回落=量化散户惯性套利、拉爆则踏空（主观推演，人工确认）', '永远都是去弱留强', '市场永远对、逻辑不被认可即纠错卖出（主观，人工确认）', '破局两条路：连板打起来或强趋势连续加强、破局才开启新周期（主观，人工确认）', '隔日反包两策略、轮动市看长做短只做开盘那段（主观，人工确认）', '熊市忌一切杠杆、席位抱团干扰判断、容量决定手法（主观，人工确认）', '下有托底上无多头的震荡市定性、载体对了结构对了带起大盘（主观，人工确认）', '跌破均线或短期涨幅过大则退出'],
    params: { rps: 87, strict: 95, newHigh: 0, vcp: 0, resist: 0, sectorRed: 0, aboveMa: 1, maxR20: 50 },
    weights: { rps: .34, trend: .18, leader: .18, resist: .1, node: .14, sector: .06 }
  },
  {
    id: 'strict', name: '严格三线红', badge: '中性', trader: '',
    desc: '只选 RPS50/120/250 全部 ≥95 的极强势股，纯相对强度口径',
    source: '通用量化口径：RPS 百分位阈值，不绑定任何交易者',
    ruleNotes: ['RPS50/120/250 均 ≥95', '站上 MA20', '过滤短期涨幅过热'],
    params: { rps: 95, strict: 95, newHigh: 0, vcp: 0, resist: 0, sectorRed: 0, aboveMa: 1, maxR20: 60 },
    weights: { rps: .5, trend: .2, leader: .2, resist: .05, node: .05, sector: 0 }
  },
  {
    id: 'breakout', name: '突破先锋', badge: '中性', trader: '',
    desc: '创新高或VCP突破 + 放量 + 站上均线，捕捉主升浪启动点',
    source: '通用量化口径：新高 / VCP 突破 + 量能 + 均线',
    ruleNotes: ['创新高或 VCP 突破', '放量', '站上 MA20', '板块存在共振'],
    params: { rps: 70, strict: 90, newHigh: 1, vcp: 1, resist: 0, sectorRed: 1, aboveMa: 1, maxR20: 45 },
    weights: { rps: .25, trend: .15, leader: .15, resist: .05, node: .25, sector: .15 }
  },
  {
    id: 'steady', name: '容量中军', badge: '中性', trader: '',
    desc: '大市值 + 三线红 + 抗跌，偏机构趋势票，回撤相对可控',
    source: '通用量化口径：市值 + 相对强度 + 抗跌系数',
    ruleNotes: ['流通市值 ≥200 亿', 'RPS 三周期领先', '大盘下跌日抗跌'],
    params: { rps: 80, strict: 90, newHigh: 0, vcp: 0, resist: 1, sectorRed: 1, aboveMa: 1, maxR20: 40, minCap: 200 },
    weights: { rps: .3, trend: .2, leader: .3, resist: .15, node: 0, sector: .05 }
  },
  {
    id: 'resist', name: '抗跌避险', badge: '中性', trader: '',
    desc: '大盘弱势中依然抗跌，回落守住均线，适合混沌期守净值',
    source: '通用量化口径：相对大盘抗跌系数 + 均线保护',
    ruleNotes: ['抗跌系数 ≥1.5', '回落守住 MA20', '控制短期涨幅'],
    params: { rps: 75, strict: 85, newHigh: 0, vcp: 0, resist: 1.5, sectorRed: 0, aboveMa: 1, maxR20: 35 },
    weights: { rps: .2, trend: .15, leader: .15, resist: .4, node: .05, sector: .05 }
  },
  {
    id: 'custom', name: '自定义模式', badge: 'DIY', trader: '',
    desc: '按类别启用全部技术、量价、形态、相对强弱与情绪代理指标，自由构建选股模型',
    source: '条件来自本地全指标配置，参数保存在浏览器 localStorage',
    custom: true, params: null, weights: null
  }
];

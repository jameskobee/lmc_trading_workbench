(function(){
  const rows=window.AUTO_ACCOUNT,r=rows.at(-1),p=r.position;
  const money=n=>(n/100).toLocaleString('zh-CN',{minimumFractionDigits:2,maximumFractionDigits:2});
  const pct=n=>(n*100).toFixed(2)+'%';
  const samples=rows.filter(x=>x.basket),closed=rows.filter(x=>x.fill?.side==='卖出');
  const excess=samples.reduce((s,x)=>s+x.basket.pool-x.basket.market,0)/Math.max(1,samples.length);
  const action=x=>x.order?'下个开盘模拟'+x.order.side+' '+x.order.name:x.position?'继续持有 '+x.position.name:'空仓观察';
  const reason=x=>x===rows[0]?'首日登记候选，等待下一交易日确认':x.reason;
  const make=(parent,tag,text,cls)=>{
    const el=document.createElement(tag);el.textContent=text;if(cls)el.className=cls;parent.append(el);return el;
  };
  const box=document.getElementById('autoAccount');
  const header=make(box,'div','','panel-head');
  make(header,'h3','A 账户 · 日线');
  make(header,'span',r.day+' 收盘 · 虚拟资金','muted');
  const stats=make(box,'div','','paper-stats');
  for(const [k,v] of [['总资产',money(r.equity)],['可用资金',money(r.cash)],['累计收益',pct(r.equity/10000000-1)],['同期上证',pct(r.benchmark/rows[0].benchmark-1)],['已平仓',closed.length+' 笔']])
    make(make(stats,'div',k),'strong',v);
  const plan=make(box,'section','','panel');
  make(plan,'h3',action(r));
  make(plan,'p',reason(r)+'。今日上涨占比 '+pct(r.breadth)+'，评分前 30 中登记抗跌候选 '+r.count+' 只。');
  make(plan,'p',p?p.name+' · '+p.qty+' 股 · 成本 '+money(p.cost/p.qty)+' 元 · 浮盈 '+money(p.qty*p.mark-p.cost)+' 元':'当前无持仓。');
  make(plan,'p',r.version+' · 评分 v'+r.scoreVersion+' · '+rows[0].day+' 起 · 收盘后结算','muted');
  const rules=make(plan,'details','');
  make(rules,'summary','查看选股、成交和退出条件');
  make(rules,'p','上涨占比不超过 40% 且平均收益为负时，记录评分前 30 中强于均值者。次日上涨占比至少 60%，昨日榜单中涨幅第一的股票须在抗跌名单内、上涨且无风险标记。满足后在再下一交易日开盘模拟买入。');
  make(rules,'p','初始 10 万元，单票预算 20%，按 100 股取整，单边费用 0.1%。跌破五日线或下跌且弱于市场均值，次日开盘模拟清仓。缺行情或全天单价不成交。只模拟一只，不连接券商。与全市场研究模板分开验证。');
  const log=make(box,'section','','panel');
  make(log,'h3','每日决策与选股验证');
  make(log,'p',samples.length?'已验证 '+samples.length+' 天 · 日均超额 '+pct(excess):'等待首个交易日结束后计算对照。');
  make(log,'p','比较前一日评分前 30 与全市场次日开盘至收盘的平均涨幅，按可用行情等权计算，不扣费。该对照独立于账户盈亏。','muted');
  for(const x of rows.slice().reverse()){
    const line=make(log,'div','','paper-row');
    make(line,'strong',x.day);
    const note=make(line,'span',x.note);
    if(x.fill)make(note,'small','费用 '+money(x.fill.fee)+(x.fill.pnl!=null?' · 盈亏 '+money(x.fill.pnl):''));
    make(make(line,'span',action(x)),'small',reason(x));
    make(line,'span','资产 '+money(x.equity));
    make(line,'span',x.basket?'前 30（'+x.basket.n+' 只） '+pct(x.basket.pool)+' / 市场 '+pct(x.basket.market):'等待对照');
  }
})();

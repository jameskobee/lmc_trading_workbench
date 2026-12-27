// 固定版本的实验协议。验证段以空仓重新运行，避免把拟合期持仓带入验证期。
(function (root) {
  'use strict';
  const S=typeof module==='undefined'?root.Simulator:require('./simulator');
  const baseline={...S.defaults,adaptive:false,leaders:false};
  function stats(days,cfg) {
    const r=S.run(days,cfg);
    return {net: r.equity/100000-1, drawdown:r.drawdown, closed:r.closed, wins:r.wins};
  }
  function split(days) {
    if (days.length<21) throw Error('至少需要 20 个交易日');
    const cut=Math.floor((days.length-1)*2/3);
    return [days.slice(0,cut+1),days.slice(cut)];
  }
  function evaluate(days,cfg) {
    const [train,holdout]=split(days);
    return {train:stats(train,cfg),holdout:stats(holdout,cfg)};
  }
  function grade(base,trial) {
    if (trial.closed<10) return '样本不足';
    if (trial.net<=0 || trial.net<base.net || trial.drawdown>base.drawdown) return '暂不采用';
    return '待前向验证';
  }
  function attribution(result,by) {
    const groups=new Map();
    for(const {fill} of result.rows) {
      if(fill.side!=='sell') continue;
      const k=fill[by]||'未记录';
      const g=groups.get(k)||{name:k,n:0,win:0,pnl:0};
      g.n++;g.win+=Number(fill.pnl>0);g.pnl+=Math.round(fill.pnl*100);
      groups.set(k,g);
    }
    return [...groups.values()].sort((a,b)=>b.pnl-a.pnl);
  }
  function trials(days,topics) {
    const base=evaluate(days,baseline);
    return topics.filter(t=>t.eligible).map(t=>{
      const cfg={...baseline,...t.patch}, test=evaluate(days,cfg);
      return {...t,cfg,...test,grade:grade(base.holdout,test.holdout)};
    });
  }
  // 每个冻结版本只验证登记后的日线，禁止将登记以前的数据冒充前向结果。
  function forward(days,record) {
    const from=record.frozenOn||record.date;
    if(days[0].date>record.date) return {expired:true};
    // 周末以最近收盘为起点，盘中冻结时跳过已经开始的当天。
    const ix=days.findLastIndex(d=>d.date<=from);
    if(ix<0) return {expired:true};
    const sample=days.slice(ix);
    const base=stats(sample,baseline),trial=stats(sample,record.cfg);
    return {days:sample.length-1,base,trial,grade:grade(base,trial)};
  }
  const api={baseline,stats,split,evaluate,grade,attribution,trials,forward};
  if(typeof module!=='undefined') module.exports=api;else root.Research=api;
})(globalThis);

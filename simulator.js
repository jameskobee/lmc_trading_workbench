// 交易模拟 v1。信号只读上一个收盘截面，成交只读当前一根日线或当日累计报价。
(function (root) {
  'use strict';
  const defaults = {mode:'breakout', strength:90, trend:true, stop:5, target:10, hold:5, size:20, costs:10};
  const cents = v => Math.round(v * 100 + 1e-8) / 100;
  const initial = () => ({cash:100000, position:null});
  const strategies = {
    breakout: {name:'强势突破', test: x => x[3] >= x[6]*0.97, trigger:x => cents(x[6]+0.01)},
    pullback: {name:'回踩转强', test: x => x[3] <= x[5]*1.03, trigger:x => cents(x[4]+0.01)}
  };

  function plan(day, account, cfg) {
    const p = account.position;
    if (p) return {type:'exit',code:p.code,stop:p.stop,target:p.target,timeout:p.age >= cfg.hold,
      reason:p.age >= cfg.hold ? '已到持仓期限，下个交易日开盘尝试退出' : '已有模拟仓位，先管理退出，不再开仓'};
    if (cfg.trend && day.close <= day.ma) return {type:'wait',reason:'上证指数未站上 20 日均线，暂停开仓'};
    const strategy = strategies[cfg.mode];
    const list = day.picks.filter(x => Math.min(x[1],x[2]) >= cfg.strength && strategy.test(x) &&
      strategy.trigger(x) <= x[3]*1.03 && strategy.trigger(x)*100*(1+cfg.costs/10000) <= account.cash*cfg.size/100);
    list.sort((a,b) => (b[1]+b[2])-(a[1]+a[2]) || b[2]-a[2] || a[0].localeCompare(b[0]));
    if (!list.length) return {type:'wait',reason:'没有股票同时满足强度、形态、追价上限和模拟资金要求'};
    const x = list[0];
    return {type:'entry',code:x[0],trigger:strategy.trigger(x),max:Math.floor(x[3]*103+1e-7)/100,
      reason:'符合条件 '+list.length+' 只，取两周期强度合计最高者。50 日排名分 '+x[1]+'，120 日 '+x[2]};
  }

  function execute(order, bar) {
    if (order.type === 'wait') return {reason:order.reason};
    if (!bar || !bar.every(x => x>0 && Number.isFinite(x))) return {reason:'无有效行情，暂不成交'};
    const [o,h,l] = bar;
    if (o === h && o === l) return {reason:'仅有一个成交价，无法判断流动性'};
    if (order.type === 'entry') {
      if (o>order.max) return {reason:'开盘超过追价上限，今日放弃'};
      if (h<order.trigger) return {reason:'尚未向上突破触发价'};
      return {side:'buy',price:Math.max(o,order.trigger),reason:'触及突破价'};
    }
    if (o <= order.stop) return {side:'sell',price:o,reason:'开盘低于或等于止损线'};
    if (o >= order.target) return {side:'sell',price:o,reason:'开盘达到止盈线'};
    if (order.timeout) return {side:'sell',price:o,reason:'持仓到期'};
    if (l <= order.stop) return {side:'sell',price:order.stop,reason:h >= order.target ? '同日双触发，按止损计' : '触及止损线'};
    if (h >= order.target) return {side:'sell',price:order.target,reason:'触及止盈线'};
    return {reason:'尚未触及退出条件'};
  }

  // 每个交易日最多一次成交。开仓日不卖，平仓日不换股。
  function step(previous, day, account, cfg) {
    const order = plan(previous,account,cfg);
    const bar = day.bars[order.code];
    const fill = execute(order,bar);
    const fee = cfg.costs/10000;
    let cash = account.cash, p = account.position && {...account.position};
    if (p) { p.age++; if (bar) p.mark=bar[3]; }
    if (fill.side === 'buy') {
      const qty = 100*Math.floor(cash*cfg.size/100/(fill.price*(1+fee)*100));
      if (qty) {
        const cost = cents(qty*fill.price*(1+fee));
        cash = cents(cash-cost);
        p = {code:order.code,entry:day.date,price:fill.price,qty,cost,age:1,mark:bar[3],
          stop:cents(fill.price*(1-cfg.stop/100)),target:cents(fill.price*(1+cfg.target/100))};
        fill.qty=qty;
      } else { delete fill.side; fill.reason='资金不足一手'; }
    } else if (fill.side === 'sell') {
      const proceeds = cents(p.qty*fill.price*(1-fee));
      cash = cents(cash+proceeds);
      Object.assign(fill,{qty:p.qty,pnl:cents(proceeds-p.cost),entry:p.entry});
      p=null;
    }
    return {date:day.date,signal:previous.date,order,fill,account:{cash,position:p},equity:cents(cash+(p?p.qty*p.mark:0))};
  }

  function run(days,cfg) {
    let account=initial(),peak=account.cash,drawdown=0;
    const rows=[];
    for(let i=1;i<days.length;i++) {
      const r=step(days[i-1],days[i],account,cfg);
      rows.push(r);
      account=r.account;
      peak=Math.max(peak,r.equity);
      drawdown=Math.max(drawdown,1-r.equity/peak);
    }
    const closed=rows.filter(r=>r.fill.side==='sell');
    return {account,rows,drawdown,closed:closed.length,wins:closed.filter(r=>r.fill.pnl>0).length,
      equity:rows.at(-1)?.equity ?? 100000,benchmark:days.at(-1).close/days[0].close-1};
  }

  function nextWeekday(date) {
    const t=new Date(date+'T00:00:00Z');
    do { t.setUTCDate(t.getUTCDate()+1); } while ([0,6].includes(t.getUTCDay()));
    return t.toISOString().slice(0,10);
  }
  function usable(q, day, previous, now=Date.now()) {
    if (!q || !/^\d{14}$/.test(q.time) || ![q.price,q.high,q.low,q.prev,q.open].every(v=>Number.isFinite(v)&&v>0)) return false;
    const t=q.time, date=nextWeekday(day), hm=Number(t.slice(8,12));
    const stamp=Date.parse(date+'T'+t.slice(8,10)+':'+t.slice(10,12)+':'+t.slice(12)+'+08:00');
    const bj=new Date(now+8*3600000).toISOString();
    const session=x=>(x>=930&&x<1130)||(x>=1300&&x<1457);
    return date.replaceAll('-','')===t.slice(0,8) && bj.startsWith(date) && session(hm) &&
      session(Number(bj.slice(11,16).replace(':',''))) && now>=stamp && now-stamp<=90000 &&
      Math.abs(q.prev-previous)<0.011 && q.high>=Math.max(q.open,q.price) && q.low<=Math.min(q.open,q.price);
  }
  const api={defaults,strategies,initial,plan,execute,step,run,usable,nextWeekday};
  if(typeof module!=='undefined') module.exports=api;
  else root.Simulator=api;
})(globalThis);

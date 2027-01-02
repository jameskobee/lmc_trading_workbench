(function(){
  const box=document.getElementById('duel'),a=window.AUTO_ACCOUNT,b=window.INTRADAY;
  const make=(parent,tag,text='',cls='')=>{
    const el=document.createElement(tag);el.textContent=text;el.className=cls;parent.append(el);return el;
  };
  const money=n=>(n/100).toLocaleString('zh-CN',{minimumFractionDigits:2,maximumFractionDigits:2});
  const pct=x=>(x*100).toFixed(2)+'%';
  const latest=a.at(-1),last=b.days.at(-1),event=b.events.at(-1);
  const complete=b.days.slice(1).filter(x=>x.valid===6).length;
  const head=make(box,'div','','panel-head');
  make(head,'h2','双账户对照');
  make(head,'small','V7.0　·　虚拟资金　·　收盘 '+last.day);
  make(box,'p','同一份彼岸评分前 30 名，每户 10 万元，单次预算 20%，单边费用 0.1%。A 按日线，B 盘中检查。');
  const progress=make(box,'div','','duel-progress');
  make(progress,'span','完整观察 '+complete+' / 60 日');
  const meter=make(progress,'progress');meter.max=60;meter.value=complete;
  make(progress,'span','缺测 '+(b.days.length-1-complete)+' 日');
  const grid=make(box,'div','','duel-grid');
  function card(title,days,fills,action,pos){
    const panel=make(grid,'section','','panel'),r=days.at(-1);
    make(panel,'h3',title);
    make(panel,'strong','¥ '+money(r.equity),'duel-value');
    let peak=10000000,dd=0;
    for(const x of days){peak=Math.max(peak,x.equity);dd=Math.max(dd,1-x.equity/peak);}
    const stats=make(panel,'div','','duel-metrics');
    for(const [label,value] of [['累计收益',pct(r.equity/10000000-1)],['收盘最大回撤',pct(dd)],['成交',fills.length+' 笔'],['费用',money(fills.reduce((s,x)=>s+x.fee,0))+' 元']]){
      make(make(stats,'div',label),'b',value);
    }
    if(pos)make(panel,'button',pos.name+' · '+pos.qty+' 股','link').dataset.dstock=pos.code;
    else make(panel,'h4','空仓');
    if(days===a&&latest.order) make(panel,'button',action,'link').dataset.dstock=latest.order.code;
    else make(panel,'p',action);
  }
  card('A　日线账户',a,a.map(x=>x.fill).filter(Boolean),latest.order?'下一开盘模拟'+latest.order.side+' '+latest.order.name:
       a.length===1?'首日登记 '+latest.count+' 只抗跌候选，等待回暖。':latest.reason,latest.position);
  card('B　盘中账户',b.days,b.events.map(x=>x.fill).filter(Boolean),event?event.day+' '+event.time+' · '+event.reason:'已建账，等待首个交易日盘中采样。',b.pos);
  make(box,'p','资产和收益按共同收盘日统计，持仓和成交更新至最近发布。B 相对 A 的累计收益差 '+((last.equity-latest.equity)/100000).toFixed(2)+' 个百分点。'+(complete<60?'样本仍不足，暂不判断优劣。':'请结合平仓次数和缺测情况判断。'));
  const log=make(box,'section','','panel');
  make(log,'h3','B 账户 · 盘中记录');
  make(log,'p','09:35　10:00　10:30　13:30　14:30　14:50');
  const today=b.events.filter(e=>e.day>last.day);
  make(log,'p','最近结算日有效采样 '+(b.days.length===1?'尚未开始':last.valid+' / 6')+'　·　'+(today.length?'新交易日有效采样 '+today.filter(e=>e.ok).length+' / 6':'等待下一轮更新'));
  const rules=make(log,'details');
  make(rules,'summary','如何判定买卖和缺测？');
  make(rules,'p','与 A 共用上日冻结名单。盘中全市场覆盖至少 95%、前 30 报价齐全、上涨比例至少 60%，领涨者须上涨且在上日抗跌名单内、上日无风险标记。用信号之后的新报价模拟成交，单价行情或延迟超过 90 秒跳过。');
  make(rules,'p','持仓次日起约每分钟检查动态五日线，六个时点另检查是否下跌且弱于市场。卖出当天不再买入。无行情不补成交。取样依赖本机运行，网页随发布更新，未模拟真实排队或冲击成本。');
  const recent=b.events.filter(x=>x.day===(event?.day));
  function line(e){
    const row=make(log,'div','','paper-row'),f=e.fill;
    make(row,'b',e.day+' '+e.time);
    make(row,'span',e.slot==='风控'?'持仓风控':'覆盖 '+e.n+' 只');
    make(row,'span',e.breadth==null?'—':'上涨 '+pct(e.breadth));
    make(row,'span',e.reason);
    if(f)make(row,'button',f.time+' '+f.side+' '+f.name+' '+f.qty+' 股 × '+money(f.price),'link').dataset.dstock=f.code;
    else make(row,'span','未成交');
  }
  recent.slice().reverse().forEach(line);
  if(b.events.length>recent.length){
    const old=make(log,'details');make(old,'summary','历史检查与成交');
    b.events.slice(0,-recent.length).reverse().forEach(e=>{line(e);old.append(log.lastChild);});
  }
})();

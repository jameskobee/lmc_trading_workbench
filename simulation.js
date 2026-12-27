(function () {
  'use strict';
  const S=window.Simulator, el=id=>document.getElementById(id);
  const form=el('simForm'), key='wb-simulation-v1';
  const fmt=n=>n.toLocaleString('zh-CN',{minimumFractionDigits:2,maximumFractionDigits:2});
  const pct=v=>(v>0?'+':'')+(100*v).toFixed(2)+'%';
  const tone=v=>v>0?'up':v<0?'down':'flat';
  const escape=t=>String(t).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
  const beijing=()=>new Date(Date.now()+28800000).toISOString().slice(0,10);
  let data, last, active, order, cfg={...S.defaults,adaptive:true,leaders:false}, period=120, problem='', generation=0, loading=false;
  const label=c=>escape(data.names[c]||c);
  const quoteTime=q=>q.time.slice(0,4)+'-'+q.time.slice(4,6)+'-'+q.time.slice(6,8)+' '+q.time.slice(8,10)+':'+q.time.slice(10,12)+':'+q.time.slice(12,14);
  const visible=()=>el('view-simulation').classList.contains('on')&&!document.hidden;
  function settings() {
    const f=new FormData(form), c={mode:f.get('mode'),trend:f.has('trend'),adaptive:f.has('adaptive'),leaders:f.has('leaders')};
    for(const k of ['strength','stop','target','size','hold','costs']) c[k]=Number(f.get(k));
    return c;
  }
  function describe(c) {
    return S.strategies[c.mode].name+' · 强度 ≥ '+c.strength+' · '+(c.trend?'大盘过滤':'不限大盘')+(c.adaptive?' · 动态仓位':' · 固定仓位')+(c.leaders?' · 仅主线':'')+
      ' · 止损 '+c.stop+'% / 止盈 '+c.target+'% · '+c.hold+' 日 · 仓位 '+c.size+'% · 成本万分之'+c.costs;
  }
  function ledger(rows,all=false) {
    const list=rows.filter(r=>all||r.fill.side).slice().reverse();
    if(!list.length) return '<p>暂无成交记录</p>';
    return '<div class="sim-log"><table><thead><tr><th>执行日</th><th>标的</th><th>动作</th><th>模拟价</th><th>股数</th><th>平仓净盈亏</th><th>原因</th></tr></thead><tbody>'+
      list.map(r=>'<tr><td title="信号日 '+escape(r.signal)+'">'+escape(r.date)+'</td><td>'+(r.order.code?label(r.order.code):'—')+'</td><td>'+
        (r.fill.side==='buy'?'买入':r.fill.side==='sell'?'卖出':'等待')+'</td><td>'+(r.fill.side?fmt(r.fill.price):'—')+'</td><td>'+
        (r.fill.qty||'—')+'</td><td class="'+tone(r.fill.pnl)+'">'+(r.fill.pnl==null?'—':fmt(r.fill.pnl))+'</td><td>'+escape(r.fill.reason)+'</td></tr>').join('')+'</tbody></table></div>';
  }

  function chart(days,result) {
    const a=[0,...result.rows.map(r=>r.equity/100000-1)], b=days.map(d=>d.close/days[0].close-1);
    const lower=Math.min(...a,...b,-.005), upper=Math.max(...a,...b,.005);
    const pad=(upper-lower)*0.16, low=Math.min(lower,-pad), high=Math.max(upper,pad);
    const y=v=>12+146*(high-v)/(high-low);
    const line=(values,color)=>'<polyline fill="none" stroke="'+color+'" stroke-width="2" vector-effect="non-scaling-stroke" points="'+
      values.map((v,i)=>[800*i/(values.length-1),y(v)].join(',')).join(' ')+'"/>';
    return '<div class="sim-legend">累计收益 <b>━ 模拟账户</b> <span>━ 上证指数</span></div><div class="sim-plot">'+
      '<span>'+pct(high)+'</span><span style="top:'+y(0)/1.7+'%">0%</span><span>'+pct(low)+'</span>'+
      '<svg role="img" aria-label="模拟账户与上证指数累计收益曲线" viewBox="0 0 800 170" preserveAspectRatio="none">'+
      '<path d="M0 '+y(0)+' H800" stroke="var(--edge)" stroke-dasharray="5 4"/>'+line(b,'var(--faint)')+line(a,'var(--blue)')+'</svg></div>'+
      '<div class="sim-axis"><span>'+days[0].date+'</span><span>'+last.date+'</span></div>';
  }
  function report() {
    const days=data.days.slice(-period-1), r=S.run(days,cfg);
    el('simRange').textContent=days[0].date+' — '+last.date+' · '+r.rows.length+' 个交易日';
    el('simHint').textContent=describe(cfg)+(active?'。调参仅影响回测，模拟账户沿用启动时的规则。':'。修改并运行后同步更新上方模拟预览。');
    const values=[['期末资产',fmt(r.equity)],['策略收益',pct(r.equity/100000-1),r.equity-100000],['同期上证',pct(r.benchmark),r.benchmark],
      ['最大回撤',pct(-r.drawdown)],['已平仓',r.closed+' 笔'],['胜率',r.closed?(100*r.wins/r.closed).toFixed(1)+'%':'—']];
    el('simReport').innerHTML='<div class="sim-metrics">'+values.map(([k,v,n])=>'<div>'+k+'<b class="'+(n==null?'':tone(n))+'">'+v+'</b></div>').join('')+
      '</div>'+chart(days,r)+'<p class="sim-note">'+(r.account.position?'期末仍持有 '+label(r.account.position.code)+'，浮动盈亏已计入资产。':'期末空仓。')+
      (r.closed<20?' 已平仓样本少于 20 笔，胜率参考价值有限。':'')+'</p>'+
      '<details class="sim-help" open><summary>模拟成交流水</summary>'+ledger(r.rows)+'</details>'+
      '<details class="sim-help"><summary>逐日复盘 · 包含未交易原因</summary>'+ledger(r.rows,true)+'</details>';
    StrategyLab.report(data.days,cfg,r,applyTrial,describe);
  }

  function applyTrial(c) {
    cfg={...c};
    for(const [k,v] of Object.entries(cfg)) {
      const field=form.elements[k];
      if(!field) continue;
      if(field.type==='checkbox') field.checked=v;else field.value=v;
    }
    form.requestSubmit();
    el('simForm').scrollIntoView({block:'center'});
  }

  function syncAccount() {
    problem='';
    try {
      active=JSON.parse(localStorage.getItem(key)||'null');
      if(!active) return;
      const i=data.days.findIndex(d=>d.date===active.date);
      if(i<0) {problem='账户日期超出可补算区间，已暂停。';return;}
      for(let j=i+1;j<data.days.length;j++) {
        const p=active.account.position;
        if(p && !data.names[p.code]) {problem='持仓标的已不在行情范围内，暂停补算。';return;}
        const r=S.step(data.days[j-1],data.days[j],active.account,active.cfg);
        if(r.fill.side) active.ledger.push(r);
        active.account=r.account;
        active.date=r.date;
      }
      if(i<data.days.length-1) localStorage.setItem(key,JSON.stringify(active));
    } catch {active=null;problem='无法读取或保存本机记录，模拟记账暂停。';}
  }
  function display() {
    generation++;
    const c=active?.cfg||cfg, a=active?.account||S.initial(), p=a.position;
    order=S.plan(last,a,c);
    StrategyLab.market(last,c,p);
    const overdue=beijing()>S.nextWeekday(last.date);
    const title=problem||overdue?'等待更新':order.type==='wait'?'暂停开仓':p?'管理模拟持仓':'只观察一只';
    el('simMode').textContent=S.strategies[c.mode].name+' · '+(active?(problem||overdue?'已暂停':'模拟运行'):'空仓预览');
    el('simBrief').textContent=title+' · '+last.date+' 收盘后';
    el('simAsOf').textContent='日线截至 '+last.date;
    const detail=order.code?'<button class="link" id="simStock">'+label(order.code)+' '+escape(order.code.toUpperCase())+' ↗</button>':'';
    el('simPlan').innerHTML='<div class="sim-title">'+title+' '+detail+'</div><p>'+escape(problem||(overdue?'旧计划已过期，需更新日线后重新计算。':order.reason))+'</p>'+
      '<p class="sim-note">上证收盘 '+fmt(last.close)+'　20 日均线 '+fmt(last.ma)+'　有效样本 '+last.size+' 只</p>'+
      (problem||overdue?'':p?'<p>模拟止损 '+fmt(p.stop)+' 元　止盈 '+fmt(p.target)+' 元　已持有 '+p.age+' 日</p>':
        order.code?'<p>触发价 '+fmt(order.trigger)+' 元，开盘高于 '+fmt(order.max)+' 元则放弃。未触发不成交，收盘后失效。</p>':
        '<p class="sim-note">空仓也是策略的一部分。下次收盘更新后再检查。</p>');
    if(el('simStock')) el('simStock').onclick=()=>window.AnbeiDetail(order.code);
    el('simRules').innerHTML='<p>'+describe(c)+'</p><p>在当前沪深主板样本中排除名称含 ST 或退的股票。50、120 日涨幅在全样本中的排名分都要过门槛，收盘位于 20 日均线至其上方 20% 之间。开启大盘过滤时，上证必须收在 20 日均线上方。</p>'+
      '<p>'+(c.mode==='breakout'?'强势突破要求收盘距近 20 日最高价不超过 3%，下一交易日超过该高点 0.01 元触发。':'回踩转强要求收盘在 20 日均线上方 3% 以内，下一交易日超过前一交易日最高价 0.01 元触发。')+
      '触发价和开盘价都不得高于昨收的 103%。过滤资金不足一手的标的，按两个排名分之和取第一名，同分先看 120 日，再按代码排序。</p>'+
      '<p>触发后以开盘价和触发价中较高者模拟买入。按成交价固定止损、止盈，最早下一交易日退出。持有满设定天数后，在下一次可成交的开盘退出。每日只执行一次，不追补错过的实际交易。</p>';
    el('simAccount').innerHTML='<div class="sim-title">'+fmt(a.cash+(p?p.mark*p.qty:0))+' 元</div><p>'+
      (p?label(p.code)+' · '+p.qty+' 股 · 成本价 '+fmt(p.price):'空仓')+'　可用 '+fmt(a.cash)+' 元</p><p class="sim-note">'+
      (active?'开始于 '+escape(active.start)+'，记账至 '+escape(active.date)+'。':'未启动 · 初始模拟资金 10 万元')+'</p>';
    el('simLedger').innerHTML=ledger(active?.ledger||[]);
    el('simBegin').hidden=!!active||overdue||!!problem;
    el('simReset').hidden=!active&&!problem;
    el('simRefresh').hidden=!!problem||overdue||beijing()!==S.nextWeekday(last.date);
    el('simLive').textContent=problem||overdue?'行情监测已暂停':'等待下一交易日的有效报价';
    StrategyLab.monitor({last,order,account:a,cfg:c,disabled:!!problem||overdue});
    if(monitoring()) refresh();
  }

  const monitoring=()=>visible()||StrategyLab.enabled();
  function refresh() {
    if(!monitoring()||!last||problem||beijing()>S.nextWeekday(last.date)) return;
    const id=++generation, code=order.code||'sh000001';
    const node=el('simLive');
    const prev=order.code?(last.bars[code]?.[3]??active?.account.position?.mark):last.close;
    if(beijing()!==S.nextWeekday(last.date)) {
      node.textContent='等待下一交易日 · 盘中每 30 秒核验一次报价';return;
    }
    el('simRefresh').hidden=false;
    node.textContent='正在核验行情时间…';
    window.WorkbenchPlan.fetchLive(code,q=>{
      if(id!==generation||!monitoring()) return;
      if(!S.usable(q,last.date,prev)) {
        node.textContent='暂无有效盘中报价 · 休市、行情延迟或昨收不匹配时暂停信号';return;
      }
      const bar=[q.open,q.high,q.low,q.price];
      const r=S.step(last,{date:beijing(),bars:{[code]:bar}},active?.account||S.initial(),active?.cfg||cfg);
      const f=r.fill;
      if(f.side) StrategyLab.alert(r,data.names[code],quoteTime(q));
      node.textContent=(order.code?data.names[code]:'上证指数')+' '+fmt(q.price)+' · '+quoteTime(q)+' 北京时间　'+
        (f.side?(f.side==='buy'?'模拟买入':'模拟卖出')+'触发过 · '+fmt(f.price)+' 元 × '+f.qty+' 股 · ':'')+f.reason+
        '。按日内累计高低价预演，非即时成交指令。';
    });
  }
  function update() {
    syncAccount(); report(); display();
    el('simBegin').disabled=false;
    el('freezePlan').disabled=false;
  }
  form.oninput=()=>{el('simBegin').disabled=true;el('freezePlan').disabled=true;el('simHint').textContent='参数已修改，点击运行回测后更新。';};
  form.onsubmit=e=>{e.preventDefault();cfg=settings();period=Number(form.elements.period.value);update();};
  form.onreset=()=>setTimeout(()=>form.requestSubmit(),0);
  el('simBegin').onclick=()=>{
    if(beijing()>S.nextWeekday(last.date)) {display();return;}
    try {
      if(!localStorage.getItem(key)) localStorage.setItem(key,JSON.stringify({start:last.date,date:last.date,account:S.initial(),cfg,ledger:[]}));
      update();
    } catch {el('simAccount').textContent='浏览器不允许保存模拟账户。';}
  };
  el('simReset').onclick=()=>{
    if(confirm('删除本机模拟持仓与流水，重新从空仓开始？')) {localStorage.removeItem(key);update();}
  };
  el('simRefresh').onclick=refresh;
  function load() {
    if(loading||data) return;
    loading=true;
    const script=document.createElement('script');
    script.src='sim-data.js?v='+window.WB_SCORES.history.at(-1).day;
    script.onload=()=>{
      loading=false;
      if(window.SIM_DATA?.days.at(-1).date!==window.WB_SCORES.history.at(-1).day) {
        el('simAsOf').textContent='行情版本不一致，请刷新页面';return;
      }
      data=window.SIM_DATA;last=data.days.at(-1);
      el('simWorkspace').hidden=false;
      syncAccount();
      if(active) {
        cfg={adaptive:false,leaders:false,...active.cfg};
        for(const [k,v] of Object.entries(cfg)) {
          if(form.elements[k]?.type==='checkbox') form.elements[k].checked=v;
          else if(form.elements[k]) form.elements[k].value=v;
        }
      }
      report(); display();
    };
    script.onerror=()=>{loading=false;el('simAsOf').textContent='日线加载失败，重新进入可重试';};
    document.head.appendChild(script);
  }
  function activate() {
    if(!monitoring()) {generation++;return;}
    if(!data) load();else {syncAccount();display();}
  }
  new MutationObserver(activate).observe(el('view-simulation'),{attributes:true,attributeFilter:['class']});
  document.addEventListener('visibilitychange',activate);
  window.addEventListener('storage',e=>{if(e.key===key&&data) update();});
  setInterval(()=>{if(data&&monitoring()) {
    if(beijing()>S.nextWeekday(last.date)) display();else refresh();
  }},30000);
  const today=window.SIM_TODAY;
  if(today?.date===window.WB_SCORES.history.at(-1).day) {
    const preview=S.plan(today,S.initial(),cfg);
    let running=false;
    try { running=!!localStorage.getItem(key); } catch {}
    el('simBrief').textContent=(beijing()>S.nextWeekday(today.date)?'日线待更新':
      running?'查看模拟账户持仓与信号':preview.code?'默认策略 · 观察 '+preview.code.toUpperCase():
      '默认策略 · 暂停开仓')+' · '+today.date+' 收盘后';
  }
  activate();
})();

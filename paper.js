(function(){
  const initial=()=>({cash:10000000,profit:0,positions:{},trades:[]});
  const available=(p,date)=>p?p.qty-(p.date===date?p.today:0):0;
  function trade(a,t){
    const {code,date,price,qty,sell}=t;
    if(!/^(sh|sz|bj)\d{6}$/.test(code)||!Number.isSafeInteger(price)||price<=0||!Number.isSafeInteger(qty)||qty<=0||qty%100)throw Error('请填写 100 股的正整数倍');
    if(date<(a.trades.at(-1)?.date||''))throw Error('行情日期早于最近成交');
    const p=a.positions[code]||{qty:0,cost:0,today:0};
    const gross=price*qty,fee=Math.round(gross/1000);
    if(sell&&qty>available(p,date))throw Error('可卖股数不足，当日买入的股票暂不可卖');
    if(!sell&&gross+fee>a.cash)throw Error('可用资金不足，请减少股数');
    const cost=sell?Math.round(p.cost*qty/p.qty):gross+fee;
    const pnl=sell?gross-fee-cost:null;
    const pos={qty:p.qty+(sell?-qty:qty),cost:p.cost+(sell?-cost:cost),today:(p.date===date?p.today:0)+(sell?0:qty),date,name:t.name,mark:price};
    const positions={...a.positions,[code]:pos};
    if(!pos.qty)delete positions[code];
    return {cash:a.cash+(sell?gross-fee:-cost),profit:a.profit+(pnl||0),positions,trades:[...a.trades,{...t,fee,pnl}]};
  }
  if(typeof module!=='undefined'){module.exports={initial,trade,available};return;}
  const key='wb-paper-1', $=id=>document.getElementById('paper'+id),dialog=$('Dialog');
  const stocks=new Map(MARKET.map(x=>[x.c,x])),snap=WB_SCORES.history.at(-1),quotes=window.PaperQuotes;
  const fmt=n=>(n/100).toLocaleString('zh-CN',{minimumFractionDigits:2,maximumFractionDigits:2});
  const read=()=>JSON.parse(localStorage.getItem(key)||'null')||initial();
  const pnlText=n=>(n>0?'+':'')+fmt(n);
  const esc=v=>String(v).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
  const color=n=>'<b class="'+(n>=0?'up':'down')+'">'+pnlText(n)+'</b>';
  const codes=()=>Object.keys(read().positions);
  let order;
  function quote(code){
    const x=stocks.get(code),q=quotes.get(code);
    if(!x||snap.stale?.[code])return null;
    if(q)return {date:quotes.today(),price:Math.round(q.price*100),source:'报价 '+q.time.slice(8).match(/../g).join(':'),estimate:q.score};
    if(quotes.phase()==='盘中'||quotes.phase()==='午休'||(quotes.phase()==='收盘'&&quotes.today()!==snap.day))return null;
    return {date:snap.day,price:Math.round(x.p*100),source:'收盘价练习'};
  }
  function render(){
    if(!document.getElementById('smart-panel-paper').classList.contains('on'))return;
    const a=read(),entries=Object.entries(a.positions);
    let value=0,cost=0;
    $('Count').textContent=entries.length+' 只';
    $('Hold').innerHTML=entries.map(([c,p])=>{
      const q=quote(c),x=stocks.get(c),price=q?.price||Math.round(x?.p*100)||p.mark;
      value+=price*p.qty;cost+=p.cost;
      const n=q?available(p,q.date):0;
      const entry=a.trades.findLast(t=>t.code===c&&!t.sell);
      const compare=x&&entry?'上次买入 '+entry.score+' 分 → '+x.sc+' 分 · '+WB_NODES.state(x).label:'暂无评分';
      return '<div class="paper-row"><button class="link" data-detail="'+c+'">'+esc(p.name)+' '+c.slice(2)+'<small>'+esc(compare)+'</small></button><span>持有 '+p.qty+' 股 · 可卖 '+(q?n:'—')+'<small>成本 '+fmt(p.cost/p.qty)+' 元</small></span><span>'+fmt(price)+' 元<small>'+ (q?q.date+' '+q.source:'参考价 · 等待行情')+'</small></span><span>'+color(price*p.qty-p.cost)+'<small>浮盈 '+((price*p.qty/p.cost-1)*100).toFixed(2)+'%</small></span><span><button class="link" data-buy="'+c+'">加仓</button>　<button class="link" data-sell="'+c+'" '+(n?'':'disabled')+'>卖出</button></span></div>';
    }).join('')||'<p>暂无持仓。在模式选股中点击「模拟买入」，确认后这里会跟踪盈亏。</p>';
    $('Stats').innerHTML=[['总资产',fmt(a.cash+value)],['可用资金',fmt(a.cash)],['持仓浮盈',color(value-cost)],['已实现盈亏',color(a.profit)],['累计收益率',((a.cash+value)/100000-100).toFixed(3)+'%']].map(([k,v])=>'<div>'+k+'<strong>'+v+'</strong></div>').join('');
    $('Log').innerHTML=a.trades.slice().reverse().map(t=>'<div class="paper-row"><span>'+t.date+'<small>'+esc(t.source)+'</small></span><span>'+esc(t.name)+' · '+(t.sell?'卖出':'买入')+'<small>'+fmt(t.price)+' 元 × '+t.qty+' 股</small></span><span>'+esc(t.signal)+'<small>'+t.base+' 收盘 '+t.score+' 分'+(t.estimate!=null?' · 估 '+t.estimate:'')+'</small></span><span>费用 '+fmt(t.fee)+(t.sell?'<small>盈亏 '+color(t.pnl)+'</small>':'')+'</span><span>'+esc(t.note||'—')+'</span></div>').join('')||'<p>暂无模拟成交</p>';
    $('Export').disabled=!a.trades.length;
  }
  function update(){
    const q=quote(order.code),qty=Number($('Qty').value);
    order.q=q;
    $('Quote').textContent=q?q.date+' · '+q.source+' · '+fmt(q.price)+' 元':'暂无已核验报价，暂停模拟成交';
    const gross=(q?.price||0)*qty;
    $('Amount').textContent=q?(order.sell?'预计到账 ':'预计扣款 ')+fmt(gross+(order.sell?-1:1)*Math.round(gross/1000))+' 元 · 可用 '+fmt(read().cash)+' 元':'';
    $('Confirm').disabled=!q;
  }
  function open(code,sell=false){
    const x=stocks.get(code);
    if(!x)return;
    order={code,sell};
    $('Title').textContent=(sell?'模拟卖出 · ':'模拟买入 · ')+x.n;
    $('Signal').textContent=snap.day+' 收盘 '+x.sc+' 分 · '+WB_NODES.state(x).label+'。手动验证，与策略自动信号独立。';
    $('Qty').value=sell?available(read().positions[code],quote(code)?.date):100;
    $('Note').value='';$('Error').textContent='';
    $('Confirm').textContent=sell?'确认模拟卖出':'确认模拟买入';
    dialog.showModal();update();quotes.refresh();
  }
  $('Form').onsubmit=e=>{
    e.preventDefault();
    const {code,sell,q}=order,x=stocks.get(code),now=quote(code);
    if(!now||now.price!==q?.price||now.date!==q?.date){update();$('Error').textContent='报价变化，请重新确认';return;}
    try{
      const a=trade(read(),{code,sell,...now,name:x.n,qty:Number($('Qty').value),base:snap.day,score:x.sc,signal:WB_NODES.state(x).label,note:$('Note').value.trim()});
      localStorage.setItem(key,JSON.stringify(a));
      dialog.close();document.getElementById('manualPractice').open=true;window.__wbGoto('smart','paper');document.getElementById('manualPractice').scrollIntoView();
    }catch(err){$('Error').textContent=err.message;}
  };
  $('Qty').oninput=update;$('Cancel').onclick=()=>dialog.close();
  $('Hold').onclick=e=>{
    const d=e.target.dataset;
    if(d.detail)window.AnbeiDetail(d.detail);
    if(d.sell||d.buy)open(d.sell||d.buy,!!d.sell);
  };
  $('Reset').onclick=()=>{if(confirm('清空本浏览器的模拟持仓和所有模拟成交？建议先导出记录。')){localStorage.removeItem(key);render();}};
  $('Export').onclick=()=>{
    const a=document.createElement('a');
    a.href=URL.createObjectURL(new Blob([JSON.stringify({unit:'金额单位为分',...read()},null,2)],{type:'application/json'}));
    a.download='模拟交易.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);
  };
  window.Paper={review:()=>{const x=read();return {profit:x.profit,trades:x.trades.slice()};},codes,open,render,visible:()=>dialog.open?[order.code]:$('Stats').getClientRects().length?codes():[]};
  setInterval(()=>{if(dialog.open&&!!order.q!==!!quote(order.code))update();if(!dialog.open&&$('Stats').getClientRects().length)render();},4000);
  window.addEventListener('storage',render);render();
})();

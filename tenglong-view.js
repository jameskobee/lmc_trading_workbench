(()=>{
 const $=id=>document.getElementById(id),f=x=>x.toFixed(2);
 const table=(heads,items)=>'<div class="scrollTL"><table><tr>'+heads.map(x=>'<th>'+x+'</th>').join('')+'</tr>'+items.map(row=>'<tr>'+row.map(x=>'<td>'+String(x).replaceAll('<','&lt;')+'</td>').join('')+'</tr>').join('')+'</table></div>';
 const test=TLdata.test;
 $('sim').innerHTML=grid([['完整交易日',test.count],['模拟轮次',test.trades.length],['盈利比例',f(100*test.trades.filter(x=>x[5]>0).length/test.trades.length)+'%'],['净差价',test.net+' 元'],['最大回撤',test.dd+' 元']])+'<p>样本内净亏损，信号只用于模拟观察。</p>';
 $('fills').innerHTML=table(['日期','方向','信号','首笔','次笔','净额'],test.trades);
 let four=TLdata.four,rows=TLdata.rows,tails=TLdata.tails,n=5,online=false;
 function drawMinute(){
  const last=rows.at(-1),fresh=online&&TL.live(rows);
  $('origin').textContent='东方财富 · '+last.date+(fresh?' · 每分钟刷新':' · 历史或延时报价，实时信号停用');
  $('lastFour').innerHTML=table(['日期','14:45','14:56','收盘','四分钟价差','四分钟量（手）','占比'],four);
  $('tails').innerHTML=table(['日期','14:30','14:55','收盘','涨跌','量占比','均价'],tails);
  const a=TL.indicators(TL.group(rows,n||1)),b=a.at(-1);
  const five=TL.indicators(TL.group(rows,5)),range=five.slice(-7,-1);
  $('alert').textContent=(fresh?'模拟观察 · '+TL.signal(five):'等待有效行情')+(range.length===6?'　前六根 5 分钟区间 '+f(Math.min(...range.map(x=>x.l)))+' – '+f(Math.max(...range.map(x=>x.h))):'')+'　不自动下单';
  if(!b){$('plot').textContent='等待本周期完成';$('readout').textContent='';return}
  let plot;
  if(n)plot=Candles.svg(a,800,185);
  else{
   const hi=Math.max(...a.map(x=>x.h)),lo=Math.min(...a.map(x=>x.l));
   const line=(k,col)=>'<polyline fill="none" stroke="'+col+'" stroke-width="2" points="'+a.map((x,i)=>[i*800/240,180-170*(x[k]-lo)/(hi-lo||1)].join(',')).join(' ')+'"/>';
   plot='<svg viewBox="0 0 800 185" preserveAspectRatio="none">'+line('c','#1465c0')+line('avg','#da8d14')+'</svg><small>蓝线为价格，金线为均价</small>';
  }
  const max=Math.max(1,...a.map(x=>x.v)),dx=(n?752:800)/(n?a.length:241);
  $('plot').innerHTML=plot+'<svg class="vol" viewBox="0 0 800 55" preserveAspectRatio="none">'+a.map((x,i)=>'<rect fill="'+(x.c>=x.o?'#e34b51':'#0b9e78')+'" x="'+(i+.15)*dx+'" y="'+(54-52*x.v/max)+'" width="'+dx*.7+'" height="'+52*x.v/max+'"><title>'+x.t+' '+x.v+' 手</title></rect>').join('')+'</svg><small>'+a[0].t+' — '+b.t+' · 成交量（手） · 指标从当日开盘起算</small>';
  $('readout').innerHTML=grid([['周期收盘',f(b.c)],['VWAP',b.avg.toFixed(3)],['MACD 柱',b.macd.toFixed(3)],['RSI 14',a.length>=15?f(b.rsi):'—'],['BOLL 20',a.length>=20?f(b.down)+'–'+f(b.up):'—']]);
 }
 $('cycles').onclick=e=>{if(!e.target.dataset.n)return;n=+e.target.dataset.n;for(const x of $('cycles').children)x.classList.toggle('active',x===e.target);drawMinute()};
 async function update(){
  try{
   const d=TL.parse(await (await fetch(TL.url,{signal:AbortSignal.timeout(9000),cache:'no-store'})).json());
   if(!TL.complete(d.at(-1))||d.at(-1).at(-1).date<rows.at(-1).date)throw Error();
   rows=d.at(-1);four=d.map(TL.four).filter(Boolean);tails=d.map(TL.tail).filter(Boolean);online=true;
  }catch{online=false}
  drawMinute();
 }
 drawMinute();update();setInterval(()=>{if(!document.hidden)update()},60000);
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)update()});
 $('refresh').addEventListener('click',update);
 const key='tl.rounds.v1',form=$('ledger');
 let log=[];
 function save(){
  localStorage.setItem(key,JSON.stringify(log));
  const net=r=>(r.sell-r.buy)*r.qty-r.fee;
  $('book').innerHTML='<b>累计净差价 '+f(log.reduce((s,r)=>s+net(r),0))+' 元</b>'+table(['日期','方向','股数','买入','卖出','费用','净额'],log.map(r=>[r.day,r.kind,r.qty,r.buy,r.sell,r.fee,f(net(r))]))+(log.length?'<button id="undoTL">撤销最后一笔</button>':'');
  if($('undoTL'))$('undoTL').onclick=()=>{if(confirm('撤销最后一笔记录？')){log.pop();save()}};
 }
 try{
  log=JSON.parse(localStorage.getItem(key)||'[]');save();
  form.onsubmit=e=>{e.preventDefault();log.push(Object.fromEntries(new FormData(form)));save();form.reset()};
 }catch{form.hidden=true;form.style.display='none';$('book').textContent='无法使用浏览器存储'}
})();

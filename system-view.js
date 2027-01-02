(()=>{
 const d=window.SYSTEM_D1, $=id=>document.getElementById(id);
 const add=(id,html)=>$(id).insertAdjacentHTML('afterbegin','<article class="panel d1">'+html+'</article>');
 if(!d||d.day!==Q_CATALOG.dates.at(-1)||d.day!==AUTO_ACCOUNT.at(-1).day){
   add('smart-panel-scan','日线账户数据不同步，暂停展示决策');return;
 }
 const c=d.current,pct=x=>x==null?'—':(100*x).toFixed(2)+'%',money=n=>(n/100).toLocaleString('zh-CN',{minimumFractionDigits:2});
 const stock=code=>'<button class="link" data-dstock="'+code+'">'+(Boards.stocks.get(code)?.n||code)+' '+code+'</button>';
 const metrics=items=>'<div class="d1-grid">'+items.map(([label,value])=>'<div><small>'+label+'</small><strong>'+value+'</strong></div>').join('')+'</div>';
 const table=(titles,rows)=>'<div style="overflow:auto"><table><thead><tr>'+titles.map(x=>'<th>'+x+'</th>').join('')+'</tr></thead><tbody>'+rows.map(r=>'<tr>'+r.map(v=>'<td>'+v+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>';
 const curve=(a,b)=>{
   if(a.length<2)return '<p>仅有资金登记，净值曲线等待下一交易日。</p>';
   const lo=Math.min(...a,...b),hi=Math.max(...a,...b);
   const line=(s,color)=>'<polyline fill="none" stroke="'+color+'" stroke-width="2" vector-effect="non-scaling-stroke" points="'+s.map((v,i)=>[600*i/(s.length-1),103-96*(v-lo)/(hi-lo||1)].join(',')).join(' ')+'"/>';
   return '<svg width="100%" height="110" viewBox="0 0 600 110" preserveAspectRatio="none">'+line(b,'#99a5b9')+line(a,'#18ab94')+'</svg><small>绿线为策略，灰线为上证基准 · 同起点归一化</small>';
 };
 const a=d.accounts[0],last=d.curve.at(-1),first=d.curve[0];
 const head='<h3>自主模拟 · D1.0　'+d.day+' 收盘</h3>'+metrics([['净资产（元）',money(a.equity)],['累计收益',pct(a.equity/1e7-1)],['当前回撤',pct(a.dd)],['上涨占比',pct(c.up)],['有效覆盖',pct(c.coverage)]])+
 '<p>'+c.mode+'观察　·　市场均值 '+pct(c.avg)+'　·　'+(c.holding?'持有 '+stock(c.holding):'空仓')+'　·　'+c.reason+'</p><p>收盘登记　'+(c.order?c.order.side+' '+stock(c.order.code)+'，仅供次日模拟':'无新委托')+'　｜　当日执行　'+c.note+'</p>';
 const chart=curve(d.curve.map(r=>r[1]/1e7),d.curve.map(r=>r[2]/first[2]));
 const summary=head+chart+'<p>起点 '+first[0]+'　·　最近核算 '+d.at.slice(0,16).replace('T',' ')+' 北京时间　·　收盘快照，非实时信号</p>';
 $('journey').insertAdjacentHTML('afterend','<article class="panel d1">'+summary+'</article>');
 add('smart-panel-scan',head+'<div class="flow-shared"><button class="link" data-flow="quant">模式回测</button><button class="link" data-flow="lab">策略研究</button><button class="link" data-flow="review">交易复盘</button></div>'+'<details><summary>昨日相对强势池，按今日涨幅排列 · '+d.candidates.length+' 只</summary>'+d.candidates.map(x=>stock(x.code)+' '+pct(x.r)).join('　')+'</details><p>自主日线实验与下方彼岸评分、A/B 对照分别记账。</p>');
 add('smart-panel-paper',summary+table(['独立模拟','净资产（元）','当前回撤'],d.accounts.map(x=>[x.name==='auto'?'自主组合':x.name,money(x.equity),pct(x.dd)])));
 const rules='<h3>日线强势池 · D1.0</h3><p>自主研究假设，处于前向观察期。昨日涨幅高于均值且四日涨幅为正，按四日涨幅取前 30。昨日上涨占比不超过 40% 且均值为负时归为修复，其余归为延续。今日上涨占比至少 60%、均值为正且池内领涨股上涨才登记买入。</p><p>单票试仓 20%，破五日线、持仓亏损达 6% 或账户回撤达 10% 登记退出。账户触及回撤限制时暂停开仓。次日开盘按百股模拟，单边综合成本 10 基点，全天单价或缺价不成交。实际开盘排队、冲击成本及历史退市样本未完整覆盖。</p>';
 $('lesson').insertAdjacentHTML('beforeend','<article class="panel d1">'+rules+'</article>');
 add('report',head+'<h3>前日观察池的次日表现</h3><p>开盘至收盘等权收益，剔除缺价及全天单价。仅作机会对照，不计入账户。</p>'+(d.review.length?table(['日期','前日判断','执行','账户日盈亏（元）','有效数','平均涨跌'],d.review.map(x=>[x.day,x.reason,x.execution,money(x.pnl),x.n+"/"+x.size,pct(x.avg)])):'等待第二个记录日'));
 const ref=d.experiments[2],half=d.experiments.find(x=>x.p.weight===10);
 const diagnosis='<p>默认版已平仓 '+ref.full.n+' 笔，亏损 '+ref.losses+' 笔。'+ref.byMode.map(x=>x.mode+' '+x.n+' 笔，共 '+money(x.pnl)+' 元').join('　')+'。</p>'+
 (half?'<p>'+ref.stopped+' 首次触及回撤限制，退出后暂停开仓。仓位减半后最大回撤 '+pct(half.full.dd)+'，留出期收益 '+pct(half.test.net)+'，原版同期 '+pct(ref.test.net)+'。两组交易路径可能因停机而不同。</p>':'');
 const research='<h3>每日对照实验 · D1.0</h3><p>'+d.start+' 至 '+d.day+'　·　'+d.split+' 起留出检验。前后段各自空仓开始，参数固定，不自动替换主版本。</p>'+
 diagnosis+table(['条件','全段收益','最大回撤','平仓数','胜率','前段收益','留出收益','留出平仓'],d.experiments.map(({label,full:f,train:t,test:v})=>[label,pct(f.net),pct(f.dd),f.n,pct(f.win),pct(t.net),pct(v.net),v.n]))+
 '<p>按当前可用证券范围回放，存在存续偏差。留出段会重复观察，不能当作独立前向业绩。少量成交不足以确认优势。</p>';
 add('view-lab',research);
 const form='<form id="d1form"><label>起始<input type="date" required name="start" value="'+d.start+'" min="'+d.start+'"></label><label>截止<input type="date" required name="end" max="'+d.day+'" value="'+d.day+'"></label><label>环境<select name="mode"><option value="auto">全部</option><option>修复</option><option>延续</option></select></label>'+
 [['breadth','上涨占比 %',60,100],['weight','仓位 %',20,95],['stop','止损 %',6,50],['cost','单边成本 bp',10,200]].map(([k,label,v,max])=>'<label>'+label+'<input type="number" required min="'+(k==='cost'?0:1)+'" max="'+max+'" name="'+k+'" value="'+v+'"></label>').join('')+
 '<button class="link">运行原版与副本</button><button class="link" type="button" id="d1save">保存本机副本</button><select aria-label="加载副本" id="d1copies"><option>我的副本</option></select></form><div id="d1out" role="status"></div>';
 $('qAuthors').insertAdjacentHTML('beforebegin','<article class="panel d1">'+research+'<details><summary>独立验证 · 调整参数并逐日回放</summary>'+rules+form+'</details></article>');
 const el=$('d1form'),out=$('d1out'),copies=$('d1copies'),data=()=>Object.fromEntries(new FormData(el));
 let saved=[],worker;
 function refresh(){copies.length=1;saved.forEach((p,i)=>copies.add(new Option('#'+(i+1)+' · '+p.start+' · '+p.breadth+'%',i)))}
 try{saved=JSON.parse(localStorage.getItem('d1-copies')||'[]');refresh()}catch{}
 $('d1save').onclick=()=>{if(!el.reportValidity())return;try{saved.push(data());localStorage.setItem('d1-copies',JSON.stringify(saved));refresh();copies.selectedIndex=saved.length;out.textContent='已保存至当前浏览器'}catch{out.textContent='本机存储不可用'}};
 copies.onchange=()=>{const item=saved[copies.selectedIndex-1];if(item)for(const k of Object.keys(data()))el.elements.namedItem(k).value=item[k]};
 el.onsubmit=e=>{
   e.preventDefault();const {start,end,mode,...v}=data();
   if(start>=end){out.textContent='请检查日期区间';return}
   const params={mode};for(const k in v)params[k]=Number(v[k]);
   out.textContent='正在读取日线…';
   if(!worker)worker=new Worker('system-worker.js');
   el.querySelector('button').disabled=true;
   const done=()=>el.querySelector('button').disabled=false;
   worker.onerror=()=>{done();out.textContent='回测线程启动失败，请通过网站访问';worker=null};
   worker.onmessage=({data:r})=>{
     if(r.progress){out.textContent='核验日线 '+r.progress;return}
     done();if(r.error){out.textContent=r.error;return}
     const rows=r.results[1].rows;
     out.innerHTML='<p>'+rows[0].day+' 至 '+rows.at(-1).day+' · 副本广度 '+params.breadth+'% / 仓位 '+params.weight+'% / 止损 '+params.stop+'% / 成本 '+params.cost+' bp</p>'+
       table(['方案','收益','基准','回撤','平仓','胜率','成本（元）'],r.results.map(({stats:s},i)=>[i?'副本':'原版',pct(s.net),pct(s.bench),pct(s.dd),s.n,pct(s.win),s.cost.toFixed(2)]))+
       curve(rows.map(x=>x.equity/1e7),rows.map(x=>x.bench/rows[0].bench))+
       '<details><summary>副本逐日决策与成交</summary>'+table(['日期','执行','价格 × 数量','已实现（元）','收盘判断','次日委托','候选池'],rows.map(x=>[x.day,x.note,x.fill?money(x.fill.price)+' × '+x.fill.qty:'—',x.fill?.pnl!=null?money(x.fill.pnl):'—',x.reason,x.order?x.order.side+stock(x.order.code):'—','<details><summary>'+x.pool.length+'</summary>'+x.pool.map(stock).join(' ')+'</details>']))+'</details>';
   };
   worker.postMessage({start,end,params,day:d.day});
 };
})();



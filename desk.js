(() => {
  const $=s=>document.querySelector(s);
  const {stocks,groups,names}=Boards, dates=Q_CATALOG.dates,day=dates.at(-1);
  const a=AUTO_ACCOUNT.at(-1),b=INTRADAY.days.at(-1),basket=a.basket;
  const author=AUTHOR_LIBRARY.find(x=>x.name==='南京路彼岸');
  const {series,current}=KPL_INSIGHTS.cycle, prior=WB_REVIEW.prior;
  const same=[WB_REVIEW.day,WB_SCORES.history.at(-1).day,FOCUS.day,a.day,b.day,current.date].every(d=>d===day);
  const lines=same&&Boards.valid&&THS_SNAPSHOT.date===day?WB_REVIEW.lines:[];
  const pct=n=>(n>0?'+':'')+(n*100).toFixed(2)+'%';
  const spread=n=>(n>0?'+':'')+(n*100).toFixed(2)+' 个百分点';
  const chip=c=>'<button class="desk-stock" data-dstock="'+c+'">'+stocks.get(c)?.n+'</button>';
  const box=$('#anbeiDesk');
  const samples=AUTO_ACCOUNT.filter(x=>x.basket?.n===30);
  const beaten=samples.filter(x=>x.basket.pool>x.basket.market);
  const worst=samples.slice().sort((x,y)=>(x.basket.pool-x.basket.market)-(y.basket.pool-y.basket.market))[0];
  const screen=WB_REVIEW.screen;
  function render(){
    if(!same){box.textContent='收盘数据日期冲突，暂停周期与主线判断。请等待更新。';return;}
    const summary=lines[0]?.strong?lines[0].name:lines.length?'未形成共振':'暂无可核验主线';
    const eligible=author.versions.some(v=>v.version==='1.0.0');
    box.innerHTML=`
      <div class="desk-head"><h3>南京路彼岸 <small>收盘复盘 · ${day}</small></h3>
        <button class="link" data-nav="paper">双账户明细 →</button></div>
      <div class="desk-body">
        <div>
          <div class="desk-label">情绪周期 <button class="link" data-nav="insights">查看周期图</button></div>
          <div class="desk-phase">${series.at(-2).phase} → <b>${current.phase}</b> <small>${current.score} / 100</small></div>
          <div class="desk-trend">${series.slice(-10).map(x=>`<button title="${x.date} · ${x.phase} ${x.score}" data-point="${x.date}"><i style="height:${Math.max(x.score,3)}%;background:var(--${x.score>=60?'up':x.score<40?'down':'amber'})"></i></button>`).join('')}</div>
          <p id="cycleRead"></p>
        </div>
        <div>
          <div class="desk-label">主线候选 · ${summary} <small>同花顺概念</small></div>
          <div class="desk-lines">${lines.length?lines.map((x,i)=>`<div>
            <button class="line-name" data-board-id="${names.indexOf(x.name)}">${i+1}　${x.name}</button>
            <span>${x.hits} 涨停 · ${x.up}% 上涨 · 均涨跌 ${x.mean}%</span>
            <div>${x.examples.map(chip).join('')}</div></div>`).join(''):'分类或涨停池日期未对齐，或没有足够的同名概念样本。'}</div>
        </div>
      </div>
      <div class="desk-flow">
        <button data-expand="learning">学习<b>${author.total} 条 · 待审 ${author.pending+author.removed}</b></button>
        <button data-jump="smartResults">模式选股<b id="deskCount"></b></button>
        <button data-nav="paper">模拟累计收益<b>A ${pct(a.equity/1e7-1)}　B ${pct(b.equity/1e7-1)}</b></button>
        <button data-expand="evaluation">昨日评分前 30 超额<b>${basket?spread(basket.pool-basket.market):'待验证'}</b></button>
        <button data-expand="rerun">全市场回测<b>${pct(FOCUS.net)} · 回撤 ${(FOCUS.dd*100).toFixed(2)}%</b></button>
      </div>
      <details id="learning"><summary>学习摘要与反例 · ${author.latest}</summary><p></p></details>
      <details id="evaluation"><summary>自动复盘 · ${a.note} · B 有效采样 ${b.valid}/6</summary>
        <p>今日彼岸默认模式冻结 ${WB_REVIEW.count} 只。${screen?'前日名单 '+screen.n+'/'+screen.size+' 只有效，'+(screen.spread==null?'覆盖不足，暂停对照。':'次日开收盘超额 '+spread(screen.spread)+'。'):'暂无前一交易日的默认模式名单。'}自定义条件与当前视角不会改写冻结名单。</p>
        <p>${basket?'昨日评分前 30 中 '+basket.n+' 只今日开盘至收盘等权收益 '+pct(basket.pool)+'，同期全市场 '+pct(basket.market)+'。未扣交易费用。':'等待次日行情。'}</p>
        <p>${prior?prior.day+' 主线 '+prior.name+' · '+prior.n+'/'+prior.size+' 只有效，'+(prior.spread==null?'覆盖不足，暂停对照':'次日开收盘超额 '+spread(prior.spread)):'没有上一交易日冻结的主线成分，暂不计算主线超额。'}</p>
        <p>A 账户收盘记录 · ${a.reason}。B 缺测不补单。模拟独立于下方全市场策略。</p>
        <p>${worst?'评分前 30 的完整样本中，'+beaten.length+' / '+samples.length+' 天跑赢市场。最弱一天为 '+worst.day+'，超额 '+spread(worst.basket.pool-worst.basket.market)+'。':'评分前 30 暂无完整样本。'}复盘结果仅供后续验证，保留负样本，不自动修改参数。</p>
      </details>
      <details id="rerun"><summary>自选日期回测 · 抗跌后领涨 v1.0.0</summary>
        <p>全市场自动回测 ${FOCUS.start} 至 ${day}。初始 10 万元，单边费用 0.1%，收盘确认后次日开盘模拟。当前股票范围存在幸存者偏差。</p>
        <form id="deskBacktest"><select aria-label="回测范围"><option value="market">全市场日线</option><option value="custom">作者示例池 · 可联网取更早日期</option></select>
        <input type="date" aria-label="开始交易日" required value="${dates[0]}" min="${dates[0]}" max="${day}">
        <input type="date" aria-label="结束交易日" required value="${day}" min="${dates[0]}" max="${day}">
        <button ${eligible?'':'disabled'}>创建副本并回测</button></form>
      </details>
      <details><summary>数据与判定依据 · 同花顺分类采于 ${Boards.fetched}</summary>
        <p>周期沿用独家标签的六项日线指标与前三日均分差，涨停和连板按日线阈值估算，上涨占比剔除平盘，量能用上证指数。主线取同花顺涨停原因与概念成分的同名交集，至少 2 只涨停、5 只有效成分。上涨占比至少 60% 且均涨幅为正并强于全市场，优先列为主线候选，再按涨停数、三线红家数和平均涨幅排序。概念间可重叠。以上是工作台研究假设，不改变个股评分和模拟订单。</p>
        <p>标签覆盖 ${MARKET.filter(x=>Boards.industry(x.c)!=='未分类').length} 只行业、${MARKET.filter(x=>Boards.labels(x.c).length>1).length} 只概念。日线分片由腾讯优先、备用新浪，行情时间见个股图。历史归属可能不同。</p>
      </details>`;
    $('#learning p').textContent=author.publicSummary||'暂无已复核摘要';
    const read=x=>{$('#cycleRead').textContent=x.date.slice(5)+' '+x.phase+' '+x.score+' 分 · 上涨 '+x.upRatio+'% · 约 '+x.limitUp+' 涨停 · 最高 '+x.maxLianban+' 板';};
    read(current);
    box.querySelectorAll('[data-point]').forEach(btn=>btn.onfocus=btn.onclick=btn.onmouseenter=()=>read(series.find(x=>x.date===btn.dataset.point)));
    $('.desk-trend').onmouseleave=()=>read(current);
    $('#deskCount').textContent=$('#smartResultN').textContent+' 只入选';
    const form=$('#deskBacktest'),[pool,start,end]=form.elements;
    pool.onchange=()=>{
      start.min=end.min=pool.value==='market'?dates[0]:'1991-01-01';
      if(start.value<start.min)start.value=start.min;
      if(end.value<=start.value)end.value=day;
    };
    form.onsubmit=e=>{
      e.preventDefault();
      const kind=pool.value, codes=['scan','manual'].includes(kind)?window.sharedCodes(kind):null;
      if(codes&&!codes.length){alert('当前名单为空，请先选股或完成手动模拟。');return;}
      window.runAnbei(start.value,end.value,kind==='market',codes,codes?(kind==='scan'?$('#smartMode').textContent:'手动模拟成交股')+' · '+day+' · '+codes.length+' 只':'');
    };
  }
  render();
  const board=$('#boardMembers'),find=$('#stockLookup input'),sector=$('#boardLookup input');
  function show(name){
    const codes=(groups.get(name)||[]).slice().sort((a,b)=>b.sc-a.sc);
    if(!codes.length)return;
    $('#drawer [data-close]').click();
    if(!$('#smart-panel-scan').getClientRects().length)window.__wbGoto('smart');
    sector.value=name;board.hidden=false;
    board.innerHTML='<div class="desk-head"><h3>'+name+' · '+codes.length+' 只 <small>按收盘分排序 · '+Boards.fetched+'</small></h3><button class="link" data-hide>收起</button></div>'+
      '<div class="board-grid">'+codes.map(x=>'<button data-dstock="'+x.c+'">'+x.n+' <small>'+x.c.slice(2)+' · '+x.sc+' 分</small></button>').join('')+'</div>';
    board.scrollIntoView({block:'center'});
  }
  const list=Array.from(groups.keys()).sort((a,b)=>a.localeCompare(b,'zh'));
  list.forEach(name=>$('#boardHints').append(new Option(name,name)));
  sector.oninput=()=>sector.setCustomValidity('');
  $('#boardLookup').onsubmit=e=>{
    e.preventDefault();const name=list.find(n=>n.toLowerCase()===sector.value.trim().toLowerCase());
    if(name)show(name);else{sector.setCustomValidity('请从列表选择完整的行业或概念名称');sector.reportValidity();}
  };
  const matches=()=>MARKET.filter(x=>(x.c+x.n).toLowerCase().includes(find.value.trim().toLowerCase().split(' ')[0]));
  find.oninput=()=>{
    find.setCustomValidity('');
    $('#stockHints').replaceChildren(...matches().slice(0,16).map(x=>new Option(x.n,x.c.slice(2)+' '+x.n)));
  };
  $('#stockLookup').onsubmit=e=>{
    e.preventDefault();const hits=matches(),x=hits.find(x=>x.n===find.value.trim())||(hits.length===1&&hits[0]);
    if(x)AnbeiDetail(x.c);else{find.setCustomValidity('请从列表选择股票');find.reportValidity();}
  };
  document.addEventListener('click',e=>{
    const d=e.target.closest('button')?.dataset;
    if(!d)return;
    if(d.dstock)AnbeiDetail(d.dstock);
    if(d.boardId!=null)show(names[d.boardId]);
    if(d.hide!=null)board.hidden=true;
    if(d.nav){window.__wbGoto('smart',d.nav);if(d.nav==='insights')$('#cyclePhase').scrollIntoView({block:'center'});}
    if(d.jump)$('#'+d.jump).scrollIntoView({block:'center'});
    if(d.expand){const el=$('#'+d.expand);el.open=!el.open;if(el.open)el.scrollIntoView({block:'center'});}
  });
})();

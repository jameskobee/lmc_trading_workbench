(() => {
  const $=id=>document.getElementById(id),go=window.__wbGoto;
  const author=AUTHOR_LIBRARY.find(x=>x.name==='南京路彼岸');
  const a=AUTO_ACCOUNT.at(-1),b=INTRADAY.days.at(-1),day=a.day;
  const pct=x=>(100*x).toFixed(2)+'%';
  const stages=['learn','smart','paper','review','quant'];
  const labels=['模式学习','智能选股','模拟交易','交易复盘','模式回测'];
  const delta=a.basket?((a.basket.pool-a.basket.market)*100).toFixed(2)+' 个百分点':'待验证';
  const values=[author.total+' 条语料',WB_REVIEW.count+' 只入选','B 采样 '+b.valid+'/6',delta,pct(FOCUS.net)];
  const desc=['待复核 '+(author.pending+author.removed)+' 条','彼岸默认模式','A、B 独立记账','昨日评分前 30 超额','全市场策略收益'];
  const action=(i,text)=>'<button class="link" data-flow="'+stages[i]+'">'+text+' →</button>';
  const heading=(title,sub)=>'<div class="flow-title"><div><small>南京路彼岸　/　'+day+' 收盘</small><h1>'+title+'</h1></div>'+sub+'</div>';
  const icons=[
    'M12 6Q7 3 2 5V19Q7 17 12 20Q17 17 22 19V5Q17 3 12 6V20',
    'M17 10A7 7 0 1 1 3 10A7 7 0 1 1 17 10M15 15L21 21M6 12L9 9L11 11L14 8',
    'M5 3V7M5 15V21M3 7H7V15H3ZM12 3V10M12 18V21M10 10H14V18H10ZM19 3V6M19 13V21M17 6H21V13H17Z',
    'M3 10A9 9 0 1 1 5 18M3 4V10H9M12 7V12L16 14',
    'M3 3V21H21M7 16L11 11L14 14L21 6M16 6H21V11'
  ];
  $('journey').innerHTML=stages.map((s,i)=>'<button data-flow="'+s+'"><svg aria-hidden="true" viewBox="0 0 24 24"><path d="'+icons[i]+'"/></svg>'+labels[i]+'</button>').join('');
  $('lesson').innerHTML=heading('模式学习','')+'<article class="panel"><h3>上一轮回测</h3><p class="feedback"></p><h3>本轮观察重点</h3><p id="learnNote"></p>'+action(1,'按彼岸模式选股')+'</article>';
  const mode=AnbeiSmart.modes.find(m=>m.id==='anbei');
  const views=document.createElement('div');
  views.className='flow-shared';
  views.textContent='选择选股视角';
  for(const v of [{id:'',name:'模式底线'},...mode.views]){
    const btn=document.createElement('button');
    btn.className='link';btn.textContent=v.name;btn.title=v.desc||mode.name;
    btn.onclick=()=>{AnbeiSmart.selectMode(mode.id);AnbeiSmart.chooseView(v.id);go('smart');};
    views.append(btn);
  }
  $('lesson').append(views);
  const rules=document.createElement('article');
  rules.className='panel';
  const version=author.versions.find(v=>v.version==='1.0.0');
  if(version){
    const title=document.createElement('h3');title.textContent=version.name+' · v'+version.version;rules.append(title);
    for(const rule of version.rules){const p=document.createElement('p');p.textContent=rule;rules.append(p);}
    $('lesson').append(rules);
  }
  $('learnNote').textContent=author.publicSummary||'等待复核';
  $('report').innerHTML=heading('交易复盘',action(4,'进入回测'))+
    '<div class="panel"><h3>模拟账户对照</h3><p>A 累计 '+pct(a.equity/1e7-1)+'　·　B 累计 '+pct(b.equity/1e7-1)+'　·　B 有效采样 '+b.valid+'/6</p><div id="dailyEvidence"></div></div>'+
    '<div class="panel"><h3>验证交易假设</h3><p>昨日评分前 30 相对市场超额 '+delta+'。用不同历史区间检验抗跌后领涨策略，观察弱市与修复期的表现。</p><div id="reviewRange"></div><button class="link" data-flow="lab">比较参数与失败样本 →</button></div>';
  for(const [id,target] of [['evaluation','dailyEvidence'],['rerun','reviewRange']]){
    const el=$(id);if(el){el.open=true;$(target).append(el);}
  }
  if($('learning'))$('learning').hidden=true;

  $('view-learn').before($('flowStep'));
  const info=['复核作者观点与反例，再用同一模式筛选。','查看周期与主线，核对入选名单。','当前筛选可用于手动练习。自动账户沿用前日评分前 30。','核对昨日名单、成交与缺测，再选择回测区间。','回测完成后，最新结果会出现在学习页。'];
  let result;
  try{result=JSON.parse(localStorage.getItem('wb-feedback-v1'));}catch{}
  function feedback(){
    const text=result?(result.segment?'末段 · ':'')+result.name+' · '+result.from+' 至 '+result.to+' · 收益 '+pct(result.net)+' · 最大回撤 '+pct(result.dd)+' · '+result.trades+' 笔成交':
      '自动回测 · '+FOCUS.start+' 至 '+day+' · 收益 '+pct(FOCUS.net)+' · 最大回撤 '+pct(FOCUS.dd);
    document.querySelectorAll('.feedback').forEach(n=>n.textContent=text);
  }
  window.addEventListener('wb-result',e=>{
    result=e.detail;try{localStorage.setItem('wb-feedback-v1',JSON.stringify(result));}catch{}
    feedback();
  });
  const shared=document.createElement('section');
  shared.id='sharedPool';shared.className='panel';
  const sharedCodes=kind=>{
    if(kind==='scan')return AnbeiSmart.candidates;
    const trades=Paper.review().trades;
    return [...new Set(trades.map(t=>t.code))].filter(c=>Boards.stocks.has(c));
  };
  window.sharedCodes=sharedCodes;
  function updateShared(i){
    const codes=sharedCodes('scan'),manual=Paper.review();
    const label=$('smartMode').textContent;
    const trades=manual.trades.slice().reverse();
    const list=codes.map(c=>'<button class="link" data-dstock="'+c+'">'+Boards.stocks.get(c).n+' · '+c.slice(2)+'</button>').join('');
    shared.innerHTML='<h3></h3><details><summary>查看全部 '+codes.length+' 只入选股 · 点击查看行情或模拟买入</summary><div class="board-grid">'+list+'</div></details>'+
      '<p>手动模拟累计 '+trades.length+' 笔 · 已实现盈亏 '+(manual.profit/100).toFixed(2)+' 元 · 当前持仓 '+Paper.codes().length+' 只</p>'+
      '<div class="flow-shared"></div>';
    shared.querySelector('h3').textContent=label+' · '+day;
    const row=shared.querySelector('.flow-shared');
    if(i===3){
      for(const t of trades.slice(0,5)){
        const btn=document.createElement('button');btn.className='link';btn.dataset.dstock=t.code;
        btn.textContent=t.date+' '+t.name+' '+(t.sell?'卖':'买')+t.qty+' 股 × '+(t.price/100).toFixed(2);
        row.append(btn);
      }
    }
    if(i===4)row.append(importScan);
    if(i===3){
      const choose=document.createElement('button');
      choose.className='link';choose.textContent='用当前选股名单设置回测 →';
      choose.onclick=()=>{pool.value='scan';pool.onchange();$('rerun').open=true;pool.scrollIntoView({block:'center'});};
      if(pool&&codes.length)row.append(choose);
    }
    if(i===2)$('smart-panel-paper').prepend(shared);
    if(i===3)$('dailyEvidence').parentElement.after(shared);
    if(i===4)$('qAuthors').before(shared);
  }
  window.flowUpdate=()=>{
    const i=stages.indexOf(document.body.dataset.stage),bar=$('flowStep');
    bar.hidden=i<0;
    if(i<0)return;
    const next=(i+1)%5;
    bar.innerHTML='<button class="link" data-flow="'+stages[(i+4)%5]+'">← '+labels[(i+4)%5]+'</button><span>0'+(i+1)+' / 05　'+info[i]+'</span>'+action(next,(i===4?'返回':'下一步 · ')+labels[next]);
    if(i>=2){const codes=sharedCodes('scan');importScan.disabled=!codes.length;updateShared(i);}
  };


  $('qAuthors').insertAdjacentHTML('beforebegin','<button class="link" id="useScan">将当前选股名单导入独立策略副本 →</button>');
  const pool=$('deskBacktest')?.querySelector('select');
  if(pool){
    pool.add(new Option('智能选股 · 当前完整名单','scan'));
    pool.add(new Option('手动模拟 · 历史成交股','manual'));
    pool.parentElement.insertAdjacentHTML('afterend','<p>当前名单和手动成交股按固定池回测，存在选择偏差，不代表历史当时的入选结果。</p>');
  }
  const importScan=$('useScan');
  importScan.onclick=()=>{
    if(!AnbeiSmart.candidates.length||$('qCopy').disabled)return;
    $('qCopy').click();$('qMode').value='custom';$('qMode').dispatchEvent(new Event('input',{bubbles:true}));$('qPicks').click();
  };
  document.addEventListener('click',e=>{
    const stage=e.target.closest('[data-flow]')?.dataset.flow;
    if(stage){if(stage==='smart'&&document.body.dataset.stage==='learn'){AnbeiSmart.selectMode('anbei');AnbeiSmart.chooseView('');}go(stage);}
  });
  feedback();window.flowUpdate();
})();

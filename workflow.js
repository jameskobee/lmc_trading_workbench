(() => {
  const $=id=>document.getElementById(id),go=window.__wbGoto;
  const author=AUTHOR_LIBRARY.find(x=>x.name==='南京路彼岸');
  const a=AUTO_ACCOUNT.at(-1),b=INTRADAY.days.at(-1),day=a.day;
  const pct=x=>(100*x).toFixed(2)+'%';
  const stages=['learn','smart','paper','review','quant'];
  const labels=['学习','选股','模拟交易','复盘','回测'];
  const delta=a.basket?((a.basket.pool-a.basket.market)*100).toFixed(2)+' 个百分点':'待验证';
  const values=[author.total+' 条语料',WB_REVIEW.count+' 只入选','B 采样 '+b.valid+'/6',delta,pct(FOCUS.net)];
  const desc=['待复核 '+(author.pending+author.removed)+' 条','彼岸默认模式','A、B 独立记账','昨日评分前 30 超额','全市场策略收益'];
  const action=(i,text)=>'<button class="link" data-flow="'+stages[i]+'">'+text+' →</button>';
  const heading=(title,sub)=>'<div class="flow-title"><div><small>南京路彼岸　/　'+day+' 收盘</small><h1>'+title+'</h1></div>'+sub+'</div>';
  $('journey').innerHTML=heading('交易流程',action(0,'从学习开始'))+
    '<div class="flow-track">'+stages.map((s,i)=>'<button data-flow="'+s+'"><span>0'+(i+1)+'　'+labels[i]+'</span><strong>'+values[i]+'</strong><small>'+desc[i]+'</small></button>').join('')+'</div>'+
    '<div class="flow-return"><span>↩　回测结果带回下一轮学习</span><b class="feedback"></b></div>';
  $('lesson').innerHTML=heading('学习与验证','')+'<article class="panel"><h3>上一轮回测</h3><p class="feedback"></p><h3>本轮观察重点</h3><p id="learnNote"></p>'+action(1,'按彼岸模式选股')+'</article>';
  $('learnNote').textContent=author.publicSummary||'等待复核';
  $('report').innerHTML=heading('收盘复盘',action(4,'进入回测'))+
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
  window.flowUpdate=()=>{
    const i=stages.indexOf(document.body.dataset.stage),bar=$('flowStep');
    bar.hidden=i<0;
    if(i<0)return;
    const next=(i+1)%5;
    bar.innerHTML='<button class="link" data-flow="'+stages[(i+4)%5]+'">← '+labels[(i+4)%5]+'</button><span>0'+(i+1)+' / 05　'+info[i]+'</span>'+action(next,(i===4?'返回':'下一步 · ')+labels[next]);
    if(i===2){
      const codes=AnbeiSmart.candidates;
      $('practiceFromScan').innerHTML='当前筛选 '+codes.length+' 只 · 手动练习　'+codes.slice(0,5).map(c=>'<button class="link" data-dstock="'+c+'">'+Boards.stocks.get(c).n+'</button>').join('　');
    }
  };
  $('smart-panel-paper').insertAdjacentHTML('afterbegin','<div class="panel" id="practiceFromScan"></div>');
  $('qAuthors').insertAdjacentHTML('beforebegin','<div class="panel">从复盘进入　<button class="link" id="useScan">将当前选股名单导入独立策略副本 →</button>　固定名单存在选择偏差</div>');
  $('useScan').onclick=()=>{
    if(!AnbeiSmart.candidates.length||$('qCopy').disabled)return;
    $('qCopy').click();$('qMode').value='custom';$('qMode').dispatchEvent(new Event('input',{bubbles:true}));$('qPicks').click();
  };
  document.addEventListener('click',e=>{
    const stage=e.target.closest('[data-flow]')?.dataset.flow;
    if(stage){if(stage==='smart'&&document.body.dataset.stage==='learn')AnbeiSmart.selectMode('anbei');go(stage);}
  });
  feedback();window.flowUpdate();
})();

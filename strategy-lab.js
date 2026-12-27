(function () {
  'use strict';
  const S=window.Simulator, R=window.Research, corpus=window.RESEARCH;
  const $=id=>document.getElementById(id);
  const esc=t=>String(t).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
  const pct=n=>(100*n).toFixed(2)+'%';
  const number=n=>'<b class="'+(n>0?'up':n<0?'down':'flat')+'">'+pct(n)+'</b>';
  const read=(key,def)=>{try{return JSON.parse(localStorage.getItem('wb6-'+key))??def;}catch{return def;}};
  function write(key,value) {
    try{localStorage.setItem('wb6-'+key,JSON.stringify(value));return true;}
    catch{return false;}
  }
  function table(head,rows) {
    return '<div class="sim-log"><table><thead><tr>'+head.map(k=>'<th>'+k+'</th>').join('')+
      '</tr></thead><tbody>'+rows.map(r=>'<tr>'+r.map(x=>'<td>'+x+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>';
  }
  function market(day,c,p) {
    const phase=S.regime(day);
    const metrics=[['市场阶段',phase.name],['上涨占比',day.up+'%'],['站上 20 日线',day.above+'%'],
      ['新仓上限',p?'持仓中':S.allocation(day,c)+'%']];
    $('regime').innerHTML='<div class="environment">'+metrics.map(([k,v])=>'<div><span>'+k+'</span><strong>'+v+'</strong></div>').join('')+
      '</div><div class="industry"><b>主线观察</b>'+(day.leaders.map(([name,ret,ratio,n])=>'<span>'+esc(name)+
      '　5 日均涨 '+ret+'% · '+ratio+'% 上涨 · '+n+' 只</span>').join('')||'暂无达标行业')+
      '<small>已分类 '+day.mapped+' / '+day.size+' 只</small></div>'+
      '<details class="sim-help"><summary>这些数字如何影响模拟仓位？</summary><p>按收盘日计算。站上 20 日均线的股票不足 30% 或当日上涨不足 20% 为退潮，动态仓位归零；两项分别低于 50%、40% 中的任一项为分化，上限减半。两项分别达到 65%、60% 为扩散，使用全部设定额度。其余为修复，使用 75%。大盘过滤可独立禁止开仓，已有持仓仍按原计划退出。</p>'+
      '<p>主线按当前行业分类回放。至少 15 只股票、近 5 日等权平均涨幅为正且至少半数上涨，按平均涨幅取前三。开启只看主线会排除未分类股票。以上是模拟假设。</p></details>';
  }

  function attribute(r) {
    const draw=key=>{
      const groups=R.attribution(r,key);
      $('pnlGroups').innerHTML=groups.length?table(['分组','平仓笔数','盈利笔数','净盈亏（元）'],groups.map(g=>[esc(g.name),g.n,g.win,(g.pnl/100).toFixed(2)])):'<p>暂无已平仓交易。</p>';
    };
    $('attribution').innerHTML='<details class="sim-help" open><summary>盈亏来自哪里？</summary>'+
      '<div class="lab-tabs"><button data-by="reason" class="on">退出原因</button><button data-by="phase">开仓时市场阶段</button><button data-by="sector">所属行业</button></div><div id="pnlGroups"></div>'+
      '<p>只统计已平仓交易，含双边模拟成本。按分组汇总，不代表因果关系。</p></details>';
    draw('reason');
    $('attribution').onclick=e=>{
      if(!e.target.dataset.by)return;
      $('attribution').querySelectorAll('button').forEach(b=>b.classList.toggle('on',b===e.target));
      draw(e.target.dataset.by);
    };
  }

  function report(days,cfg,r,apply,describe) {
    attribute(r);
    const [train,hold]=R.split(days);
    const base=R.evaluate(days,R.baseline), current=R.evaluate(days,cfg);
    const proposals=R.trials(days,corpus.topics);
    const row=(name,v)=>[name,number(v.train.net),number(v.holdout.net),pct(-v.holdout.drawdown),v.holdout.closed];
    $('validation').innerHTML='<div class="panel-head"><h3>新旧策略对照</h3><span class="muted">固定时间切分 · 独立空仓起算</span></div>'+
      '<p class="sim-note">开发段 '+train[1].date+' 至 '+train.at(-1).date+'，留出段 '+hold[1].date+' 至 '+hold.at(-1).date+'。对照始终用完整历史，不受上方回测区间影响。</p>'+
      table(['策略','开发段收益','留出段收益','留出段回撤','留出段平仓'],[row('V2 固定仓位',base),row('当前回测参数',current)])+
      '<p class="sim-note">V2 基准为强势突破、强度 90、大盘过滤、固定 20% 仓位、止损 5%、止盈 10%、持有 5 日、单边成本万分之十。留出段在调参后可能已被看过，不等于真实前向检验。</p>';
    $('learning').innerHTML='<div class="panel-head"><h3>从语料到策略假设</h3><span class="muted">'+corpus.end+' · '+corpus.digest+'</span></div>'+
      '<p class="sim-note">南京路彼岸 · 截至行情日去重 '+corpus.total+' 条。'+(corpus.first?'首次建档。':'本批新增 '+corpus.added+' 条。')+
      '完整语料与独立策略见「策略研究」。近 90 个自然日按关键词匹配，至少 3 个日期提及才进入试验。提及不代表支持，参数由项目预设，未改动评分或已启动账户。</p>'+
      table(['假设','提及条数 / 日期数','留出段收益','回撤','平仓','评估','操作'],corpus.topics.map(t=>{
        const v=proposals.find(x=>x.key===t.key);
        const cells=[esc(t.name),t.count+' 条 / '+t.days+' 天'];
        return cells.concat(v?[number(v.holdout.net),pct(-v.holdout.drawdown),v.holdout.closed,v.grade,
          '<button class="link" data-trial="'+t.key+'">载入回测</button>']:['—','—','—','待复核','—']);
      }))+'<p class="sim-note">每个试验仅改动 V2 基准的一项设置。少于 10 笔平仓记为样本不足；达到后，收益须为正、不低于基准且回撤不高于基准，才进入下一轮观察。语料可能晚于回测期，只能用来提出假设。</p>';
    $('learning').onclick=e=>{
      const v=proposals.find(x=>x.key===e.target.dataset.trial);
      if(v)apply(v.cfg);
    };
    function versions(message='') {
      const records=read('versions',[]);
      const button=(i,text,act)=>'<button class="link" data-record="'+i+'" data-action="'+act+'">'+text+'</button>';
      $('versions').innerHTML='<div class="panel-head"><h3>前向验证与版本记录</h3><button class="btn-ghost sm" id="freezePlan">冻结当前参数</button></div>'+
        '<p class="sim-note">冻结后只用登记日之后的新增交易日验证。版本记录只保存在此浏览器，淘汰保留历史，载入旧版可重新回测。超过滚动日线范围会标为过期。</p><p role="status">'+esc(message)+'</p>'+
        records.map((rec,i)=>{
          const v=R.forward(days,rec);
          return '<div class="lab-record"><b>实验 '+(records.length-i)+' · '+esc(rec.frozenOn||rec.date)+' · '+esc(rec.digest)+'</b><p>'+esc(describe(rec.cfg))+'</p>'+
            '<span>'+(rec.retired?'已淘汰 · ':'')+(v.expired?'超出历史区间':v.days===0?'等待新交易日':v.days+' 日 · 收益 '+pct(v.trial.net)+' · 基准 '+pct(v.base.net)+' · 回撤 '+pct(-v.trial.drawdown)+' · 平仓 '+v.trial.closed+' 笔 · '+(v.grade==='待前向验证'?'达到复核条件':v.grade))+'</span>'+
            button(i,'载入','load')+button(i,rec.retired?'恢复观察':'淘汰', 'toggle')+'</div>';
        }).join('');
      $('freezePlan').onclick=()=>{
        const date=days.at(-1).date;
        if(records.some(x=>x.date===date&&describe(x.cfg)===describe(cfg)))return versions('这组参数已在本次行情下登记。');
        const frozenOn=new Date(Date.now()+28800000).toISOString().slice(0,10);
        records.unshift({cfg:{...cfg},date,frozenOn,digest:corpus.digest,retired:false});
        versions(write('versions',records)?'已冻结，等待日线更新。':'无法写入本机存储。');
      };
      $('versions').onclick=e=>{
        const record=records[e.target.dataset.record];
        if(!record)return;
        if(e.target.dataset.action==='load')return apply(record.cfg);
        record.retired=!record.retired;
        versions(write('versions',records)?'已更新观察状态。':'保存失败。');
      };
    }
    versions();
  }

  const enabled=()=>read('notify',false)&&window.Notification?.permission==='granted';
  function noticeStatus(msg='') {
    $('notifyToggle').textContent=enabled()?'关闭桌面提醒':'开启桌面提醒';
    $('notifyStatus').textContent=msg||(enabled()?'已开启 · 仅在此站运行期间尝试提醒':'未开启系统通知。盘中触发仍会记入本页。');
    $('alertHistory').textContent=read('alerts',[]).map(x=>x.text).join('\n')||'暂无模拟触发。';
  }
  $('notifyToggle').onclick=async()=>{
    if(enabled()){write('notify',false);noticeStatus();return;}
    try {
      if(!window.Notification||await Notification.requestPermission()!=='granted')return noticeStatus('浏览器未授权桌面通知。');
      if(!write('notify',true))return noticeStatus('无法保存通知设置。');
      noticeStatus();
    }catch{noticeStatus('本环境不支持桌面提醒。');}
  };
  function alert(r,name,time) {
    const id=[r.date,r.order.code,r.fill.side,r.fill.reason,r.fill.price,r.fill.qty].join('-');
    const items=read('alerts',[]);
    if(items.some(x=>x.id===id))return;
    const text=time+' '+name+' · 模拟'+(r.fill.side==='buy'?'买入':'卖出')+'触发 · '+r.fill.price+' 元 × '+r.fill.qty+' 股 · '+r.fill.reason;
    if(!write('alerts',[{id,text},...items].slice(0,60)))return noticeStatus('提醒记录保存失败。');
    noticeStatus();
    if(enabled())try{new Notification('交易工作台 · 模拟信号',{body:text,tag:id});}catch{noticeStatus('系统通知不可用，已记录到本页。');}
  }
  function monitor({last,order,account,cfg,disabled}) {
    noticeStatus();
    $('exportOrder').hidden=disabled||!order.code;
    $('exportOrder').onclick=()=>{
      const previous=last.bars[order.code]?.[3]??account.position?.mark;
      const plan={date:last.date,order,previous,account,cfg};
      const url=URL.createObjectURL(new Blob([JSON.stringify(plan)],{type:'application/json'}));
      const a=document.createElement('a');a.href=url;a.download='watch-'+last.date+'.json';a.click();
      setTimeout(()=>URL.revokeObjectURL(url),1000);
    };
  }
  window.StrategyLab={market,report,enabled,alert,monitor};
})();

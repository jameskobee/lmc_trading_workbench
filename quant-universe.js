(function(){
  const $=id=>document.getElementById('q'+id);
  const {codes,dates}=window.Q_CATALOG, all=Object.keys(codes), pools=window.Q_POOLS;
  const first=Object.keys(pools)[0];
  const scores=Object.fromEntries(window.WB_SCORES.history.map(h=>[h.day,
    Object.keys(h.scores).filter(c=>Object.hasOwn(codes,c)&&Number.isFinite(h.scores[c])&&!h.stale?.[c])
      .sort((a,b)=>h.scores[b]-h.scores[a]||a.localeCompare(b))]));
  const minimum=mode=>mode==='score'?Object.keys(scores)[0]:mode==='dynamic'?first:dates[0];
  const sectors=new Map(window.MARKET.map(x=>[x.c,x.s]));
  for(const s of [...new Set(sectors.values())].filter(Boolean).sort((a,b)=>a.localeCompare(b,'zh')))
    $('Sector').add(new Option(s,s));
  function parse(text){
    const groups={};
    for(const [i,line] of text.trim().split(/\r?\n/).entries()){
      if(!line.trim())continue;
      const [day,raw,...other]=line.toLowerCase().replaceAll('"','').trim().split(/\s*[,，\t]\s*/);
      if(!i&&/日期|生效日|date/.test(day))continue;
      const code=/^\d{6}$/.test(raw)?['sh','sz','bj'].map(p=>p+raw).find(x=>Object.hasOwn(codes,x)):raw;
      if(other.length||!/^\d{4}-\d\d-\d\d$/.test(day)||!Number.isFinite(Date.parse(day))||
          new Date(day).toISOString().slice(0,10)!==day||!Object.hasOwn(codes,code))
        throw Error('第 '+(i+1)+' 行日期或代码无效，示例 2026-01-05,600036');
      (groups[day]??=new Set()).add(code);
    }
    if(!Object.keys(groups).length)throw Error('未找到成分记录');
    return Object.fromEntries(Object.entries(groups).sort(([a],[b])=>a.localeCompare(b)).map(([d,v])=>[d,[...v]]));
  }
  function resolve(item,manual,names){
    const mode=$('Mode').value;
    const limit=+$('Limit').value,sector=$('Sector').value,board=$('Board').value;
    for(const [id,key] of Object.entries({Manual:'custom',SectorRow:'sector',BoardRow:'board',LimitRow:'dynamic',IndexRow:'index',Example:'python'}))
      $(id).hidden=key!==mode&&!(mode==='score'&&key==='dynamic');
    $('Pool').disabled=mode!=='custom';
    $('Benchmark').options[2].disabled=mode!=='custom';
    if(mode!=='custom'&&$('Benchmark').value==='first')$('Benchmark').value='index';
    let pool=all, schedule, error, label=$('Mode').selectedOptions[0].textContent.split(' · ')[0];
    let note='仅使用当天有行情的股票。当前名单可能遗漏已退市股票。';
    if(mode==='custom'){
      pool=manual;
      note=pool.slice(0,4).map(c=>names.get(c)||c).join('、')+'。固定名单回测可能有选择偏差。';
    }else if(mode==='sector'){
      label+=' · '+sector;
      pool=all.filter(c=>sectors.get(c)===sector);
      note='行业使用当前分类，历史归属可能不同。';
    }else if(mode==='board'){
      label+=' · '+$('Board').selectedOptions[0].text;
      pool=all.filter(c=>({main:/^(sh60|sz00)/,growth:/^sz30/,star:/^sh68/})[board].test(c));
    }else if(mode==='python'){
      note='每日收盘先调用 select_universe(context, data)，返回代码列表。移出池的持仓次日开盘尝试清仓。';
    }else if(mode==='dynamic'||mode==='score'||mode==='index'){
      const dynamic=mode!=='index';
      const table=mode==='score'?scores:dynamic?pools:item.members||{};
      const keys=Object.keys(table).sort();
      const selected=dates.filter(d=>d>=$('Start').value&&d<=$('End').value);
      if(mode==='score'){
        label+=' · 南京路彼岸评分'+(limit?'前 '+limit:'全部');
        note=minimum(mode)+' 起按每日存档分数降序，同分按代码排序。含回放补算，历史较短，仅适合检查信号。';
      }else if(dynamic){
        label+=' · 双周期强度'+(limit?'前 '+limit:'全部');
        note=first+' 起可用。沪深主板剔除当前风险标记股，50、120 日相对强度均 ≥ 80，收盘在 20 日均线至其 1.2 倍之间，按较弱一项降序。';
      }else{
        $('FileInfo').textContent=item.memberFile?item.memberFile+' · '+keys.length+' 期':'尚未导入';
        label+=' · '+(item.memberFile||'未导入');
        note='例如 2026-01-05,600036。每个生效日提供完整名单，沿用到下次变更。';
      }
      schedule={};
      for(const day of selected){
        const key=dynamic?day:keys.findLast(k=>k<=day);
        if(!table[key]){error=dynamic?'请将开始日调至 '+minimum(mode)+' 或之后。':'须导入覆盖起始日的历史成分表。';break;}
        schedule[day]=dynamic&&limit?table[key].slice(0,limit):table[key];
      }
      pool=[...new Set(Object.values(schedule).flat())];
      note+=' 移出池的持仓次日开盘尝试清仓。'+(error||'');
    }
    $('Count').textContent=schedule?(error?'待设置':'区间共 '+pool.length+' 只'):pool.length+' 只';
    $('PoolNote').textContent=note+(pool.length>1000?' 大范围回测建议使用电脑。':'');
    return {pool,schedule,error,label};
  }
  window.QuantUniverse={resolve,parse,minimum};
})();

/* 学习页只接入已启用的作者档案；扩展时登记独立模式，不把观察视角拆成模式。 */
(() => {
  const catalog = [{id:'anbei', author:'南京路彼岸', enabled:true}];
  const root=document.getElementById('lesson');
  if(!root)return;
  const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!=null)n.textContent=text;if(cls)n.className=cls;return n;};
  const p=(parent,text)=>parent.appendChild(el('p',text));
  const section=(parent,title)=>{const n=el('article',null,'panel learn-section');n.append(el('h2',title));parent.append(n);return n;};
  const detail=(parent,title)=>{const n=el('details');n.append(el('summary',title));parent.append(n);return n;};
  const pct=n=>Number.isFinite(n)?(100*n).toFixed(2)+'%':'待验证';
  const button=(parent,text,fn)=>{const n=el('button',text,'link');n.type='button';n.onclick=fn;parent.append(n);return n;};
  function render(item){
    root.replaceChildren();
    const author=(window.AUTHOR_LIBRARY||[]).find(a=>a.name===item.author);
    const mode=(window.WB_MODES||[]).find(m=>m.id===item.id);
    const archive=(window.WB_TRADERS||[]).find(a=>a.id===item.id);
    const head=el('header',null,'learn-heading');
    head.append(el('small','模式学习 / 当前收录 '+catalog.filter(x=>x.enabled).length+' 个模式'),el('h1',item.author),el('p','理解它如何判断机会，也保留它不成立的条件。'));
    root.append(head);
    if(!author){p(root,'学习档案暂未加载，请稍后刷新。');return;}
    const intro=section(root,'已学到的核心逻辑');
    p(intro,'以下是对已整理语料的归纳，不是作者逐字原话，也不代表所有判断已能自动执行。');
    const ideas=[
      ['先判断环境','先辨别市场处于混沌、修复还是趋势延续，再决定观察方向与参与程度。缺少清晰机会时可以等待。'],
      ['寻找核心与带动性','趋势方向观察 RPS、创新高、波动收缩、抗跌和板块共振；同时看核心走强后，跟涨范围是否扩大。'],
      ['抗跌之后还要确认','弱市中的相对强度只是观察线索。市场回暖时没有领涨，或无法带动板块，不能仅凭此前抗跌买入。'],
      ['走弱就重新评估','去弱留强，判断没有得到市场认可时及时纠错。持仓周期和退出方式需要结合环境，不能把主观节点直接变成固定阈值。']
    ];
    const grid=el('div',null,'learn-grid');intro.append(grid);
    ideas.forEach(([title,text],i)=>{const card=el('div',null,'learn-idea');card.append(el('small','0'+(i+1)),el('h3',title),el('p',text));grid.append(card);});
    const latest=section(root,'最近学到了什么');
    p(latest,author.publicSummary||'暂无已发布复核摘要。');
    p(latest,'最新收录发言：'+author.latest+' · 待复核新增 '+author.pending+' 条 / 移除 '+author.removed+' 条。');
    const coverage=detail(latest,'语料范围与学习缺口');
    p(coverage,'收录范围 '+author.start+' 至 '+author.latest+'；时间线 '+author.posts+' 条，作者评论 '+author.comments+' 条，按日去重后 '+author.total+' 条。收录数量不等于已掌握规则数量。');
    p(coverage,'历史评论进度 '+(author.checked??0)+' / '+(author.targets??0)+' 个有回复帖子。历史评论尚未完整覆盖；待复核为零也不表示抓取完整。');
    const logic=section(root,'哪些已经落到系统里');
    p(logic,'选股条件决定看哪些股票，评分决定观察优先级，交易策略决定何时进出。三者各有版本和验证范围。');
    if(mode){
      const scan=detail(logic,'选股观察 · 同一模式的不同视角');
      p(scan,mode.scoreNote);
      p(scan,'默认筛选：RPS 门槛 '+mode.params.rps+'，站上 MA20，20 日涨幅上限 '+mode.params.maxR20+'%。这些是项目当前筛选口径，不是完整交易系统。');
      for(const view of [{id:'',name:'模式底线',desc:'使用当前默认筛选条件。'},...(mode.views||[])]){
        const row=el('div',null,'learn-view');
        row.append(el('h3',view.name),el('p',view.desc));
        button(row,'查看这个视角的选股',()=>{AnbeiSmart.selectMode(item.id);AnbeiSmart.chooseView(view.id);window.__wbGoto('smart');});scan.append(row);
      }
    }
    const versions=author.versions||[];
    if(!versions.length)p(logic,'尚无已审核的量化策略版本。');
    for(const version of versions){
      const strategy=detail(logic,version.name+' · v'+version.version+' · 日线研究假设');
      strategy.open=true;
      p(strategy,'版本登记 '+version.date+'。'+version.note);
      p(strategy,'以下数值阈值、仓位与成交时点由项目设定，用于验证作者思路的一部分，不应视为作者原规则。');
      const list=el('ul');(version.rules||[]).forEach(rule=>list.append(el('li',rule)));strategy.append(list);
      const evidence=section(root,'支持依据与反例 · '+version.name);
      p(evidence,'保留日期和归纳结论，便于看清规则为什么成立、又可能在哪里失效。');
      (version.evidence||[]).forEach(([date,tag,note])=>{const row=el('div',null,'learn-evidence');row.append(el('small',date+' / '+tag),el('p',note));evidence.append(row);});
      const results=section(root,'目前验证到了哪里 · v'+version.version);
      p(results,'固定示例池 '+version.pool.trim().split(/\s+/).length+' 只 · 初始 10 万元 · 单边成本 0.1%。以下为历史回放，未做该版本的前向验证。');
      const wrap=el('div',null,'learn-table');const table=el('table');
      const caption=el('caption',version.name+' 历史回放');table.append(caption);
      const tr=el('tr');['区间','策略收益','基准收益','最大回撤','平仓次数'].forEach(t=>{const th=el('th',t);th.scope='col';tr.append(th);});const thead=el('thead');thead.append(tr);table.append(thead);
      const body=el('tbody');(version.results||[]).forEach(r=>{const row=el('tr');[r.start+' 至 '+r.end,pct(r.net),pct(r.benchmark),pct(r.drawdown),r.closed].forEach(t=>row.append(el('td',t)));body.append(row);});table.append(body);wrap.append(table);results.append(wrap);
      p(results,'示例池存在选择偏差，少量成交不足以证明模式有效。历史回测不是实际账户收益，也不代表完整复现作者盘中判断。');
      button(results,'查看策略与独立回测',()=>{window.__wbGoto('quant');document.getElementById('qAuthors')?.scrollIntoView({block:'start',behavior:'smooth'});});
    }
    const gaps=section(root,'仍需验证的部分');
    p(gaps,'竞价先手、封板强弱、恐慌低吸、修复扩散和盘中带动性，仍依赖主观判断或尚未具备的历史分钟、竞价与逐笔数据。日线和实时快照不能替代这些证据。');
    p(gaps,'后续学习先记录新依据及反例，再判断是否影响筛选、评分或交易规则。只有证据支持的调整才另建版本，并进行同样本对照和前向验证。');
    if(archive){const more=detail(gaps,'展开已有学习要点');p(more,'以下为既有档案的阶段性归纳，范围截至 2026-12-24；最新增量见上方复核摘要。');(archive.flow||[]).forEach(x=>{more.append(el('h3',x.t));p(more,x.d);});}
    const future=detail(root,'后续添加其他交易模式');
    p(future,'当前仅展示南京路彼岸。新模式将单独建立来源档案、核心逻辑、适用环境、进退条件、反例、策略版本与验证记录，审核后接入此页。不同作者和独立研究模式分别维护。');
  }
  const enabled=catalog.filter(x=>x.enabled);
  if(enabled.length===1)render(enabled[0]);
  else if(enabled.length){
    const selector=el('select');selector.setAttribute('aria-label','选择学习模式');
    enabled.forEach((x,i)=>selector.add(new Option(x.author,i)));
    root.before(selector);selector.onchange=()=>render(enabled[Number(selector.value)]);render(enabled[0]);
  }
})();

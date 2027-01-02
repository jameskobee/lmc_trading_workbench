(function () {
  'use strict';
  const $=id=>document.getElementById('q'+id);
  const catalog=window.Q_CATALOG, dates=catalog.dates, end=dates.at(-1);
  const names=new Map(window.MARKET.map(x=>[x.c,x.n]));
  
  const byName=new Map(window.MARKET.map(x=>[x.n,x.c]));
  const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
  const money=n=>n.toLocaleString('zh-CN',{minimumFractionDigits:2,maximumFractionDigits:2});
  const pct=x=>(x*100).toFixed(2)+'%';
  const templates=[
    ['双均线趋势','短均线高于长均线时持有，跌破时退出。',`# 调整快慢均线周期，试试不同的交易区间
def initialize(context):
    g.fast = 5
    g.slow = 20

def handle_data(context, data):
    for code in context.universe:
        if code not in data:
            continue
        prices = history(code, g.slow)
        if len(prices) < g.slow:
            continue
        fast = sum(prices[-g.fast:]) / g.fast
        slow = sum(prices) / g.slow
        held = code in context.portfolio.positions
        if fast > slow and not held:
            order_target_percent(code, 0.9 / len(context.universe))
            log("均线转强", code)
        elif fast < slow and held:
            order_target_percent(code, 0)
            log("均线转弱", code)
`],
    ['动量轮动','每 5 个交易日比较过去 20 日涨幅，持有最强的两只。',`def initialize(context):
    g.lookback = 20
    run_daily(rebalance, time="close")

def rebalance(context):
    if context.day % 5 != 0:
        return
    scores = []
    for code in context.universe:
        prices = history(code, g.lookback + 1)
        if len(prices) == g.lookback + 1:
            scores.append((prices[-1] / prices[0] - 1, code))
    leaders = [code for score, code in sorted(scores, reverse=True)[:2]
               if score > 0]
    for code in context.universe:
        weight = 0.45 if code in leaders else 0
        order_target_percent(code, weight)
    log("轮动名单", leaders)
`],
    ['突破与退出','收盘突破前 20 日高点后买入，回落至短期低点退出。',`def initialize(context):
    g.entry = 20
    g.exit = 10

def handle_data(context, data):
    for code, bar in data.items():
        highs = history(code, g.entry + 1, "high")
        lows = history(code, g.exit + 1, "low")
        if len(highs) <= g.entry or len(lows) <= g.exit:
            continue
        if code not in context.portfolio.positions:
            if bar.close > max(highs[:-1]):
                order_target_percent(code, 0.8 / len(context.universe))
        elif bar.close < min(lows[:-1]):
            order_target_percent(code, 0)
`],
    ['空白策略','从初始化与每日收盘函数开始编写。',`def initialize(context):
    pass

def handle_data(context, data):
    # 在这里写入你的交易条件
    pass
`]
  ];
  const authors=window.AUTHOR_LIBRARY||[];

  for(const a of authors){
    const v=a.versions.at(-1);
    if(v){

      templates.push([a.name+' · '+v.name+' v'+v.version,v.note,v.source,v.pool]);
    }
  }
  const libraryKey='wb-quant-library-v1';
  const uid=()=>Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,9);
  const fresh=i=>({id:uid(),name:templates[i][0],source:templates[i][2],start:dates.at(-120)||dates[0],
    end,cash:100000,cost:10,benchmark:'index',universe:templates[i][3]||'sh600036, sz000333, sz000001'});
  let library;
  try {library=JSON.parse(localStorage.getItem(libraryKey));}catch{}
  if(!library?.items?.length) library={items:[fresh(0)]};
  let current=library.items.find(x=>x.id===library.active)||library.items[0];
  let worker=null, timer, result=null, pending=null, pane='guide', historyKey=0, dirty=false;
  const fields={Name:'name',Code:'source',Start:'start',End:'end',Cash:'cash',Cost:'cost',Benchmark:'benchmark',Pool:'universe',Mode:'poolMode',Sector:'sector',Board:'board',Limit:'limit'};
  function message(text,bad=false){$('Status').textContent=text;$('Status').classList.toggle('bad',bad);}
  function sync(){
    for(const [id,k] of Object.entries(fields))current[k]=$(id).value;
  }
  function save(){
    sync();library.active=current.id;
    try{localStorage.setItem(libraryKey,JSON.stringify(library));$('Saved').textContent='已存本机';}
    catch{$('Saved').textContent='无法保存，请导出代码';}
    if($('Library').selectedOptions[0])$('Library').selectedOptions[0].textContent=current.name||'未命名';
  }
  function open(item){
    current=item;
    $('Library').innerHTML=library.items.map(x=>'<option value="'+esc(x.id)+'">'+esc(x.name||'未命名')+'</option>').join('');
    $('Library').value=item.id;
    for(const [id,k] of Object.entries(fields))$(id).value=item[k]??({Mode:'custom',Sector:$('Sector').options[0].value,Board:'main',Limit:'30'})[id];
    $('Members').value='';
    $('Code').scrollTop=0;$('Code').scrollLeft=0;
    $('Templates').hidden=true;result=null;dirty=false;
    highlight();info();save();tab('guide');
    message('选择股票池和日期后运行。策略与回测记录保存在当前浏览器。');
  }
  function add(item){if(pending)return;library.items.unshift(item);open(item);}
  function pool(){
    return [...new Set($('Pool').value.trim().split(/[\s,，;；、]+/).filter(Boolean).map(t=>{
      const k=t.toLowerCase().replace(/^(\d{6})\.xshg$/,'sh$1').replace(/^(\d{6})\.xshe$/,'sz$1');
      if(byName.has(t))return byName.get(t);
      if(/^\d{6}$/.test(k))return ['sh','sz','bj'].map(p=>p+k).find(c=>catalog.codes[c]!=null)||k;
      return k;
    }))];
  }
  function info(){
    const list=pool(), count=dates.filter(d=>d>=$('Start').value&&d<=$('End').value).length;
    const minimum=QuantUniverse.minimum($('Mode').value);
    $('Start').min=$('End').min=minimum;
    const extended=$('Mode').value==='custom'&&$('Start').value<dates[0];
    $('Range').textContent=extended?'联网取历史日线 · 按上证交易日核验，缺失则停止':
      '本地分片 '+(minimum<dates[0]?dates[0]:minimum)+' 至 '+end+' · '+count+' 个交易日'+
      ($('Mode').value==='custom'?' · 可输入更早日期联网回测':'');
    QuantUniverse.resolve(current,list,names);
    $('Periods').children[1].disabled=minimum>dates.at(-120);
    $('Periods').children[0].disabled=minimum>dates.at(-30);
  }
  function cursor(){
    const lines=$('Code').value.slice(0,$('Code').selectionStart).split('\n');
    $('Cursor').textContent='行 '+lines.length+' · 列 '+(lines.at(-1).length+1);
  }
  function scroll(){
    const t=$('Code');
    $('Lines').style.transform='translateY(-'+t.scrollTop+'px)';
    $('Highlight').style.transform='translate('+-t.scrollLeft+'px,'+-t.scrollTop+'px)';
  }
  function highlight(){
    const text=$('Code').value;
    $('Lines').textContent=text.split('\n').map((_,i)=>i+1).join('\n');
    const token=/(#[^\n]*)|("[^"\n]*"|'[^'\n]*'|\b\d+(?:\.\d+)?\b)|\b(def|return|for|if|elif|else|in|not|and|or|continue|break|True|False|None|pass|while)\b|\b(initialize|handle_data|history|log|order_target_percent|order_target_value|run_daily)\b/g;
    let html='',last=0;
    for(const m of text.matchAll(token)){
      html+=esc(text.slice(last,m.index))+'<span class="q-'+(m[1]?'comment':m[2]?'lit':m[3]?'key':'api')+'">'+esc(m[0])+'</span>';
      last=m.index+m[0].length;
    }
    $('Highlight').innerHTML=html+esc(text.slice(last))+'\n';
    cursor();scroll();
  }
  function changed(e){
    if(e?.target===$('Code'))highlight();
    else info();
    save();
    if(result||pending){dirty=true;message('当前输入已变化，须重新回测。下方保留上一次运行结果。');}
  }
  const guide=`<h3>第一次使用</h3>
    <p>先保留示例，选择一段历史并点击「运行回测」。也可以点击「分三段对比」，检查同一策略在三个连续区间的表现。示例股票仅用于演示。</p>
    <div class="q-guide"><div><b>1　初始化</b><p><code>initialize(context)</code> 只运行一次。用 <code>g.fast = 5</code> 保存参数。<code>context.universe</code> 是当天的股票池。动态模式请在收盘回调里读取名单。</p></div>
    <div><b>2　收盘判断</b><p><code>handle_data(context, data)</code> 每日执行。也可在初始化时用 <code>run_daily(fn, time="close")</code> 注册只接收 context 的函数。</p></div>
    <div><b>3　设置目标仓位</b><p><code>order_target_percent(code, 0.2)</code> 目标为总资产的 20%，传 0 清仓。<code>order_target_value(code, 5000)</code> 按元下单。</p></div></div>
    <details class="sim-help"><summary>数据、账户和日志 API</summary>
    <p><code>history(code, 20, "close")</code> 返回截至当日最近 20 根有效日线的值，从旧到新，可读区间之前的数据用于预热。字段有 open、high、low、close、volume。数据不足会返回较短列表。成交量沿用数据源单位。</p>
    <p><code>data[code].close</code> 为当日收盘价，停牌或缺失时该代码不在 data 中。<code>context.current_dt</code> 为日期字符串，<code>context.day</code> 从 0 开始。</p>
    <p><code>context.portfolio</code> 提供 available_cash、total_value、positions。持仓可读 total_amount、avg_cost、price。用 <code>log("信号", code)</code> 输出日志，最多保存 500 行。</p></details>
    <details class="sim-help"><summary>成交规则、数据限制与 Python 运行环境</summary>
    <p>收盘目标以当日净值为准，下一交易日开盘按 100 股整手模拟，先卖后买，资金不足时按股票提交顺序缩减。同一标的最后一次委托有效。当日提交的目标比例合计不超过 100%，不支持做空。单边成本合并估算手续费和滑点。</p>
    <p>缺行情或全天单一价格时委托失效。缺收盘价按前值估值。期末不强制清仓。历史来自当前股票名单和缓存日线，可能有幸存者偏差和复权误差，不含分红现金、真实排队和逐笔撮合。回测只支持日线。回测不代表未来收益。</p>
    <p>仅运行自己信任的代码。浏览器使用 <a href="pyodide-0.27.7/NOTICE.txt" target="_blank" rel="noopener">Pyodide 0.27.7</a> 执行受限 Python，不开放 import、文件、网络和第三方包，不兼容全部聚宽 API。支持 Python 基本运算、循环、列表、字典和常用内置函数。</p></details>`;
  function table(headers,rows){
    return '<div class="sim-log"><table><thead><tr>'+headers.map(x=>'<th>'+x+'</th>').join('')+'</tr></thead><tbody>'+
      rows.map(r=>'<tr>'+r.map(v=>'<td>'+esc(v)+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>';
  }
  function stats(r){
    const initial=+r.req.cash,final=r.curve.at(-1),net=final[1]/initial-1;
    return {net,excess:net-final[2],benchmark:final[2],asset:final[1]};
  }
  function comparison(r){
    if(!r.segments)return '';
    return '<div class="q-compare"><strong>三段独立回测</strong>　<small>每段从初始资金和空仓开始，收益不能相加。点击区间查看明细。</small>'+
      '<div class="sim-log"><table><thead><tr><th>交易区间</th><th>交易日</th><th>策略</th><th>基准</th><th>最大回撤</th><th>成交</th></tr></thead><tbody>'+
      r.segments.map((item,i)=>'<tr><td><button class="link" data-slice="'+i+'">'+(i===r.which?'● ':'')+item.curve[0][0]+' — '+item.curve.at(-1)[0]+'</button></td><td>'+item.curve.length+'</td><td>'+pct(stats(item).net)+'</td><td>'+pct(stats(item).benchmark)+'</td><td>'+pct(-item.drawdown)+'</td><td>'+item.trades.length+'</td></tr>').join('')+'</tbody></table></div>';
  }
  function overview(r){
    const {asset,net,benchmark,excess}=stats(r);
    const metrics=[['期末资产',money(asset)],['策略收益',pct(net)],['基准收益',pct(benchmark)],['超额收益',pct(excess)],['最大回撤',pct(-r.drawdown)],['成交笔数',r.trades.length]];
    const a=r.curve.map(row=>row[1]/r.req.cash-1),b=r.curve.map(row=>row[2]);
    const low=Math.min(-.001,...a,...b),high=Math.max(.001,...a,...b);
    const y=v=>10+190*(high-v)/(high-low);
    const x=i=>1000*i/(a.length-1);
    const line=(values,color)=>'<polyline fill="none" vector-effect="non-scaling-stroke" stroke="'+color+'" stroke-width="1.8" points="'+values.map((v,i)=>[x(i),y(v)].join(',')).join(' ')+'"/>';
    $('Output').innerHTML=comparison(r)+'<div class="sim-metrics">'+metrics.map(([k,v])=>'<div>'+k+'<b>'+v+'</b></div>').join('')+'</div>'+
      '<div class="sim-legend"><b>━ '+esc(r.req.name)+'</b><span>━ '+({index:'上证指数',first:'首只持有',cash:'现金'})[r.req.benchmark]+'</span></div>'+
      '<div class="sim-plot"><span>'+pct(high)+'</span><span>'+pct(low)+'</span><svg id="qChart" viewBox="0 0 1000 210" preserveAspectRatio="none">'+
      '<path d="M0 '+y(0)+' H1000" stroke="var(--edge)" stroke-dasharray="5 3"/>'+line(b,'var(--faint)')+line(a,'var(--blue)')+
      '<path id="qCross" stroke="var(--dim)" stroke-dasharray="3 4"/></svg></div>'+
      '<div class="sim-axis"><span>'+r.curve[0][0]+'</span><span>'+r.curve.at(-1)[0]+'</span></div><div id="qHover"></div>'+
      '<p class="q-help">'+esc((r.req.poolLabel||'自定义')+' · '+r.req.pool.length+' 只 · '+r.req.pool.slice(0,12).join('、')+(r.req.pool.length>12?' 等':''))+' · 初始 '+money(+r.req.cash)+' 元 · 单边成本万分之'+esc(r.req.cost)+
      ' · '+r.curve.length+' 个交易日。'+(!r.trades.length?'无成交，请检查股票池、信号、资金和运行日志。':'期末按收盘市值计价。')+'</p>';
    if(r.segments)$('Output').onclick=e=>{
      if(e.target.dataset.slice==null)return;
      const i=Number(e.target.dataset.slice);
      result={...r.segments[i],segments:r.segments,which:i};overview(result);
    };
    function hover(i){
      $('Cross').setAttribute('d','M'+x(i)+' 0V210');
      $('Hover').textContent=r.curve[i][0]+'　策略 '+pct(a[i])+'　基准 '+pct(b[i])+'　资产 '+money(r.curve[i][1])+' 元';
    }
    hover(a.length-1);
    $('Chart').onpointermove=e=>{
      const box=$('Chart').getBoundingClientRect();
      hover(Math.min(a.length-1,Math.max(0,Math.round((e.clientX-box.left)/box.width*(a.length-1)))));
    };
  }

  function dbAction(mode,fn){
    return new Promise((resolve,reject)=>{
      const req=indexedDB.open('wb-quant-v1',1);
      req.onupgradeneeded=()=>req.result.createObjectStore('runs',{keyPath:'id'});
      req.onerror=()=>reject(req.error);
      req.onsuccess=()=>{
        const db=req.result,tx=db.transaction('runs',mode);
        const op=fn(tx.objectStore('runs'));
        tx.oncomplete=()=>{db.close();resolve(op.result);};
        tx.onabort=()=>{db.close();reject(tx.error);};
      };
    });
  }
  async function historyTab(){
    const token=++historyKey;
    try{
      const records=await dbAction('readonly',s=>s.getAll());
      if(pane!=='history'||token!==historyKey)return;
      records.sort((a,b)=>b.time-a.time);
      $('Output').innerHTML='<div class="q-row"><strong>本机回测记录</strong>每条记录包含代码、参数、股票池和当次结果</div>'+
        (!records.length?'<p>运行后自动保存，换个区间再跑一次即可对照。</p>':
        '<div class="sim-log"><table><thead><tr><th>策略 / 运行时间</th><th>起止日期</th><th>初始资金</th><th>收益</th><th>基准</th><th>回撤</th><th>成交</th><th>操作</th></tr></thead><tbody>'+
        records.map((r,i)=>'<tr><td>'+esc(r.req.name)+'<br><small>'+esc(r.req.poolLabel||'自定义')+' · '+new Date(r.time).toLocaleString()+'</small></td><td>'+r.curve[0][0]+' — '+r.curve.at(-1)[0]+
          '</td><td>'+money(+r.req.cash)+'</td><td>'+pct(stats(r).net)+'</td><td>'+pct(stats(r).benchmark)+'</td><td>'+pct(-r.drawdown)+'</td><td>'+r.trades.length+
          '</td><td><button class="link" data-view="'+i+'">报告</button><button class="link" data-restore="'+i+'">复制为策略</button><button class="link" data-remove="'+i+'">删除</button></td></tr>').join('')+'</tbody></table></div>');
      $('Output').onclick=async e=>{
        const d=e.target.dataset;
        if(d.view!=null){result=records[d.view];tab('outcome');message('查看历史快照，不改变当前编辑器。可在回测记录中复制为策略。');}
        if(d.restore!=null&&!pending){const r=records[d.restore];const {pool,poolLabel,...saved}=r.req;add({...saved,id:uid(),name:r.req.name+' 副本'});result=r;tab('outcome');$('Name').focus();}
        if(d.remove!=null&&confirm('删除本机的这条回测记录？')){
          await dbAction('readwrite',s=>s.delete(records[d.remove].id));historyTab();
        }
      };
    }catch{$('Output').textContent='无法读取本机数据库。请检查浏览器存储权限。';}
  }
  function tab(k){
    pane=k;$('Output').onclick=null;
    $('Tabs').querySelectorAll('button').forEach(b=>b.classList.toggle('on',b.dataset.pane===k));
    if(k==='guide'){$('Output').innerHTML=guide;return;}
    if(k==='history'){historyTab();return;}
    const r=result;
    if(!r){$('Output').textContent='请先运行策略或打开历史报告。';return;}
    const code=c=>(names.get(c)||'')+' '+c.toUpperCase();
    if(k==='outcome')return overview(r);
    const datasets={
      trades:[['信号日','成交日','股票','方向','股数','价格','成本','卖出盈亏'],r.trades.map(([d,t,c,q,p,f,n])=>[d,t,code(c),q>0?'买入':'卖出',Math.abs(q),money(p),money(f),n==null?'—':money(n)])],
      positions:[['股票','股数','持仓均价','期末估值单价','浮动盈亏'],r.holdings.map(([c,q,p,v,n])=>[code(c),q,p,money(v),money(n)])],
      days:[['日期','总资产','现金','持仓数','入池数','累计收益','同期基准'],r.curve.map(([d,v,b,c,n,size])=>[d,money(v),money(c),n,size??'—',pct(v/r.req.cash-1),pct(b)])],
      logs:[['日期','消息'],r.logs]
    };
    const [head,rows]=datasets[k];
    $('Output').innerHTML='<div class="q-row"><strong>'+esc(r.req.name)+' · '+r.curve[0][0]+' — '+r.curve.at(-1)[0]+'</strong><button id="qCsv" class="link">导出 CSV</button></div>'+
      (rows.length?table(head,rows):'<p>本次没有对应记录。</p>')+(k==='logs'&&r.omitted?'<p>另有 '+r.omitted+' 行日志未显示。</p>':'');
    if(k==='trades'||k==='positions'){
      for(const cell of $('Output').querySelectorAll('td')){
        const c=cell.textContent.slice(-8).toLowerCase();
        if(!names.has(c))continue;
        const button=document.createElement('button');
        button.className='link';button.dataset.dstock=c;button.textContent=cell.textContent;
        cell.replaceChildren(button);
      }
    }
    $('Csv').onclick=()=>download(k+'.csv','\uFEFF'+[head,...rows].map(row=>row.map(v=>{
      let text=String(v);
      if(/^\s*[=+@-]/.test(text)&&!/^[-+][\d,.]+%?$/.test(text))text="'"+text;
      return '"'+text.replaceAll('"','""')+'"';
    }).join(',')).join('\r\n'));
  }
  function download(name,text){
    const a=document.createElement('a');a.download=name;
    a.href=URL.createObjectURL(new Blob([text],{type:'text/plain;charset=utf-8'}));
    a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000);
  }
  function running(value){
    if(value)$('Templates').hidden=true;
    $('Stop').hidden=!value;$('Run').hidden=value;$('Batch').hidden=value;
    for(const id of ['Library','New','Copy','Import','Delete'])$(id).disabled=value;
    if(!value){clearTimeout(timer);pending=null;}
  }
  function stop(reason){
    worker?.terminate();worker=null;running(false);message(reason,true);
  }
  function run(batch=false){
    if(pending||!$('Config').reportValidity())return;
    save();
    const {pool:list,schedule,error,label}=QuantUniverse.resolve(current,pool(),names);
    if(error)return message(error,true);
    const bad=list.filter(x=>!Object.hasOwn(catalog.codes,x));
    if(!list.length||bad.length)return message(bad.length?'未找到行情 '+bad.join('、'):'股票池为空。',true);
    if(current.source.length>50000)return message('策略代码上限为 5 万字符。',true);
    if(!current.source.trim())return message('请先输入 Python 策略。',true);
    const extended=current.poolMode==='custom'&&current.start<dates[0];
    if(current.start>=current.end)return message('开始日须早于结束日。',true);
    if(location.protocol==='file:')return message('Python 回测需要 HTTP 服务，请使用已部署的在线工作台或本机 server.py。',true);
    const selected=dates.filter(d=>d>=current.start&&d<=current.end);
    if(!extended&&selected.length<(batch?6:2))return message('单次回测至少 2 个交易日，分段至少 6 日。',true);
    pending={...current,pool:list,poolLabel:label,schedule,extended,batch};dirty=false;running(true);message('正在启动…');
    try{
      worker??=new Worker('quant-worker.js');
      worker.onerror=e=>stop(e.message||'策略运行环境加载失败，请刷新后重试。');
      worker.onmessage=async({data})=>{
        if(data.status){message(data.status);return;}
        const req=pending;running(false);
        if(data.error){
          result=null;tab('logs');$('Output').textContent='本次运行未完成，之前的报告可在回测记录中查看。';
          message((data.line?'策略第 '+data.line+' 行 · ':'')+data.error,true);
          if(data.line&&!dirty){
            const lines=$('Code').value.split('\n'), pos=lines.slice(0,data.line-1).reduce((s,v)=>s+v.length+1,0);
            $('Code').focus();$('Code').setSelectionRange(pos,pos+(lines[data.line-1]?.length||0));
            $('Code').scrollTop=Math.max(0,(data.line-5)*22);cursor();
          }
          return;
        }
        const {schedule,...snapshot}=req;
        const {ranges,source}=data;
        snapshot.poolLabel+=' · '+source;
        const records=data.results.map((v,i)=>({...v,id:uid(),time:Date.now()+i,req:{...snapshot,...ranges[i],pool:schedule?[...new Set(Object.entries(schedule).filter(([d])=>d>=ranges[i].start&&d<=ranges[i].end).flatMap(([,v])=>v))]:snapshot.pool}}));
        result=records.length===1?records[0]:{...records[0],segments:records,which:0};
        const last=records.at(-1);
        window.dispatchEvent(new CustomEvent('wb-result',{detail:{name:req.name,from:last.curve[0][0],to:last.curve.at(-1)[0],net:last.curve.at(-1)[1]/req.cash-1,dd:last.drawdown,trades:last.trades.length,segment:records.length>1}}));
        tab('outcome');
        message('回测完成 · '+req.name+' · '+source+' · '+(records.length===1?result.trades.length+' 笔成交':'三个区间已分别运行')+(dirty?' · 输入已变化，报告使用启动时的参数。':''));
        document.querySelector('.q-results').scrollIntoView({block:'start',behavior:'smooth'});
        try{await dbAction('readwrite',s=>{for(const record of records)s.put(record);return {result:null};});}
        catch{message('运行完成，但本机存储不可用，未保存本次报告。',true);}
      };
      timer=setTimeout(()=>stop('运行超过 300 秒，已停止。请检查循环或网络。'),300000);
      worker.postMessage({req:pending,catalog});
    }catch(e){stop(e.message);}
  }
  $('Tabs').onclick=e=>{if(e.target.dataset.pane)tab(e.target.dataset.pane);};
  // 只读旧版数据，不启动模拟账户和提醒。
  try{
    const legacy=Object.keys(localStorage).filter(k=>k==='wb-simulation-v1'||k.startsWith('wb6-'));
    $('Legacy').hidden=!legacy.length;
    $('Legacy').onclick=()=>{
      const archive=Object.fromEntries(legacy.map(k=>{
        const raw=localStorage.getItem(k);
        try{return [k,JSON.parse(raw)];}catch{return [k,raw];}
      }));
      download('旧模拟记录.json',JSON.stringify(archive,null,2));
    };
  }catch{}
  $('Runs').onclick=()=>{tab('history');document.querySelector('.q-results').scrollIntoView();};
  $('Config').onsubmit=e=>{e.preventDefault();run();};
  $('Batch').onclick=()=>run(true);
  $('Delete').onclick=()=>{
    if(!confirm('删除策略「'+current.name+'」？已保存的回测记录将保留。'))return;
    library.items=library.items.filter(x=>x.id!==current.id);
    if(!library.items.length)library.items.push(fresh(3));
    open(library.items[0]);
  };
  $('Library').onchange=e=>open(library.items.find(x=>x.id===e.target.value));
  $('Stop').onclick=()=>stop('已停止本次运行。');
  $('Save').onclick=()=>{save();message($('Saved').textContent);};
  $('New').onclick=()=>$('Templates').hidden=!$('Templates').hidden;
  $('Dismiss').onclick=()=>$('Templates').hidden=true;
  $('Choices').innerHTML=templates.map(([name,note],i)=>'<button data-id="'+i+'">'+esc(name)+'<small>'+esc(note)+'</small></button>').join('');
  $('Choices').onclick=e=>{const b=e.target.closest('button');if(b)add(fresh(+b.dataset.id));};
  $('Copy').onclick=()=>add({...current,id:uid(),name:current.name+' 副本'});
  $('Export').onclick=()=>download((current.name||'strategy')+'.py',current.source);
  $('Import').onclick=()=>$('File').click();
  $('File').onchange=async e=>{
    const file=e.target.files[0];if(!file)return;
    e.target.value='';
    if(file.size>100000)return message('文件过大，请选择小于 100 KB 的策略。',true);
    add({...fresh(3),name:file.name.replace(/\.[^.]*$/,''),source:await file.text()});
  };
  for(const k of ['Start','End']){$(k).min=dates[0];$(k).max=end;}
  $('Periods').onclick=e=>{
    if(e.target.dataset.period==null)return;
    $('Start').value=dates.at(-Number(e.target.dataset.period))||dates[0];if($('Start').value<QuantUniverse.minimum($('Mode').value))$('Start').value=QuantUniverse.minimum($('Mode').value);$('End').value=end;changed();
  };
  function setPool(list){
    if(!list?.length)return message('没有可导入的股票。',true);
    $('Pool').value=list.join(', ');changed();
    message('已导入 '+list.length+' 只当前标的。名单并非历史时点选股结果，请注意选择偏差。');
  }
  $('Picks').onclick=()=>setPool(window.AnbeiSmart?.candidates);
  $('Watch').onclick=()=>setPool(window.Paper.codes());
  $('Members').onchange=async()=>{
    const file=$('Members').files[0],target=current;
    if(!file)return;
    try{
      if(file.size>2000000)throw Error('成分文件上限 2 MB');
      const members=QuantUniverse.parse(await file.text());
      if(current!==target)return;
      current.members=members;current.memberFile=file.name;changed();
      message('成分表已导入，回测按生效日使用。');
    }catch(e){message(e.message,true);}
    finally{$('Members').value='';}
  };
  $('Example').onclick=()=>{
    if(/def\s+select_universe\s*\(/.test($('Code').value))return message('已存在选股函数，保留你的代码。');
    $('Code').value+='\n# 每日选取近五日涨幅最高的 20 只股票\ndef select_universe(context, data):\n    ranks = []\n    for code in data:\n        p = history(code, 6)\n        if len(p) == 6:\n            ranks.append((p[-1] / p[0], code))\n    return [c for score, c in sorted(ranks, reverse=True)[:20]]\n';
    highlight();changed();$('Code').scrollTop=$('Code').scrollHeight;
  };
  $('Config').oninput=e=>{
    if(e.target===$('Mode')&&$('Start').value<QuantUniverse.minimum($('Mode').value)){
      $('Start').value=QuantUniverse.minimum($('Mode').value);
      if($('End').value<=QuantUniverse.minimum($('Mode').value))$('End').value=end;
    }
    changed(e);
  };$('Name').oninput=changed;$('Code').oninput=changed;
  $('Code').onscroll=scroll;$('Code').onselect=cursor;$('Code').onkeyup=cursor;$('Code').onclick=cursor;
  $('Code').onkeydown=e=>{
    if(e.key==='Tab'&&!e.shiftKey){
      e.preventDefault();const t=e.target;t.setRangeText('    ',t.selectionStart,t.selectionEnd,'end');changed(e);
    }else if(e.key==='Enter'&&!(e.ctrlKey||e.metaKey)){
      const t=e.target,prev=t.value.slice(0,t.selectionStart).split('\n').at(-1);
      if(prev.match(/^\s+/)||prev.trimEnd().endsWith(':')){
        e.preventDefault();t.setRangeText('\n'+prev.match(/^\s*/)[0]+(prev.trimEnd().endsWith(':')?'    ':''),t.selectionStart,t.selectionEnd,'end');changed(e);
      }
    }
  };
  document.addEventListener('keydown',e=>{
    if(!document.getElementById('view-quant').classList.contains('on')||!(e.ctrlKey||e.metaKey))return;
    if(e.key==='Enter'){e.preventDefault();run();}
    else if(e.key.toLowerCase()==='s'){e.preventDefault();save();}
  });
  function showAuthor(i=0,j=authors[i].versions.length-1,expanded=false){
    const a=authors[i],v=a.versions[j];
    const options=(items,n)=>items.map((x,k)=>'<option value="'+k+'" '+(k===n?'selected':'')+'>'+esc(x)+'</option>').join('');
    const pick=authors.length>1?'<select id="qAuthor" aria-label="研究作者">'+options(authors.map(x=>x.name),i)+'</select>':'<b>'+esc(a.name)+'</b>';
    const info='<p>'+esc(a.start)+' 至 '+esc(a.latest)+' · 时间线 '+a.posts+' 条，作者评论 '+a.comments+' 条。按日去重，排除转引。'+
      (a.targets?'已核对 '+a.checked+' / '+a.targets+' 个有回复的帖子。':'历史评论覆盖不全。')+
      ' 语料版本 '+esc(a.digest)+(a.pending||a.removed?' · 待复核新增 '+a.pending+' / 移除 '+a.removed:'')+'</p>'+
      (a.publicSummary?'<p>'+esc(a.publicSummary)+'</p>':'');
    const version=a.versions.length>1?'<select id="qRevision" aria-label="策略版本">'+options(a.versions.map(x=>'v'+x.version),j)+'</select>':v?'v'+esc(v.version):'';
    $('Authors').innerHTML='<div class="qa-row"><span>作者研究</span>'+pick+'<span>去重 '+a.total+' 条</span>'+
      (v?'<strong>'+esc(v.name)+'</strong>'+version+'<button id="qAdopt" class="btn-ghost sm">创建策略副本</button>':'尚无已审核策略')+'</div>'+
      '<details '+(expanded?'open':'')+'><summary>语料与学习依据'+(v?'　·　规则与示例回测':'')+'</summary>'+info+
      (v?'<div class="qa-grid"><div><h4>原文要点与反例</h4>'+v.evidence.map(([day,tag,note])=>'<p><b>'+esc(day+' '+tag)+'</b>　'+esc(note)+'</p>').join('')+
        '</div><div><h4>日线模拟假设　'+esc(v.date)+'</h4>'+v.rules.map(x=>'<p>'+esc(x)+'</p>').join('')+'</div></div>'+
        '<h4>固定示例池 · '+v.pool.split(/\s+/).length+' 只 · 初始 10 万元 · 单边成本 0.1%</h4>'+
        v.results.map(r=>'<p>'+esc(r.start)+' 至 '+esc(r.end)+'　收益 <b>'+pct(r.net)+'</b>　基准 '+pct(r.benchmark)+'　最大回撤 '+pct(r.drawdown)+'　平仓 '+r.closed+' 次</p>').join('')+
        '<p>这些是原版在历史数据上的回放，可能存在样本选择偏差，未做前向验证。副本可独立修改，运行结果见下方。</p>':'')+'</details>';
    if($('Author'))$('Author').onchange=e=>showAuthor(+e.target.value,undefined,true);
    if($('Revision'))$('Revision').onchange=e=>showAuthor(i,+e.target.value,true);
    if(v)$('Adopt').onclick=()=>{
      if(pending)return message('请等待当前回测完成。');
      add({...fresh(3),name:a.name+' · '+v.name+' v'+v.version,source:v.source,universe:v.pool});
      $('Authors').querySelector('details').open=false;
      message('已创建独立副本。默认回测近 120 个交易日，可调整日期和示例股票池。');
    };
  }
  if(authors.length)showAuthor();
  window.runAnbei=(start,end,market,codes,label)=>{
    if(pending){window.__wbGoto('quant');return message('已有回测正在执行。');}
    const a=authors.find(x=>x.name==='南京路彼岸'),v=a.versions.find(x=>x.version==='1.0.0');
    save();
    add({...fresh(3),name:a.name+' · '+v.name+' v'+v.version+(label?' · '+label:''),source:v.source,universe:codes?codes.join(' '):v.pool,
      poolMode:market?'market':'custom',start,end});
    window.__wbGoto('quant');
    run();
  };
  open(current);
})();

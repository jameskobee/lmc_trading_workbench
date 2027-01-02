(function(root){
  function next(day){
    const t=new Date(day+'T00:00:00Z');
    do{t.setUTCDate(t.getUTCDate()+1);}while([0,6].includes(t.getUTCDay()));
    return t.toISOString().slice(0,10);
  }
  const beijing=ms=>new Date(ms+28800000).toISOString();
  function session(day,ms){
    const t=beijing(ms), clock=t.slice(11,16);
    if(t.slice(0,10)<day)return '盘前';
    if(t.slice(0,10)>day)return '已过期';
    if(clock<'09:30')return '盘前';
    if(clock>='14:57')return '等待收盘数据';
    if(clock>='11:30'&&clock<'13:00')return '午休';
    return '盘中';
  }
  function valid(q,price,day,now){
    if(!q||!/^\d{14}$/.test(q.time)||!(q.price>0)||!(Math.abs(q.prev-price)<0.005))return false;
    const t=q.time;
    const ms=Date.parse(t.slice(0,4)+'-'+t.slice(4,6)+'-'+t.slice(6,8)+'T'+t.slice(8,10)+':'+t.slice(10,12)+':'+t.slice(12)+'+08:00');
    return session(day,ms)==='盘中'&&session(day,now)==='盘中'&&now>=ms&&now-ms<=90000;
  }
  if(typeof module!=='undefined'){module.exports={next,session,valid};return;}
  const f=root.FOCUS,box=document.getElementById('focus'),day=next(f.day);
  const rows=root.MARKET.filter(x=>f.watch.includes(x.c));
  const codes=f.signal.match(/(?:sz|sh|bj)\d{6}/g)||[];
  const focus=codes.length?root.MARKET.filter(x=>codes.includes(x.c)):rows;
  const pct=x=>(100*x).toFixed(2)+'%';
  const add=(parent,tag,text)=>{const n=document.createElement(tag);n.textContent=text;parent.append(n);return n;};
  const quotes=new Map();
  let last=0;
  function draw(){
    const now=Date.now(),state=session(day,now),expired=state==='已过期';
    box.replaceChildren();
    const top=add(box,'div','');top.className='panel-head';
    add(top,'h3',expired?'全市场策略 · 日线待更新，暂停判断':f.signal.startsWith('空仓')?'全市场策略 · 暂不开新仓':'全市场策略 · '+f.signal);
    add(top,'small',day+' · '+state);
    add(box,'p',f.day+' 收盘，'+f.total+' 只中 '+f.up+' 只上涨（'+pct(f.up/f.total)+'），平均涨跌 '+pct(f.mean)+'。');
    if(!expired){
      add(box,'p',f.signal+'。'+(f.up/f.total<=.4&&f.mean<0?'下一交易日收盘时，至少六成股票上涨，且涨幅第一的股票上个交易日表现高于平均，才可能触发试仓。':'先等市场走弱，再看次日回暖时谁领涨。')+' 盘中报价仅供观察，最早在信号确认后的下个开盘模拟执行。');
      add(box,'small',codes.length?'模型涉及的股票':'重点观察 · 当日逆势上涨、风险标记为零，按评分取前三。模型仍扫描全市场。');
      const list=add(box,'div','');list.className='focus-list';
      for(const x of focus){
        const row=add(list,'div',''),q=quotes.get(x.c);
        const detail=add(row,'button',x.n+' · '+x.sc+' 分','link');
        detail.onclick=()=>root.AnbeiDetail(x.c);
        add(row,'small',x.c.slice(2)+'　收盘 '+x.p.toFixed(2)+' 元');
        const fresh=valid(q,x.p,day,now);
        add(row,'span',fresh?q.price.toFixed(2)+' 元　'+pct(q.price/q.prev-1)+'　'+q.time.slice(8).match(/../g).join(':'):(state==='盘中'?'报价未核实，等待刷新':'暂无有效盘中报价'));
      }
    }
    add(box,'small','抗跌后领涨 v1.0.0 · 全市场回测 '+f.start+' 至 '+f.day+'，收益 '+pct(f.net)+'，最大回撤 '+pct(f.dd)+'。未读取个人持仓。页面打开时每 10 秒尝试获取腾讯行情，节假日不顺延。');
  }
  function tick(){
    if(document.hidden||!box.getClientRects().length)return;
    draw();
    if(session(day,Date.now())!=='盘中'||Date.now()-last<10000)return;
    last=Date.now();
    for(const x of focus)root.WorkbenchPlan.fetchLive(x.c,q=>{quotes.set(x.c,q);draw();});
  }
  new IntersectionObserver(tick).observe(box);
  setInterval(tick,5000);document.addEventListener('visibilitychange',tick);tick();
})(globalThis);

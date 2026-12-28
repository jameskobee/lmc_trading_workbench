(function(){
  const cn=ms=>new Date(ms+28800000).toISOString(),day=ms=>cn(ms).slice(0,10);
  function phase(ms){
    const s=cn(ms),h=s.slice(11,16);
    if([0,6].includes(new Date(s).getUTCDay())||h<'09:30')return '休市';
    if(h>='15:00')return '收盘';
    if(h>='11:30'&&h<'13:00')return '午休';
    return '盘中';
  }
  function fresh(t,now){
    if(!/^\d{14}$/.test(t))return false;
    const ms=Date.parse(t.slice(0,4)+'-'+t.slice(4,6)+'-'+t.slice(6,8)+'T'+t.slice(8,10)+':'+t.slice(10,12)+':'+t.slice(12)+'+08:00');
    if(!Number.isFinite(ms)||day(ms)!==day(now)||ms>now)return false;
    return phase(now)==='盘中'?now-ms<=90000&&phase(ms)==='盘中':
      phase(now)==='收盘'&&t.slice(8,12)>='1500';
  }
  function estimate(parts,rows,price,prev,vcp,vr){
    const a=rows.filter(Boolean).map(v=>v[3]);
    if(!parts||a.length<250||a.at(-1)!==Math.round(prev*100)||!rows.at(-1))return null;
    const p=Math.round(price*100);
    const ma=n=>(a.slice(1-n).reduce((s,v)=>s+v,0)+p)/n;
    const m=ma(20),b=ma(60);
    const high=p>=Math.max(...a.slice(-249))?10:p>=Math.max(...a.slice(-119))?7:0;
    const trend=(p>m&&m>b&&b>ma(120)?8:p>m&&p>b?4:0)+(p>a.at(-20)?7:0);
    const penalty=5*((p<m)+(p>1.5*a.at(-20))+(p>3*a.at(-250)));
    const v=parts[0]+high+(vcp?10:0)+parts[2]+trend+parts[4]+parts[5]-penalty-(vr>2.5?5:0);
    return Math.round(Math.max(0,Math.min(100,v)));
  }
  if(typeof module!=='undefined'){module.exports={fresh,estimate,phase};return;}
  const cat=window.Q_CATALOG,base=cat.dates.at(-1),market=new Map(MARKET.map(x=>[x.c,x]));
  const next=new Date(base+'T00:00:00Z');
  do{next.setUTCDate(next.getUTCDate()+1);}while([0,6].includes(next.getUTCDay()));
  const expected=next.toISOString().slice(0,10);
  const data=new Map(),shards=new Map(),bar=document.getElementById('liveStatus');
  function history(code){
    const id=cat.codes[code];
    if(!shards.has(id)){
      if(shards.size>=8)shards.delete(shards.keys().next().value);
      shards.set(id,fetch('quant-bars/'+id+'.bin?v='+cat.revisions[id]).then(r=>new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).json()).catch(()=>{shards.delete(id);return {};}));
    }
    return shards.get(id).then(x=>x[code]);
  }
  function request(codes){
    const sc=document.createElement('script');
    let finished=false;
    function done(ok){
      if(finished)return;
      finished=true;clearTimeout(timer);sc.remove();
      for(const code of codes){
        const p=String(window['v_'+code]||'').split('~');
        if(!ok||p[2]!==code.slice(2)||!fresh(p[30],Date.now())||!(+p[3]>0&&+p[4]>0))continue;
        const q={price:+p[3],prev:+p[4],open:+p[5],high:+p[33],low:+p[34],pct:(p[3]/p[4]-1)*100,time:p[30],turnover:+p[38],volRatio:+p[49],amount:+p[37]};
        data.set(code,q);
        if(day(Date.now())===expected&&base===WB_SCORES.history.at(-1).day&&WB_SCORES.version==='1.0.0'){
          history(code).then(part=>{
            if(part&&data.get(code)===q){
              const x=market.get(code),parts=WB_SCORES.parts[code]?.slice();
              if(parts){
                q.score=estimate(parts,part,q.price,q.prev,x.vc,x.vr);
              }
              paint();
            }
          });
        }
      }
      paint();
    }
    const timer=setTimeout(()=>done(false),8000);
    sc.onload=()=>done(true);sc.onerror=()=>done(false);
    sc.charset='gbk';sc.src='https://qt.gtimg.cn/q='+codes.join(',')+'&_='+Date.now();
    document.head.appendChild(sc);
  }
  const nodes=()=>Array.from(document.querySelectorAll('.card[data-code],.mini-pick[data-code],.sr-card[data-code],#drawer.open #drawerContent[data-code]')).filter(el=>market.has(el.dataset.code)&&el.getClientRects().length);
  function paint(){
    const now=Date.now(),times=[];
    for(const el of nodes()){
      const code=el.dataset.code,x=market.get(code),v=data.get(code),q=v&&fresh(v.time,now)?v:null;
      const num=q?q.price:x.p,change=q?q.pct:x.ch;
      const price=num.toFixed(2),pct=(change>0?'+':'')+change.toFixed(2)+'%',tone=change>0?'up':change<0?'down':'flat';
      const stamp=q?q.time.slice(8).match(/../g).join(':'):(WB_SCORES.history.at(-1).stale?.[code]||base);
      if(q)times.push(stamp);
      const score=q?.score!=null?'估 '+q.score:x.sc;
      const key=code+stamp+price+score;
      if(el.dataset.paint===key)continue;
      el.dataset.paint=key;
      const find=s=>el.querySelector(s);
      if(el.matches('.sr-card')){
        find('.sr-score').firstChild.nodeValue=score;
        let row=find('.quote-line');
        if(!row){row=document.createElement('div');find('.sr-name').after(row);}
        row.className='quote-line '+tone;row.textContent=price+' 元　'+pct+'　'+stamp;
      }else if(el.id==='drawerContent'){
        const h=find('.dh-price');h.className='dh-price '+tone;h.firstChild.nodeValue=price+' ';h.querySelector('span').textContent=pct+' · '+stamp;
        find('.dh-score b').textContent=score;
        find('.dh-score span').textContent=q?.score!=null?'盘中估分 · 下方为收盘分解':'收盘分 · '+(WB_SCORES.history.at(-1).stale?.[code]||base);
        const plan=window.WorkbenchPlan;
        if(plan.state.code===code){plan.state.live=q;plan.render();}
      }else{
        const mini=el.matches('.mini-pick'),cells=el.querySelectorAll(':scope > b');
        const changeEl=mini?cells[1]:find('.card-price .c');
        (mini?cells[0]:find('.card-price .p')).textContent=price;
        changeEl.className=(mini?'':'c ')+tone;changeEl.textContent=pct;
        (mini?cells[2]:find('.score-big')).textContent=score;
        if(!mini)find('.score-lbl').textContent=stamp;
        else find('small').textContent=code.toUpperCase()+' · '+stamp;
      }
    }
    bar.textContent=(times.length?'最新报价 '+times.sort().at(-1):'显示收盘快照')+'　·　正式评分 '+base+'　·　'+phase(now);
  }
  let busy=0;
  const seen=new Map();
  function tick(force=false){
    if(document.hidden)return;
    paint();
    const now=Date.now();
    if(now<busy||phase(now)==='休市'||phase(now)==='午休'||day(now)<=base)return;
    const codes=[...new Set([...(window.Paper?.visible()||[]),...nodes().filter(el=>{const r=el.getBoundingClientRect();return r.top<innerHeight+100&&r.bottom>-100;}).map(el=>el.dataset.code)])].filter(c=>force||now-(seen.get(c)||0)>=30000).slice(0,40);
    if(!codes.length)return;
    busy=now+1500;codes.forEach(c=>seen.set(c,now));request(codes);
  }
  window.PaperQuotes={get(code){
    const q=data.get(code),now=Date.now();
    return q&&fresh(q.time,now)?q:null;
  },phase:()=>phase(Date.now()),today:()=>day(Date.now()),refresh:()=>tick(true)};
  document.getElementById('liveRefresh').onclick=()=>{
    tick(true);
    bar.textContent+=' · 已检查 '+cn(Date.now()).slice(11,19);
  };
  setInterval(async()=>{
    if(document.hidden||day(Date.now())<=base)return;
    try{
      const res=await fetch('focus-data.js',{cache:'no-store'});
      const latest=JSON.parse((await res.text()).split('=')[1].trim().replace(/;$/,''));
      if(latest.day>base){
        const btn=document.getElementById('liveRefresh');
        btn.textContent='载入 '+latest.day+' 新收盘数据';
        btn.onclick=()=>location.reload();
      }
    }catch{}
  },120000);
  document.addEventListener('visibilitychange',()=>tick());
  window.addEventListener('stock-open',()=>tick());
  setInterval(tick,2000);tick();
})();

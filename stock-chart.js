(() => {
  function aggregate(rows,period){
    const values=[];
    for(const row of rows){
      const d=new Date(row.date+'T00:00Z');
      d.setUTCDate(d.getUTCDate()-(d.getUTCDay()+6)%7);
      const key=period==='周'?d.toISOString().slice(0,10):period==='月'?row.date.slice(0,7):row.date;
      const prev=values.at(-1);
      if(prev?.key===key){
        prev.h=Math.max(row.h,prev.h);prev.l=Math.min(row.l,prev.l);
        prev.c=row.c;prev.date=row.date;prev.v+=row.v;
      }else values.push({...row,key});
    }
    let fast=values[0]?.c,slow=fast,signal=0;
    for(const [i,b] of values.entries()){
      fast+=(b.c-fast)*2/13;slow+=(b.c-slow)*2/27;
      b.dif=fast-slow;signal+=(b.dif-signal)*.2;b.dea=signal;b.macd=2*(b.dif-signal);
      b.ma=[5,10,20].map(n=>i+1<n?null:values.slice(i+1-n,i+1).reduce((s,x)=>s+x.c,0)/n);
      b.pct=i?(b.c/values[i-1].c-1)*100:null;
    }
    return values;
  }
  if(typeof module!=='undefined'){module.exports={aggregate};return;}
  async function mount(el,code){
    let raw;
    try{raw=await Candles.load(code);}catch{}
    if(!raw?.length){el.textContent='缺少有效日线';return;}
    if(!el.isConnected)return;
    const $=s=>el.querySelector(s),fmt=n=>n==null?'—':n.toFixed(2);
    let period='日',count=60,end=raw.length,source='工作台日线 · 腾讯优先，新浪备用 · 复权口径可能不同',volume=false;
    el.innerHTML='<div class="k-tools">'+['日','周','月'].map(p=>'<button data-kp="'+p+'">'+p+' K</button>').join('')+
      '<button data-zoom="1" aria-label="放大">＋</button><button data-zoom="-1" aria-label="缩小">−</button>'+
      '<button data-all>全部</button><button data-ind>MACD</button></div>'+
      '<div class="k-quote"></div><div class="k-legend"></div><div class="k-graph" tabindex="0" aria-label="左右键查看行情"></div>'+
      '<input type="range" aria-label="移动历史窗口"><small></small>'+
      '<form class="k-more"><input aria-label="日线起点" type="date" min="1991-01-01" max="'+raw.at(-1).date+'" value="'+raw[0].date+'" required>'+
      '<button>加载历史量价</button><span role="status"></span></form>';
    const graph=$('.k-graph'), slider=$('[type=range]'), colors=['var(--amber)','var(--blue)','var(--violet)'];
    let series=aggregate(raw,period);
    function draw(){
      const size=Math.min(count,series.length);
      end=Math.min(series.length,Math.max(size,end));
      slider.min=size;slider.max=series.length;slider.value=end;slider.disabled=size===series.length;
      const rows=series.slice(end-size,end);
      el.querySelectorAll('[data-kp]').forEach(b=>b.classList.toggle('chosen',b.dataset.kp===period));
      $('[data-ind]').textContent=volume?'成交量':'MACD';
      $('[data-ind]').disabled=!raw[0].v;
      const w=Math.max(245,graph.clientWidth-54), dx=w/size;
      const prices=rows.flatMap(b=>[b.l,b.h,...b.ma.filter(Boolean)]);
      const hi=Math.max(...prices),lo=Math.min(...prices),y=p=>12+175*(hi-p)/(hi-lo||1),x=i=>dx*(i+.5);
      const amp=Math.max(.00001,...rows.flatMap(b=>[Math.abs(b.macd),Math.abs(b.dif),Math.abs(b.dea)]));
      const vmax=volume?Math.max(...rows.map(b=>b.v)):1;
      const line=(shape,color,width=1)=>'<path d="'+shape+'" fill="none" stroke="'+color+'" stroke-width="'+width+'"/>';
      const label=(x,y,s)=>'<text x="'+x+'" y="'+y+'" fill="var(--dim)" font-size="11">'+s+'</text>';
      let svg='';
      for(let i=0;i<=4;i++){
        const p=hi-(hi-lo)*i/4;
        svg+=line('M0 '+y(p)+'H'+w,'var(--edge)')+label(w+5,y(p)+4,fmt(p));
      }
      const zero=volume?267:234;
      svg+=line('M0 '+zero+'H'+w,'var(--edge)')+label(w+5,zero+3,'0');
      if(!volume)svg+=label(w+5,209,fmt(amp));
      const bar=(i,a,b,color)=>'<rect x="'+(x(i)-dx*.32)+'" y="'+Math.min(a,b)+'" width="'+Math.max(.5,dx*.64)+'" height="'+Math.max(1,Math.abs(b-a))+'" fill="'+color+'"/>';
      rows.forEach((b,i)=>{
        const color=b.c>=b.o?'var(--up)':'var(--down)';
        svg+=line('M'+x(i)+' '+y(b.h)+'V'+y(b.l),color,Math.min(1,dx)) +bar(i,y(b.o),y(b.c),color);
        svg+=volume?bar(i,zero,zero-60*b.v/vmax,color):bar(i,zero,zero-b.macd*30/amp,b.macd>=0?'var(--up)':'var(--down)');
      });
      function plot(value,color){
        const points=rows.map((b,i)=>value(b)==null?'':x(i)+' '+value(b)).filter(Boolean);
        if(points.length)svg+=line('M'+points.join('L'),color,1.4);
      }
      colors.forEach((color,j)=>plot(b=>b.ma[j]==null?null:y(b.ma[j]),color));
      if(!volume)['dif','dea'].forEach((k,j)=>plot(b=>zero-b[k]*30/amp,colors[j]));
      svg+=label(0,284,rows[0].date)+label(w-62,284,rows.at(-1).date);
      graph.innerHTML='<svg viewBox="0 0 '+(w+54)+' 290" width="100%" height="290" preserveAspectRatio="none">'+svg+
        '<path class="k-cross" stroke="var(--dim)" opacity=".7" stroke-dasharray="3 3"/></svg>';
      let cursor=size-1;
      function inspect(i){
        cursor=Math.max(0,Math.min(size-1,i));
        const b=rows[cursor];
        $('.k-cross').setAttribute('d','M'+x(cursor)+' 0V267M0 '+y(b.c)+'H'+w);
        $('.k-quote').innerHTML='<b>'+b.date+'</b>　开 '+fmt(b.o)+'　高 '+fmt(b.h)+'　低 '+fmt(b.l)+'　收 '+fmt(b.c)+
          '　<span class="'+(b.pct>=0?'up':'down')+'">'+(b.pct==null?'—':fmt(b.pct)+'%')+'</span>';
        $('.k-legend').innerHTML=b.ma.map((n,j)=>'<span style="color:'+colors[j]+'">MA'+[5,10,20][j]+' '+fmt(n)+'</span>').join('　')+
          '　'+(volume?'量 '+Math.round(b.v).toLocaleString():'DIF '+fmt(b.dif)+'　DEA '+fmt(b.dea)+'　MACD '+fmt(b.macd));
      }
      inspect(cursor);
      graph.onpointerdown=graph.onpointermove=e=>{
        const r=graph.getBoundingClientRect();
        inspect(Math.floor((e.clientX-r.left)*(w+54)/r.width/dx));
      };
      graph.onkeydown=e=>{if(['ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();inspect(cursor+(e.key==='ArrowLeft'?-1:1));}};
      $('small').textContent=source+' · 截至 '+raw.at(-1).date+' · '+size+' / '+series.length+' 根'+(period==='日'?'':' · 首尾周期可能不完整');
    }
    slider.oninput=()=>{end=+slider.value;draw();};
    $('.k-tools').onclick=e=>{
      const d=e.target.dataset;
      if(d.kp){period=d.kp;series=aggregate(raw,period);end=series.length;count=60;}
      if(d.zoom)count=Math.max(12,Math.round(Math.min(count,series.length)*(+d.zoom>0?.65:1.6)));
      if(d.all!=null)count=series.length;
      if(d.ind!=null)volume=!volume;
      draw();
    };
    $('.k-more').onsubmit=async e=>{
      e.preventDefault();
      const status=$('[role=status]'),button=$('.k-more button');
      button.disabled=true;status.textContent='核验中…';
      try{
        const a=$('[type=date]').value,b=Q_CATALOG.dates.at(-1);
        const data=await WBHistory.get([code],a,b);
        const next=data.bars[code].map((r,i)=>r&&{date:data.dates[i],o:r[0]/100,h:r[1]/100,l:r[2]/100,c:r[3]/100,v:r[4]}).filter(r=>r&&r.date>=a);
        if(!el.isConnected)return;
        if(next.at(-1)?.date!==raw.at(-1).date||Math.abs(next.at(-1).c-raw.at(-1).c)>.011)throw Error('末日收盘不一致');
        raw=next;source=data.source;volume=true;series=aggregate(raw,period);end=series.length;draw();status.textContent='';
      }catch(err){status.textContent=err.message+'，保留原图';}
      finally{button.disabled=false;}
    };
    draw();
  }
  window.StockChart={mount};
})();

(() => {
  const root=new URL('.',document.currentScript.src), cache=new Map();
  async function load(code,end){
    const q=window.Q_CATALOG, id=q.codes[code];
    if(id==null) throw Error('未收录');
    if(!cache.has(id)){
      const task=fetch(new URL('quant-bars/'+id+'.bin?v='+q.revisions[id],root))
        .then(r=>new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).json())
        .catch(e=>{cache.delete(id);throw e});
      cache.set(id,task);
    }
    const data=await cache.get(id);
    return data[code].map((r,i)=>r&&({date:q.dates[i],o:r[0]/100,h:r[1]/100,l:r[2]/100,c:r[3]/100}))
      .filter(b=>b&&b.l>0&&b.o>0&&b.c>0&&(!end||b.date<=end));
  }
  function svg(rows,w,h,cls=''){
    if(!rows.length)return '暂无日K';
    const min=Math.min(...rows.map(b=>b.l)), max=Math.max(...rows.map(b=>b.h));
    const axis=h>=100?48:0, dx=(w-axis)/rows.length;
    const y=v=>5+(max-v)*(h-10)/(max-min||1);
    let out='<svg class="'+cls+'" width="100%" height="'+h+'" viewBox="0 0 '+w+' '+h+'" preserveAspectRatio="none" aria-label="日K线">';
    if(axis)for(let i=0;i<3;i++){
      const v=max-(max-min)*i/2;
      out+='<path stroke="#8595aa" opacity=".22" d="M0 '+y(v)+'H'+(w-axis)+'"/><text x="'+(w-axis+3)+'" y="'+Math.min(h-2,y(v)+5)+'" fill="#8293a9" font-size="12">'+v.toFixed(2)+'</text>';
    }
    rows.forEach(({date,o,h:high,l,c},i)=>{
      const x=dx*(i+.5),color=c>=o?'#e34b51':'#0b9e78';
      out+='<g fill="'+color+'"><title>'+String(date).replace(/[^0-9-]/g,'')+' 开 '+o+' 高 '+high+' 低 '+l+' 收 '+c+'</title><path stroke="'+color+'" d="M'+x+' '+y(high)+'V'+y(l)+'"/><rect x="'+(x-dx*.34)+'" y="'+y(Math.max(o,c))+'" width="'+dx*.68+'" height="'+Math.max(1,Math.abs(y(o)-y(c)))+'"/></g>';
    });
    return out+'</svg>';
  }
  const observer=new IntersectionObserver(entries=>entries.forEach(async({target:t,isIntersecting})=>{
    if(!isIntersecting)return;
    observer.unobserve(t);
    try{
      const {code,end,count,w,h}=t.dataset;
      const rows=(await load(code,end)).slice(-Number(count));
      t.innerHTML=svg(rows,+w,+h,t.className);
      t.title='日K截至 '+rows.at(-1).date;
    }catch{t.textContent='暂无日K'}
  }));
  function watch(node){
    if(node.nodeType!==1)return;
    if(node.matches('[data-candle]'))observer.observe(node);
    node.querySelectorAll('[data-candle]').forEach(t=>observer.observe(t));
  }
  new MutationObserver(list=>list.forEach(r=>r.addedNodes.forEach(watch))).observe(document.documentElement,{subtree:true,childList:true});
  function slot(code,count,w,h,end='',cls=''){
    if(!/^(sh|sz|bj)\d{6}$/.test(code))return '暂无日K';
    return '<span data-candle class="'+cls+'" data-code="'+code+'" data-count="'+count+'" data-w="'+w+'" data-h="'+h+'" data-end="'+String(end).replace(/[^0-9-]/g,'')+'">日K…</span>';
  }
  window.Candles={load,svg,slot};
})();

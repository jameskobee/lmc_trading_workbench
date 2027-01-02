// 运行时、行情与策略均在浏览器 Worker 内使用，不把策略发给服务端。
importScripts('history.js');
let runtime;
function progress(text){ postMessage({status:text}); }
async function loadEngine(){
  const indexURL=new URL('pyodide-0.27.7/',self.location.href).href;
  importScripts(indexURL+'pyodide.js');
  const py=await loadPyodide({indexURL,fullStdLib:false});
  const res=await fetch('quant-engine.txt',{cache:'no-cache'});
  if(!res.ok)throw Error('策略引擎加载失败');
  py.runPython(await res.text());
  return py;
}
const cache=new Map();
async function shard(id,revision){
  if(cache.has(id))return cache.get(id);
  const res=await fetch('quant-bars/'+id+'.bin?v='+revision);
  if(!res.ok)throw Error('无法获取行情分片 '+id);
  const data=await new Response(res.body.pipeThrough(new DecompressionStream('gzip'))).json();
  if(cache.size>=12)cache.delete(cache.keys().next().value);
  cache.set(id,data);
  return data;
}
self.onmessage=async({data:{req,catalog}})=>{
  try {
    if(!runtime){progress('正在加载 Python 运行时…');runtime=loadEngine();}
    const py=await runtime;
    progress('正在准备日线…');
    const remote=req.extended?await WBHistory.get(req.pool,req.start,req.end,progress):null;
    const {dates,benchmark}=remote||catalog;
    const selected=dates.filter(d=>d>=req.start&&d<=req.end);
    if(selected.length<(req.batch?6:2))throw Error('交易日不足');
    const ranges=req.batch?[0,1,2].map(i=>({start:selected[Math.floor(i*selected.length/3)],end:selected[Math.floor((i+1)*selected.length/3)-1]})):
      [{start:selected[0],end:selected.at(-1)}];
    const wanted=new Set(req.pool);
    const ids=[...new Set(req.pool.map(c=>catalog.codes[c]))];
    const load=py.globals.get('load_part');
    try{
      load('');
      if(remote)load(JSON.stringify(remote.bars));
      else for(let start=0;start<ids.length;start+=4){
        progress('准备行情分片 '+(start+1)+' / '+ids.length);
        const parts=await Promise.all(ids.slice(start,start+4).map(id=>shard(id,catalog.revisions[id])));
        for(const part of parts) load(JSON.stringify(Object.fromEntries(Object.entries(part).filter(([c])=>wanted.has(c)))));
      }
    }finally{load.destroy();}
    progress('正在执行策略…');
    const simulate=py.globals.get('simulate');
    try{
      const results=[];
      for(const range of ranges){
        const payload=JSON.stringify({...req,...range,dates,benchmarkSeries:benchmark});
        const value=JSON.parse(simulate(payload));
        if(value.error){postMessage(value);return;}
        results.push(value);
      }
      postMessage({results,ranges,source:remote?.source||'工作台日线 · 腾讯优先，新浪备用'});
    }finally{simulate.destroy();}
  }catch(e){runtime=null;postMessage({error:String(e.message||e).slice(-600)});}
};

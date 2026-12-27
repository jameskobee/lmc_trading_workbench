// 运行时、行情与策略均在浏览器 Worker 内使用，不把策略发给服务端。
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
    const bars=Object.fromEntries(req.pool.map(c=>[c,null]));
    const ids=[...new Set(req.pool.map(c=>catalog.codes[c]))];
    for(const id of ids){
      const part=await shard(id,catalog.revisions[id]);
      for(const c of req.pool)if(catalog.codes[c]===id)bars[c]=part[c];
    }
    progress('正在执行策略…');
    const simulate=py.globals.get('simulate');
    try{
      const results=[];
      for(const range of req.ranges){
        const payload=JSON.stringify({...req,...range,bars,dates:catalog.dates,benchmarkSeries:catalog.benchmark});
        const value=JSON.parse(simulate(payload));
        if(value.error){postMessage(value);return;}
        results.push(value);
      }
      postMessage({results});
    }finally{simulate.destroy();}
  }catch(e){runtime=null;postMessage({error:String(e.message||e).slice(-600)});}
};

self.window=self;
importScripts('quant-catalog.js','system-v1.js');
let bars={},days;
onmessage=async({data:{params,start,end,day}})=>{
 try{
   const q=self.Q_CATALOG;
   if(q.dates.at(-1)!==day)throw Error('数据日期冲突，请刷新');
   if(!days){
     for(let i=0;i<q.revisions.length;i++){
       const rev=q.revisions[i],r=await fetch('quant-bars/'+i+'.bin?v='+rev);
       if(!r.ok)throw Error('日线加载失败');
       const bytes=await r.arrayBuffer();
       const digest=new Uint8Array(await crypto.subtle.digest('SHA-256',bytes));
       if(Array.from(digest.slice(0,8),v=>v.toString(16).padStart(2,'0')).join('')!==rev)throw Error('日线版本不符');
       Object.assign(bars,await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).json());
       postMessage({progress:(i+1)+' / '+q.revisions.length});
     }
     days=DailySystem.frames(q,bars);
   }
   const range=days.filter(f=>f.day>=start&&f.day<=end);
   if(range.length<2)throw Error('至少选择两个可用交易日');
   const results=[DailySystem.base,params].map(p=>{
     const rows=DailySystem.run(range,bars,p);
     return {stats:DailySystem.stats(rows),rows:rows.map((r,i)=>({...r,pool:range[i].rank.map(x=>x.code)}))};
   });
   postMessage({results});
 }catch(e){postMessage({error:e.message})}
};

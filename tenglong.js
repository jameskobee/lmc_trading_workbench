const TL=(()=>{
 const url='https://push2his.eastmoney.com/api/qt/stock/trends2/get?secid=1.603158&ndays=5&fields1=f1,f2,f3,f4,f5,f6,f7,f8&fields2=f51,f52,f53,f54,f55,f56,f57,f58';
 const mean=a=>a.reduce((s,x)=>s+x,0)/a.length;
 function parse(raw){
  if(raw.data?.code!=='603158')throw Error('代码异常');
  const days={};
  for(const line of raw.data.trends){
   const [date,o,c,h,l,v,amount,avg]=line.split(','),day=date.slice(0,10),t=date.slice(11);
   if(!/^\d{4}-\d\d-\d\d \d\d:\d\d$/.test(date)||t>'15:00'||t<'09:30')continue;
   if(!(+c>0&&+avg>0&&+v>=0&&+h>=+c&&+l<=+c&&+l>0))throw Error('行情异常');
   (days[day]??=[]).push({date,t,o:+o,c:+c,h:+h,l:+l,v:+v,avg:+avg});
  }
  return Object.values(days);
 }
 function group(rows,n){
  if(n===1)return rows;
  const out=[];
  for(let i=1;i+n<=rows.length;i+=n){
   const r=rows.slice(i,i+n),b=r.at(-1);
   out.push({...b,o:i===1?rows[0].c:r[0].o,h:Math.max(...r.map(x=>x.h),i===1?rows[0].c:0),l:Math.min(...r.map(x=>x.l),i===1?rows[0].c:Infinity),v:r.reduce((s,x)=>s+x.v,i===1?rows[0].v:0)});
  }
  return out;
 }
 function indicators(rows){
  let fast=rows[0]?.c,slow=fast,dea=0;
  return rows.map((b,i)=>{
   fast+=(b.c-fast)*2/13;slow+=(b.c-slow)*2/27;dea+=(fast-slow-dea)*.2;
   const a=rows.slice(Math.max(0,i-19),i+1),m=mean(a.map(x=>x.c)),sd=Math.sqrt(mean(a.map(x=>(x.c-m)**2)));
   const dif=a.slice(-15).slice(1).map((x,j)=>x.c-a.slice(-15)[j].c);
   const total=dif.reduce((s,x)=>s+Math.abs(x),0);
   return {...b,macd:2*(fast-slow-dea),rsi:total?100*dif.reduce((s,x)=>s+Math.max(x,0),0)/total:50,up:m+2*sd,down:m-2*sd};
  });
 }
 function signal(a){
  if(a.length<7)return '等待';
  const b=a.at(-1),p=a.at(-2),r=a.slice(-7,-1),low=Math.min(...r.map(x=>x.l)),high=Math.max(...r.map(x=>x.h));
  if(b.v<mean(r.map(x=>x.v)))return '等待';
  if(b.c<low&&b.c<b.avg)return '跌破预警';
  if(b.t>='14:45')return '等待';
  if(p.l===low&&p.c<p.avg*.995&&b.c>p.h&&b.macd>p.macd)return '正T观察';
  if(p.h===high&&p.c>p.avg*1.005&&b.c<p.l&&b.macd<p.macd)return '反T观察';
  return '等待';
 }
 function complete(rows){
  return rows.length>0&&rows.every(({t,o,date},i)=>{
   const minutes=570+i+(i>120?90:0);
   return o>0&&date.startsWith(rows[0].date.slice(0,10))&&t===String(Math.floor(minutes/60)).padStart(2,'0')+':'+String(minutes%60).padStart(2,'0');
  });
 }
 function live(rows,now=Date.now()){
  const stamp=Date.parse(rows.at(-1)?.date.replace(' ','T')+':00+08:00');
  return complete(rows)&&now>=stamp&&now-stamp<180000;
 }
 function four(rows){
  const a=rows.slice(-16),b=a.at(-1);
  if(a.length!==16||a.some((x,i)=>x.t!==(i===15?'15:00':'14:'+String(45+i))))return null;
  const vol=n=>a.slice(-n).reduce((s,x)=>s+x.v,0);
  if(!vol(15))return null;
  return [b.date.slice(5,10),a[0].c,a[11].c,b.c,(b.c-a[11].c).toFixed(2),vol(4),(100*vol(4)/vol(15)).toFixed(1)+'%'];
 }
 function tail(rows){
  const at=t=>rows.find(x=>x.t===t)?.c,b=rows.at(-1);
  if(b.t!=='15:00'||!at('14:30')||!at('14:55'))return null;
  return [b.date.slice(5,10),at('14:30'),at('14:55'),b.c,((b.c/at('14:30')-1)*100).toFixed(2)+'%',(100*rows.slice(-30).reduce((s,x)=>s+x.v,0)/rows.reduce((s,x)=>s+x.v,0)).toFixed(1)+'%',b.avg];
 }
 return {url,parse,group,indicators,signal,complete,live,four,tail};
})();
if(typeof module!=='undefined')module.exports=TL;

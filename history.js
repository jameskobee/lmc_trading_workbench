// Shared by the chart and the backtest worker. Do not splice providers within a run.
(() => {
  const iso=ms=>new Date(ms).toISOString().slice(0,10);
  const shift=(d,n)=>iso(Date.parse(d)+n*86400000);
  const local=['localhost','127.0.0.1'].includes(location.hostname);
  function check(day,row){
    const [o,h,l,c,v]=row;
    if(!/^\d{4}-\d\d-\d\d$/.test(day)||iso(Date.parse(day))!==day||row.length!==5||
        !row.every(Number.isFinite)||v<=0||l<=0||l>Math.min(o,c)||h<Math.max(o,c))
      throw Error('日线异常 '+day);
    return [...row.slice(0,4).map(x=>Math.round(x*100)),v];
  }
  async function ths(codes,start,end){
    const r=await fetch('/api/history',{method:'POST',headers:{'Content-Type':'application/json','X-WB-Research':'1'},
      body:JSON.stringify({codes,start,end}),signal:AbortSignal.timeout(25000)});
    if(!r.ok)throw Error('同花顺接口不可用');
    return r.json();
  }
  async function publicBars(code,start,end){
    const all={};
    for(let a=start;a<=end;){
      const b=[shift(a,720),end].sort()[0];
      const url='https://web.ifzq.gtimg.cn/appstock/app/fqkline/get?param='+[code,'day',a,b,640,'qfq'].join(',');
      const r=await fetch(url,{signal:AbortSignal.timeout(18000),referrerPolicy:'no-referrer'});
      if(!r.ok)throw Error('公开日线请求失败 '+code);
      const data=(await r.json()).data?.[code];
      const rows=code==='sh000001'?data?.day:data?.qfqday;
      if(!Array.isArray(rows))throw Error(code+' 无可核验的历史序列，请调整区间或股票池');
      for(const [day,o,c,h,l,v] of rows){
        if(day<a||day>b||+v===0)continue;
        const value=[+o,+h,+l,+c,+v];
        if(all[day]&&all[day].some((x,i)=>x!==value[i]))throw Error('复权衔接冲突 '+code);
        all[day]=value;
      }
      if(b===end)break;
      a=shift(b,-12);
    }
    return all;
  }
  async function get(codes,start,end,progress=()=>{}){
    if(!codes.length||codes.some(c=>!/^(sh|sz|bj)\d{6}$/.test(c))||start>=end)throw Error('请核对代码与日期');
    const from=shift(start,-90);
    const raw={};
    let index,source;
    if(local){
      try{
        index=(await ths(['sh000001'],from,end)).sh000001;
        for(let i=0;i<codes.length;i+=10){
          progress('同花顺历史日线 '+(i+1)+' / '+codes.length);
          Object.assign(raw,await ths(codes.slice(i,i+10),from,end));
        }
        source='同花顺扶摇 · 前复权 · 量为股';
      }catch{progress('同花顺不可用，改用腾讯公开前复权日线…');}
    }
    if(!source){
      index=await publicBars('sh000001',from,end);
      for(let i=0;i<codes.length;i+=3){
        progress('腾讯历史日线 '+(i+1)+' / '+codes.length);
        await Promise.all(codes.slice(i,i+3).map(async c=>{raw[c]=await publicBars(c,from,end);}));
      }
      source='腾讯公开日线 · 前复权 · 量为源单位';
    }
    const dates=Object.keys(index).sort();
    const selected=dates.filter(d=>d>=start&&d<=end);
    if(selected.length<2||selected[0]>shift(start,15)||selected.at(-1)<shift(end,-15)||
       dates.some((d,i)=>i&&d>shift(dates[i-1],15)))throw Error('上证交易日覆盖不足，已停止');
    const benchmark=dates.map(d=>check(d,index[d])[3]/100);
    const bars={};
    for(const code of codes){
      bars[code]=dates.map(d=>raw[code][d]?check(d,raw[code][d]):null);
      if(!selected.some(d=>raw[code][d]))throw Error(code+' 在所选区间缺少日线');
    }
    return {dates,benchmark,bars,source};
  }
  globalThis.WBHistory={get,check};
})();

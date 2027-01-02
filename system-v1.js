// Independent daily experiment. All accounting in fen.
(function(root){
 const base={version:'D1.0',breadth:60,weight:20,cost:10,stop:6,mode:'auto'};
 const mean=a=>a.reduce((s,x)=>s+x,0)/a.length;
 function frames(q,bars){
   const codes=Object.keys(bars).sort(),days=[];
   let leaders=[],weak=false;
   for(let i=4;i<q.dates.length;i++){
     const rows=new Map();
     for(const code of codes){
       const b=bars[code],five=b.slice(i-4,i+1);
       if(five.length!==5||!five.every(Boolean))continue;
       const price=b[i][3];
       rows.set(code,{code,r:price/b[i-1][3]-1,m:price/b[i-4][3]-1,ma:mean(five.map(x=>x[3]))});
     }
     const all=[...rows.values()],coverage=all.length/codes.length;
     const up=all.length?all.filter(x=>x.r>0).length/all.length:0;
     const avg=all.length?mean(all.map(x=>x.r)):0;
     const rank=leaders.map(c=>rows.get(c)).filter(Boolean).sort((a,b)=>b.r-a.r);
     days.push({i,day:q.dates[i],bench:q.benchmark[i],up,avg,coverage,weak,rank,complete:rank.length===leaders.length});
     weak=up<=.4&&avg<0;
     leaders=coverage<.95?[]:all.filter(x=>x.r>avg&&x.m>0).sort((a,b)=>b.m-a.m).slice(0,30).map(x=>x.code);
   }
   return days.slice(1);
 }
 function step(prev,f,bars,p=base){
   const {day,i,up,avg,coverage}=f;
   let {cash=10000000,pos=null,peak=10000000,order=null}=prev||{};
   pos=pos&&{...pos};
   let fill=null,note='无前日委托';
   const bar=c=>bars[c]?.[i];
   if(order){
     const {code,side,mode}=order,b=bar(code);
     if(!b||b[1]===b[2])note='缺行情或全天单价，未成交';
     else{
       const price=b[0],qty=pos?pos.qty:Math.floor(cash*p.weight/100/(price*100))*100;
       const gross=price*qty,fee=Math.round(gross*p.cost/10000);
       if(!qty)note='不足一手';
       else{
         fill={...order,price,qty,fee,signal:prev.day};
         if(side==='买入'){
           cash-=gross+fee;pos={code,qty,mode,cost:gross+fee,mark:price,since:day};
         }else{
           cash+=gross-fee;fill.pnl=gross-fee-pos.cost;pos=null;
         }
         note=side+' '+code;
       }
     }
   }
   const b=pos&&bar(pos.code);
   if(b)pos.mark=b[3];
   const equity=cash+(pos?pos.qty*pos.mark:0);
   peak=Math.max(peak,equity);
   const dd=1-equity/peak;
   const mode=f.weak?'修复':'延续',leader=f.rank[0];
   let reason,next=null;
   if(pos){
     const seq=bars[pos.code]?.slice(i-4,i+1);
     if(order?.side==='卖出'&&!fill){next=order;reason='退出未成交，续挂'}
     else if(!b)reason='持仓缺价，沿用前值';
     else if(pos.mark*pos.qty<=pos.cost*(1-p.stop/100)||dd>=.1||
       (seq.length===5&&seq.every(Boolean)&&pos.mark<mean(seq.map(x=>x[3])))){
       reason=dd>=.1?'账户回撤达10%':pos.mark*pos.qty<=pos.cost*(1-p.stop/100)?'持仓止损':'跌破五日线';
       next={code:pos.code,side:'卖出',mode:pos.mode};
     }else reason='持有，未触发退出';
   }else if(dd>=.1)reason='回撤停机，等待复核';
   else if(coverage<.95||!f.complete)reason='行情覆盖不足';
   else if(up<p.breadth/100||avg<=0)reason='市场广度或均值未达标';
   else if(p.mode!=='auto'&&p.mode!==mode)reason='环境不匹配';
   else if(!leader||leader.r<=0)reason='无有效领涨股';
   else{
     reason=mode+'确认，昨日强势池今日领涨';
     next={code:leader.code,side:'买入',mode};
   }
   return {day,cash,pos,peak,equity,dd,fill,note,reason,order:next,mode,up,avg,coverage,bench:f.bench};
 }
 function run(days,bars,p=base){
   const rows=[];
   for(const f of days)rows.push(step(rows.at(-1),f,bars,p));
   return rows;
 }
 function stats(rows){
   const closed=rows.filter(r=>r.fill?.pnl!=null),wins=closed.filter(r=>r.fill.pnl>0);
   return {net:rows.at(-1).equity/1e7-1,dd:Math.max(...rows.map(r=>r.dd)),n:closed.length,
     win:closed.length?wins.length/closed.length:null,bench:rows.at(-1).bench/rows[0].bench-1,
     cost:rows.reduce((s,r)=>s+(r.fill?.fee||0),0)/100};
 }
 root.DailySystem={base,frames,run,step,stats};
})(typeof module==='object'?module.exports:window);

(function lab(){
const {daily,runs,initial}=window.PARAM_LAB
const $=id=>document.getElementById(id), pct=x=>(100*x).toFixed(2)+'%', sum=a=>a.reduce((x,y)=>x+y,0)
const day=$('labDay'),period=$('labPeriod')
daily.forEach((d,i)=>day.add(new Option(d.day,i)))
day.selectedIndex=daily.length-1
function showDay(){
 const i=+day.value,d=daily[i],events=window.INTRADAY.events.filter(e=>e.day===d.day&&e.ok&&Number.isFinite(e.breadth))
 const high=Math.max(...events.map(e=>e.breadth))
 const b=events.length?`B 账户有效采样 ${events.length} 次，最高 ${pct(high)}，${high<.6?'距 60% 差 '+((.6-high)*100).toFixed(2)+' 个百分点。':'曾达到 60%。'}<br>${[50,55,60,65].map(t=>`${t}% 通过 ${events.filter(e=>e.breadth>=t/100).length} 次`).join('　')}。仅统计市场条件，无法据此推算成交。`:'当天没有有效盘中采样。'
 const orders=runs.filter(r=>r.mode==='60').map(r=>{let x=r.full[i];return x.order?`待${x.order.side} ${x.order.name}`:x.held?'持仓':'空仓'})
 const labels=['上涨占比','回暖幅度','大涨占比','昨日大涨股翻红','连续大涨','行业上涨','昨日强股翻红','指数量能']
 $('labCase').innerHTML=`<article><h3>收盘上涨占比 ${pct(d.breadth)}　${d.delta>=0?'+':''}${(100*d.delta).toFixed(2)} 个百分点</h3><p>${b}</p>
 <h4>昨日评分前 30，按今天涨幅展示前 5 名</h4>
 ${d.leaders.map(([n,c,v,a,r])=>`<div class="lrow"><button class="link" data-dstock="${c}">${n}</button><span>${pct(v)}</span><span>${[!a&&'未入抗跌名单',r&&'风险标记',v<=0&&'未上涨'].filter(Boolean).join(' · ')||'个股条件通过'}</span></div>`).join('')||'首日建立名单'}
 <p>全段回放 · 60% 门槛下，先看第一名 → <b>${orders[0]}</b>，先过滤 → <b>${orders[1]}</b>。待买卖指下个交易日尝试撮合。</p></article>
 <details><summary>市场情绪 ${sum(d.parts).toFixed(2)} / 100 · 查看八项得分</summary>
 ${labels.map((l,j)=>`<div class="lrow"><span>${l}</span><progress value="${d.parts[j]}" max="${j<4?15:10}"></progress><span>${d.parts[j].toFixed(2)} / ${j<4?15:10}</span></div>`).join('')}
 <p>各项比例限制在 0 至 1 后乘权重。回暖取 0.5 加上涨占比日差的两倍。用 ±9.5% 近似大涨大跌，大涨占比取两者中的大涨份额。昨日大涨股分别统计今日上涨和继续大涨比例。行业取至少 10 只股票的行业中均涨幅为正的比例。强股取昨日涨幅前 30。量能取指数成交量与昨日之比减 0.5。无样本按中性处理。</p></details>`
}
function stats(rows){
 let peak=initial,dd=0
 for(const x of rows){peak=Math.max(peak,x.value);dd=Math.max(dd,1-x.value/peak)}
 const count=s=>rows.filter(x=>x.fill?.side===s).length
 return `<td>${count('买入')} / ${count('卖出')}<br><b>${pct(rows.at(-1).value/initial-1)}</b> · ${pct(dd)}</td>`
}
function compare(){
 const p=period.selectedIndex,ds=p===2?daily.slice(20):p?daily.slice(0,20):daily
 const rows=r=>p===2?r.test:p?r.full.slice(0,20):r.full
 $('labTable').innerHTML=`<p>${ds[0].day} 至 ${ds.at(-1).day}，其中 ${ds.filter(d=>d.source==='replay').length} 日用历史行情补算评分。切换复盘日期只影响上方个案。</p>
 <table><thead><tr><th>市场条件</th><th>先看第一名</th><th>先过滤</th></tr></thead><tbody>${runs.filter(r=>!r.filtered).map(r=>`<tr class="${r.mode==='60'?'base':''}"><th>${({delta:'增 15 个百分点',mood:'情绪 60 分'})[r.mode]||r.mode+'%'}</th>${stats(rows(r))}${stats(rows(runs.find(x=>x.filtered&&x.mode===r.mode)))}</tr>`).join('')}</tbody></table>
 <p>上行显示买入次数 / 已平仓次数，下行显示含浮盈亏的累计收益率 · 最大回撤幅度。条件均含等号。左列只检查涨幅第一名，未通过就放弃。右列先排除不合格股票，再选涨幅最高者。</p>
 <p>后 10 日单独从空仓开始。滚动窗口采用当前样本和行业分类，存在幸存者偏差。交易次数有限，不宜据此调整实盘门槛。</p>`
}
day.onchange=showDay
period.onchange=compare
showDay()
compare()
})();

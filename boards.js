(() => {
  const {names,members,day,fetched}=window.WB_BOARDS;
  const valid=day===Q_CATALOG.dates.at(-1);
  const groups=new Map(), stocks=new Map(MARKET.map(x=>[x.c,x]));
  const labels=code=>(members[code]||[]).map(i=>names[i]||'');
  for(const x of MARKET){
    for(const name of labels(x.c).filter(Boolean)){
      if(!groups.has(name))groups.set(name,[]);
      groups.get(name).push(x);
    }
  }
  const industry=code=>names[members[code]?.[0]]||'未分类';
  function detail(code){
    const [sector,...concepts]=labels(code);
    const tag=name=>'<button type="button" class="board-tag" data-board-id="'+names.indexOf(name)+'">'+name+'</button>';
    return '<div class="board-detail">同花顺行业 '+(sector?tag(sector):'未分类')+
      ' <small>采集于 '+fetched+(valid?'':' · 旧分类')+'</small>'+
      '<details><summary>所属概念 · '+concepts.length+'　'+concepts.slice(0,3).join(' / ')+'</summary>'+
      concepts.map(tag).join('')+'</details></div>';
  }
  window.Boards={groups,names,stocks,labels,industry,detail,valid,fetched};
})();

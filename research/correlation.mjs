export function rollingCorrelation(prices,macro,window) {
  if (![30,60,90].includes(window)) throw new RangeError('Choose a 30, 60 or 90 observation window.');
  const observations=new Map(macro.map(row=>[row.observation_date,Number(row.value)]));
  const matched=prices.filter(row=>row.adjusted_close>0 && observations.has(row.traded_on) && Number.isFinite(observations.get(row.traded_on)))
    .sort((a,b)=>a.traded_on.localeCompare(b.traded_on));
  const changes=[];
  for (let index=1;index<matched.length;index++) {
    const current=matched[index],previous=matched[index-1];
    const gap=(Date.parse(current.traded_on)-Date.parse(previous.traded_on))/86400000;
    if (gap>7) {
      changes.push({date:current.traded_on,stock:null,macro:null});
      continue;
    }
    changes.push({date:current.traded_on,stock:Number(current.adjusted_close)/Number(previous.adjusted_close)-1,
      macro:observations.get(current.traded_on)-observations.get(previous.traded_on)});
  }
  return changes.map((item,index)=>{
    const values=changes.slice(index-window+1,index+1);
    if (values.length!==window || values.some(row=>row.stock===null)) return {date:item.date,value:null};
    const meanStock=values.reduce((sum,row)=>sum+row.stock,0)/window;
    const meanMacro=values.reduce((sum,row)=>sum+row.macro,0)/window;
    let covariance=0,varStock=0,varMacro=0;
    for (const row of values) {
      const stock=row.stock-meanStock,signal=row.macro-meanMacro;
      covariance+=stock*signal;varStock+=stock*stock;varMacro+=signal*signal;
    }
    const value=varStock>0 && varMacro>0 ? covariance/Math.sqrt(varStock*varMacro) : null;
    return {date:item.date,value:Number.isFinite(value)?Math.max(-1,Math.min(1,value)):null};
  });
}

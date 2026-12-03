import { days, comparablePerShare } from './financials.mjs';

const duration=row=>row.period_start ? days(row) : null;
const difference=(a,b)=>(Date.parse(a)-Date.parse(b))/86400000;

export function chartData(rows,{frequency='quarterly',mode='value',range=8,metrics=[]}={}) {
  if (!['quarterly','annual','ttm'].includes(frequency)) throw new RangeError('Unsupported frequency');
  if (!['value','change','qoq','yoy','qoq_acceleration','yoy_acceleration','indexed'].includes(mode)) throw new RangeError('Unsupported chart mode');
  rows=rows.filter(row=>row.value!=null && String(row.value).trim()!=='' && Number.isFinite(Number(row.value)));
  const fiscalBalance=row=>!row.period_start && row.metric==='Total Assets' && (frequency!=='annual'||(/^10-K(?:\/A)?$/.test(row.form)&&row.report_date===row.period_end));
  const periods=[...new Set(rows.filter(row=>fiscalBalance(row)||(frequency==='annual' ? duration(row)>=350 && duration(row)<=380 : duration(row)>=65 && duration(row)<=125))
    .map(row=>row.period_end))].sort();
  const starts=new Map();
  for (const row of rows) {
    const eligible=frequency==='annual' ? duration(row)>=350 && duration(row)<=380 : duration(row)>=65 && duration(row)<=125;
    if (eligible && !starts.has(row.period_end)) starts.set(row.period_end,row.period_start);
  }
  const visible=range==='all' ? periods : periods.slice(-range);
  function raw(metric,date) {
    const snapshot=rows.find(row=>row.metric===metric && !row.period_start && row.period_end===date);
    if (snapshot) return snapshot;
    if (frequency==='ttm') {
      if (metric.endsWith('EPS') || metric.endsWith('Shares')) return rows.find(r=>r.metric===metric && r.period_end===date && duration(r)>=350 && duration(r)<=380 && !r.inputs) || null;
      const candidates=rows.filter(row=>row.metric===metric && duration(row)>=65 && duration(row)<=125 && row.period_end<=date)
        .sort((a,b)=>b.period_end.localeCompare(a.period_end));
      const quarters=[];
      for (const row of candidates) if (!quarters.some(item=>item.period_end===row.period_end)) quarters.push(row);
      const found=quarters.slice(0,4);
      if (found.length!==4 || found[0].period_end!==date || found.some(row=>row.unit!==found[0].unit) ||
          !found.slice(1).every((row,i)=>difference(found[i].period_start,row.period_end)===1)) return null;
      return {metric,period_start:found[3].period_start,period_end:date,unit:found[0].unit,
        value:found.reduce((sum,row)=>sum+Number(row.value),0),inputs:found};
    }
    return rows.find(row=>row.metric===metric && row.period_end===date &&
      (frequency==='annual' ? duration(row)>=350 && duration(row)<=380 : duration(row)>=65 && duration(row)<=125)) || null;
  }
  function priorDate(date,yearly=false) {
    const i=periods.indexOf(date);
    if (yearly) {
      const matches=periods.filter(candidate=>difference(date,candidate)>=350 && difference(date,candidate)<=380);
      return matches.length===1 ? matches[0] : null;
    }
    const previous=periods[i-1];
    const gap=previous && difference(date,previous);
    return previous && difference(starts.get(date),previous)===1 &&
      (frequency==='annual' ? gap>=350 && gap<=380 : gap>=65 && gap<=125) ? previous : null;
  }
  function growth(current,previous,metric) {
    if (metric.endsWith('EPS')) {
      const pair=comparablePerShare(current,previous);
      if (!pair) return null;
      [current,previous]=pair;
    }
    if (!current || !previous || current.unit!==previous.unit || Number(previous.value)<=0 || Number(current.value)<0) return null;
    return (Number(current.value)/Number(previous.value)-1)*100;
  }
  const series=metrics.map(metric=>({metric,points:visible.map(date=>{
    const row=raw(metric,date);
    if (!row) return {date,value:null};
    const previousDate=priorDate(date), previous=previousDate && raw(metric,previousDate);
    const yearDate=priorDate(date,true), yearAgo=yearDate && raw(metric,yearDate);
    const q=growth(row,previous,metric), y=growth(row,yearAgo,metric);
    const previousPreviousDate=previousDate && priorDate(previousDate);
    const previousYearDate=previousDate && priorDate(previousDate,true);
    const previousPrevious=previousPreviousDate && raw(metric,previousPreviousDate);
    const previousYear=previousYearDate && raw(metric,previousYearDate);
    const qOld=previous && previousPrevious ? growth(previous,previousPrevious,metric) : null;
    const yOld=previous && previousYear ? growth(previous,previousYear,metric) : null;
    const acceleration=q!=null && qOld!=null ? q-qOld : null;
    const yearAcceleration=y!=null && yOld!=null ? y-yOld : null;
    const qPair=metric.endsWith('EPS') ? comparablePerShare(row,previous) : [row,previous];
    const yPair=metric.endsWith('EPS') ? comparablePerShare(row,yearAgo) : [row,yearAgo];
    const qOldPair=metric.endsWith('EPS') ? comparablePerShare(previous,previousPrevious) : [previous,previousPrevious];
    const yOldPair=metric.endsWith('EPS') ? comparablePerShare(previous,previousYear) : [previous,previousYear];
    const change=qPair && qPair[1] && qPair[1].unit===qPair[0].unit ? Number(qPair[0].value)-Number(qPair[1].value) : null;
    const base=visible[0] && raw(metric,visible[0]);
    const basePair=metric.endsWith('EPS') ? comparablePerShare(row,base) : [row,base];
    const values={value:Number(row.value),change,qoq:q,yoy:y,qoq_acceleration:acceleration,yoy_acceleration:yearAcceleration,
      indexed:basePair && basePair[1] && basePair[1].unit===basePair[0].unit && Number(basePair[1].value)>0 ? Number(basePair[0].value)/Number(basePair[1].value)*100 : null};
    const inputs={value:[row],change:qPair || [],qoq:qPair || [],yoy:yPair || [],
      qoq_acceleration:[...(qPair || []),...(qOldPair || [])],yoy_acceleration:[...(yPair || []),...(yOldPair || [])],indexed:basePair || []}[mode];
    return {date,value:Number.isFinite(values[mode]) ? values[mode] : null,row,previous,yearAgo,change,qoq:q,yoy:y,acceleration,yearAcceleration,
      inputs:inputs.filter(Boolean)};
  })}));
  return {periods:visible,series,unit:mode==='indexed'?'index':mode.includes('acceleration')?'pp':
    ['qoq','yoy'].includes(mode)?'%':null};
}

import { prepare, days } from './public/financials.mjs';

export function validateFinancials(facts) {
  const rows=prepare(facts);
  const samePeriod=(a,b)=>a.period_start===b.period_start && a.period_end===b.period_end && a.unit===b.unit;
  const checks=[];
  function reconcile(metric,dependencies,expected) {
    for (const target of rows.filter(row=>row.metric===metric)) {
      const inputs=dependencies.map(name=>rows.find(row=>row.metric===name && samePeriod(row,target)));
      if (inputs.some(row=>!row)) continue;
      const actual=Number(target.value);
      const forecast=expected(...inputs.map(row=>Number(row.value)));
      const tolerance=Math.max(1, .001*Math.max(Math.abs(actual),Math.abs(forecast),...inputs.map(row=>Math.abs(Number(row.value)))));
      checks.push({metric,period_start:target.period_start,period_end:target.period_end,
        actual,expected:forecast,tolerance,status:Math.abs(actual-forecast)<=tolerance?'pass':'review',
        sources:[target,...inputs].flatMap(row=>(row.inputs || [row]).map(input=>({accession:input.accession,tag:input.tag,period_end:input.period_end})))});
    }
  }
  reconcile('Total Assets',['Total Liabilities','Shareholders’ Equity'],(liabilities,equity)=>liabilities+equity);
  reconcile('Gross Profit',['Revenue','Cost of Revenue'],(revenue,cost)=>revenue-cost);
  reconcile('Free Cash Flow',['Operating Cash Flow','Capital Expenditures'],(flow,capex)=>flow-Math.abs(capex));
  const annual=rows.filter(row=>row.period_start && days(row)>=350 && days(row)<=380 && !row.metric.endsWith('EPS') && !row.metric.endsWith('Shares'));
  for (const target of annual) {
    const quarters=rows.filter(row=>row.metric===target.metric && row.unit===target.unit && row.tag===target.tag &&
      row.period_start && days(row)>=65 && days(row)<=125 && row.period_start>=target.period_start &&
      row.period_end<=target.period_end && !row.inputs).sort((a,b)=>a.period_start.localeCompare(b.period_start));
    if (quarters.length!==4 || quarters[0].period_start!==target.period_start || quarters[3].period_end!==target.period_end ||
      !quarters.slice(1).every((row,i)=>Date.parse(row.period_start)-Date.parse(quarters[i].period_end)===86400000)) continue;
    const actual=Number(target.value);
    const expected=quarters.reduce((sum,row)=>sum+Number(row.value),0);
    const tolerance=Math.max(1,.001*Math.max(Math.abs(actual),Math.abs(expected)));
    checks.push({metric:target.metric,rule:'annual_quarter_sum',period_end:target.period_end,actual,expected,tolerance,
      status:Math.abs(actual-expected)<=tolerance?'pass':'review',
      sources:[target,...quarters].map(row=>({accession:row.accession,tag:row.tag,period_end:row.period_end}))});
  }
  return checks;
}

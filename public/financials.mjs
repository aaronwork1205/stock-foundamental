export const groups = {
  'Income Statement':['Revenue','Cost of Revenue','Gross Profit','R&D Expense','SG&A Expense','Operating Income','Interest Income','Interest Expense','Income Before Tax','Income Tax Expense','Net Income','Basic EPS','Diluted EPS','Diluted Weighted Average Shares'],
  'Balance Sheet':['Cash and Cash Equivalents','Short-Term Investments','Marketable Debt Securities','Marketable Equity Securities','Current Assets','Accounts Receivable','Inventory','Current Liabilities','Accounts Payable','Total Assets','Total Liabilities','Short-Term Debt','Current Debt (Total)','Current Portion of Long-Term Debt','Long-Term Debt','Preferred Equity','Noncontrolling Interest','Shareholders’ Equity','Shares Outstanding'],
  'Cash Flow':['Operating Cash Flow','Capital Expenditures','Free Cash Flow','Depreciation and Amortization','Stock-Based Compensation','Share Repurchases','Share Issuance','Acquisitions','Debt Issuance','Debt Repayment','Dividends Paid']
};
export const days = row => (Date.parse(row.period_end)-Date.parse(row.period_start))/86400000+1;
const cashMetrics = groups['Cash Flow'].filter(metric=>metric!=='Free Cash Flow');
const additiveIncome = groups['Income Statement'].filter(metric=>!metric.endsWith('EPS') && !metric.endsWith('Shares'));
export function prepare(financials) {
  financials=financials.filter(row=>row.value!=null && String(row.value).trim()!=='' && Number.isFinite(Number(row.value)));
  const rows = [...financials];
  for (const debt of financials.filter(row=>row.metric==='Marketable Debt Securities' && !row.period_start)) {
    const equity=financials.find(row=>row.metric==='Marketable Equity Securities' && !row.period_start && row.period_end===debt.period_end && row.unit===debt.unit);
    const aggregate=financials.some(row=>row.metric==='Short-Term Investments' && !row.period_start && row.period_end===debt.period_end && row.unit===debt.unit);
    if (equity && !aggregate) rows.push({...debt,metric:'Short-Term Investments',value:Number(debt.value)+Number(equity.value),inputs:[debt,equity]});
  }
  for (const metric of [...cashMetrics,...additiveIncome]) {
    const values = financials.filter(row=>row.metric===metric && row.period_start);
    for (const row of values.filter(row=>days(row)>125 && days(row)<=380)) {
      const prior = values.filter(other=>other.period_start===row.period_start && other.period_end<row.period_end && other.unit===row.unit && other.tag===row.tag)
        .sort((a,b)=>b.period_end.localeCompare(a.period_end))[0];
      if ((!prior || days(row)-days(prior)>125) && days(row)>=350) {
        const firstThree = values.filter(other=>other.tag===row.tag && other.unit===row.unit &&
          other.period_start>=row.period_start && other.period_end<row.period_end && days(other)>=65 && days(other)<=125)
          .sort((a,b)=>a.period_start.localeCompare(b.period_start));
        if (firstThree.length===3 && firstThree[0].period_start===row.period_start &&
            firstThree.slice(1).every((item,i)=>Date.parse(item.period_start)-Date.parse(firstThree[i].period_end)===86400000)) {
          const end = firstThree[2].period_end;
          const start = new Date(Date.parse(end)+86400000).toISOString().slice(0,10);
          const duration = days({...row,period_start:start});
          if (duration>=65 && duration<=125 && !values.some(other=>other.period_start===start && other.period_end===row.period_end)) {
            rows.push({...row,period_start:start,value:Number(row.value)-firstThree.reduce((sum,item)=>sum+Number(item.value),0),inputs:[row,...firstThree]});
          }
        }
        continue;
      }
      if (!prior || days(row)-days(prior)<65 || days(row)-days(prior)>125) continue;
      const period_start = new Date(Date.parse(prior.period_end)+86400000).toISOString().slice(0,10);
      if (values.some(other=>other.period_start===period_start && other.period_end===row.period_end)) continue;
      rows.push({...row,period_start,value:Number(row.value)-Number(prior.value),inputs:[row,prior]});
    }
  }
  for (const row of rows.filter(row=>row.metric==='Operating Cash Flow')) {
    const capex = rows.find(other=>other.metric==='Capital Expenditures' && other.period_start===row.period_start && other.period_end===row.period_end && other.unit===row.unit);
    if (capex) rows.push({...row,metric:'Free Cash Flow',value:Number(row.value)-Math.abs(Number(capex.value)),inputs:[...(row.inputs || [row]),...(capex.inputs || [capex])]});
  }
  return rows;
}

// Use an explicitly reported aggregate, or three separately reported components.
// A missing component is never assumed to be zero.
export function totalDebt(currentTotal, short, currentLong, long) {
  const available=row=>row && row.value!=null && Number.isFinite(Number(row.value));
  if (available(currentTotal) && available(long) && currentTotal.unit===long.unit) {
    return {value:Number(currentTotal.value)+Number(long.value),unit:long.unit,inputs:[currentTotal,long]};
  }
  if (available(short) && available(currentLong) && available(long) && short.tag==='ShortTermBorrowings' &&
      short.unit===currentLong.unit && short.unit===long.unit) {
    return {value:Number(short.value)+Number(currentLong.value)+Number(long.value),unit:long.unit,inputs:[short,currentLong,long]};
  }
  return {value:null,unit:null,inputs:[currentTotal,short,currentLong,long].filter(Boolean)};
}

export function comparablePerShare(current, previous) {
  if (!current || !previous || current.unit!==previous.unit) return null;
  const first=[current,...(current.comparables || [])].filter(row=>row.accession && !row.inputs);
  const second=[previous,...(previous.comparables || [])].filter(row=>row.accession && !row.inputs);
  for (const a of first) {
    const b=second.find(row=>row.accession===a.accession && row.unit===a.unit);
    if (b) return [a,b];
  }
  return null;
}

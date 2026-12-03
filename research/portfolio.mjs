// A weighted average of issuer ratios is not the ratio of pooled company
// financial statements. Keep the distinction explicit and refuse partial sums.
export function portfolioFundamentals(holdings, key) {
  if (!Array.isArray(holdings) || !holdings.length || holdings.length>12) {
    throw new RangeError('Select one to twelve holdings.');
  }
  if (new Set(holdings.map(item=>String(item.cik))).size!==holdings.length ||
      holdings.some(item=>!Number.isFinite(item.weight) || item.weight<=0)) {
    throw new RangeError('Each company must be unique and have a positive numeric weight.');
  }
  const total=holdings.reduce((sum,item)=>sum+item.weight,0);
  if (!Number.isFinite(total) || total<=0) throw new RangeError('Invalid total weight.');
  const rows=holdings.map(item=>{
    const metric=item.metrics.find(value=>value.key===key) || null;
    return {cik:item.cik,company:item.legal_name,input_weight:item.weight,
      weight:item.weight/total,metric};
  });
  const units=new Set(rows.filter(row=>row.metric?.value!=null).map(row=>row.metric.unit));
  const compatible=units.size<=1;
  const available=row=>compatible && row.metric?.value!=null && Number.isFinite(row.metric.value);
  const covered=rows.filter(available).reduce((sum,row)=>sum+row.weight,0);
  const complete=rows.every(available);
  return {metric:key,unit:units.size===1 ? [...units][0] : null,
    weighted_average:complete ? rows.reduce((sum,row)=>sum+row.weight*row.metric.value,0) : null,
    coverage_weight:covered,holdings:rows,
    note:'Weights are normalized from your inputs. This is the weighted average of company-level metrics, not a pooled financial ratio. Fiscal periods and accounting methods can differ; missing holdings are not treated as zero.'};
}

export function equalWeightReturn(holdings, excluded) {
  if (!holdings.length || excluded.some(row=>row.code!=='below_threshold')) return null;
  const {entry_date,exit_date}=holdings[0];
  if (!entry_date || !exit_date || holdings.some(row=>row.entry_date!==entry_date || row.exit_date!==exit_date ||
      !Number.isFinite(row.return))) return null;
  return holdings.reduce((sum,row)=>sum+row.return,0)/holdings.length;
}

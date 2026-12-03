import { calculateMetrics } from './metrics.mjs';

const rules = [
  {key:'revenue_yoy', threshold:-10, label:'Revenue growth deceleration', kind:'drop', suggestion:'Compare revenue by segment and read management commentary.'},
  {key:'gross_margin', threshold:-3, label:'Gross margin decline', kind:'drop', suggestion:'Review cost of revenue, product mix and one-time charges.'},
  {key:'operating_margin', threshold:-3, label:'Operating margin decline', kind:'drop', suggestion:'Compare operating expenses and revenue in the source filings.'},
  {key:'ocf_conversion', threshold:-0.3, label:'Cash conversion declined', kind:'drop', suggestion:'Review operating cash flow and changes in working capital.'},
  {key:'debt_equity', threshold:0.3, label:'Debt-to-equity increase', kind:'rise', suggestion:'Review new borrowing, repayments and the balance sheet.'},
  {key:'tax_rate', threshold:5, label:'Effective tax rate increased', kind:'rise', suggestion:'Review tax expense and the income tax note.'}
];

export function detectAnomalies(financials, {sic = null} = {}) {
  const metrics=calculateMetrics(financials,{frequency:'quarterly',limit:12,sic});
  const latestPeriod=metrics[0]?.period_end;
  const alerts=[];
  for (const rule of rules) {
    const values=metrics.filter(item=>item.key===rule.key && item.value!==null)
      .sort((a,b)=>b.period_end.localeCompare(a.period_end));
    if (values.length<2 || values[0].period_end!==latestPeriod) continue;
    const [current,previous]=values;
    const gap=(Date.parse(current.period_end)-Date.parse(previous.period_end))/86400000;
    if (gap<65 || gap>125) continue;
    const change=current.value-previous.value;
    if (rule.kind==='drop' ? change>rule.threshold : change<rule.threshold) continue;
    const prior=values.slice(1,5).map(item=>item.value).sort((a,b)=>a-b);
    const middle=Math.floor(prior.length/2);
    const baseline=prior.length>=2 ? prior.length%2 ? prior[middle] : (prior[middle-1]+prior[middle])/2 : null;
    alerts.push({type:'fundamental',title:rule.label,metric:rule.key,period_end:current.period_end,severity:'review',
      current_value:current.value,previous_value:previous.value,change,unit:current.unit==='%' ? 'pp' : current.unit,
      threshold:rule.threshold,historical_baseline:baseline,explanation:'Change since the preceding comparable quarter.',
      suggestion:rule.suggestion,sources:[...current.sources,...previous.sources]});
  }
  const latest=key=>metrics.find(item=>item.key===key && item.period_end===latestPeriod);
  const revenue=latest('revenue_yoy');
  for (const [key,label,suggestion] of [
    ['receivables_yoy','Receivables outpaced revenue','Review collection terms and the receivables note.'],
    ['inventory_yoy','Inventory outpaced revenue','Review inventory composition and demand assumptions.']]) {
    const current=latest(key);
    if (current?.value!=null && revenue?.value!=null && current.value-revenue.value>=10) {
      alerts.push({type:'fundamental',title:label,metric:key,period_end:latestPeriod,severity:'review',
        current_value:current.value,previous_value:revenue.value,change:current.value-revenue.value,unit:'pp',threshold:10,
        explanation:'Year-over-year growth exceeds revenue growth by at least 10 percentage points.',suggestion,
        sources:[...current.sources,...revenue.sources]});
    }
  }
  for (const [key,label,suggestion] of [['dividends_paid','Dividend payment increased','Review dividend policy and cash flow disclosure.'],
    ['capital_expenditures','Capital expenditure increased','Review the investing cash flow and capital commitments.'],
    ['total_debt','Debt increased','Review debt issuance and repayment disclosures.']]) {
    const values=metrics.filter(item=>item.key===key && item.value!=null).sort((a,b)=>b.period_end.localeCompare(a.period_end));
    const [current,prior]=values;
    if (!current || !prior || current.period_end!==latestPeriod || prior.value<=0 ||
        (Date.parse(current.period_end)-Date.parse(prior.period_end))/86400000>125) continue;
    const change=(current.value/prior.value-1)*100;
    if(change>=50)alerts.push({type:'fundamental',title:label,metric:key,period_end:latestPeriod,severity:'review',
      current_value:current.value,previous_value:prior.value,change,unit:'%',threshold:50,
      explanation:'The latest comparable value increased by at least 50%.',suggestion,sources:[...current.sources,...prior.sources]});
  }
  const freeCashFlow=latest('free_cash_flow');
  if (freeCashFlow?.value!=null && freeCashFlow.value<0) alerts.push({type:'fundamental',title:'Negative free cash flow',
    metric:'free_cash_flow',period_end:latestPeriod,severity:'review',current_value:freeCashFlow.value,unit:'USD',
    explanation:'Operating cash flow was below capital expenditure outflow.',suggestion:'Review working capital and investment activity.',sources:freeCashFlow.sources});
  const conversion=latest('ocf_conversion');
  if (conversion?.value!=null && conversion.value<0.5) alerts.push({type:'fundamental',title:'Operating cash flow below net income',
    metric:'ocf_conversion',period_end:latestPeriod,severity:'review',current_value:conversion.value,unit:'x',threshold:0.5,
    explanation:'Operating cash flow is less than half of positive net income for the period.',
    suggestion:'Review working capital, non-operating gains and the cash flow statement.',sources:conversion.sources});
  const accrual=latest('accrual_ratio');
  if (accrual?.value!=null && accrual.value>10) alerts.push({type:'fundamental',title:'Accrual ratio above threshold',
    metric:'accrual_ratio',period_end:latestPeriod,severity:'review',current_value:accrual.value,unit:'%',threshold:10,
    explanation:'Net income exceeded operating cash flow by more than 10% of average assets.',
    suggestion:'Review working capital changes and non-cash income.',sources:accrual.sources});
  const dilution=latest('share_count_qoq');
  if (dilution?.value!=null && dilution.value>=1) alerts.push({type:'fundamental',title:'Shares outstanding increased',
    metric:'share_count_qoq',period_end:latestPeriod,severity:'review',change:dilution.value,unit:'%',threshold:1,
    explanation:'Shares outstanding increased by at least 1% from the preceding period.',suggestion:'Review issuance, stock compensation, repurchases and split disclosures.',sources:dilution.sources});
  const fcf=financials.filter(row=>row.metric==='Operating Cash Flow');
  const industry=Number(sic);
  if (!(sic && industry>=6000 && industry<=6799) && fcf.length && !financials.some(row=>row.metric==='Capital Expenditures')) {
    alerts.push({type:'data_quality',title:'Free cash flow inputs missing',metric:'fcf_margin',
      explanation:'Capital expenditure data is unavailable for this company.',suggestion:'Check the cash flow statement and XBRL mapping.',sources:[]});
  }
  return alerts;
}

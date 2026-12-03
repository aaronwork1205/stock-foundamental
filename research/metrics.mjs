import { days, prepare, totalDebt, comparablePerShare } from '../public/financials.mjs';

const DAY = 86400000;
const definition = (key, name, category, unit, formula, inputs) =>
  ({key, name, category, unit, formula, inputs, version: '1.0'});

export const definitions = [
  definition('revenue', 'Revenue', 'Growth', 'USD', 'Reported revenue', ['Revenue']),
  definition('net_income', 'Net income', 'Earnings quality', 'USD', 'Reported net income', ['Net Income']),
  definition('operating_cash_flow', 'Operating cash flow', 'Earnings quality', 'USD', 'Reported operating cash flow', ['Operating Cash Flow']),
  definition('free_cash_flow', 'Free cash flow', 'Earnings quality', 'USD', 'Operating cash flow − capital expenditure outflow', ['Operating Cash Flow','Capital Expenditures']),
  definition('capital_expenditures', 'Capital expenditures', 'Capital allocation', 'USD', 'Reported capital expenditure outflow', ['Capital Expenditures']),
  definition('dividends_paid', 'Dividends paid', 'Capital allocation', 'USD', 'Reported dividend payments', ['Dividends Paid']),
  definition('revenue_qoq', 'Revenue growth QoQ', 'Growth', '%', '(Revenue / previous quarter revenue − 1) × 100', ['Revenue']),
  definition('revenue_yoy', 'Revenue growth YoY', 'Growth', '%', '(Revenue / prior-year revenue − 1) × 100', ['Revenue']),
  definition('revenue_acceleration', 'Revenue growth acceleration', 'Growth', 'pp', 'Current QoQ growth − previous QoQ growth', ['Revenue']),
  definition('eps_yoy', 'Diluted EPS growth YoY', 'Growth', '%', '(EPS / prior-year EPS − 1) × 100', ['Diluted EPS']),
  definition('eps_qoq', 'Diluted EPS growth QoQ', 'Growth', '%', '(EPS / previous-quarter EPS − 1) × 100', ['Diluted EPS']),
  definition('gross_profit_yoy', 'Gross profit growth YoY', 'Growth', '%', '(Gross profit / prior-year gross profit − 1) × 100', ['Gross Profit']),
  definition('operating_income_yoy', 'Operating income growth YoY', 'Growth', '%', '(Operating income / prior-year operating income − 1) × 100', ['Operating Income']),
  definition('net_income_yoy', 'Net income growth YoY', 'Growth', '%', '(Net income / prior-year net income − 1) × 100', ['Net Income']),
  definition('ocf_yoy', 'Operating cash flow growth YoY', 'Growth', '%', '(Operating cash flow / prior-year operating cash flow − 1) × 100', ['Operating Cash Flow']),
  definition('fcf_yoy', 'Free cash flow growth YoY', 'Growth', '%', '(FCF / prior-year FCF − 1) × 100', ['Free Cash Flow']),
  definition('revenue_cagr_3y', 'Revenue CAGR (3 years)', 'Growth', '%', '((Revenue / revenue three years ago)^(1/3) − 1) × 100', ['Revenue']),
  definition('revenue_cagr_5y', 'Revenue CAGR (5 years)', 'Growth', '%', '((Revenue / revenue five years ago)^(1/5) − 1) × 100', ['Revenue']),
  definition('eps_cagr_3y', 'Diluted EPS CAGR (3 years)', 'Growth', '%', '((Diluted EPS / diluted EPS three years ago)^(1/3) − 1) × 100', ['Diluted EPS']),
  definition('eps_cagr_5y', 'Diluted EPS CAGR (5 years)', 'Growth', '%', '((Diluted EPS / diluted EPS five years ago)^(1/5) − 1) × 100', ['Diluted EPS']),
  definition('revenue_per_diluted_share', 'Revenue per diluted share', 'Growth', 'USD/shares', 'Revenue / diluted weighted-average shares', ['Revenue','Diluted Weighted Average Shares']),
  definition('fcf_per_diluted_share', 'FCF per diluted share', 'Growth', 'USD/shares', 'Free cash flow / diluted weighted-average shares', ['Free Cash Flow','Diluted Weighted Average Shares']),
  definition('incremental_operating_margin', 'Incremental operating margin', 'Growth', '%', 'Change in operating income / change in revenue × 100', ['Operating Income','Revenue']),
  definition('gross_margin', 'Gross margin', 'Profitability', '%', 'Gross profit / revenue × 100', ['Gross Profit','Revenue']),
  definition('operating_margin', 'Operating margin', 'Profitability', '%', 'Operating income / revenue × 100', ['Operating Income','Revenue']),
  definition('net_margin', 'Net margin', 'Profitability', '%', 'Net income / revenue × 100', ['Net Income','Revenue']),
  definition('fcf_margin', 'Free cash flow margin', 'Profitability', '%', 'Free cash flow / revenue × 100', ['Free Cash Flow','Revenue']),
  definition('ebitda_margin', 'Estimated EBITDA margin', 'Profitability', '%', '(Operating income + depreciation and amortization) / revenue × 100', ['Operating Income','Depreciation and Amortization','Revenue']),
  definition('rd_ratio', 'R&D / revenue', 'Profitability', '%', 'R&D expense / revenue × 100', ['R&D Expense','Revenue']),
  definition('sga_ratio', 'SG&A / revenue', 'Profitability', '%', 'SG&A expense / revenue × 100', ['SG&A Expense','Revenue']),
  definition('tax_rate', 'Effective tax rate', 'Profitability', '%', 'Income tax expense / pre-tax income × 100', ['Income Tax Expense','Income Before Tax']),
  definition('ocf_conversion', 'Operating cash flow / net income', 'Earnings quality', 'x', 'Operating cash flow / net income', ['Operating Cash Flow','Net Income']),
  definition('fcf_conversion', 'Free cash flow / net income', 'Earnings quality', 'x', 'Free cash flow / net income', ['Free Cash Flow','Net Income']),
  definition('sbc_revenue', 'Stock compensation / revenue', 'Earnings quality', '%', 'Stock-based compensation / revenue × 100', ['Stock-Based Compensation','Revenue']),
  definition('sbc_fcf', 'Stock compensation / free cash flow', 'Earnings quality', '%', 'Stock-based compensation / free cash flow × 100', ['Stock-Based Compensation','Free Cash Flow']),
  definition('capex_revenue', 'Capital expenditure / revenue', 'Earnings quality', '%', 'Capital expenditures / revenue × 100', ['Capital Expenditures','Revenue']),
  definition('receivables_yoy', 'Receivables growth YoY', 'Earnings quality', '%', '(Current receivables / prior-year receivables − 1) × 100', ['Accounts Receivable']),
  definition('inventory_yoy', 'Inventory growth YoY', 'Earnings quality', '%', '(Current inventory / prior-year inventory − 1) × 100', ['Inventory']),
  definition('accrual_ratio', 'Accrual ratio', 'Earnings quality', '%', '(Net income − operating cash flow) / average assets × 100', ['Net Income','Operating Cash Flow','Total Assets']),
  definition('current_ratio', 'Current ratio', 'Financial health', 'x', 'Current assets / current liabilities', ['Current Assets','Current Liabilities']),
  definition('quick_ratio', 'Quick ratio', 'Financial health', 'x', '(Cash + short-term investments + receivables) / current liabilities', ['Cash and Cash Equivalents','Short-Term Investments','Accounts Receivable','Current Liabilities']),
  definition('working_capital', 'Working capital', 'Financial health', 'USD', 'Current assets − current liabilities', ['Current Assets','Current Liabilities']),
  definition('total_debt', 'Total debt', 'Financial health', 'USD', 'Reported current debt + noncurrent debt, or disjoint debt components', ['Current Debt (Total)','Short-Term Debt','Current Portion of Long-Term Debt','Long-Term Debt']),
  definition('net_debt', 'Net debt less cash', 'Financial health', 'USD', 'Total debt − cash and cash equivalents', ['Current Debt (Total)','Short-Term Debt','Current Portion of Long-Term Debt','Long-Term Debt','Cash and Cash Equivalents']),
  definition('debt_equity', 'Debt / equity', 'Financial health', 'x', 'Total debt / equity', ['Short-Term Debt','Current Portion of Long-Term Debt','Long-Term Debt','Shareholders’ Equity']),
  definition('interest_coverage', 'Interest coverage', 'Financial health', 'x', 'Operating income / interest expense', ['Operating Income','Interest Expense']),
  definition('net_debt_ebitda', 'Net debt / estimated EBITDA', 'Financial health', 'x', 'Net debt less cash / (operating income + depreciation and amortization)', ['Short-Term Debt','Current Portion of Long-Term Debt','Long-Term Debt','Cash and Cash Equivalents','Operating Income','Depreciation and Amortization']),
  definition('dso', 'Days sales outstanding', 'Financial health', 'days', 'Average accounts receivable / revenue × period days', ['Accounts Receivable','Revenue']),
  definition('dio', 'Days inventory outstanding', 'Financial health', 'days', 'Average inventory / cost of revenue × period days', ['Inventory','Cost of Revenue']),
  definition('dpo', 'Days payable outstanding', 'Financial health', 'days', 'Average accounts payable / cost of revenue × period days', ['Accounts Payable','Cost of Revenue']),
  definition('cash_conversion_cycle', 'Cash conversion cycle', 'Financial health', 'days', 'Days sales outstanding + days inventory outstanding − days payable outstanding', ['Accounts Receivable','Inventory','Accounts Payable','Revenue','Cost of Revenue']),
  definition('inventory_turnover', 'Inventory turnover', 'Financial health', 'x', 'Cost of revenue / average inventory', ['Cost of Revenue','Inventory']),
  definition('payout_ratio', 'Dividend payout ratio', 'Capital allocation', '%', 'Dividends paid / net income × 100', ['Dividends Paid','Net Income']),
  definition('share_count_qoq', 'Shares outstanding growth', 'Capital allocation', '%', '(Shares outstanding / previous period shares − 1) × 100', ['Shares Outstanding']),
  definition('roe', 'Return on equity (TTM)', 'Capital efficiency', '%', 'TTM net income / average equity × 100', ['Net Income','Shareholders’ Equity']),
  definition('roa', 'Return on assets (TTM)', 'Capital efficiency', '%', 'TTM net income / average assets × 100', ['Net Income','Total Assets']),
  definition('roic', 'ROIC (TTM)', 'Capital efficiency', '%', 'TTM operating income × (1 − effective tax rate) / average (total debt + equity − cash) × 100', ['Operating Income','Income Tax Expense','Income Before Tax','Short-Term Debt','Current Portion of Long-Term Debt','Long-Term Debt','Cash and Cash Equivalents','Shareholders’ Equity'])
];

const registry = new Map(definitions.map(item => [item.key, item]));
const duration = row => row.period_start && days(row);
const dayGap = (newer, older) => (Date.parse(newer) - Date.parse(older)) / DAY;
const number = row => row != null && row.value != null && Number.isFinite(Number(row.value)) ? Number(row.value) : null;
const utcDayAfter = date => new Date(Date.parse(date) + DAY).toISOString().slice(0, 10);

function sourceFacts(row) {
  if (row?.inputs?.length) return row.inputs.flatMap(sourceFacts);
  if (!row) return [];
  return [{fact_id:row.fact_id || null,metric: row.metric, value: row.value, unit: row.unit, tag: row.tag || null,
    period_start: row.period_start || null, period_end: row.period_end,
    accession: row.accession || null, form: row.form || null, url: row.url || null,
    available_at: row.available_at || null, status: row.data_status || 'Reported'}];
}

function observation(key, period, value, rows, missingReason = null) {
  const spec = registry.get(key);
  const sources = rows.flatMap(sourceFacts);
  return {key, name: spec.name, category: spec.category, unit: spec.unit,
    period_start: period.start, period_end: period.end, frequency: period.frequency,
    value: Number.isFinite(value) ? value : null,
    missing_reason: Number.isFinite(value) ? null : (missingReason || 'Required comparable data is unavailable.'),
    formula: spec.formula, formula_version: spec.version,
    status: ['revenue','net_income','operating_cash_flow','capital_expenditures','dividends_paid'].includes(key) && rows.length === 1 && !rows[0].inputs ? (rows[0].data_status || 'Reported') : 'Derived', sources};
}

function ttmFlow(rows, metric, period) {
  if(metric.endsWith('Shares') || metric.endsWith('EPS'))return rows.find(r=>r.metric===metric && r.period_end===period.end && duration(r)>=350 && duration(r)<=380 && !r.inputs) || null;
  const target = rows.filter(row => row.metric === metric && duration(row) >= 65 && duration(row) <= 125 && row.period_end <= period.end)
    .sort((a,b) => b.period_end.localeCompare(a.period_end));
  const unique = [];
  for (const row of target) if (!unique.some(item => item.period_end === row.period_end)) unique.push(row);
  const quarters = unique.slice(0,4);
  if (quarters.length !== 4 || quarters[0].period_end !== period.end ||
      quarters.some(row => row.unit !== quarters[0].unit) ||
      !quarters.slice(1).every((row,i) => utcDayAfter(row.period_end) === quarters[i].period_start)) return null;
  return {metric, value: quarters.reduce((sum,row) => sum + Number(row.value),0), unit: quarters[0].unit,
    period_start: quarters[3].period_start, period_end: period.end, inputs: quarters};
}

export function calculateMetrics(facts, {frequency = 'quarterly', limit = 20, sic = null} = {}) {
  if (!['quarterly','annual','ttm'].includes(frequency)) throw new RangeError('Unsupported frequency.');
  const rows = prepare(facts);
  const quarterPeriods = rows.filter(row => duration(row) >= 65 && duration(row) <= 125)
    .map(row => ({start:row.period_start,end:row.period_end}));
  const annualPeriods = rows.filter(row => duration(row) >= 350 && duration(row) <= 380)
    .map(row => ({start:row.period_start,end:row.period_end}));
  const periods = [...new Map((frequency === 'annual' ? annualPeriods : quarterPeriods)
    .sort((a,b) => b.end.localeCompare(a.end)).map(p => [p.end,p])).values()]
    .sort((a,b) => b.end.localeCompare(a.end)).slice(0,limit).map(p => ({...p,frequency}));
  const get = (metric,period) => {
    if (frequency === 'ttm') return ttmFlow(rows,metric,period);
    return rows.find(row => row.metric === metric && row.period_start === period.start && row.period_end === period.end) || null;
  };
  const snapshot = (metric,end) => rows.find(row => row.metric === metric && !row.period_start && row.period_end === end) || null;
  const previousPeriod = (period, yearly = false) => {
    const pool = frequency === 'annual' ? annualPeriods : quarterPeriods;
    const match = pool.filter(other => {
      const gap = dayGap(period.end,other.end);
      return yearly ? gap >= 350 && gap <= 380 : utcDayAfter(other.end) === period.start;
    });
    return match.length ? match[0] : null;
  };
  const growth = (metric,period,prior) => {
    if (!prior) return {value:null,rows:[]};
    let current=get(metric,period), old=get(metric,prior);
    const comparable=metric!=='Diluted EPS' ? true : comparablePerShare(current,old);
    if (Array.isArray(comparable)) [current,old]=comparable;
    const a=number(current), b=number(old);
    return {value:a !== null && b !== null && b > 0 && a >= 0 && current.unit === old.unit && comparable ? (a/b-1)*100 : null,
      rows:[current,old].filter(Boolean)};
  };
  const output=[];
  const emit=(key,period,value,inputs,reason) => output.push(observation(key,period,value,inputs.filter(Boolean),reason));
  for (const period of periods) {
    const flow = metric => get(metric,period);
    const balance = metric => snapshot(metric,period.end);
    const revenue=flow('Revenue');
    emit('revenue',period,number(revenue),[revenue]);
    for (const [key,metric] of [['net_income','Net Income'],['operating_cash_flow','Operating Cash Flow'],['free_cash_flow','Free Cash Flow'],
      ['capital_expenditures','Capital Expenditures'],['dividends_paid','Dividends Paid']]) {
      const row=flow(metric);emit(key,period,number(row),[row]);
    }
    const q=frequency === 'quarterly' ? growth('Revenue',period,previousPeriod(period)) : {value:null,rows:[]};
    emit('revenue_qoq',period,q.value,q.rows,frequency === 'quarterly' ? null : 'QoQ growth requires quarterly frequency.');
    const prev=previousPeriod(period);
    const previousGrowth=frequency === 'quarterly' && prev ? growth('Revenue',prev,previousPeriod(prev)) : {value:null,rows:[]};
    emit('revenue_acceleration',period,q.value !== null && previousGrowth.value !== null ? q.value-previousGrowth.value : null,[...q.rows,...previousGrowth.rows]);
    const epsQuarter=frequency==='quarterly' ? growth('Diluted EPS',period,previousPeriod(period)) : {value:null,rows:[]};
    emit('eps_qoq',period,epsQuarter.value,epsQuarter.rows,'EPS values need comparable periods from the same filing, with a consistent split basis.');
    for (const [key,metric] of [['revenue_yoy','Revenue'],['gross_profit_yoy','Gross Profit'],['operating_income_yoy','Operating Income'],
      ['net_income_yoy','Net Income'],['ocf_yoy','Operating Cash Flow'],['eps_yoy','Diluted EPS'],['fcf_yoy','Free Cash Flow']]) {
      const result=growth(metric,period,previousPeriod(period,true));
      emit(key,period,result.value,result.rows,metric==='Diluted EPS' ? 'EPS values need comparable periods from the same filing, with a consistent split basis.' : 'Comparable prior-year values are missing or cross zero.');
    }
    for (const years of [3,5]) {
      const pool=frequency==='annual' ? annualPeriods : quarterPeriods;
      const matches=[...new Map(pool.filter(other=>Math.abs(dayGap(period.end,other.end)-years*365.25)<=20).map(other=>[other.end,other])).values()];
      const prior=matches.length===1 ? get('Revenue',matches[0]) : null;
      const a=number(revenue),b=number(prior);
      emit(`revenue_cagr_${years}y`,period,a!==null && b>0 && a>0 && revenue.unit===prior.unit ? ((a/b)**(1/years)-1)*100 : null,[revenue,prior],
        'Positive revenue for comparable periods is required.');
      let eps=flow('Diluted EPS'),oldEps=matches.length===1 ? get('Diluted EPS',matches[0]) : null;
      const consistent=comparablePerShare(eps,oldEps);
      if (consistent) [eps,oldEps]=consistent;
      emit(`eps_cagr_${years}y`,period,consistent && number(eps)>0 && number(oldEps)>0 && eps.unit===oldEps.unit ?
        ((number(eps)/number(oldEps))**(1/years)-1)*100 : null,[eps,oldEps],
        'Positive EPS from the same filing is required to establish a comparable split basis.');
    }
    const dilutedShares=frequency==='ttm' ? null : flow('Diluted Weighted Average Shares');
    for (const [key,metric] of [['revenue_per_diluted_share','Revenue'],['fcf_per_diluted_share','Free Cash Flow']]) {
      const numerator=flow(metric);
      emit(key,period,number(numerator)!==null && number(dilutedShares)>0 && frequency!=='ttm' && numerator.unit==='USD' && dilutedShares.unit==='shares' ? number(numerator)/number(dilutedShares) : null,
        [numerator,dilutedShares],'Comparable diluted weighted-average shares are required.');
    }
    for (const [key,numerator,denominator,scale] of [
      ['gross_margin','Gross Profit','Revenue',100],['operating_margin','Operating Income','Revenue',100],
      ['net_margin','Net Income','Revenue',100],['fcf_margin','Free Cash Flow','Revenue',100],
      ['rd_ratio','R&D Expense','Revenue',100],['sga_ratio','SG&A Expense','Revenue',100],
      ['tax_rate','Income Tax Expense','Income Before Tax',100],['ocf_conversion','Operating Cash Flow','Net Income',1],
      ['fcf_conversion','Free Cash Flow','Net Income',1],['sbc_revenue','Stock-Based Compensation','Revenue',100],['sbc_fcf','Stock-Based Compensation','Free Cash Flow',100],
      ['capex_revenue','Capital Expenditures','Revenue',100],['payout_ratio','Dividends Paid','Net Income',100],
      ['interest_coverage','Operating Income','Interest Expense',1]]) {
      const a=flow(numerator), b=flow(denominator), x=number(a), y=number(b);
      emit(key,period,x !== null && y !== null && y > 0 && a.unit === b.unit ? x/y*scale : null,[a,b]);
    }
    const prior=previousPeriod(period), operating=flow('Operating Income'), previousOperating=prior && get('Operating Income',prior);
    const oldRevenue=prior && get('Revenue',prior);
    const incRevenue=number(revenue)!==null && number(oldRevenue)!==null && revenue.unit===oldRevenue.unit ? number(revenue)-number(oldRevenue) : null;
    const incOperating=number(operating)!==null && number(previousOperating)!==null && operating.unit===previousOperating.unit ? number(operating)-number(previousOperating) : null;
    emit('incremental_operating_margin',period,incRevenue && incOperating!==null && revenue.unit===operating.unit ? incOperating/incRevenue*100 : null,[revenue,oldRevenue,operating,previousOperating]);
    const ca=balance('Current Assets'), cl=balance('Current Liabilities');
    emit('current_ratio',period,number(ca)!==null && number(cl)>0 && ca.unit===cl.unit ? number(ca)/number(cl) : null,[ca,cl]);
    emit('working_capital',period,number(ca)!==null && number(cl)!==null && ca.unit===cl.unit ? number(ca)-number(cl) : null,[ca,cl]);
    const short=balance('Short-Term Debt'), currentLong=balance('Current Portion of Long-Term Debt'), long=balance('Long-Term Debt'), cash=balance('Cash and Cash Equivalents'), equity=balance('Shareholders’ Equity');
    const investments=balance('Short-Term Investments'), receivables=balance('Accounts Receivable');
    const liquid=[cash,investments,receivables,cl];
    emit('quick_ratio',period,liquid.every(item=>number(item)!==null && item.unit==='USD') && number(cl)>0 ?
      (number(cash)+number(investments)+number(receivables))/number(cl) : null,liquid);
    const debtInfo=totalDebt(balance('Current Debt (Total)'),short,currentLong,long), debt=debtInfo.value;
    emit('total_debt',period,debt,debtInfo.inputs,'A reported current debt total or disjoint current components, plus noncurrent debt, are required.');
    emit('net_debt',period,debt!==null && number(cash)!==null && cash.unit===debtInfo.unit ? debt-number(cash) : null,[...debtInfo.inputs,cash]);
    emit('debt_equity',period,debt!==null && number(equity)>0 && equity.unit===debtInfo.unit ? debt/number(equity) : null,[...debtInfo.inputs,equity]);
    const depreciation=flow('Depreciation and Amortization');
    const ebitda=number(operating)!==null && number(depreciation)!==null && operating.unit===depreciation.unit ? number(operating)+number(depreciation) : null;
    emit('ebitda_margin',period,ebitda!==null && number(revenue)>0 && operating.unit===revenue.unit ? ebitda/number(revenue)*100 : null,[operating,depreciation,revenue]);
    emit('net_debt_ebitda',period,debt!==null && number(cash)!==null && cash.unit===debtInfo.unit && ebitda>0 && operating.unit===debtInfo.unit ?
      (debt-number(cash))/ebitda : null,[...debtInfo.inputs,cash,operating,depreciation]);
    const ttmNet=ttmFlow(rows,'Net Income',period), ttmOp=ttmFlow(rows,'Operating Income',period), ttmTax=ttmFlow(rows,'Income Tax Expense',period), ttmPretax=ttmFlow(rows,'Income Before Tax',period);
    const priorDates=[...new Set(rows.filter(row=>row.metric==='Total Assets' && !row.period_start &&
      dayGap(period.end,row.period_end)>=350 && dayGap(period.end,row.period_end)<=380).map(row=>row.period_end))];
    const priorEnd=priorDates.length===1 ? priorDates[0] : null;
    for (const [key,metric] of [['receivables_yoy','Accounts Receivable'],['inventory_yoy','Inventory']]) {
      const current=balance(metric),old=priorEnd && snapshot(metric,priorEnd);
      emit(key,period,number(current)!==null && number(current)>=0 && number(old)>0 && current.unit===old.unit ?
        (number(current)/number(old)-1)*100 : null,[current,old]);
    }
    const beginning=revenue?.period_start ? new Date(Date.parse(revenue.period_start)-DAY).toISOString().slice(0,10) : null;
    const startAssets=beginning && snapshot('Total Assets',beginning), endAssets=balance('Total Assets');
    const net=flow('Net Income'), ocf=flow('Operating Cash Flow');
    const averageAssets=number(startAssets)!==null && number(endAssets)!==null ? (number(startAssets)+number(endAssets))/2 : null;
    emit('accrual_ratio',period,averageAssets>0 && number(net)!==null && number(ocf)!==null &&
      [startAssets,endAssets,net,ocf].every(item=>item.unit==='USD') ? (number(net)-number(ocf))/averageAssets*100 : null,
      [net,ocf,startAssets,endAssets]);
    const cost=flow('Cost of Revenue');
    const periodDays=revenue?.period_start ? days(revenue) : null;
    const dayInputs=[];
    const dayValues=[];
    for (const [key,metric,denominator] of [['dso','Accounts Receivable',revenue],['dio','Inventory',cost],['dpo','Accounts Payable',cost]]) {
      const start=beginning && snapshot(metric,beginning),end=balance(metric);
      const average=number(start)!==null && number(end)!==null ? (number(start)+number(end))/2 : null;
      const value=average!==null && number(denominator)>0 && periodDays>0 && [start,end,denominator].every(item=>item.unit==='USD') ?
        average/number(denominator)*periodDays : null;
      emit(key,period,value,[start,end,denominator]);
      dayInputs.push(start,end,denominator);dayValues.push(value);
      if (key==='dio') emit('inventory_turnover',period,average>0 && number(denominator)!==null && [start,end,denominator].every(item=>item.unit==='USD') ?
        number(denominator)/average : null,[start,end,denominator]);
    }
    emit('cash_conversion_cycle',period,dayValues.every(value=>value!==null) ? dayValues[0]+dayValues[1]-dayValues[2] : null,dayInputs,
      'Beginning and ending balances and compatible revenue and cost of revenue are required. DPO uses cost of revenue as a proxy for purchases.');
    const previousEnd=previousPeriod(period)?.end;
    const sharesNow=balance('Shares Outstanding'),sharesBefore=previousEnd && snapshot('Shares Outstanding',previousEnd);
    emit('share_count_qoq',period,number(sharesNow)!==null && number(sharesBefore)>0 && sharesNow.unit===sharesBefore.unit &&
      sharesNow.accession===sharesBefore.accession ? (number(sharesNow)/number(sharesBefore)-1)*100 : null,[sharesNow,sharesBefore],
      'Comparable period-end shares on the same split basis are required.');
    for (const [key,balanceName] of [['roe','Shareholders’ Equity'],['roa','Total Assets']]) {
      const now=balance(balanceName), before=priorEnd && snapshot(balanceName,priorEnd), avg=number(now)!==null && number(before)!==null ? (number(now)+number(before))/2 : null;
      emit(key,period,number(ttmNet)!==null && avg>0 && now.unit===ttmNet.unit && before.unit===now.unit ? number(ttmNet)/avg*100 : null,[ttmNet,now,before]);
    }
    const priorShort=priorEnd && snapshot('Short-Term Debt',priorEnd), priorCurrentLong=priorEnd && snapshot('Current Portion of Long-Term Debt',priorEnd), priorLong=priorEnd && snapshot('Long-Term Debt',priorEnd);
    const priorCash=priorEnd && snapshot('Cash and Cash Equivalents',priorEnd), priorEquity=priorEnd && snapshot('Shareholders’ Equity',priorEnd);
    const priorDebt=totalDebt(priorEnd && snapshot('Current Debt (Total)',priorEnd),priorShort,priorCurrentLong,priorLong);
    const capital=[...debtInfo.inputs,cash,equity,...priorDebt.inputs,priorCash,priorEquity];
    const tax=number(ttmPretax)>0 && number(ttmTax)!==null ? number(ttmTax)/number(ttmPretax) : null;
    const avgCapital=debt!==null && priorDebt.value!==null && debtInfo.unit==='USD' && priorDebt.unit==='USD' &&
      [cash,equity,priorCash,priorEquity].every(item=>number(item)!==null && item.unit==='USD') ?
      ((debt-number(cash)+number(equity))+(priorDebt.value-number(priorCash)+number(priorEquity)))/2 : null;
    emit('roic',period,avgCapital>0 && tax!==null && tax>=0 && tax<=1 && number(ttmOp)!==null && ttmOp.unit==='USD' && ttmPretax.unit==='USD' && ttmTax.unit==='USD' ? number(ttmOp)*(1-tax)/avgCapital*100 : null,[ttmOp,ttmTax,ttmPretax,...capital], 'ROIC needs comparable debt, cash, equity and a valid TTM tax rate.');
  }
  const industry=Number(sic);
  if (sic && Number.isFinite(industry) && industry>=6000 && industry<=6799) {
    const nonFinancial=new Set(['fcf_yoy','fcf_margin','fcf_conversion','fcf_per_diluted_share','sbc_fcf','ebitda_margin','capex_revenue','current_ratio','quick_ratio','net_debt_ebitda',
      'working_capital','total_debt','net_debt','debt_equity','interest_coverage','dso','dio','dpo','cash_conversion_cycle','inventory_turnover','roic']);
    return output.map(item=>nonFinancial.has(item.key) ? {...item,value:null,
      missing_reason:'A financial-sector-specific definition is required for this metric.'} : item);
  }
  return output;
}

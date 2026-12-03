import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateMetrics } from '../research/metrics.mjs';
import { discountedCashFlow, reverseDiscountedCashFlow, earningsAttribution } from '../research/valuation.mjs';
import { detectAnomalies } from '../research/anomalies.mjs';
import { compareParagraphs } from '../research/filing-diff.mjs';
import { valueAtClose } from '../research/market-valuation.mjs';
import { chartData } from '../public/chart-data.mjs';
import { possibleGuidance } from '../research/earnings-text.mjs';
import { rollingCorrelation } from '../research/correlation.mjs';
import { parseFredCsv } from '../research/fred-csv.mjs';
import { portfolioFundamentals, equalWeightReturn } from '../research/portfolio.mjs';
import { assessFilters, validateFilters } from '../research/screener.mjs';

function fixtures() {
  const result=[];
  for (let i=0;i<8;i++) {
    const year=2024+Math.floor(i/4), month=(i%4)*3;
    const start=new Date(Date.UTC(year,month,1)).toISOString().slice(0,10);
    const end=new Date(Date.UTC(year,month+3,0)).toISOString().slice(0,10);
    const revenue=100+i*10;
    for (const [metric,value] of [['Revenue',revenue],['Gross Profit',revenue*.4],['Operating Income',revenue*.2],
      ['Net Income',revenue*.15],['Operating Cash Flow',revenue*.18],['Capital Expenditures',revenue*.03],
      ['Income Tax Expense',revenue*.03],['Income Before Tax',revenue*.18]]) {
      result.push({metric,value,period_start:start,period_end:end,unit:'USD',accession:`filing-${i}`,url:`https://example.com/${i}`,tag:metric});
    }
    for (const [metric,value] of [['Total Assets',500+i*10],['Shareholders’ Equity',300+i*10],['Current Assets',200],
      ['Current Liabilities',100],['Cash and Cash Equivalents',50],['Short-Term Debt',10],['Current Portion of Long-Term Debt',5],['Long-Term Debt',40]]) {
      result.push({metric,value,period_start:null,period_end:end,unit:'USD',accession:`filing-${i}`,tag:metric==='Short-Term Debt'?'ShortTermBorrowings':metric});
    }
  }
  return result;
}

test('growth and margins require comparable quarterly periods and carry lineage',()=>{
  const metrics=calculateMetrics(fixtures(),{frequency:'quarterly',limit:8});
  const latest=key=>metrics.find(row=>row.key===key);
  assert.ok(Math.abs(latest('revenue_yoy').value-(170/130-1)*100)<1e-8);
  assert.equal(latest('gross_margin').value,40);
  assert.equal(latest('fcf_margin').value,15);
  assert.equal(latest('current_ratio').value,2);
  assert.ok(latest('revenue_yoy').sources.some(source=>source.accession==='filing-3'));
  assert.equal(latest('revenue_acceleration').unit,'pp');
  assert.ok(Number.isFinite(latest('roic').value));
});

test('growth crossing zero is missing and missing quarter cannot create TTM',()=>{
  const facts=fixtures().filter(row=>row.period_end!=='2025-09-30');
  const metrics=calculateMetrics(facts,{frequency:'ttm',limit:1});
  assert.equal(metrics.find(row=>row.key==='revenue').value,null);
  const changed=fixtures().map(row=>row.metric==='Revenue' && row.period_end==='2025-09-30' ? {...row,value:0} : row);
  const q=calculateMetrics(changed,{limit:1}).find(row=>row.key==='revenue_qoq');
  assert.equal(q.value,null);
});

test('financial-sector metrics do not imply a nonfinancial debt or ROIC definition',()=>{
  const metrics=calculateMetrics(fixtures(),{limit:1,sic:'6021'});
  assert.equal(metrics.find(row=>row.key==='roic').value,null);
  assert.match(metrics.find(row=>row.key==='net_debt').missing_reason,/financial-sector/);
  assert.equal(metrics.find(row=>row.key==='revenue').value,170);
});

test('debt components are not counted twice when current long-term debt is the short-term fallback',()=>{
  const facts=fixtures().map(row=>row.metric==='Short-Term Debt' ? {...row,tag:'LongTermDebtCurrent'} : row);
  const current=calculateMetrics(facts,{limit:1});
  assert.equal(current.find(item=>item.key==='total_debt').value,null);
  assert.equal(current.find(item=>item.key==='roic').value,null);
});

test('DCF and reverse DCF agree on the target and preserve the cash-flow model',()=>{
  const assumptions={model:'fcff',startingCashFlow:10,growth:.10,discount:.12,terminalGrowth:.03,years:5,shares:5,netCash:20};
  const value=discountedCashFlow(assumptions);
  const reverse=reverseDiscountedCashFlow(assumptions,value.perShare);
  assert.ok(Math.abs(reverse.growth-.10)<1e-8);
  assert.equal(value.equityValue,value.businessValue+20);
  assert.throws(()=>discountedCashFlow({...assumptions,terminalGrowth:.12}),RangeError);
  assert.throws(()=>discountedCashFlow({...assumptions,shares:0}),RangeError);
});

test('FCFF operating assumptions produce cash flow before discounting',()=>{
  const input={model:'fcff',cashFlowMethod:'operating',startingRevenue:100,operatingMargin:.2,taxRate:.2,reinvestmentRate:.25,
    growth:.1,discount:.12,terminalGrowth:.02,years:5,shares:5,netCash:0};
  const result=discountedCashFlow(input);
  assert.ok(Math.abs(result.assumptions.startingCashFlow-12)<1e-10);
  assert.equal(result.assumptions.operatingAssumptions.revenue,100);
  assert.throws(()=>discountedCashFlow({...input,reinvestmentRate:1}),RangeError);
  assert.throws(()=>discountedCashFlow({...input,model:'fcfe'}),RangeError);
});

test('earnings attribution is additive in logarithms and refuses negative EPS',()=>{
  const result=earningsAttribution(100,150,4,5);
  assert.ok(Math.abs(result.logPriceReturn-result.logEarnings-result.logMultiple)<1e-12);
  assert.equal(earningsAttribution(100,150,-1,5).priceReturn,null);
});

test('filing comparison returns exact changed paragraphs and excludes unlocated risk sections',()=>{
  const older=['Item 1A. Risk Factors','The company faces a sufficiently long risk paragraph about supply availability.','Item 1B. Other'];
  const newer=['Item 1A. Risk Factors','The company faces a different and sufficiently long risk paragraph about demand.','Item 1B. Other'];
  const changes=compareParagraphs(older,newer,{riskOnly:true});
  assert.equal(changes.added_count,1);
  assert.equal(changes.removed_count,1);
  assert.match(compareParagraphs([],newer,{riskOnly:true}).unavailable,/could not be located/);
});

test('anomalies do not use a stale period as the most recent quarter',()=>{
  const facts=fixtures().filter(row=>!(row.metric==='Gross Profit' && row.period_end==='2025-12-31'));
  assert.ok(!detectAnomalies(facts).some(alert=>alert.metric==='gross_margin'));
});

test('dated market cap uses observed shares and adjusts a later split once',()=>{
  const facts=[{metric:'Shares Outstanding',value:100,period_start:null,period_end:'2025-06-01',unit:'shares',
    tag:'dei:EntityCommonStockSharesOutstanding',url:'https://example.com/shares',accession:'one'}];
  const quote={traded_on:'2025-10-01',close:20,currency:'USD'};
  const split=[{date:'2025-08-01',type:'split',value:2}];
  const result=valueAtClose(quote,facts,split);
  assert.equal(result.shares,200);
  assert.equal(result.market_cap,4000);
  assert.equal(result.cutoff,'2025-09-30');
  assert.equal(valueAtClose({...quote,traded_on:'2025-07-01'},facts,split).market_cap,null);
  assert.equal(valueAtClose(quote,[],[]).market_cap,null);
});

test('EPS growth cannot compare unrelated filings with an unverified split basis',()=>{
  const values=fixtures();
  for (const [end,start,accession,value] of [['2024-12-31','2024-10-01','one',1],['2025-12-31','2025-10-01','two',2]]) {
    values.push({metric:'Diluted EPS',period_start:start,period_end:end,unit:'USD/shares',accession,value});
  }
  assert.equal(calculateMetrics(values,{limit:1}).find(item=>item.key==='eps_yoy').value,null);
  values.at(-1).accession='one';
  assert.equal(calculateMetrics(values,{limit:1}).find(item=>item.key==='eps_yoy').value,100);
});

test('EPS comparisons use the same filing’s comparative without replacing reported primary facts',()=>{
  const values=fixtures();
  const before={metric:'Diluted EPS',period_start:'2024-10-01',period_end:'2024-12-31',unit:'USD/shares',accession:'old',value:10,
    comparables:[{metric:'Diluted EPS',period_start:'2024-10-01',period_end:'2024-12-31',unit:'USD/shares',accession:'new',value:1,url:'https://example.com/comparative'}]};
  const current={metric:'Diluted EPS',period_start:'2025-10-01',period_end:'2025-12-31',unit:'USD/shares',accession:'new',value:2};
  values.push(before,current);
  const yoy=calculateMetrics(values,{limit:1}).find(item=>item.key==='eps_yoy');
  assert.equal(yoy.value,100);
  assert.equal(yoy.sources[1].value,1);
  assert.equal(yoy.sources[1].url,'https://example.com/comparative');
  const points=chartData(values,{metrics:['Diluted EPS'],mode:'yoy',range:8}).series[0].points;
  assert.equal(points.at(-1).value,100);
  assert.equal(points.at(-1).inputs[1].value,1);
  assert.equal(before.value,10);
});

test('reported current debt total is combined once with noncurrent debt, including explicit zero',()=>{
  const rows=fixtures().filter(row=>!['Short-Term Debt','Current Portion of Long-Term Debt'].includes(row.metric));
  for (const end of ['2024-12-31','2025-12-31']) rows.push({metric:'Current Debt (Total)',value:end==='2025-12-31'?0:5,
    period_start:null,period_end:end,unit:'USD',accession:'reviewed'});
  const result=calculateMetrics(rows,{limit:1});
  assert.equal(result.find(item=>item.key==='total_debt').value,40);
  assert.equal(result.find(item=>item.key==='net_debt').value,-10);
  assert.ok(Number.isFinite(result.find(item=>item.key==='roic').value));
  assert.equal(calculateMetrics(rows.filter(row=>row.metric!=='Current Debt (Total)'),{limit:1}).find(item=>item.key==='total_debt').value,null);
});

test('chart modes preserve missing quarters, indexed baselines, and percentage-point acceleration',()=>{
  const data=fixtures();
  const indexed=chartData(data,{metrics:['Revenue'],mode:'indexed',range:4});
  assert.equal(indexed.unit,'index');
  assert.equal(indexed.series[0].points[0].value,100);
  assert.ok(Math.abs(indexed.series[0].points.at(-1).value-170/140*100)<1e-8);
  const acceleration=chartData(data,{metrics:['Revenue'],mode:'yoy_acceleration',range:4});
  assert.equal(acceleration.unit,'pp');
  assert.ok(Math.abs(acceleration.series[0].points.at(-1).value-((170/130-1)-(160/120-1))*100)<1e-8);
  const missing=data.filter(row=>row.period_end!=='2025-09-30');
  const qoq=chartData(missing,{metrics:['Revenue'],mode:'qoq',range:4});
  assert.equal(qoq.series[0].points.at(-1).value,null);
});

test('guidance candidates retain only literal passages and do not invent estimates',()=>{
  const passage='We expect revenue to be $10 billion, plus or minus 2 percent, in the next quarter.';
  const paragraphs=['Historical revenue was $9 billion in the preceding period.',passage,'We expect improvements in customer satisfaction.'];
  assert.deepEqual(possibleGuidance(paragraphs),[passage]);
});

test('rolling correlation uses matched daily changes and requires a full window',()=>{
  const prices=[],macro=[];
  let price=100,signal=5;
  for (let index=0;index<35;index++) {
    const date=new Date(Date.UTC(2025,0,1+index)).toISOString().slice(0,10);
    const change=index%3===0 ? .01 : -.005;
    price*=1+change;
    signal+=change;
    prices.push({traded_on:date,adjusted_close:price});
    macro.push({observation_date:date,value:signal});
  }
  const results=rollingCorrelation(prices,macro,30);
  assert.equal(results[0].value,null);
  assert.ok(Math.abs(results.at(-1).value-1)<1e-10);
  assert.throws(()=>rollingCorrelation(prices,macro,31),RangeError);
});

test('cash conversion days require exact beginning and ending balances',()=>{
  const rows=fixtures();
  const latest=rows.filter(row=>row.period_end==='2025-12-31');
  const begin=rows.filter(row=>row.period_end==='2025-09-30');
  for (const [metric,a,b] of [['Accounts Receivable',30,34],['Inventory',20,24],['Accounts Payable',14,18]]) {
    begin.push({metric,value:a,period_start:null,period_end:'2025-09-30',unit:'USD'});
    latest.push({metric,value:b,period_start:null,period_end:'2025-12-31',unit:'USD'});
  }
  latest.push({metric:'Cost of Revenue',value:102,period_start:'2025-10-01',period_end:'2025-12-31',unit:'USD',tag:'Cost'});
  const output=calculateMetrics([...rows,...begin.slice(-3),...latest.slice(-4)],{limit:1});
  assert.ok(output.find(row=>row.key==='dso').value>0);
  assert.ok(output.find(row=>row.key==='cash_conversion_cycle').value>0);
});

test('FRED CSV parsing skips missing observations without treating them as zero',()=>{
  const input='observation_date,DGS10\n2025-01-02,4.3\n2025-01-03,.\n2025-01-06,4.4\n';
  assert.deepEqual(parseFredCsv(input,'DGS10',new Date('2025-12-01')), [
    {observation_date:'2025-01-02',value:4.3},{observation_date:'2025-01-06',value:4.4}
  ]);
  assert.throws(()=>parseFredCsv(input,'DGS2',new Date('2025-12-01')));
});

test('portfolio ratios use normalized weights and do not turn missing data into zero',()=>{
  const holdings=[
    {cik:1,legal_name:'First',weight:3,metrics:[{key:'operating_margin',unit:'%',value:20}]},
    {cik:2,legal_name:'Second',weight:1,metrics:[{key:'operating_margin',unit:'%',value:40}]}
  ];
  const complete=portfolioFundamentals(holdings,'operating_margin');
  assert.equal(complete.weighted_average,25);
  assert.equal(complete.coverage_weight,1);
  assert.equal(complete.holdings[0].weight,.75);
  const missing=portfolioFundamentals([holdings[0],{...holdings[1],metrics:[]}],'operating_margin');
  assert.equal(missing.weighted_average,null);
  assert.equal(missing.coverage_weight,.75);
  assert.throws(()=>portfolioFundamentals([holdings[0],{...holdings[1],cik:1}],'operating_margin'),RangeError);
  assert.throws(()=>portfolioFundamentals([{...holdings[0],weight:0}],'operating_margin'),RangeError);
  assert.equal(portfolioFundamentals([holdings[0],{...holdings[1],metrics:[{key:'operating_margin',unit:'x',value:2}]}],
    'operating_margin').weighted_average,null);
});

test('compound screener requires every condition and counts missing data',()=>{
  const definitions=[{key:'growth'},{key:'margin'}];
  const filters=validateFilters([{metric:'growth',minimum:'15'},
    {metric:'margin',minimum:20,maximum:50}],definitions);
  const metrics=[{key:'growth',value:25},{key:'margin',value:30}];
  assert.equal(assessFilters(metrics,filters).matches,true);
  assert.equal(assessFilters([{key:'growth',value:10},metrics[1]],filters).matches,false);
  assert.equal(assessFilters([metrics[0]],filters).unavailable,true);
  assert.equal(assessFilters([metrics[0]],filters).matches,false);
  assert.throws(()=>validateFilters([{metric:'growth',minimum:50,maximum:10}],definitions),RangeError);
  assert.throws(()=>validateFilters([{metric:'growth',minimum:true}],definitions),RangeError);
  assert.throws(()=>validateFilters([{metric:'unknown',minimum:1}],definitions),RangeError);
});

test('backtest portfolio return requires common entry and exit dates',()=>{
  const first={entry_date:'2025-01-02',exit_date:'2025-12-31',return:.2};
  const second={entry_date:'2025-01-02',exit_date:'2025-12-31',return:-.1};
  assert.equal(equalWeightReturn([first,second],[]),.05);
  assert.equal(equalWeightReturn([first,{...second,entry_date:'2025-01-03'}],[]),null);
  assert.equal(equalWeightReturn([first],[{code:'price_unavailable'}]),null);
  assert.equal(equalWeightReturn([first],[{code:'below_threshold'}]),.2);
});

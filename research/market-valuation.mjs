import { prepare, days, totalDebt } from '../public/financials.mjs';
import { earningsAttribution } from './valuation.mjs';

const day=86400000;
const previousDate=date=>new Date(Date.parse(date)-day).toISOString().slice(0,10);

function trailing(rows,metric,end) {
  const candidates=rows.filter(row=>row.metric===metric && row.period_start && days(row)>=65 && days(row)<=125 && row.period_end<=end)
    .sort((a,b)=>b.period_end.localeCompare(a.period_end));
  const quarters=[];
  for (const row of candidates) if (!quarters.some(item=>item.period_end===row.period_end)) quarters.push(row);
  const latest=quarters.slice(0,4);
  if (latest.length!==4 || latest.some(row=>row.unit!==latest[0].unit) ||
      !latest.slice(1).every((row,i)=>new Date(Date.parse(row.period_end)+day).toISOString().slice(0,10)===latest[i].period_start)) return null;
  return {value:latest.reduce((sum,row)=>sum+Number(row.value),0),unit:latest[0].unit,quarters:latest};
}

export function valueAtClose(price,facts,actions=[]) {
  const unavailable=reason=>({date:price.traded_on,close:Number(price.close),currency:price.currency,market_cap:null,pe:null,ps:null,fcf_yield:null,reason});
  if (price.currency!=='USD' || !Number.isFinite(Number(price.close)) || Number(price.close)<=0) return unavailable('A USD closing price is required.');
  if (actions.some(action=>action.type==='split' && action.date>price.traded_on)) return unavailable('Historical split basis requires verification.');
  const rows=prepare(facts);
  const shares=rows.filter(row=>row.metric==='Shares Outstanding' && !row.period_start && row.unit==='shares' &&
    row.period_end<=price.traded_on && row.tag==='dei:EntityCommonStockSharesOutstanding')
    .sort((a,b)=>b.period_end.localeCompare(a.period_end))[0];
  if (!shares || Number(shares.value)<=0 || (Date.parse(price.traded_on)-Date.parse(shares.period_end))/day>365*4.8) {
    return unavailable('An eligible, recent common-share count is unavailable.');
  }
  const splits=actions.filter(action=>action.type==='split' && action.date>shares.period_end && action.date<=price.traded_on);
  const shareCount=splits.reduce((count,action)=>count*Number(action.value),Number(shares.value));
  const marketCap=Number(price.close)*shareCount;
  const revenue=trailing(rows,'Revenue',price.traded_on);
  const fcf=trailing(rows,'Free Cash Flow',price.traded_on);
  const eps=trailing(rows,'Diluted EPS',price.traded_on);
  const operating=trailing(rows,'Operating Income',price.traded_on);
  const depreciation=trailing(rows,'Depreciation and Amortization',price.traded_on);
  const epsSplit=eps && actions.some(action=>action.type==='split' && action.date>eps.quarters.at(-1).period_start && action.date<=price.traded_on);
  const dates=rows.filter(row=>row.metric==='Total Assets' && !row.period_start && row.period_end<=price.traded_on)
    .map(row=>row.period_end).sort().reverse();
  const balanceDate=dates[0];
  const balance=metric=>rows.find(row=>row.metric===metric && !row.period_start && row.period_end===balanceDate && row.unit==='USD');
  const equity=balance('Shareholders’ Equity');
  const short=balance('Short-Term Debt'), currentLong=balance('Current Portion of Long-Term Debt'), long=balance('Long-Term Debt');
  const cash=balance('Cash and Cash Equivalents'),investments=balance('Short-Term Investments');
  const preferred=balance('Preferred Equity'),noncontrolling=balance('Noncontrolling Interest');
  const debtInfo=totalDebt(balance('Current Debt (Total)'),short,currentLong,long);
  const components=[...debtInfo.inputs,cash,investments,preferred,noncontrolling];
  const enterprise=debtInfo.value==null || ![cash,investments,preferred,noncontrolling].every(Boolean) ? null :
    marketCap+debtInfo.value+Number(preferred.value)+Number(noncontrolling.value)-Number(cash.value)-Number(investments.value);
  const ebitda=operating?.unit==='USD' && depreciation?.unit==='USD' &&
    operating.quarters.at(-1).period_start===depreciation.quarters.at(-1).period_start ? operating.value+depreciation.value : null;
  const sourceRows=[shares,equity,...components,currentLong,...(revenue?.quarters || []),...(eps?.quarters || []),...(fcf?.quarters || [])];
  const sourceUrls=[...new Set(sourceRows.flatMap(row=>row?.inputs || [row]).map(row=>row?.url).filter(Boolean))];
  return {date:price.traded_on,close:Number(price.close),currency:price.currency,market_cap:marketCap,
    shares:shareCount,shares_date:shares.period_end,share_source:shares.url,share_accession:shares.accession,
    ttm_eps:eps && eps.value>0 && !epsSplit ? eps.value : null,
    pe:eps && eps.value>0 && !epsSplit ? Number(price.close)/eps.value : null,
    ps:revenue && revenue.unit==='USD' && revenue.value>0 ? marketCap/revenue.value : null,
    pb:equity && Number(equity.value)>0 ? marketCap/Number(equity.value) : null,
    pfcf:fcf && fcf.unit==='USD' && fcf.value>0 ? marketCap/fcf.value : null,
    fcf_yield:fcf && fcf.unit==='USD' ? fcf.value/marketCap*100 : null,
    enterprise_value:enterprise,
    ev_revenue:enterprise>0 && revenue?.unit==='USD' && revenue.value>0 ? enterprise/revenue.value : null,
    ev_ebitda:enterprise>0 && ebitda>0 ? enterprise/ebitda : null,
    earnings_yield:eps && eps.value>0 && !epsSplit ? eps.value/Number(price.close)*100 : null,
    balance_date:balanceDate || null,source_urls:sourceUrls,
    revenue_end:revenue?.quarters[0].period_end || null,eps_end:eps?.quarters[0].period_end || null,
    cutoff:previousDate(price.traded_on),
    note:'Estimate using the latest eligible reported share count, adjusted for known splits. Buybacks and new shares since disclosure are not captured. Financial inputs are limited to disclosures accepted before the price date.'};
}

export async function valuationHistory(cik,quote,queryFinancials) {
  const candidates=quote.prices.filter(row=>Number(row.close)>0);
  const byMonth=new Map();
  for (const point of candidates) byMonth.set(point.traded_on.slice(0,7),point);
  const sampled=[...byMonth.values()].slice(-60);
  const actions=quote.prices.filter(row=>row.split_ratio>0).map(row=>({type:'split',date:row.traded_on,value:row.split_ratio}));
  const points=await Promise.all(sampled.map(async point=>{
    const facts=await queryFinancials(cik,previousDate(point.traded_on));
    return valueAtClose({...point,currency:quote.currency},facts,actions);
  }));
  const end=points.at(-1);
  const attributions={};
  for (const months of [3,6,12,24]) {
    const target=new Date(Date.parse(end?.date || '1970-01-01'));
    target.setUTCMonth(target.getUTCMonth()-months);
    const start=[...points].reverse().find(point=>point.date<=target.toISOString().slice(0,10));
    if (start?.ttm_eps && end?.ttm_eps && start.pe && end.pe) {
      attributions[months]={start_date:start.date,end_date:end.date,
        ...earningsAttribution(start.close,end.close,start.ttm_eps,end.ttm_eps)};
    }
  }
  return {source:quote.source,price_observed_at:quote.fetched_at,stale:Boolean(quote.stale),points,attributions,
    note:'Monthly closing estimates. Yahoo historical closes and corporate actions are provider-supplied. Dates before a subsequent split are omitted pending historical basis verification.'};
}

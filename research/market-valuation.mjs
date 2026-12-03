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
  if (latest.length!==4 || latest[0].period_end!==end || latest.some(row=>row.unit!==latest[0].unit) ||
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
  const covered=date=>price.split_coverage_from===undefined||(price.split_coverage_from!==null&&date>=price.split_coverage_from);
  const shareAge=shares?(Date.parse(price.traded_on)-Date.parse(shares.period_end))/day:null;
  const eligible=shares && covered(shares.period_end) && Number(shares.value)>0 && shareAge<=450;
  const splits=eligible?actions.filter(s=>s.type==='split'&&s.date>shares.period_end&&s.date<=price.traded_on):[];
  const shareCount=eligible?splits.reduce((n,s)=>n*Number(s.value),Number(shares.value)):null;
  const marketCap=shareCount>0?Number(price.close)*shareCount:null;
  const end=rows.filter(r=>r.period_start && days(r)>=65 && days(r)<=125 && r.period_end<=price.traded_on && ['Revenue','Net Income','Diluted EPS','Operating Cash Flow'].includes(r.metric)).map(r=>r.period_end).sort().at(-1);
  const revenue=trailing(rows,'Revenue',end),fcf=trailing(rows,'Free Cash Flow',end);
  const annualEPS=rows.find(r=>r.metric==='Diluted EPS'&&r.unit==='USD/shares'&&r.period_end===end&&days(r)>=350&&days(r)<=380&&!r.inputs);
  const eps=annualEPS?{value:Number(annualEPS.value),unit:annualEPS.unit,quarters:[annualEPS]}:trailing(rows,'Diluted EPS',end);
  const operating=trailing(rows,'Operating Income',end),depreciation=trailing(rows,'Depreciation and Amortization',end);
  const epsSplit=eps && (!covered(eps.quarters.at(-1).period_start)||actions.some(action=>action.type==='split' && action.date>eps.quarters.at(-1).period_start && action.date<=price.traded_on));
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
  const enterprise=marketCap==null || debtInfo.value==null || ![cash,investments,preferred,noncontrolling].every(Boolean) ? null :
    marketCap+debtInfo.value+Number(preferred.value)+Number(noncontrolling.value)-Number(cash.value)-Number(investments.value);
  const ebitda=operating?.unit==='USD' && depreciation?.unit==='USD' &&
    operating.quarters.at(-1).period_start===depreciation.quarters.at(-1).period_start ? operating.value+depreciation.value : null;
  const sourceRows=[shares,equity,...components,currentLong,...(operating?.quarters||[]),...(depreciation?.quarters||[]),...(revenue?.quarters || []),...(eps?.quarters || []),...(fcf?.quarters || [])];
  const sourceUrls=[...new Set(sourceRows.flatMap(row=>row?.inputs || [row]).map(row=>row?.url).filter(Boolean))];
  return {date:price.traded_on,close:Number(price.close),currency:price.currency,market_cap:marketCap,
    shares:shareCount,shares_date:eligible?shares.period_end:null,shares_age_days:shareAge,shares_stale:Boolean(eligible&&shareAge>120),share_source:shares?.url,share_accession:shares?.accession,
    reason:eligible?null:shareAge>450?'The latest share count is more than 450 days before this close.':shares&&!covered(shares.period_end)?'Stored closes lack verified split coverage from the reported share date.':'An eligible common-share count is unavailable for this close.',
    missing_reasons:{pe:!eps?'Four comparable quarters of diluted EPS ending in the latest reporting period are required.':epsSplit?'Split-adjusted EPS basis is unverified.':eps.value<=0?'Trailing earnings are nonpositive.':null,enterprise_value:[...(!marketCap?['market capitalization']:[]),...(debtInfo.value==null?['total debt']:[]),...[[cash,'cash'],[investments,'eligible investments'],[preferred,'preferred equity'],[noncontrolling,'noncontrolling interest']].filter(([x])=>!x).map(([,n])=>n)].join(', '),fcf:!fcf?'Four consecutive quarters of operating cash flow and capex are required.':null},
    fcf_end:fcf?.quarters[0].period_end||null,
    eps_basis:annualEPS?'Reported full-year diluted EPS':'Sum of four reported quarterly diluted EPS observations',
    ttm_eps:eps?.unit==='USD/shares' && eps.value>0 && !epsSplit ? eps.value : null,
    pe:eps?.unit==='USD/shares' && eps.value>0 && !epsSplit ? Number(price.close)/eps.value : null,
    ps:marketCap>0 && revenue && revenue.unit==='USD' && revenue.value>0 ? marketCap/revenue.value : null,
    pb:marketCap>0 && equity && Number(equity.value)>0 ? marketCap/Number(equity.value) : null,
    pfcf:marketCap>0 && fcf && fcf.unit==='USD' && fcf.value>0 ? marketCap/fcf.value : null,
    fcf_yield:marketCap>0 && fcf && fcf.unit==='USD' ? fcf.value/marketCap*100 : null,
    enterprise_value:enterprise,
    ev_revenue:enterprise>0 && revenue?.unit==='USD' && revenue.value>0 ? enterprise/revenue.value : null,
    ev_fcf:enterprise>0 && fcf?.unit==='USD' && fcf.value>0 ? enterprise/fcf.value : null,
    ev_ebitda:enterprise>0 && ebitda>0 ? enterprise/ebitda : null,
    earnings_yield:eps?.unit==='USD/shares' && eps.value>0 && !epsSplit ? eps.value/Number(price.close)*100 : null,
    balance_date:balanceDate || null,source_urls:sourceUrls,
    revenue_end:revenue?.quarters[0].period_end || null,eps_end:eps?.quarters[0].period_end || null,
    cutoff:previousDate(price.traded_on),
    note:'Estimate using the latest eligible reported share count, adjusted for known splits. Share counts older than 120 days are flagged and counts older than 450 days are withheld. Buybacks and issuance after disclosure are not captured. Financial inputs are limited to disclosures accepted before the price date.'};
}

export async function valuationHistory(cik,quote,queryFinancials) {
  const candidates=quote.prices.filter(row=>Number(row.close)>0).sort((a,b)=>a.traded_on.localeCompare(b.traded_on));
  const byMonth=new Map();
  for (const point of candidates) byMonth.set(point.traded_on.slice(0,7),point);
  const sampled=[...byMonth.values()].slice(-60);
  const actions=quote.split_events||quote.prices.filter(row=>row.split_ratio>0).map(row=>({type:'split',date:row.traded_on,value:row.split_ratio}));
  const points=await Promise.all(sampled.map(async point=>{
    const facts=await queryFinancials(cik,previousDate(point.traded_on));
    return valueAtClose({...point,currency:quote.currency,split_coverage_from:quote.split_coverage_from},facts,actions);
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
    note:(quote.stale?'Cached closes. ':'')+'Monthly samples use the last observed trading date. Valuations need compatible financials and a verified split basis. Dates before a subsequent split are omitted.'};
}

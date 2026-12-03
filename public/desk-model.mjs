import {chartData} from './chart-data.mjs';
export const frequencies={quarterly:'Quarterly',annual:'Annual',ttm:'TTM'};
export const lenses={
 growth:{name:'Growth',question:'How quickly is the business growing?',keys:['revenue_yoy','operating_income_yoy','eps_yoy','fcf_yoy'],categories:['Growth']},
 margins:{name:'Profitability',question:'How much revenue becomes profit?',keys:['gross_margin','operating_margin','net_margin'],categories:['Profitability','Capital efficiency']},
 cash:{name:'Cash & allocation',question:'How much operating cash remains after investment?',keys:['operating_cash_flow','capital_expenditures','free_cash_flow'],categories:['Earnings quality','Capital allocation']},
 health:{name:'Financial health',question:'How much liquidity supports the balance sheet?',keys:['current_ratio','quick_ratio'],categories:['Financial health']}};
const palette={Revenue:'revenue','Net Income':'net','Operating Income':'operating','Free Cash Flow':'fcf','Operating Cash Flow':'cash','Capital Expenditures':'capex',revenue:'revenue',net_income:'net',free_cash_flow:'fcf',operating_cash_flow:'cash',capital_expenditures:'capex',dividends_paid:'reference',revenue_yoy:'revenue',net_income_yoy:'net',eps_yoy:'net',fcf_yoy:'fcf',operating_income_yoy:'operating',gross_margin:'revenue',operating_margin:'operating',net_margin:'net',current_ratio:'cash',quick_ratio:'net',price:'price',benchmark:'reference'};
export function colorFor(key){const fallback=['net','cash','fcf','operating','price'];const hash=Array.from(key).reduce((n,c)=>(n*31+c.charCodeAt(0))>>>0,0);return 'var(--series-'+(palette[key]||fallback[hash%fallback.length])+')';}
export const numeric=v=>v==null||String(v).trim()===''||!Number.isFinite(Number(v))?null:Number(v);
export function money(v,unit='USD',precise=false){const n=numeric(v);if(n===null)return '—';const o={maximumFractionDigits:precise?4:2};
 if(unit==='USD/shares')return new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',minimumFractionDigits:2,maximumFractionDigits:precise?4:2}).format(n);
 if(unit==='USD')Object.assign(o,{style:'currency',currency:'USD',minimumFractionDigits:0});
 if(!precise&&(unit==='USD'||unit==='shares')&&Math.abs(n)>=1000)o.notation='compact';
 return new Intl.NumberFormat('en-US',o).format(n)+(({'%':'%','pp':' pp','x':'×','days':' d'})[unit]||'');}
export function shortDate(d){if(!d||!Number.isFinite(Date.parse(d)))return 'Undated';return new Intl.DateTimeFormat('en-US',{month:'short',day:'numeric',year:'numeric',timeZone:'UTC'}).format(new Date(d.slice(0,10)+'T12:00:00Z'));}
export const timeLabel=d=>new Intl.DateTimeFormat('en-US',{month:'short',year:'2-digit',timeZone:'UTC'}).format(new Date(d+'T12:00:00Z'));
export function missingStatus(data){const fs=data.filings||[];if(data.history?.status==='failed'||fs.some(f=>f.status==='failed'))return 'A filing import failed. Check the filing status and source.';if(data.history?.status==='pending'||fs.some(f=>f.status==='pending'))return 'SEC filing history is queued for this issuer. Figures will appear after processing.';return 'No comparable source fact is available in the imported filings for this period.';}
export function sourcesOf(row){return row?.inputs?.length?row.inputs.flatMap(sourcesOf):row?[row]:[];}
export const sections={
 'Income Statement':[['Operations',['Revenue','Cost of Revenue','Gross Profit','R&D Expense','SG&A Expense','Operating Income']],['Earnings and tax',['Interest Income','Interest Expense','Income Before Tax','Income Tax Expense','Net Income']],['Per-share measures',['Basic EPS','Diluted EPS','Diluted Weighted Average Shares']]],
 'Balance Sheet':[['Assets',['Cash and Cash Equivalents','Short-Term Investments','Marketable Debt Securities','Marketable Equity Securities','Accounts Receivable','Inventory','Current Assets','Total Assets']],['Liabilities and debt',['Accounts Payable','Current Liabilities','Short-Term Debt','Current Debt (Total)','Current Portion of Long-Term Debt','Long-Term Debt','Total Liabilities']],['Equity and ownership',['Preferred Equity','Noncontrolling Interest','Shareholders’ Equity','Shares Outstanding']]],
 'Cash Flow':[['Operating and investing',['Operating Cash Flow','Capital Expenditures','Free Cash Flow','Depreciation and Amortization','Stock-Based Compensation','Acquisitions']],['Financing and distributions',['Share Repurchases','Share Issuance','Debt Issuance','Debt Repayment','Dividends Paid']]]};
export function statementData(rows,{group,frequency,mode,count=8}){
 const base=group==='Balance Sheet'?'Total Assets':'Revenue';const metrics=[...new Set([...sections[group].flatMap(g=>g[1]),base])];
 const ds=chartData(rows,{metrics,frequency,range:'all',mode:mode==='yoy'?'yoy':mode==='qoq'?'qoq':'value'});
 const by=new Map(ds.series.map(s=>[s.metric,new Map(s.points.map(p=>[p.date,p]))]));
 function cell(name,date){const pt=by.get(name)?.get(date),row=pt?.row;let value=numeric(pt?.value),unit=ds.unit||row?.unit,reason='',inputs=pt?.inputs||[];
 if(!row)reason=frequency==='ttm'&&(name.endsWith('EPS')||name.endsWith('Shares')&&group!=='Balance Sheet')?'A directly reported full-year per-share or weighted-average share figure ending on this date is required.':frequency==='ttm'&&group!=='Balance Sheet'?'Four consecutive compatible quarters are required.':name==='Free Cash Flow'?'Operating cash flow and cash capital expenditures are required.':'No matching source fact for this fiscal period.';
 if(row&&value===null)reason='A comparable prior period, valid denominator and compatible share basis are required.';
 if(mode==='common'&&row){const den=by.get(base)?.get(date)?.row;unit='%';if(row.unit!=='USD'){value=null;reason='Common size applies to monetary statement lines only.';}else if(numeric(den?.value)===null||Number(den.value)<=0){value=null;reason='A positive '+base.toLowerCase()+' for the same period is required.';}else{value=Number(row.value)/Number(den.value)*100;inputs=[row,den];}}
 return {value,unit,row,inputs,reason};}
 return {periods:ds.periods.slice(-count).reverse(),cell,base};}
export function expandingBand(points,min=6,lookback=60){return points.map((p,i)=>{const vals=points.slice(Math.max(0,i-lookback+1),i+1).map(p=>numeric(p.value)).filter(v=>v!==null&&v>0).sort((a,b)=>a-b);
 const q=k=>{const pos=(vals.length-1)*k,j=Math.floor(pos);return vals[j]+(pos-j)*(vals[Math.ceil(pos)]-vals[j]);};
 return {date:p.date,n:vals.length,low:vals.length>=min&&numeric(p.value)>0?q(.25):null,high:vals.length>=min&&numeric(p.value)>0?q(.75):null};});}

import test from 'node:test';import assert from 'node:assert/strict';
import {expandingBand,statementData,money,numeric,colorFor} from '../public/desk-model.mjs';
import {prepare} from '../public/financials.mjs';import {valueAtClose} from '../research/market-valuation.mjs';
const date=(year,month,day)=>new Date(Date.UTC(year,month,day)).toISOString().slice(0,10);
function facts(){return Array.from({length:8},(_,i)=>{const start=date(2024,i*3,1),end=date(2024,i*3+3,0);return [['Revenue',100+i*10,'USD'],['Operating Cash Flow',25,'USD'],['Capital Expenditures',5,'USD'],['Diluted EPS',1,'USD/shares'],['Total Assets',1000+i,'USD']].map(([metric,value,unit])=>({metric,value,unit,period_start:metric==='Total Assets'?null:start,period_end:end,accession:'test',tag:metric}));}).flat();}
test('statement totals, common size, horizon and missing inputs',()=>{const rows=prepare(facts());const cell=(group,frequency,mode,n)=>statementData(rows,{group,frequency,mode}).cell(n,'2025-12-31');
assert.equal(cell('Cash Flow','ttm','value','Free Cash Flow').value,80);assert.equal(cell('Balance Sheet','ttm','value','Total Assets').value,1007);assert.equal(cell('Income Statement','quarterly','common','Revenue').value,100);
assert.equal(cell('Income Statement','ttm','value','Diluted EPS').value,null);assert.equal(cell('Income Statement','quarterly','common','Diluted EPS').value,null);assert.ok(Math.abs(cell('Income Statement','quarterly','yoy','Revenue').value-100*(170/130-1))<1e-8);
assert.equal(numeric(null),null);assert.equal(money(null),'—');assert.equal(money(0,'USD'),'$0');assert.notEqual(colorFor('Revenue'),colorFor('Free Cash Flow'));});
test('a future multiple cannot alter historical bands and a gap remains a gap',()=>{const pts=[10,11,12,13,14,15,null,90].map((value,i)=>({date:date(2025,i+1,0),value}));const a=expandingBand(pts);assert.equal(a[4].low,null);assert.equal(a[5].low,11.25);assert.equal(a[6].low,null);assert.deepEqual(a.slice(0,7),expandingBand(pts.slice(0,7)));});
test('P/E has no share-count dependency and a missing latest quarter prevents rolling backward',()=>{const quote={traded_on:'2026-01-20',close:100,currency:'USD'};const raw=facts();
const good=valueAtClose(quote,raw);assert.equal(good.pe,25);assert.equal(good.market_cap,null);assert.equal(good.fcf_yield,null);
assert.equal(valueAtClose(quote,raw.filter(r=>!(r.metric==='Diluted EPS'&&r.period_end==='2025-12-31'))).pe,null);});
test('missing source inputs do not become reported zero cash flow',()=>{const rows=facts();rows.find(r=>r.metric==='Capital Expenditures').value=null;assert.equal(prepare(rows).some(r=>r.metric==='Free Cash Flow'&&r.period_end==='2024-03-31'),false);});

test('year-end TTM keeps a reported annual EPS when available',()=>{const f=facts();f.push({...f.find(r=>r.metric==='Diluted EPS'),period_start:'2025-01-01',period_end:'2025-12-31',value:4.15});const ds=statementData(prepare(f),{group:'Income Statement',frequency:'ttm',mode:'value'});assert.equal(ds.cell('Diluted EPS','2025-12-31').value,4.15);});
test('a standalone balance sheet is inspectable without inventing income periods',()=>{const raw=[{metric:'Total Assets',period_start:null,period_end:'2025-12-31',report_date:'2025-12-31',form:'10-K',value:100,unit:'USD'}];const annual=statementData(raw,{group:'Balance Sheet',frequency:'annual',mode:'value'});assert.deepEqual(annual.periods,['2025-12-31']);assert.equal(annual.cell('Total Assets','2025-12-31').value,100);});

test('unverified corporate actions keep a cached price usable without creating a multiple',()=>{const price={traded_on:'2026-01-20',close:100,currency:'USD',split_coverage_from:null};const p=valueAtClose(price,facts());assert.equal(p.close,100);assert.equal(p.pe,null);assert.match(p.missing_reasons.pe,/Split/);});

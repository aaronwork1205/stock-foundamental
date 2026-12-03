import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import { prepare } from '../public/financials.mjs';
import { normalize } from '../metrics.mjs';
import { validateFinancials } from '../financial-validation.mjs';
import { asOfDate, financialQuery } from '../financial-query.mjs';

const flow=(metric,value,start,end,tag=metric)=>({metric,value,period_start:start,period_end:end,unit:'USD',tag});
test('subtracts comparable YTD observations and retains both inputs',()=>{
  const first=flow('Operating Cash Flow',10,'2025-01-01','2025-03-31');
  const ytd=flow('Operating Cash Flow',27,'2025-01-01','2025-06-30');
  const q2=prepare([first,ytd]).find(row=>row.period_start==='2025-04-01');
  assert.equal(q2.value,17);
  assert.deepEqual(q2.inputs,[ytd,first]);
  assert.equal(prepare([ytd]).length,1);
  assert.equal(prepare([{...first,tag:'incompatible'},ytd]).length,2);
});
test('does not derive EPS by subtraction or difference balance-sheet facts',()=>{
  const a=flow('Diluted EPS',1,'2025-01-01','2025-03-31');
  const b=flow('Diluted EPS',4,'2025-01-01','2025-12-31');
  const c=flow('Total Assets',40,null,'2025-12-31');
  assert.deepEqual(prepare([a,b,c]),[a,b,c]);
});
test('missing capex is not zero; cash outflow capex reduces FCF',()=>{
  const cash=flow('Operating Cash Flow',10,'2025-01-01','2025-03-31');
  assert.equal(prepare([cash]).length,1);
  const capex={...cash,metric:'Capital Expenditures',value:-3};
  assert.equal(prepare([cash,capex]).find(row=>row.metric==='Free Cash Flow').value,7);
});
test('marketable components form short-term investments only when both exist and no aggregate was reported',()=>{
  const debt=flow('Marketable Debt Securities',24,null,'2026-10-25');
  const equity=flow('Marketable Equity Securities',44,null,'2026-10-25');
  assert.equal(prepare([debt]).some(row=>row.metric==='Short-Term Investments'),false);
  const derived=prepare([debt,equity]).find(row=>row.metric==='Short-Term Investments');
  assert.equal(derived.value,68);
  assert.deepEqual(derived.inputs,[debt,equity]);
  const direct=flow('Short-Term Investments',70,null,'2026-10-25');
  assert.deepEqual(prepare([debt,equity,direct]).filter(row=>row.metric==='Short-Term Investments'),[direct]);
});
test('reviewed NVIDIA quarterly cash flow yields the declared operating cash less capex definition',async()=>{
  const batch=JSON.parse(await readFile(new URL('../data/reviewed-nvda.json',import.meta.url),'utf8'));
  const filing=batch.filings.find(item=>item.accession==='0001045810-26-000088');
  const rows=filing.facts.map(([metric,period_start,period_end,unit,value])=>({metric,period_start,period_end,unit,value,tag:'reviewed-release'}));
  const prepared=prepare(rows);
  assert.equal(prepared.find(row=>row.metric==='Free Cash Flow' && row.period_start==='2026-07-27').value,43831000000);
  assert.equal(prepared.find(row=>row.metric==='Dividends Paid' && row.period_start==='2026-07-27').value,6026000000);
});
test('point-in-time shares preserve the observation date and stay distinct from diluted shares',()=>{
  const rows=normalize({
    'dei:EntityCommonStockSharesOutstanding':{shares:[{end:'2026-08-21',val:24100000000}]},
    WeightedAverageNumberOfDilutedSharesOutstanding:{shares:[{start:'2026-04-27',end:'2026-07-26',val:24200000000}]}
  });
  const shares=rows.find(row=>row.metric==='Shares Outstanding');
  assert.equal(shares.period_start,null);
  assert.equal(shares.period_end,'2026-08-21');
  assert.equal(shares.value,24100000000);
  assert.equal(rows.find(row=>row.metric==='Diluted Weighted Average Shares').value,24200000000);
});
test('flag accounting discrepancies but do not treat missing inputs as zero',()=>{
  const assets=flow('Total Assets',100,null,'2025-12-31');
  const debt={...assets,metric:'Total Liabilities',value:75};
  const equity={...assets,metric:'Shareholders’ Equity',value:20};
  assert.deepEqual(validateFinancials([assets,debt]),[]);
  assert.equal(validateFinancials([assets,debt,equity])[0].status,'review');
  assert.equal(validateFinancials([assets,debt,{...equity,value:25}])[0].status,'pass');
});
test('validates as-of input and keeps reviewed records from being dated before the filing',async()=>{
  assert.equal(asOfDate(null),null);
  assert.equal(asOfDate('2024-02-29'),'2024-02-29');
  for (const date of ['2026-02-30','2026-13-01','2026-1-1','0000-01-01','']) assert.throws(()=>asOfDate(date));
  assert.match(financialQuery,/available_at <.*America\/New_York/);
  const batch=JSON.parse(await readFile(new URL('../data/reviewed-nvda.json',import.meta.url),'utf8'));
  for (const filing of batch.filings) {
    for (const [,start,end] of filing.facts) {
      assert.ok(end<=filing.filed);
      assert.ok(!start || start<=end);
    }
  }
});

import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { db, migrate } from './db.mjs';
import { asOfDate, financialQuery } from './financial-query.mjs';
import { storeYahooPrices, yahooPrices } from './prices.mjs';
import { calculateMetrics, definitions } from './research/metrics.mjs';
import { detectAnomalies } from './research/anomalies.mjs';
import { discountedCashFlow, reverseDiscountedCashFlow } from './research/valuation.mjs';
import { macroSeries, series as macroDefinitions } from './research/macro.mjs';
import { compareFilings } from './research/filing-diff.mjs';
import { valuationHistory } from './research/market-valuation.mjs';
import { rollingCorrelation } from './research/correlation.mjs';
import { portfolioFundamentals, equalWeightReturn } from './research/portfolio.mjs';
import { assessFilters, validateFilters } from './research/screener.mjs';

const portfolioMetrics=new Set(['revenue_yoy','gross_margin','operating_margin','net_margin','fcf_margin',
  'ocf_conversion','fcf_conversion','debt_equity','roe','roa','roic']);

const assets = {'/':['index.html','text/html'], '/app.js':['app.js','text/javascript'], '/research-ui.js':['research-ui.js','text/javascript'], '/trend-chart.js':['trend-chart.js','text/javascript'], '/financials.mjs':['financials.mjs','text/javascript'], '/chart-data.mjs':['chart-data.mjs','text/javascript'], '/workspace-navigation.mjs':['workspace-navigation.mjs','text/javascript'], '/style.css':['style.css','text/css']};
const send = (response,status,body) => {
  response.writeHead(status,{'Content-Type':'application/json; charset=utf-8'});
  response.end(JSON.stringify(body));
};
await migrate();
createServer(async (request,response) => {
  try {
    const url = new URL(request.url,'http://localhost');
    if (request.method !== 'GET') return send(response,405,{error:'Method not allowed.'});
    if (assets[url.pathname]) {
      const [file,type] = assets[url.pathname];
      response.writeHead(200,{'Content-Type':type+'; charset=utf-8'});
      return response.end(await readFile(new URL('./public/'+file,import.meta.url)));
    }
    if (url.pathname === '/api/metrics/definitions') return send(response,200,{definitions});
    if (url.pathname === '/api/macro/series') {
      const id=url.searchParams.get('id');
      if (!id) return send(response,200,{series:macroDefinitions});
      let cutoff;
      try { cutoff=asOfDate(url.searchParams.get('as_of_date')); }
      catch (error) { return send(response,400,{error:error.message}); }
      if (!Object.hasOwn(macroDefinitions,id)) return send(response,400,{error:'Unknown macro series.'});
      try { return send(response,200,await macroSeries(id,cutoff)); }
      catch { return send(response,503,{error:'FRED data is unavailable. Try again later.'}); }
    }
    if (url.pathname === '/api/valuation/dcf') {
      try {
        const input=Object.fromEntries(url.searchParams);
        const model=discountedCashFlow(input);
        const reverse=input.targetPrice ? reverseDiscountedCashFlow(input,input.targetPrice) : null;
        const sensitivity=[-0.01,0,0.01].map(discountChange=>({discount:model.assumptions.discount+discountChange,
          values:[-0.05,0,0.05].map(growthChange=>{
            try { return discountedCashFlow({...input,discount:model.assumptions.discount+discountChange,
              growth:model.assumptions.growth+growthChange}).perShare; }
            catch { return null; }
          })}));
        return send(response,200,{...model,reverse,sensitivity,growthChanges:[-0.05,0,0.05]});
      } catch (error) { return send(response,400,{error:error.message}); }
    }
    if (url.pathname === '/api/peers/comparison') {
      const ids=[...new Set((url.searchParams.get('ciks') || '').split(',').filter(Boolean))];
      const frequency=url.searchParams.get('frequency') || 'quarterly';
      let cutoff;
      try { cutoff=asOfDate(url.searchParams.get('as_of_date')); }
      catch (error) { return send(response,400,{error:error.message}); }
      if (!ids.length || ids.length>12 || ids.some(id=>!/^\d{1,10}$/.test(id)) || !['quarterly','annual','ttm'].includes(frequency)) {
        return send(response,400,{error:'Select up to 12 companies and a supported frequency.'});
      }
      const companies=await db.query('SELECT cik,legal_name,sic,sic_description FROM companies WHERE cik=ANY($1::bigint[])',[ids]);
      await db.query('INSERT INTO company_history_jobs(cik) SELECT cik FROM companies WHERE cik=ANY($1::bigint[]) ON CONFLICT DO NOTHING',[ids]);
      const rows=await Promise.all(companies.rows.map(async company=>{
        const facts=await db.query(financialQuery,[company.cik,cutoff]);
        const calculated=calculateMetrics(facts.rows,{frequency,limit:1,sic:company.sic});
        return {...company,metrics:calculated};
      }));
      return send(response,200,{as_of_date:cutoff,frequency,companies:rows,
        note:'Fiscal period ends, accounting policies and currencies can differ.'});
    }
    if (url.pathname === '/api/portfolio/fundamentals') {
      const ids=(url.searchParams.get('ciks') || '').split(',').filter(Boolean);
      const rawWeights=(url.searchParams.get('weights') || '').split(',');
      const key=url.searchParams.get('metric') || '';
      const frequency=url.searchParams.get('frequency') || 'quarterly';
      let cutoff;
      try { cutoff=asOfDate(url.searchParams.get('as_of_date')); }
      catch (error) { return send(response,400,{error:error.message}); }
      if (!ids.length || ids.length>12 || ids.some(id=>!/^\d{1,10}$/.test(id)) ||
          new Set(ids.map(id=>String(Number(id)))).size!==ids.length || rawWeights.length!==ids.length ||
          rawWeights.some(value=>!value.trim() || !Number.isFinite(Number(value)) || Number(value)<=0) ||
          !portfolioMetrics.has(key) || !['quarterly','annual','ttm'].includes(frequency)) {
        return send(response,400,{error:'Select up to twelve unique companies, positive weights and a supported metric and frequency.'});
      }
      const {rows:companies}=await db.query('SELECT cik,legal_name,sic FROM companies WHERE cik=ANY($1::bigint[])',[ids]);
      if (companies.length!==ids.length) return send(response,400,{error:'One or more companies were not found.'});
      await db.query('INSERT INTO company_history_jobs(cik) SELECT cik FROM companies WHERE cik=ANY($1::bigint[]) ON CONFLICT DO NOTHING',[ids]);
      const byId=new Map(companies.map(company=>[String(company.cik),company]));
      const holdings=await Promise.all(ids.map(async (id,index)=>{
        const company=byId.get(String(Number(id)));
        const facts=await db.query(financialQuery,[company.cik,cutoff]);
        return {...company,weight:Number(rawWeights[index]),metrics:calculateMetrics(facts.rows,{frequency,limit:1,sic:company.sic})};
      }));
      return send(response,200,{as_of_date:cutoff,frequency,...portfolioFundamentals(holdings,key)});
    }
    if (url.pathname === '/api/screener') {
      const frequency=url.searchParams.get('frequency') || 'quarterly';
      const page=Number(url.searchParams.get('page') || 1);
      let cutoff,filters;
      try {
        cutoff=asOfDate(url.searchParams.get('as_of_date'));
        const raw=url.searchParams.get('filters');
        filters=validateFilters(raw ? JSON.parse(raw) : [{metric:url.searchParams.get('metric'),
          minimum:url.searchParams.get('minimum'),maximum:url.searchParams.get('maximum')}],definitions);
      } catch (error) {return send(response,400,{error:error.message});}
      if (!['quarterly','annual','ttm'].includes(frequency) || !Number.isInteger(page) || page<1 || page>1000) {
        return send(response,400,{error:'Check the frequency and page.'});
      }
      const {rows:companies}=await db.query(`SELECT c.cik,c.legal_name,c.sic,c.sic_description
        FROM companies c WHERE EXISTS (SELECT 1 FROM securities s WHERE s.cik=c.cik AND s.active)
          AND EXISTS (SELECT 1 FROM filings f JOIN financial_metrics m USING(accession) WHERE f.cik=c.cik)
        ORDER BY c.cik LIMIT 51 OFFSET $1`,[(page-1)*50]);
      const selected=companies.slice(0,50);
      const assessed=await Promise.all(selected.map(async company=>{
        const facts=await db.query(financialQuery,[company.cik,cutoff]);
        const result=assessFilters(calculateMetrics(facts.rows,{frequency,limit:1,sic:company.sic}),filters);
        return {...company,...result,metric:result.metrics[0]};
      }));
      const matches=assessed.filter(item=>item.matches);
      return send(response,200,{page,frequency,as_of_date:cutoff,filters,examined:assessed.length,
        unavailable:assessed.filter(item=>item.unavailable).length,matches,hasNext:companies.length>50,
        note:'All conditions must match. Each page evaluates up to 50 currently active issuers with imported facts. A current security universe can omit historical delistings.'});
    }
    if (url.pathname === '/api/backtests') {
      const ids=[...new Set((url.searchParams.get('ciks') || '').split(',').filter(Boolean))];
      const key=url.searchParams.get('metric') || '';
      const minimum=url.searchParams.get('minimum');
      let start,end;
      try { start=asOfDate(url.searchParams.get('start_date'));end=asOfDate(url.searchParams.get('end_date')); }
      catch (error) { return send(response,400,{error:error.message}); }
      if (!ids.length || ids.length>8 || ids.some(id=>!/^\d{1,10}$/.test(id)) || !start || !end || start>=end || end>new Date().toISOString().slice(0,10) ||
          (key && !definitions.some(item=>item.key===key)) || (minimum!=null && minimum!=='' && !Number.isFinite(Number(minimum))) || (key && (minimum===null || minimum===''))) {
        return send(response,400,{error:'Select up to eight companies, a valid date range, and a numeric filter threshold.'});
      }
      const companies=await db.query('SELECT cik,legal_name,sic FROM companies WHERE cik=ANY($1::bigint[])',[ids]);
      if (companies.rows.length!==ids.length) return send(response,400,{error:'One or more companies were not found.'});
      await db.query('INSERT INTO company_history_jobs(cik) SELECT cik FROM companies WHERE cik=ANY($1::bigint[]) ON CONFLICT DO NOTHING',[ids]);
      const cutoff=new Date(Date.parse(start)-86400000).toISOString().slice(0,10);
      const holdings=[],excluded=[];
      for (const company of companies.rows) {
        if (key) {
          const facts=await db.query(financialQuery,[company.cik,cutoff]);
          const metric=calculateMetrics(facts.rows,{frequency:'quarterly',limit:1,sic:company.sic}).find(item=>item.key===key);
          if (!metric || metric.value===null || metric.value<Number(minimum)) {
            excluded.push({company:company.legal_name,code:metric?.value==null ? 'missing_metric' : 'below_threshold',reason:metric?.value==null ? 'Metric unavailable at the entry cutoff.' : 'Did not meet the filter.',metric});
            continue;
          }
        }
        const security=await db.query('SELECT ticker,exchange FROM securities WHERE cik=$1 AND active',[company.cik]);
        if (security.rowCount!==1) {excluded.push({company:company.legal_name,code:'security_unavailable',reason:'A single active security is required.'});continue;}
        const {ticker,exchange}=security.rows[0];
        try { await storeYahooPrices(company.cik,exchange,ticker); }
        catch {excluded.push({company:company.legal_name,code:'price_unavailable',reason:'Yahoo price history could not be loaded.'});continue;}
        const prices=await db.query(`SELECT traded_on::text,adjusted_close::float8,adjusted_at,currency FROM price_daily
          WHERE cik=$1 AND exchange=$2 AND ticker=$3 AND adjusted_source='Yahoo Finance' AND adjusted_close>0
            AND currency='USD' AND ((traded_on BETWEEN $4::date AND LEAST($4::date+7,$5::date)) OR
              (traded_on BETWEEN GREATEST($5::date-7,$4::date) AND $5::date)) ORDER BY traded_on`,[company.cik,exchange,ticker,start,end]);
        const entry=prices.rows.find(row=>row.traded_on>=start && Date.parse(row.traded_on)-Date.parse(start)<=7*86400000);
        const exit=prices.rows.filter(row=>row.traded_on<=end && Date.parse(end)-Date.parse(row.traded_on)<=7*86400000).at(-1);
        if (!entry || !exit || entry.traded_on>=exit.traded_on || String(entry.adjusted_at)!==String(exit.adjusted_at)) {
          excluded.push({company:company.legal_name,code:'price_unavailable',reason:'Comparable provider-adjusted entry and exit prices were unavailable.'});continue;
        }
        holdings.push({cik:company.cik,company:company.legal_name,ticker,entry_date:entry.traded_on,exit_date:exit.traded_on,
          entry_adjusted:entry.adjusted_close,exit_adjusted:exit.adjusted_close,return:exit.adjusted_close/entry.adjusted_close-1,
          price_observed_at:entry.adjusted_at});
      }
      return send(response,200,{start_date:start,end_date:end,financial_cutoff:cutoff,metric:key || null,minimum:minimum==null || minimum===''?null:Number(minimum),
        holdings,excluded,portfolio_return:equalWeightReturn(holdings,excluded),
        note:'Equal-weight, buy-and-hold return requires common entry and exit trading dates and uses Yahoo adjusted closes. Fixed user-selected current issuers can introduce survivorship bias. Excludes trading costs. Provider adjustments and same-accession filing revisions are not independently verified.'});
    }
    if (url.pathname === '/api/companies') {
      const query = (url.searchParams.get('q') || 'NVDA').trim().slice(0,80);
      const {rows} = await db.query(`
        SELECT c.cik,c.legal_name,s.exchange,s.ticker FROM securities s JOIN companies c USING(cik)
        WHERE s.active AND (strpos(lower(c.legal_name),lower($1))>0 OR strpos(s.ticker,upper($1))=1)
        ORDER BY (ticker=upper($1)) DESC,ticker,exchange LIMIT 20
      `,[query]);
      return send(response,200,rows);
    }
    const filingMatch = url.pathname.match(/^\/api\/companies\/(\d{1,10})\/filings$/);
    if (filingMatch) {
      const [,cik] = filingMatch;
      const form = url.searchParams.get('form') || '';
      const from = url.searchParams.get('from') || '';
      const to = url.searchParams.get('to') || '';
      const term = (url.searchParams.get('q') || '').trim().slice(0,100);
      const page = Number(url.searchParams.get('page') || '1');
      const validDate = value => !value || (/^\d{4}-\d{2}-\d{2}$/.test(value) &&
        Number(value.slice(0,4))>0 && Number.isFinite(Date.parse(value)) &&
        new Date(value).toISOString().slice(0,10)===value);
      if (!['','10-K','10-Q','8-K','4','DEF 14A','13F-HR'].includes(form) || !validDate(from) || !validDate(to) ||
          (from && to && from>to) || !Number.isInteger(page) || page<1 || page>100000) {
        return send(response,400,{error:'Check the form, date range, or page number.'});
      }
      const {rows} = await db.query(`
        SELECT accession,form,filed::text,report_date::text,items,url,documents,status
        FROM filings WHERE cik=$1 AND ($2='' OR form IN ($2,$2||'/A'))
        AND ($3::date IS NULL OR filed >= $3) AND ($4::date IS NULL OR filed <= $4)
        AND ($5='' OR strpos(lower(concat_ws(' ',accession,form,items,documents::text)),lower($5))>0)
        ORDER BY filings.filed DESC,accepted_at DESC NULLS LAST,accession DESC
        LIMIT 11 OFFSET $6
      `,[cik,form,from||null,to||null,term,(page-1)*10]);
      return send(response,200,{filings:rows.slice(0,10),hasNext:rows.length>10,page});
    }
    const diffMatch=url.pathname.match(/^\/api\/companies\/(\d{1,10})\/filing-diff$/);
    if (diffMatch) {
      const older=url.searchParams.get('older') || '';
      const newer=url.searchParams.get('newer') || '';
      const section=url.searchParams.get('section') || 'risk';
      if (older===newer || ![older,newer].every(value=>/^\d{10}-\d{2}-\d{6}$/.test(value)) || !['risk','all'].includes(section)) {
        return send(response,400,{error:'Select two filings and a supported section.'});
      }
      const {rows}=await db.query('SELECT accession,form,filed::text,accepted_at,url FROM filings WHERE cik=$1 AND accession=ANY($2::text[])',[diffMatch[1],[older,newer]]);
      const first=rows.find(row=>row.accession===older), second=rows.find(row=>row.accession===newer);
      if (!first || !second || !['10-K','10-Q'].includes(first.form.replace('/A','')) ||
          first.form.replace('/A','')!==second.form.replace('/A','') ||
          (first.accepted_at && second.accepted_at ? first.accepted_at>=second.accepted_at : first.filed>=second.filed)) {
        return send(response,400,{error:'Select an earlier and a later filing of the same form for this company.'});
      }
      try { return send(response,200,{older:first,newer:second,section,...await compareFilings(first.url,second.url,section==='risk')}); }
      catch (error) { return send(response,503,{error:error.message}); }
    }
    const segmentsMatch=url.pathname.match(/^\/api\/companies\/(\d{1,10})\/segments$/);
    if (segmentsMatch) {
      let cutoff;
      try { cutoff=asOfDate(url.searchParams.get('as_of_date')); }
      catch (error) { return send(response,400,{error:error.message}); }
      const company=await db.query('SELECT 1 FROM companies WHERE cik=$1',[segmentsMatch[1]]);
      if (!company.rowCount) return send(response,404,{error:'Company not found.'});
      const {rows}=await db.query(`
        SELECT * FROM (SELECT DISTINCT ON (d.period_start,d.period_end,d.concept,d.dimensions,d.unit)
          d.period_start::text,d.period_end::text,d.concept,d.dimensions,d.unit,d.value,d.source_url,
          f.accession,f.form,f.accepted_at
        FROM dimensional_facts d JOIN filings f USING(accession)
        WHERE f.cik=$1 AND d.unit='USD' AND d.period_start IS NOT NULL
          AND (d.concept ~* '(Revenue|Sales|OperatingIncome)')
          AND ($2::date IS NULL OR (d.period_end<=$2 AND COALESCE(f.accepted_at,(f.filed+1)::timestamp AT TIME ZONE 'America/New_York') < (($2::date+1)::timestamp AT TIME ZONE 'America/New_York')))
        ORDER BY d.period_start,d.period_end,d.concept,d.dimensions,d.unit,f.accepted_at DESC NULLS LAST,f.filed DESC,f.accession DESC) latest
        ORDER BY period_end DESC LIMIT 1000
      `,[segmentsMatch[1],cutoff]);
      rows.sort((a,b)=>b.period_end.localeCompare(a.period_end));
      return send(response,200,{as_of_date:cutoff,facts:rows,
        note:'Original XBRL dimensions may overlap. Do not sum categories without checking the filing.'});
    }
    const expectationsMatch=url.pathname.match(/^\/api\/companies\/(\d{1,10})\/expectations$/);
    if (expectationsMatch) {
      let cutoff;
      try { cutoff=asOfDate(url.searchParams.get('as_of_date')); }
      catch (error) { return send(response,400,{error:error.message}); }
      const {rows}=await db.query(`SELECT e.source_url,e.content,e.extracted_at,f.accession,f.filed::text,f.accepted_at
        FROM filing_excerpts e JOIN filings f USING(accession)
        WHERE f.cik=$1 AND e.kind='possible_guidance' AND ($2::date IS NULL OR
          COALESCE(f.accepted_at,(f.filed+1)::timestamp AT TIME ZONE 'America/New_York') < (($2::date+1)::timestamp AT TIME ZONE 'America/New_York'))
        ORDER BY f.filed DESC,e.source_url,e.content_hash LIMIT 50`,[expectationsMatch[1],cutoff]);
      return send(response,200,{excerpts:rows,as_of_date:cutoff,note:'Automatically selected passages. Review the full filing; these are not structured analyst estimates.'});
    }
    const ownershipMatch=url.pathname.match(/^\/api\/companies\/(\d{1,10})\/insiders$/);
    if (ownershipMatch) {
      let cutoff;
      try { cutoff=asOfDate(url.searchParams.get('as_of_date')); }
      catch (error) { return send(response,400,{error:error.message}); }
      const {rows}=await db.query(`WITH transactions AS (
          SELECT t.transaction_date,t.security_title,t.transaction_code,t.direction,t.shares,t.price,t.derivative,t.owners,t.footnotes,
            t.source_url,f.accession,f.filed,COALESCE(f.accepted_at,(f.filed+1)::timestamp AT TIME ZONE 'America/New_York') AS available_at
          FROM ownership_transactions t JOIN filings f USING(accession) WHERE t.issuer_cik=$1
          UNION ALL
          SELECT b.transaction_date,b.security_title,b.transaction_code,b.direction,b.shares,b.price,b.derivative,b.owners,b.footnotes,
            b.source_url,b.accession,b.filed,(b.filed+1)::timestamp AT TIME ZONE 'America/New_York'
          FROM insider_bulk_transactions b WHERE b.issuer_cik=$1
            AND NOT EXISTS (SELECT 1 FROM ownership_transactions t WHERE t.accession=b.accession)
        ) SELECT transaction_date::text,security_title,transaction_code,direction,shares,price,derivative,owners,footnotes,source_url,accession,filed::text
        FROM transactions WHERE $2::date IS NULL OR available_at < (($2::date+1)::timestamp AT TIME ZONE 'America/New_York')
        ORDER BY transaction_date DESC NULLS LAST,filed DESC LIMIT 100`,[ownershipMatch[1],cutoff]);
      return send(response,200,{transactions:rows,as_of_date:cutoff,
        note:'Form 4 XML and SEC quarterly datasets. Codes include grants, conversions and other activity; verify footnotes. Quarterly data is delayed and coverage may be incomplete.'});
    }
    const priceMatch = url.pathname.match(/^\/api\/companies\/(\d{1,10})\/prices$/);
    if (priceMatch) {
      const ticker = url.searchParams.get('ticker') || '';
      const exchange = url.searchParams.get('exchange') || '';
      const {rowCount} = await db.query(
        'SELECT 1 FROM securities WHERE cik=$1 AND active AND ticker=$2 AND exchange=$3',
        [priceMatch[1],ticker,exchange]);
      if (!rowCount) return send(response,404,{error:'Trading symbol not found.'});
      try {
        return send(response,200,await storeYahooPrices(priceMatch[1],exchange,ticker));
      } catch {
        return send(response,503,{error:'Yahoo Finance prices are unavailable. Try again shortly.'});
      }
    }
    const valuationMatch=url.pathname.match(/^\/api\/companies\/(\d{1,10})\/valuation$/);
    if (valuationMatch) {
      const company=await db.query('SELECT 1 FROM companies WHERE cik=$1',[valuationMatch[1]]);
      if (!company.rowCount) return send(response,404,{error:'Company not found.'});
      const {rows:securities}=await db.query('SELECT ticker,exchange FROM securities WHERE cik=$1 AND active',[valuationMatch[1]]);
      if (securities.length!==1) return send(response,200,{points:[],reason:'A single active share class is required for this estimate.'});
      try {
        const quote=await storeYahooPrices(valuationMatch[1],securities[0].exchange,securities[0].ticker);
        const history=await valuationHistory(valuationMatch[1],quote,async (cik,cutoff)=>(await db.query(financialQuery,[cik,cutoff])).rows);
        return send(response,200,history);
      } catch { return send(response,503,{error:'Valuation history is unavailable. Try again later.'}); }
    }
    const benchmarkMatch=url.pathname.match(/^\/api\/companies\/(\d{1,10})\/benchmark$/);
    if (benchmarkMatch) {
      const benchmark=url.searchParams.get('symbol') || 'SPY';
      if (!['SPY','QQQ'].includes(benchmark)) return send(response,400,{error:'Choose SPY or QQQ.'});
      const {rows:securities}=await db.query('SELECT ticker,exchange FROM securities WHERE cik=$1 AND active',[benchmarkMatch[1]]);
      if (securities.length!==1) return send(response,400,{error:'A single active share class is required.'});
      try {
        const [stock,index]=await Promise.all([storeYahooPrices(benchmarkMatch[1],securities[0].exchange,securities[0].ticker),yahooPrices(benchmark)]);
        if (stock.currency!==index.currency) return send(response,400,{error:'The company and benchmark use different quote currencies.'});
        const indexByDay=new Map(index.prices.filter(row=>row.adjusted_close>0).map(row=>[row.traded_on,row.adjusted_close]));
        const last=stock.prices.at(-1)?.traded_on;
        const cutoff=last ? Date.parse(last)-365*86400000 : 0;
        const matched=stock.prices.filter(row=>row.adjusted_close>0 && indexByDay.has(row.traded_on) && Date.parse(row.traded_on)>=cutoff);
        if (matched.length<2) return send(response,200,{points:[],note:'Comparable adjusted prices are unavailable.'});
        const stockBase=matched[0].adjusted_close, indexBase=indexByDay.get(matched[0].traded_on);
        const points=matched.map(row=>({date:row.traded_on,stock_return:(row.adjusted_close/stockBase-1)*100,
          benchmark_return:(indexByDay.get(row.traded_on)/indexBase-1)*100}));
        return send(response,200,{benchmark,ticker:securities[0].ticker,points,
          note:'Matched trading dates, Yahoo adjusted close. The difference is relative return in percentage points, not causal attribution.'});
      } catch {return send(response,503,{error:'Benchmark history is unavailable.'});}
    }
    const macroMatch=url.pathname.match(/^\/api\/companies\/(\d{1,10})\/macro-overlay$/);
    if (macroMatch) {
      const id=url.searchParams.get('series') || 'DGS10';
      const window=Number(url.searchParams.get('window') || 60);
      if (!Object.hasOwn(macroDefinitions,id) || macroDefinitions[id].frequency!=='daily' || ![30,60,90].includes(window)) {
        return send(response,400,{error:'Select a daily macro series and a 30, 60 or 90 observation window.'});
      }
      const {rows:securities}=await db.query('SELECT ticker,exchange FROM securities WHERE cik=$1 AND active',[macroMatch[1]]);
      if (securities.length!==1) return send(response,400,{error:'A single active share class is required.'});
      try {
        const [quote,signal]=await Promise.all([storeYahooPrices(macroMatch[1],securities[0].exchange,securities[0].ticker),macroSeries(id,null)]);
        const points=rollingCorrelation(quote.prices,signal.observations,window);
        return send(response,200,{series:id,window,points,note:'Correlation of daily adjusted stock returns with changes in the macro series. Descriptive, not causal; current FRED revisions and provider price adjustments apply.'});
      } catch {return send(response,503,{error:'Macro overlay data is unavailable.'});}
    }
    const financialMatch=url.pathname.match(/^\/api\/companies\/(\d{1,10})\/financials$/);
    if (financialMatch) {
      let asOf;
      try { asOf=asOfDate(url.searchParams.get('as_of_date')); }
      catch (error) { return send(response,400,{error:error.message}); }
      const {rows}=await db.query(financialQuery,[financialMatch[1],asOf]);
      return send(response,200,{as_of_date:asOf,financials:rows});
    }
    const metricsMatch=url.pathname.match(/^\/api\/companies\/(\d{1,10})\/(metrics|anomalies)$/);
    if (metricsMatch) {
      let cutoff;
      try { cutoff=asOfDate(url.searchParams.get('as_of_date')); }
      catch (error) { return send(response,400,{error:error.message}); }
      const frequency=url.searchParams.get('frequency') || 'quarterly';
      const limit=Number(url.searchParams.get('limit') || 20);
      const requested=(url.searchParams.get('metrics') || '').split(',').filter(Boolean);
      if (!['quarterly','annual','ttm'].includes(frequency) || !Number.isInteger(limit) || limit<1 || limit>80 ||
          requested.some(key=>!definitions.some(spec=>spec.key===key))) {
        return send(response,400,{error:'Check frequency, limit and metric names.'});
      }
      const found=await db.query('SELECT sic FROM companies WHERE cik=$1',[metricsMatch[1]]);
      if (!found.rowCount) return send(response,404,{error:'Company not found.'});
      const {rows}=await db.query(financialQuery,[metricsMatch[1],cutoff]);
      if (metricsMatch[2]==='anomalies') {
        const anomalies=detectAnomalies(rows,{sic:found.rows[0].sic});
        const validation=await db.query(`SELECT v.checks,v.checked_at,f.accession,f.url,f.form,f.filed::text FROM filing_validation v
          JOIN filings f USING(accession) WHERE f.cik=$1 AND ($2::date IS NULL OR
            COALESCE(f.accepted_at,(f.filed+1)::timestamp AT TIME ZONE 'America/New_York') < (($2::date+1)::timestamp AT TIME ZONE 'America/New_York'))
          ORDER BY f.filed DESC LIMIT 4`,[metricsMatch[1],cutoff]);
        for (const filing of validation.rows) for (const check of (filing.checks || [])) {
          if (check.status!=='review') continue;
          anomalies.push({type:'data_quality',title:`Reconciliation needs review: ${check.metric}`,
            period_end:check.period_end,severity:'review',current_value:check.actual,previous_value:check.expected,
            explanation:'Reported and calculated amounts differ beyond the current tolerance.',
            suggestion:'Check the original statement, rounding, noncontrolling interests and source mapping.',
            sources:[{url:filing.url,form:filing.form,accession:filing.accession}]});
        }
        return send(response,200,{as_of_date:cutoff,anomalies});
      }
      const results=calculateMetrics(rows,{frequency,limit,sic:found.rows[0].sic});
      return send(response,200,{as_of_date:cutoff,frequency,metrics:requested.length ? results.filter(item=>requested.includes(item.key)) : results});
    }
    const match = url.pathname.match(/^\/api\/companies\/(\d{1,10})$/);
    if (!match) return send(response,404,{error:'Page not found.'});
    const cik = match[1];
    const [company,securities,filings,financials,prices,priceHistory] = await Promise.all([
      db.query('SELECT * FROM companies WHERE cik=$1',[cik]),
      db.query('SELECT ticker,exchange FROM securities WHERE cik=$1 AND active ORDER BY ticker',[cik]),
      db.query(`SELECT DISTINCT form,status FROM filings WHERE cik=$1 AND form IN ('10-K','10-Q','10-K/A','10-Q/A')`,[cik]),
      db.query(financialQuery,[cik,null]),
      db.query(`SELECT DISTINCT ON (p.exchange,p.ticker) p.exchange,p.ticker,traded_on::text,close,currency
        FROM price_daily p JOIN securities s USING(exchange,ticker,cik)
        WHERE p.cik=$1 AND s.active AND traded_on<=current_date ORDER BY p.exchange,p.ticker,traded_on DESC`,[cik]),
      db.query(`SELECT p.exchange,p.ticker,traded_on::text,close,currency
        FROM price_daily p JOIN securities s USING(exchange,ticker,cik)
        WHERE p.cik=$1 AND s.active AND traded_on BETWEEN current_date-interval '1 year' AND current_date
        ORDER BY p.traded_on`,[cik])
    ]);
    if (!company.rowCount) return send(response,404,{error:'Company not found.'});
    await db.query('INSERT INTO company_history_jobs(cik) VALUES($1) ON CONFLICT DO NOTHING',[cik]);
    const job=await db.query('SELECT status,error FROM company_history_jobs WHERE cik=$1',[cik]);
    return send(response,200,{company:company.rows[0],securities:securities.rows,filings:filings.rows,financials:financials.rows,prices:prices.rows,priceHistory:priceHistory.rows,history:job.rows[0]});
  } catch (error) {
    console.error(error);
    if (response.headersSent) return response.destroy();
    send(response,500,{error:'Unable to load data.'});
  }
}).listen(process.env.PORT || 3000,()=>console.log('Stock Fundamentals API is running.'));

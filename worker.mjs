import { XMLParser } from 'fast-xml-parser';
import { setTimeout as delay } from 'node:timers/promises';
import { readdir, readFile } from 'node:fs/promises';
import { db, migrate, transaction } from './db.mjs';
import { validateFinancials } from './financial-validation.mjs';
import { normalize } from './metrics.mjs';
import { processDimensionalJob } from './research/dimensional-ingestion.mjs';
import { processEarningsJob } from './research/earnings-ingestion.mjs';
import { processOwnershipJob } from './research/ownership-ingestion.mjs';
import { processInsiderBulkJob } from './research/insider-bulk-ingestion.mjs';
import { importReviewed } from './import-reviewed.mjs';
import { preserveRawVersion, preserveCurrentMetrics } from './research/fact-versions.mjs';

const agent = process.env.SEC_USER_AGENT;
if (!agent || !agent.includes('@')) throw new Error('Set SEC_USER_AGENT to your project name and contact email.');
const forms = ['10-K','10-Q','8-K','10-K/A','10-Q/A','8-K/A','4','4/A','DEF 14A','13F-HR','13F-HR/A'];
const sec = 'https://www.sec.gov';
const normalizationVersion='2026-12-fundamentals-1';
const data = 'https://data.sec.gov';
const cikPath = cik => String(cik).padStart(10,'0');
const archive = (cik, accession) => `${sec}/Archives/edgar/data/${cik}/${accession.replaceAll('-','')}`;
const xml = new XMLParser({ignoreAttributes:false, parseTagValue:false});
const list = item => item ? [].concat(item) : [];
const seeds = (process.env.SEED_TICKERS || 'NVDA,AAPL,MSFT').split(',').map(ticker => ticker.trim().toUpperCase());
const eightKConcurrency = Number(process.env.EIGHT_K_CONCURRENCY || 4);
if (!Number.isInteger(eightKConcurrency) || eightKConcurrency < 1 || eightKConcurrency > 8) {
  throw new Error('EIGHT_K_CONCURRENCY must be an integer from 1 to 8.');
}
let nextRequest = 0;
async function request(url, {json = true, missing = false, binary = false} = {}) {
  while (Date.now() < nextRequest) await delay(nextRequest - Date.now());
  nextRequest = Date.now() + 350;
  const response = await fetch(url, {headers:{'User-Agent':agent}, signal:AbortSignal.timeout(30000)});
  if (missing && response.status === 404) return null;
  if (response.status === 429 || response.status === 403) {
    nextRequest = Math.max(nextRequest, Date.now() + 60000);
  }
  if (!response.ok) throw new Error(`SEC HTTP ${response.status} for ${url}`);
  return binary ? Buffer.from(await response.arrayBuffer()) : json ? response.json() : response.text();
}
async function refreshDirectory() {
  const {data: rows} = await request(sec+'/files/company_tickers_exchange.json');
  await transaction(async client => {
    await client.query('UPDATE securities SET active=false WHERE active');
    await client.query(`
      INSERT INTO companies(cik,legal_name) SELECT DISTINCT ON (cik) cik, name
      FROM jsonb_to_recordset($1) AS r(cik bigint,name text,ticker text,exchange text)
      ORDER BY cik,name ON CONFLICT(cik) DO UPDATE SET legal_name=excluded.legal_name
    `, [JSON.stringify(rows.map(([cik,name,ticker,exchange])=>({cik,name,ticker,exchange})))]);
    await client.query(`
      INSERT INTO securities(exchange,ticker,cik)
      SELECT DISTINCT exchange,ticker,cik FROM jsonb_to_recordset($1) AS r(cik bigint,ticker text,exchange text)
      WHERE exchange IS NOT NULL AND ticker IS NOT NULL
      ON CONFLICT(exchange,ticker,cik) DO UPDATE SET active=true
    `, [JSON.stringify(rows.map(([cik,,ticker,exchange])=>({cik,ticker,exchange})))]);
  });
}
async function discover(cik, {history = false} = {}) {
  const submission = await request(`${data}/submissions/CIK${cikPath(cik)}.json`);
  await db.query(`UPDATE companies SET sic=$2,sic_description=$3,fiscal_year_end=$4 WHERE cik=$1`,
    [cik,submission.sic || null,submission.sicDescription || null,submission.fiscalYearEnd || null]);
  const recent = submission.filings.recent;
  const cutoff = new Date();
  if (history) cutoff.setUTCFullYear(cutoff.getUTCFullYear() - 5);
  else cutoff.setUTCDate(cutoff.getUTCDate() - 10);
  const oldest = cutoff.toISOString().slice(0,10);
  const batches = [recent];
  if (history) {
    for (const file of submission.filings.files.filter(item => item.filingTo >= oldest)) {
      batches.push(await request(`${data}/submissions/${file.name}`));
    }
  }
  await transaction(async client => {
    for (const entries of batches) {
      const filings = entries.accessionNumber.flatMap((accession,i) => {
        if (!forms.includes(entries.form[i]) || entries.filingDate[i] < oldest) return [];
        return [{accession,form:entries.form[i],filed:entries.filingDate[i],
          accepted_at:entries.acceptanceDateTime?.[i] || null,report_date:entries.reportDate?.[i] || null,
          items:entries.items?.[i] || '',url:`${archive(cik,accession)}/${entries.primaryDocument[i]}`}];
      });
      await client.query(`
        INSERT INTO filings(accession,cik,form,filed,accepted_at,report_date,items,url)
        SELECT accession,$1,form,filed,accepted_at,report_date,items,url
        FROM jsonb_to_recordset($2) AS r(accession text,form text,filed date,accepted_at timestamptz,report_date date,items text,url text)
        ON CONFLICT(accession) DO NOTHING
      `,[cik, JSON.stringify(filings)]);
    }
  });
}
async function poll() {
  const found = new Set();
  for (const form of forms) {
    const owner=form==='4' || form==='4/A' ? 'include' : 'exclude';
    const body = await request(`${sec}/cgi-bin/browse-edgar?action=getcurrent&type=${encodeURIComponent(form)}&owner=${owner}&count=100&output=atom`,{json:false});
    const feed = xml.parse(body).feed;
    if (!feed) throw new Error('Unexpected EDGAR feed response.');
    for (const entry of list(feed.entry)) {
      const href = list(entry.link).find(link => link['@_href']?.includes('/Archives/'))?.['@_href'];
      const match = href?.match(/\/data\/(\d+)\/\d+\/(\d{10}-\d{2}-\d{6})-index\.html?$/);
      if (!match || !forms.includes(entry.category?.['@_term'])) continue;
      const [,cik,accession] = match;
      const {rowCount} = await db.query('SELECT 1 FROM securities WHERE cik=$1 AND active AND NOT EXISTS(SELECT 1 FROM filings WHERE accession=$2) LIMIT 1',[cik,accession]);
      if (rowCount) found.add(cik);
    }
  }
  for (const cik of found) await discover(cik);
}
async function reconcile() {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-US', {
    timeZone:'America/New_York', year:'numeric', month:'2-digit', day:'2-digit'
  }).formatToParts(new Date()).map(({type,value})=>[type,value]));
  const date = new Date(`${parts.year}-${parts.month}-${parts.day}T00:00:00Z`);
  const checked = new Set();
  const directories = new Map();
  for (let days=0; days<7; days++,date.setUTCDate(date.getUTCDate()-1)) {
    if ([0,6].includes(date.getUTCDay())) continue;
    const stamp = date.toISOString().slice(0,10).replaceAll('-','');
    const quarter = Math.floor(date.getUTCMonth()/3)+1;
    const directory = `${sec}/Archives/edgar/daily-index/${date.getUTCFullYear()}/QTR${quarter}`;
    if (!directories.has(directory)) {
      const listing = await request(directory+'/index.json');
      directories.set(directory,new Set(listing.directory.item.map(item=>item.name)));
    }
    const name = `master.${stamp}.idx`;
    if (!directories.get(directory).has(name)) continue;
    const body = await request(directory+'/'+name,{json:false,missing:true});
    for (const line of body?.split('\n') ?? []) {
      const [cik,,form,,file] = line.trim().split('|');
      if (!forms.includes(form) || checked.has(cik) || !file) continue;
      const accession = file.split('/').at(-1).replace(/\.txt$/,'');
      const {rowCount} = await db.query('SELECT 1 FROM securities WHERE cik=$1 AND active AND NOT EXISTS(SELECT 1 FROM filings WHERE accession=$2) LIMIT 1',[cik,accession]);
      if (rowCount) {
        await discover(cik);
        checked.add(cik);
      }
    }
  }
}
async function processFiling(filing, cache) {
  const {cik,accession,form,items} = filing;
  if (!form.startsWith('8-K') && !form.startsWith('10-K') && !form.startsWith('10-Q')) {
    await db.query("UPDATE filings SET status='ready',error=NULL WHERE accession=$1",[accession]);
    return;
  }
  if (form.startsWith('8-K')) {
    let documents = [];
    if (items.split(/[,;\s]+/).includes('2.02')) {
      const indexUrl = `${archive(cik,accession)}/${accession}-index.htm`;
      const body = await request(indexUrl,{json:false});
      documents = [...body.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)].flatMap(([,row]) => {
        const type = row.match(/<td[^>]*>\s*(EX-99(?:\.\d+)?)\s*<\/td>/i)?.[1];
        const href = row.match(/href="([^"]+)"/i)?.[1];
        if (!type || !href) return [];
        const url = new URL(href,indexUrl);
        return url.origin === sec ? [{type,url:url.href}] : [];
      });
    }
    await db.query("UPDATE filings SET status='ready',documents=$2,error=NULL WHERE accession=$1",[accession,JSON.stringify(documents)]);
    return;
  }
  if (!cache.has(cik)) cache.set(cik, request(`${data}/api/xbrl/companyfacts/CIK${cikPath(cik)}.json`,{missing:true}));
  const companyFacts = await cache.get(cik);
  const facts = {};
  for (const namespace of ['us-gaap','dei']) {
    for (const [tag,concept] of Object.entries(companyFacts?.facts?.[namespace] ?? {})) {
      const units = Object.fromEntries(Object.entries(concept.units).map(([unit,entries])=>[unit,entries.filter(entry=>entry.accn===accession)]).filter(([,entries])=>entries.length));
      if (Object.keys(units).length) facts[namespace==='dei' ? 'dei:'+tag : tag] = units;
    }
  }
  if (!Object.keys(facts).length) throw new Error('No Company Facts for this accession yet.');
  const rows = normalize(facts);
  await transaction(async client => {
    await client.query('SELECT 1 FROM filings WHERE accession=$1 FOR UPDATE',[accession]);
    const existing=await client.query('SELECT payload FROM xbrl_facts WHERE accession=$1',[accession]);
    if (existing.rowCount) await preserveRawVersion(client,accession,existing.rows[0].payload);
    await preserveRawVersion(client,accession,facts);
    if (existing.rowCount) await preserveCurrentMetrics(client,accession);
    await client.query('INSERT INTO xbrl_facts VALUES($1,$2) ON CONFLICT(accession) DO UPDATE SET payload=excluded.payload',[accession,JSON.stringify(facts)]);
    await client.query('DELETE FROM financial_metrics WHERE accession=$1',[accession]);
    await client.query(`
      INSERT INTO financial_metrics(accession,metric,tag,period_start,period_end,unit,value)
      SELECT $1,metric,tag,period_start,period_end,unit,value FROM jsonb_to_recordset($2)
      AS r(metric text,tag text,period_start date,period_end date,unit text,value numeric)
    `,[accession,JSON.stringify(rows)]);
    await client.query(`INSERT INTO filing_validation(accession,checks) VALUES($1,$2)
      ON CONFLICT(accession) DO UPDATE SET checks=excluded.checks,checked_at=now()`,
      [accession,JSON.stringify(validateFinancials(rows.map(row=>({...row,accession}))))]);
    await client.query(`INSERT INTO normalization_versions(accession,version) VALUES($1,$2)
      ON CONFLICT(accession) DO UPDATE SET version=excluded.version,updated_at=now()`,[accession,normalizationVersion]);
    await client.query('UPDATE filings SET status=$2,error=NULL WHERE accession=$1',[accession,rows.length ? 'ready' : 'unsupported']);
  });
}
async function normalizeExisting() {
  const {rows}=await db.query(`
    SELECT x.accession FROM xbrl_facts x
    JOIN filings f USING(accession) LEFT JOIN normalization_versions n USING(accession)
    WHERE n.version IS DISTINCT FROM $1 ORDER BY f.filed DESC LIMIT 1
  `,[normalizationVersion]);
  const record=rows[0];
  if (!record) return false;
  const updated=await transaction(async client=>{
    await client.query('SELECT 1 FROM filings WHERE accession=$1 FOR UPDATE',[record.accession]);
    const fresh=await client.query(`SELECT x.payload,n.version FROM xbrl_facts x
      LEFT JOIN normalization_versions n USING(accession) WHERE x.accession=$1`,[record.accession]);
    if (!fresh.rowCount || fresh.rows[0].version===normalizationVersion) return false;
    const payload=fresh.rows[0].payload;
    const metrics=normalize(payload);
    await preserveRawVersion(client,record.accession,payload);
    await preserveCurrentMetrics(client,record.accession);
    // Replace the complete set, as the explicit rebuild does. An old mapping
    // can disappear as well as change; retaining it would publish stale facts.
    await client.query('DELETE FROM financial_metrics WHERE accession=$1',[record.accession]);
    await client.query(`
      INSERT INTO financial_metrics(accession,metric,tag,period_start,period_end,unit,value)
      SELECT $1,metric,tag,period_start,period_end,unit,value FROM jsonb_to_recordset($2)
      AS r(metric text,tag text,period_start date,period_end date,unit text,value numeric)
    `,[record.accession,JSON.stringify(metrics)]);
    await client.query(`INSERT INTO filing_validation(accession,checks) VALUES($1,$2)
      ON CONFLICT(accession) DO UPDATE SET checks=excluded.checks,checked_at=now()`,
      [record.accession,JSON.stringify(validateFinancials(metrics.map(row=>({...row,accession:record.accession}))))]);
    await client.query(`INSERT INTO normalization_versions(accession,version) VALUES($1,$2)
      ON CONFLICT(accession) DO UPDATE SET version=excluded.version,updated_at=now()`,[record.accession,normalizationVersion]);
    return true;
  });
  if (updated) console.log('Refreshed financial mappings',record.accession);
  return true;
}
async function normalizationQueue() {
  while (true) {
    try { if (!await normalizeExisting()) await delay(30000); }
    catch (error) { console.error('Financial mapping refresh',error.message);await delay(30000); }
  }
}
async function companyHistoryQueue() {
  while (true) {
    try {
      const {rows}=await db.query("SELECT cik,attempts FROM company_history_jobs WHERE status='pending' AND retry_at<=now() ORDER BY updated_at LIMIT 1");
      const job=rows[0];
      if (!job) {await delay(10000);continue;}
      try {
        await discover(job.cik,{history:true});
        await db.query("UPDATE company_history_jobs SET status='ready',error=NULL,updated_at=now() WHERE cik=$1",[job.cik]);
        console.log('Queued company history',job.cik);
      } catch(error) {
        const attempts=job.attempts+1;
        await db.query(`UPDATE company_history_jobs SET attempts=$2,error=$3,
          retry_at=now()+make_interval(mins=>$4::integer),updated_at=now() WHERE cik=$1`,
          [job.cik,attempts,error.message.slice(0,500),Math.min(2**Math.min(attempts,10),1440)]);
        console.error('Company history',job.cik,error.message);
      }
    } catch(error) {console.error('Company history queue',error.message);await delay(30000);}
  }
}
async function work(currentReports) {
  const {rows} = await db.query(`
    SELECT f.* FROM filings f
    WHERE status='pending' AND retry_at<=now() AND (form LIKE '8-K%')=$2
    ORDER BY
      CASE WHEN form IN ('10-K','10-Q','10-K/A','10-Q/A') AND EXISTS (
        SELECT 1 FROM securities s WHERE s.cik=f.cik AND s.active AND s.ticker=ANY($1)
      ) THEN 0 ELSE 1 END,
      GREATEST(f.filed, f.first_seen_at::date) DESC, f.filed DESC, f.accession DESC
    LIMIT 25
  `,[seeds,currentReports]);
  const cache = new Map();
  let cursor = 0;
  async function consume() {
    while (cursor < rows.length) {
      const filing = rows[cursor++];
      try {
        await processFiling(filing,cache);
        console.log('Processed',filing.form,filing.accession);
      } catch (error) {
        const attempts = filing.attempts+1;
        await db.query(`
          UPDATE filings SET attempts=$2,error=$3,retry_at=now()+make_interval(mins => $4::integer),status=$5 WHERE accession=$1
        `,[filing.accession,attempts,error.message,Math.min(2**attempts,1440),attempts>=12?'failed':'pending']);
        console.error(filing.accession,error.message);
      }
    }
  }
  await Promise.allSettled(Array.from({length:currentReports ? eightKConcurrency : 2},consume))
    .then(results=>{
      for (const result of results) if (result.status==='rejected') console.error('Filing queue',result.reason);
    });
}
await migrate();
const lock = await db.connect();
if (!(await lock.query('SELECT pg_try_advisory_lock(211850) AS acquired')).rows[0].acquired) {
  throw new Error('An ingestion worker is already running.');
}
for (const filename of await readdir(new URL('./data/',import.meta.url)).catch(()=>[])) {
  if (!filename.startsWith('reviewed-') || !filename.endsWith('.json')) continue;
  try {
    await importReviewed(JSON.parse(await readFile(new URL(`./data/${filename}`,import.meta.url),'utf8')));
    console.log('Imported reviewed filing data',filename);
  } catch (error) {console.error('Reviewed filing import',filename,error.message);}
}
let refreshed = 0, polled = 0, reconciled = 0;
let seeded = false;
async function run(label, task) {
  try { await task(); } catch (error) { console.error(label,error.message); }
}
async function processQueue(currentReports) {
  while (true) {
    await run(currentReports ? '8-K queue' : 'Financial reports queue',()=>work(currentReports));
    await delay(1000);
  }
}
async function dimensionalQueue() {
  while (true) {
    await run('Dimensional filings',()=>processDimensionalJob(request));
    await delay(3000);
  }
}
async function earningsQueue() {
  while (true) {
    await run('Earnings exhibits',()=>processEarningsJob(request));
    await delay(3000);
  }
}
async function ownershipQueue() {
  while (true) {
    await run('Ownership filings',()=>processOwnershipJob(request));
    await delay(3000);
  }
}
async function insiderBulkQueue() {
  while (true) {
    await run('SEC insider datasets',()=>processInsiderBulkJob(request));
    await delay(5000);
  }
}
async function discoverFilings() {
  while (true) {
    await run('Directory',async () => {
      if (Date.now()-refreshed < 86400000) return;
      await refreshDirectory();
      refreshed = Date.now();
    });
    await run('History',async () => {
      if (!refreshed || seeded) return;
      const {rows} = await db.query('SELECT DISTINCT cik FROM securities WHERE active AND ticker=ANY($1)',[seeds]);
      for (const {cik} of rows) await discover(cik,{history:true});
      seeded = true;
    });
    await run('RSS',async () => {
      if (Date.now()-polled < 120000) return;
      polled = Date.now();
      await poll();
    });
    await run('Daily indexes',async () => {
      if (Date.now()-reconciled < 86400000) return;
      reconciled = Date.now();
      await reconcile();
    });
    await delay(15000);
  }
}
await Promise.all([discoverFilings(),processQueue(true),processQueue(false),dimensionalQueue(),earningsQueue(),ownershipQueue(),insiderBulkQueue(),normalizationQueue(),companyHistoryQueue()]);

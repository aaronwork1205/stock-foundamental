import {readFile} from 'node:fs/promises';
import {db,migrate} from '../../db.mjs';
import {importReviewed} from '../../import-reviewed.mjs';
const url=new URL(process.env.DATABASE_URL||'about:blank');
if(!['localhost','127.0.0.1','[::1]'].includes(url.hostname)||url.pathname!=='/stock_review'||process.env.DESIGN_REVIEW_DB!=='1')throw new Error('Use the dedicated local stock_review database.');
const read=async path=>JSON.parse(await readFile(new URL(path,import.meta.url),'utf8'));
const curated=await read('../../data/reviewed-nvda.json'),snapshot=await read('./observations.json');
try{
 await migrate();for(const b of [curated,...snapshot.batches])await importReviewed(b);
 const companies=[[1045810,'NVIDIA CORP','NVDA','Nasdaq','3674','Semiconductors and related devices'],[320193,'Apple Inc.','AAPL','Nasdaq','3571','Electronic computers'],[19617,'JPMORGAN CHASE & CO','JPM','NYSE','6021','National commercial banks'],[789019,'MICROSOFT CORP','MSFT','Nasdaq','7372','Prepackaged software']];
 for(const [cik,name,ticker,exchange,sic,industry] of companies){
  await db.query('INSERT INTO companies(cik,legal_name,sic,sic_description) VALUES($1,$2,$3,$4) ON CONFLICT(cik) DO UPDATE SET sic=excluded.sic,sic_description=excluded.sic_description',[cik,name,sic,industry]);
  await db.query('INSERT INTO securities(cik,ticker,exchange) VALUES($1,$2,$3) ON CONFLICT DO NOTHING',[cik,ticker,exchange]);
  await db.query('INSERT INTO company_history_jobs(cik,status) VALUES($1,$2) ON CONFLICT(cik) DO UPDATE SET status=excluded.status',[cik,cik===789019?'pending':'ready']);
 }
 await db.query("UPDATE filings SET status='ready' WHERE accession IN (SELECT DISTINCT accession FROM reviewed_filing_facts)");
 for(const [d,c] of [...snapshot.closes,...snapshot.additional_closes])await db.query("INSERT INTO price_daily(cik,exchange,ticker,traded_on,close,currency) VALUES(1045810,'Nasdaq','NVDA',$1,$2,'USD') ON CONFLICT DO NOTHING",[d,c]);
 const split=snapshot.split_history;await db.query("INSERT INTO split_history_coverage(exchange,ticker,cik,source,covers_from,covers_through) VALUES('Nasdaq','NVDA',1045810,$1,$2,$3) ON CONFLICT DO NOTHING",[split.source,split.from,split.through]);
 console.log('QA seed loaded. NVIDIA fiscal history, Apple sparse periods, JPMorgan bank statements and Microsoft queued coverage. The worker is not started.');
}finally{await db.end();}

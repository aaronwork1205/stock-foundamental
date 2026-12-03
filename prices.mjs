import { execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { db, transaction } from './db.mjs';

const run = promisify(execFile);
const script = fileURLToPath(new URL('./price-history.py', import.meta.url));
const cache = new Map();
const pending = new Map();
const stored = new Map();
const pendingStorage = new Map();
const hour = 60 * 60 * 1000;

export async function yahooPrices(ticker) {
  const symbol = ticker.replaceAll('.', '-');
  if (!/^[A-Z0-9][A-Z0-9-]{0,19}$/.test(symbol)) throw new Error('Unsupported ticker.');
  const saved = cache.get(symbol);
  if (saved && Date.now() - saved.updated < hour) return saved.data;
  if (pending.has(symbol)) return pending.get(symbol);
  if (pending.size >= 4) {
    if (saved) return {...saved.data, stale:true};
    throw new Error('Price service busy.');
  }
  const task = run(process.env.YFINANCE_PYTHON || 'python3', [script,symbol], {
    timeout:20000, maxBuffer:512*1024,
    env:{...process.env,XDG_CACHE_HOME:'/tmp/stock-fundamentals-cache'}
  }).then(({stdout})=>{
    const result = {...JSON.parse(stdout),symbol,source:'Yahoo Finance',fetched_at:new Date().toISOString()};
    if (cache.size>=128 && !cache.has(symbol)) cache.delete(cache.keys().next().value);
    cache.set(symbol,{updated:Date.now(),data:result});
    return result;
  }).catch(()=>{
    if (saved) return {...saved.data,stale:true};
    throw new Error('Yahoo Finance did not return prices.');
  }).finally(()=>pending.delete(symbol));
  pending.set(symbol,task);
  return task;
}

export async function storeYahooPrices(cik,exchange,ticker) {
  let result;
  try { result=await yahooPrices(ticker); }
  catch (providerError) {
    const {rows}=await db.query(`SELECT p.traded_on::text AS traded_on,p.close::float8,p.currency,p.adjusted_close::float8,p.adjusted_source,
      (SELECT max(a.value)::float8 FROM corporate_actions a WHERE (a.cik,a.exchange,a.ticker,a.action_date)=(p.cik,p.exchange,p.ticker,p.traded_on) AND a.action_type='split' AND a.source='Yahoo Finance') AS split_ratio
      FROM price_daily p WHERE p.cik=$1 AND p.exchange=$2 AND p.ticker=$3 AND p.close>0 ORDER BY p.traded_on DESC LIMIT 1300`,[cik,exchange,ticker]);
    if (!rows.length) throw providerError;
    const currency=rows[0].currency;
    const prices=rows.filter(p=>p.currency===currency).reverse();let start=null,prior=null;
    for(const p of prices){if(p.adjusted_source!=='Yahoo Finance'||p.adjusted_close==null){start=null;prior=null;continue;}if(!prior||Date.parse(p.traded_on)-Date.parse(prior)>10*864e5)start=p.traded_on;prior=p.traded_on;}
    const coverage=await db.query('SELECT covers_from::text,source FROM split_history_coverage WHERE cik=$1 AND exchange=$2 AND ticker=$3 AND covers_through>=$4::date ORDER BY covers_from ASC LIMIT 1',[cik,exchange,ticker,prices.at(-1).traded_on]);
    const window=coverage.rows[0];const source=window?.source||'Yahoo Finance';
    const events=await db.query("SELECT action_date::text AS date,value::float8,'split' AS type FROM corporate_actions WHERE cik=$1 AND exchange=$2 AND ticker=$3 AND source=$4 AND action_type='split' AND action_date<=$5::date ORDER BY action_date",[cik,exchange,ticker,source,prices.at(-1).traded_on]);
    return {symbol:ticker,currency,source:'Stored closing prices',stale:true,fetched_at:null,split_coverage_from:window?.covers_from||start,split_events:events.rows,prices};
  }
  const key=JSON.stringify([String(cik),exchange,ticker,result.fetched_at]);
  if (stored.has(key)) return result;
  if (pendingStorage.has(key)) {await pendingStorage.get(key);return result;}
  const write=transaction(async client=>{
    await client.query(`
      INSERT INTO price_daily(exchange,ticker,cik,traded_on,close,currency,adjusted_close,adjusted_source,adjusted_at)
      SELECT $1,$2,$3,p.traded_on,p.close,$4,p.adjusted_close,'Yahoo Finance',$6::timestamptz
      FROM jsonb_to_recordset($5) AS p(traded_on date,close numeric,adjusted_close numeric)
      WHERE p.close>0
      ON CONFLICT(exchange,ticker,cik,traded_on) DO UPDATE SET
        adjusted_close=COALESCE(excluded.adjusted_close,price_daily.adjusted_close),
        adjusted_source=CASE WHEN excluded.adjusted_close IS NULL THEN price_daily.adjusted_source ELSE excluded.adjusted_source END,
        adjusted_at=CASE WHEN excluded.adjusted_close IS NULL THEN price_daily.adjusted_at ELSE excluded.adjusted_at END
      WHERE price_daily.currency=excluded.currency
    `,[exchange,ticker,cik,result.currency,JSON.stringify(result.prices),result.fetched_at]);
    await client.query(`
      INSERT INTO corporate_actions(exchange,ticker,cik,action_date,action_type,value,source)
      SELECT $1,$2,$3,p.traded_on,'dividend',p.dividend,'Yahoo Finance'
      FROM jsonb_to_recordset($4) AS p(traded_on date,dividend numeric) WHERE p.dividend>0
      ON CONFLICT(exchange,ticker,cik,action_date,action_type,source) DO UPDATE SET value=excluded.value
    `,[exchange,ticker,cik,JSON.stringify(result.prices)]);
    await client.query(`
      INSERT INTO corporate_actions(exchange,ticker,cik,action_date,action_type,value,source)
      SELECT $1,$2,$3,p.traded_on,'split',p.split_ratio,'Yahoo Finance'
      FROM jsonb_to_recordset($4) AS p(traded_on date,split_ratio numeric) WHERE p.split_ratio>0
      ON CONFLICT(exchange,ticker,cik,action_date,action_type,source) DO UPDATE SET value=excluded.value
    `,[exchange,ticker,cik,JSON.stringify(result.prices)]);
    const dates=result.prices.map(p=>p.traded_on).sort();
    if(dates.length)await client.query(`INSERT INTO split_history_coverage(exchange,ticker,cik,source,covers_from,covers_through) VALUES($1,$2,$3,'Yahoo Finance',$4,$5)
      ON CONFLICT(exchange,ticker,cik,source) DO UPDATE SET covers_from=excluded.covers_from,covers_through=excluded.covers_through,checked_at=now()
      WHERE excluded.covers_through>=split_history_coverage.covers_through`,[exchange,ticker,cik,dates[0],dates.at(-1)]);
  }).then(()=>{
    if (stored.size>=128) stored.delete(stored.keys().next().value);
    stored.set(key,true);
  }).finally(()=>pendingStorage.delete(key));
  pendingStorage.set(key,write);
  await write;
  return result;
}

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
    return {symbol:ticker,currency,source:'Stored closing prices',stale:true,fetched_at:null,split_coverage_from:start,prices};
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
  }).then(()=>{
    if (stored.size>=128) stored.delete(stored.keys().next().value);
    stored.set(key,true);
  }).finally(()=>pendingStorage.delete(key));
  pendingStorage.set(key,write);
  await write;
  return result;
}

import { db, transaction } from '../db.mjs';
import { parseFredCsv } from './fred-csv.mjs';

export const series = {
  DGS10:{name:'10-year Treasury yield',unit:'%',frequency:'daily'},
  DGS2:{name:'2-year Treasury yield',unit:'%',frequency:'daily'},
  DGS30:{name:'30-year Treasury yield',unit:'%',frequency:'daily'},
  DFII10:{name:'10-year real yield',unit:'%',frequency:'daily'},
  T10Y2Y:{name:'10-year minus 2-year yield',unit:'pp',frequency:'daily'},
  FEDFUNDS:{name:'Effective federal funds rate',unit:'%',frequency:'monthly'},
  WALCL:{name:'Federal Reserve total assets',unit:'millions USD',frequency:'weekly'},
  WTREGEN:{name:'Treasury general account',unit:'millions USD',frequency:'weekly'},
  WRESBAL:{name:'Reserve balances',unit:'millions USD',frequency:'weekly'},
  RRPONTSYD:{name:'Overnight reverse repurchase agreements',unit:'billions USD',frequency:'daily'},
  BAMLC0A0CM:{name:'US investment-grade credit spread',unit:'pp',frequency:'daily'},
  BAMLH0A0HYM2:{name:'US high-yield credit spread',unit:'pp',frequency:'daily'},
  CPIAUCSL:{name:'Consumer price index',unit:'index',frequency:'monthly'},
  CPILFESL:{name:'Core consumer price index',unit:'index',frequency:'monthly'},
  PCEPI:{name:'PCE price index',unit:'index',frequency:'monthly'},
  PCEPILFE:{name:'Core PCE price index',unit:'index',frequency:'monthly'},
  GDP:{name:'Gross domestic product',unit:'billions USD',frequency:'quarterly'},
  UNRATE:{name:'Unemployment rate',unit:'%',frequency:'monthly'},
  ICSA:{name:'Initial jobless claims',unit:'persons',frequency:'weekly'},
  VIXCLS:{name:'VIX close',unit:'index',frequency:'daily'},
  DTWEXBGS:{name:'Trade-weighted US dollar index',unit:'index',frequency:'daily'}
};

const pending=new Map();

async function refresh(id) {
  if (pending.has(id)) return pending.get(id);
  const task=(async()=>{
    const response=await fetch(`https://fred.stlouisfed.org/graph/fredgraph.csv?id=${encodeURIComponent(id)}`,{signal:AbortSignal.timeout(20000)});
    if (!response.ok) throw new Error(`FRED request failed (${response.status}).`);
    const payload=await response.text();
    if (payload.length>5_000_000) throw new Error('FRED response is too large.');
    const observations=parseFredCsv(payload,id);
    await transaction(async client=>{
      await client.query('SELECT pg_advisory_xact_lock(hashtext($1))',[`fred:${id}`]);
      await client.query('INSERT INTO macro_series(series_id) VALUES($1) ON CONFLICT DO NOTHING',[id]);
      await client.query(`
        INSERT INTO macro_observations(series_id,observation_date,value)
        SELECT $1,input.observation_date,input.value
        FROM jsonb_to_recordset($2) AS input(observation_date date,value numeric)
        WHERE NOT EXISTS (
          SELECT 1 FROM LATERAL (
            SELECT value FROM macro_observations WHERE series_id=$1 AND observation_date=input.observation_date
            ORDER BY observed_at DESC LIMIT 1
          ) previous WHERE previous.value=input.value
        )
      `,[id,JSON.stringify(observations)]);
      await client.query('UPDATE macro_series SET last_fetched=now() WHERE series_id=$1',[id]);
    });
  })().finally(()=>pending.delete(id));
  pending.set(id,task);
  return task;
}

export async function macroSeries(id,cutoff) {
  if (!Object.hasOwn(series,id)) throw new RangeError('Unknown macro series.');
  let stale=false;
  const current=await db.query('SELECT last_fetched FROM macro_series WHERE series_id=$1',[id]);
  if (!cutoff && (!current.rowCount || Date.now()-new Date(current.rows[0].last_fetched).getTime()>12*60*60*1000)) {
    try { await refresh(id); }
    catch (error) {
      if (!current.rowCount) throw error;
      stale=true;
    }
  }
  const {rows}=await db.query(`
    SELECT DISTINCT ON (observation_date) observation_date::text,value,observed_at
    FROM macro_observations WHERE series_id=$1
      AND ($2::date IS NULL OR (observation_date<=$2 AND observed_at<(($2::date+1)::timestamp AT TIME ZONE 'America/New_York')))
    ORDER BY observation_date,observed_at DESC
  `,[id,cutoff]);
  return {id,...series[id],source:`https://fred.stlouisfed.org/series/${id}`,
    vintage:'Observations are known to this application at their first retrieval; historical release times are not provided.',
    stale,observations:rows};
}

import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { db, transaction } from '../db.mjs';

const parser=fileURLToPath(new URL('./xbrl.py',import.meta.url));
const sec='https://www.sec.gov';

function extract(xml,cik) {
  return new Promise((resolve,reject)=>{
    const process=spawn('python3',[parser,String(cik)],{stdio:['pipe','pipe','pipe']});
    const stdout=[];
    const stderr=[];
    let size=0;
    const timeout=setTimeout(()=>process.kill(),30000);
    process.stdout.on('data',chunk=>{
      size+=chunk.length;
      if (size>20_000_000) process.kill();
      else stdout.push(chunk);
    });
    process.stderr.on('data',chunk=>stderr.push(chunk));
    process.on('error',error=>{clearTimeout(timeout);reject(error);});
    process.stdin.on('error',()=>{});
    process.on('close',code=>{
      clearTimeout(timeout);
      if (code!==0) return reject(new Error('XBRL parser failed: '+Buffer.concat(stderr).toString('utf8').slice(0,300)));
      try { resolve(JSON.parse(Buffer.concat(stdout).toString('utf8'))); }
      catch { reject(new Error('XBRL parser returned invalid JSON.')); }
    });
    process.stdin.end(xml);
  });
}

export async function processDimensionalJob(request) {
  await db.query(`
    INSERT INTO dimensional_jobs(accession)
    SELECT f.accession FROM filings f
    WHERE f.status='ready' AND f.form IN ('10-K','10-Q','10-K/A','10-Q/A')
      AND NOT EXISTS (SELECT 1 FROM dimensional_jobs j WHERE j.accession=f.accession)
    ORDER BY f.filed DESC LIMIT 50 ON CONFLICT DO NOTHING
  `);
  const {rows}=await db.query(`
    SELECT j.*,f.cik FROM dimensional_jobs j JOIN filings f USING(accession)
    WHERE j.status='pending' AND j.retry_at<=now() ORDER BY f.filed DESC LIMIT 1
  `);
  const job=rows[0];
  if (!job) return;
  try {
    const base=`${sec}/Archives/edgar/data/${job.cik}/${job.accession.replaceAll('-','')}`;
    const index=await request(base+'/index.json');
    const candidate=index?.directory?.item?.find(item=>/^[A-Za-z0-9_.-]+_htm\.xml$/i.test(item.name));
    if (!candidate) {
      await db.query("UPDATE dimensional_jobs SET status='unsupported',error=$2,updated_at=now() WHERE accession=$1",
        [job.accession,'No extracted inline XBRL instance was listed.']);
      return;
    }
    const source=base+'/'+candidate.name;
    const raw=await request(source,{json:false});
    if (raw.length>25_000_000) throw new Error('XBRL instance exceeds the size limit.');
    const facts=await extract(raw,job.cik);
    await transaction(async client=>{
      for (let offset=0;offset<facts.length;offset+=1000) {
        await client.query(`
          INSERT INTO dimensional_facts(accession,concept,context_id,dimensions,period_start,period_end,unit,value,decimals,source_url)
          SELECT $1,concept,context_id,dimensions,period_start,period_end,unit,value,decimals,$3
          FROM jsonb_to_recordset($2) AS r(concept text,context_id text,dimensions jsonb,period_start date,period_end date,unit text,value numeric,decimals text)
          ON CONFLICT DO NOTHING
        `,[job.accession,JSON.stringify(facts.slice(offset,offset+1000)),source]);
      }
      await client.query("UPDATE dimensional_jobs SET status='ready',error=NULL,updated_at=now() WHERE accession=$1",[job.accession]);
    });
    console.log('Indexed dimensional facts',job.accession,facts.length);
  } catch (error) {
    const attempts=job.attempts+1;
    await db.query(`UPDATE dimensional_jobs SET attempts=$2,error=$3,retry_at=now()+make_interval(mins=>$4::integer),
      status=$5,updated_at=now() WHERE accession=$1`,[job.accession,attempts,error.message.slice(0,500),
      Math.min(2**attempts,1440),attempts>=8?'failed':'pending']);
    console.error('Dimensional facts',job.accession,error.message);
  }
}

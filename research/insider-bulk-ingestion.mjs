import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { db, transaction } from '../db.mjs';

const parser=fileURLToPath(new URL('./insider_bulk.py',import.meta.url));
const archives=new Map();

export function completedQuarters(now=new Date()) {
  const available=new Date(now);
  available.setUTCDate(available.getUTCDate()-21);
  let year=available.getUTCFullYear();
  let quarter=Math.floor(available.getUTCMonth()/3);
  const result=[];
  for(let i=0;i<4;i++) {
    if(quarter===0){quarter=4;year--;}
    result.push(`${year}q${quarter}`);quarter--;
  }
  return result;
}

function parse(buffer,cik) {
  return new Promise((resolve,reject)=>{
    const child=spawn('python3',[parser,String(cik)],{stdio:['pipe','pipe','pipe']});
    const output=[];let size=0;
    const timer=setTimeout(()=>child.kill(),60000);
    child.stdout.on('data',chunk=>{size+=chunk.length;if(size>20_000_000)child.kill();else output.push(chunk);});
    child.stderr.resume();child.stdin.on('error',()=>{});
    child.on('error',error=>{clearTimeout(timer);reject(error);});
    child.on('close',code=>{
      clearTimeout(timer);
      if(code!==0)return reject(new Error('SEC insider dataset extraction failed.'));
      try {resolve(JSON.parse(Buffer.concat(output).toString('utf8')));}
      catch {reject(new Error('Invalid SEC insider dataset response.'));}
    });
    child.stdin.end(buffer);
  });
}

export async function processInsiderBulkJob(request) {
  const quarters=completedQuarters();
  await db.query(`INSERT INTO insider_bulk_jobs(cik,quarter)
    SELECT c.cik,q.quarter FROM company_history_jobs c CROSS JOIN unnest($1::text[]) AS q(quarter)
    WHERE NOT EXISTS (SELECT 1 FROM insider_bulk_jobs j WHERE j.cik=c.cik AND j.quarter=q.quarter)
    LIMIT 40 ON CONFLICT DO NOTHING`,[quarters]);
  const {rows}=await db.query(`SELECT * FROM insider_bulk_jobs WHERE status='pending' AND retry_at<=now()
    ORDER BY quarter DESC,updated_at LIMIT 1`);
  const job=rows[0];if(!job)return;
  try {
    const now=Date.now();
    let entry=archives.get(job.quarter);
    if(!entry || now-entry.time>86400000) {
      const url=`https://www.sec.gov/files/datastandardsinnovation/data/insider-transactions-data-sets/${job.quarter}_form345.zip`;
      const buffer=await request(url,{binary:true});
      if(buffer.length>40_000_000)throw new Error('SEC insider dataset exceeds size limit.');
      entry={time:now,buffer};
      if(archives.size>=4)archives.delete(archives.keys().next().value);
      archives.set(job.quarter,entry);
    }
    const facts=await parse(entry.buffer,job.cik);
    await transaction(async client=>{
      for(let offset=0;offset<facts.length;offset+=500) {
        const batch=facts.slice(offset,offset+500).map(fact=>({...fact,source_url:
          `https://www.sec.gov/Archives/edgar/data/${job.cik}/${fact.accession.replaceAll('-','')}/${fact.accession}-index.htm`}));
        await client.query(`INSERT INTO insider_bulk_transactions(accession,transaction_kind,transaction_id,issuer_cik,filed,
          transaction_date,security_title,transaction_code,direction,shares,price,derivative,owners,footnotes,source_url,dataset_quarter)
          SELECT accession,transaction_kind,transaction_id,$1,filed,transaction_date,security_title,transaction_code,direction,
            shares,price,derivative,owners,footnotes,source_url,$3
          FROM jsonb_to_recordset($2) AS r(accession text,transaction_kind text,transaction_id text,filed date,
            transaction_date date,security_title text,transaction_code text,direction text,shares numeric,price numeric,
            derivative boolean,owners jsonb,footnotes jsonb,source_url text)
          ON CONFLICT DO NOTHING`,[job.cik,JSON.stringify(batch),job.quarter]);
      }
      await client.query("UPDATE insider_bulk_jobs SET status='ready',error=NULL,updated_at=now() WHERE cik=$1 AND quarter=$2",[job.cik,job.quarter]);
    });
    console.log('Indexed SEC insider dataset',job.cik,job.quarter,facts.length);
  } catch(error) {
    const attempts=job.attempts+1;
    await db.query(`UPDATE insider_bulk_jobs SET attempts=$3,error=$4,retry_at=now()+make_interval(mins=>$5::integer),
      updated_at=now() WHERE cik=$1 AND quarter=$2`,[job.cik,job.quarter,attempts,error.message.slice(0,500),Math.min(2**Math.min(attempts,10),1440)]);
    console.error('SEC insider dataset',job.cik,job.quarter,error.message);
  }
}

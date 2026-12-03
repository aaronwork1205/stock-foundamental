import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { db, transaction } from '../db.mjs';

const parser=fileURLToPath(new URL('./ownership.py',import.meta.url));

function parse(document) {
  return new Promise((resolve,reject)=>{
    const child=spawn('python3',[parser],{stdio:['pipe','pipe','pipe']});
    const output=[];
    const timeout=setTimeout(()=>child.kill(),30000);
    child.stdout.on('data',chunk=>output.push(chunk));
    child.stderr.resume();child.stdin.on('error',()=>{});
    child.on('error',error=>{clearTimeout(timeout);reject(error);});
    child.on('close',code=>{
      clearTimeout(timeout);
      if(code!==0) return reject(new Error('Form 4 XML parsing failed.'));
      try {resolve(JSON.parse(Buffer.concat(output).toString('utf8')));}
      catch {reject(new Error('Invalid Form 4 extraction result.'));}
    });
    child.stdin.end(document);
  });
}

export async function processOwnershipJob(request) {
  await db.query(`INSERT INTO ownership_jobs(accession)
    SELECT f.accession FROM filings f WHERE f.status='ready' AND f.form IN ('4','4/A')
      AND NOT EXISTS (SELECT 1 FROM ownership_jobs j WHERE j.accession=f.accession)
    ORDER BY f.filed DESC LIMIT 50 ON CONFLICT DO NOTHING`);
  const {rows}=await db.query(`SELECT j.*,f.url FROM ownership_jobs j JOIN filings f USING(accession)
    WHERE j.status='pending' AND j.retry_at<=now() ORDER BY f.filed DESC LIMIT 1`);
  const job=rows[0];
  if(!job)return;
  try {
    const url=new URL(job.url);
    if(url.origin!=='https://www.sec.gov' || !url.pathname.startsWith('/Archives/edgar/data/')) throw new Error('Unsupported Form 4 URL.');
    const document=await request(url.href,{json:false});
    if(document.length>5_000_000) throw new Error('Form 4 exceeds the size limit.');
    const transactions=(await parse(document)).map((item,index)=>({...item,sequence:index}));
    await transaction(async client=>{
      await client.query(`INSERT INTO ownership_transactions(accession,sequence,issuer_cik,transaction_date,security_title,
        transaction_code,direction,shares,price,derivative,owners,footnotes,source_url)
        SELECT $1,sequence,issuer_cik,transaction_date,security_title,transaction_code,direction,shares,price,derivative,owners,footnotes,$3
        FROM jsonb_to_recordset($2) AS r(sequence integer,issuer_cik bigint,transaction_date date,security_title text,
          transaction_code text,direction text,shares numeric,price numeric,derivative boolean,owners jsonb,footnotes jsonb)
        ON CONFLICT(accession,sequence) DO NOTHING`,[job.accession,JSON.stringify(transactions),url.href]);
      await client.query("UPDATE ownership_jobs SET status='ready',error=NULL,updated_at=now() WHERE accession=$1",[job.accession]);
    });
    console.log('Indexed Form 4 transactions',job.accession,transactions.length);
  } catch(error) {
    const attempts=job.attempts+1;
    await db.query(`UPDATE ownership_jobs SET attempts=$2,error=$3,retry_at=now()+make_interval(mins=>$4::integer),
      status=$5,updated_at=now() WHERE accession=$1`,[job.accession,attempts,error.message.slice(0,500),
      Math.min(2**attempts,1440),attempts>=8?'failed':'pending']);
    console.error('Form 4',job.accession,error.message);
  }
}

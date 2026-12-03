import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { db, transaction } from '../db.mjs';
import { possibleGuidance } from './earnings-text.mjs';

const parser=fileURLToPath(new URL('./filing-text.py',import.meta.url));

function visibleParagraphs(document) {
  return new Promise((resolve,reject)=>{
    const child=spawn('python3',[parser],{stdio:['pipe','pipe','pipe']});
    const output=[];
    let size=0;
    const timeout=setTimeout(()=>child.kill(),30000);
    child.stdout.on('data',chunk=>{size+=chunk.length;if(size>12_000_000) child.kill(); else output.push(chunk);});
    child.stderr.resume();
    child.stdin.on('error',()=>{});
    child.on('error',error=>{clearTimeout(timeout);reject(error);});
    child.on('close',code=>{
      clearTimeout(timeout);
      if (code!==0) return reject(new Error('Earnings exhibit text extraction failed.'));
      try {resolve(JSON.parse(Buffer.concat(output).toString('utf8')));}
      catch {reject(new Error('Earnings exhibit extraction returned invalid JSON.'));}
    });
    child.stdin.end(document);
  });
}

export async function processEarningsJob(request) {
  await db.query(`
    INSERT INTO excerpt_jobs(accession)
    SELECT f.accession FROM filings f WHERE f.status='ready' AND f.form IN ('8-K','8-K/A')
      AND f.items LIKE '%2.02%' AND jsonb_array_length(f.documents)>0
      AND NOT EXISTS (SELECT 1 FROM excerpt_jobs j WHERE j.accession=f.accession)
    ORDER BY f.filed DESC LIMIT 50 ON CONFLICT DO NOTHING
  `);
  const {rows}=await db.query(`
    SELECT j.*,f.cik,f.documents FROM excerpt_jobs j JOIN filings f USING(accession)
    WHERE j.status='pending' AND j.retry_at<=now() ORDER BY f.filed DESC LIMIT 1
  `);
  const job=rows[0];
  if (!job) return;
  try {
    const prefix=`/Archives/edgar/data/${job.cik}/${job.accession.replaceAll('-','')}/`;
    const documents=job.documents.filter(document=>/^EX-99(?:\.\d+)?$/i.test(document.type)).slice(0,4);
    const excerpts=[];
    for (const document of documents) {
      const url=new URL(document.url);
      if (url.origin!=='https://www.sec.gov' || !url.pathname.startsWith(prefix)) continue;
      const html=await request(url.href,{json:false});
      if (html.length>12_000_000) throw new Error('Earnings exhibit exceeds the size limit.');
      const paragraphs=await visibleParagraphs(html);
      for (const content of possibleGuidance(paragraphs)) {
        excerpts.push({source_url:url.href,content,hash:createHash('sha256').update(content).digest('hex')});
      }
    }
    await transaction(async client=>{
      await client.query(`
        INSERT INTO filing_excerpts(accession,source_url,kind,content,content_hash)
        SELECT $1,source_url,'possible_guidance',content,hash FROM jsonb_to_recordset($2)
          AS r(source_url text,content text,hash text) ON CONFLICT DO NOTHING
      `,[job.accession,JSON.stringify(excerpts)]);
      await client.query("UPDATE excerpt_jobs SET status='ready',error=NULL,updated_at=now() WHERE accession=$1",[job.accession]);
    });
    console.log('Indexed earnings excerpts',job.accession,excerpts.length);
  } catch (error) {
    const attempts=job.attempts+1;
    await db.query(`UPDATE excerpt_jobs SET attempts=$2,error=$3,retry_at=now()+make_interval(mins=>$4::integer),
      status=$5,updated_at=now() WHERE accession=$1`,[job.accession,attempts,error.message.slice(0,500),
      Math.min(2**attempts,1440),attempts>=8?'failed':'pending']);
    console.error('Earnings excerpts',job.accession,error.message);
  }
}

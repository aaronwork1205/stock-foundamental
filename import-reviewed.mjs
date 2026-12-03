import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { db, migrate, transaction } from './db.mjs';
import { asOfDate } from './financial-query.mjs';
import { metrics } from './metrics.mjs';

export async function importReviewed(batch) {
  if (!Number.isSafeInteger(batch.cik) || batch.cik<=0 || typeof batch.name!=='string') throw new Error('Invalid company.');
  await transaction(async client=>{
    await client.query('INSERT INTO companies(cik,legal_name) VALUES($1,$2) ON CONFLICT DO NOTHING',[batch.cik,batch.name]);
    for (const filing of batch.filings) {
      if (!/^\d{10}-\d{2}-\d{6}$/.test(filing.accession) ||
          ![filing.document,filing.source].every(name=>/^[A-Za-z0-9._-]+\.html?$/.test(name)) ||
          !['8-K','10-Q','10-K'].includes(filing.form) || !Number.isFinite(Date.parse(filing.accepted_at))) {
        throw new Error('Invalid reviewed filing.');
      }
      const base='https://www.sec.gov/Archives/edgar/data/'+batch.cik+'/'+filing.accession.replaceAll('-','')+'/';
      await client.query(`INSERT INTO filings(accession,cik,form,filed,accepted_at,report_date,items,url)
        VALUES($1,$2,$3,$4,$5,$6,$7,$8) ON CONFLICT DO NOTHING`,
        [filing.accession,batch.cik,filing.form,asOfDate(filing.filed),filing.accepted_at,asOfDate(filing.report_date),filing.items,base+filing.document]);
      const owner=await client.query('SELECT 1 FROM filings WHERE accession=$1 AND cik=$2 AND form=$3',[filing.accession,batch.cik,filing.form]);
      if (!owner.rowCount) throw new Error('Accession conflicts with an existing filing.');
      for (const [metric,start,end,unit,value,source=filing.source] of filing.facts) {
        if (!Object.hasOwn(metrics,metric) || !['USD','USD/shares','shares'].includes(unit) ||
            !/^[A-Za-z0-9._-]+\.html?$/.test(source) || !Number.isFinite(value) || !asOfDate(end) ||
            end>filing.filed || (start && (!asOfDate(start) || start>end))) throw new Error('Invalid reviewed fact.');
        const params=[filing.accession,metric,start,end,unit,value,base+source];
        const saved=await client.query(`INSERT INTO reviewed_filing_facts(accession,metric,period_start,period_end,unit,value,source_url)
          VALUES($1,$2,$3,$4,$5,$6,$7) ON CONFLICT DO NOTHING`,params);
        if (!saved.rowCount) {
          const same=await client.query(`SELECT 1 FROM reviewed_filing_facts WHERE accession=$1 AND metric=$2
            AND period_start IS NOT DISTINCT FROM $3 AND period_end=$4 AND unit=$5 AND value=$6 AND source_url=$7`,params);
          if (!same.rowCount) throw new Error('Reviewed fact differs from stored data. Supply a new filing accession for a revision.');
        }
      }
    }
  });
}

if (process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) {
  try {
    if (!process.argv[2]) throw new Error('Supply a reviewed filing JSON path.');
    const batch=JSON.parse(await readFile(process.argv[2],'utf8'));
    await migrate();
    await importReviewed(batch);
  console.log('Imported reviewed facts for CIK '+batch.cik+'.');
  } finally {
    await db.end();
  }
}

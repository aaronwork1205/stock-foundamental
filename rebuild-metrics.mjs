import { db, migrate, transaction } from './db.mjs';
import { validateFinancials } from './financial-validation.mjs';
import { normalize } from './metrics.mjs';
import { preserveRawVersion, preserveCurrentMetrics } from './research/fact-versions.mjs';

try {
  await migrate();
  let cursor = '';
  let updated = 0;
  while (true) {
    const {rows} = await db.query(
      'SELECT accession FROM xbrl_facts WHERE accession>$1 ORDER BY accession LIMIT 25',[cursor]);
    if (!rows.length) break;
    for (const {accession} of rows) {
      await transaction(async client => {
        await client.query('SELECT 1 FROM filings WHERE accession=$1 FOR UPDATE',[accession]);
        const current=await client.query('SELECT payload FROM xbrl_facts WHERE accession=$1',[accession]);
        if (!current.rowCount) return;
        const payload=current.rows[0].payload;
        const metrics=normalize(payload);
        await preserveRawVersion(client,accession,payload);
        await preserveCurrentMetrics(client,accession);
        await client.query('DELETE FROM financial_metrics WHERE accession=$1',[accession]);
        await client.query(`
          INSERT INTO financial_metrics(accession,metric,tag,period_start,period_end,unit,value)
          SELECT $1,metric,tag,period_start,period_end,unit,value FROM jsonb_to_recordset($2)
          AS r(metric text,tag text,period_start date,period_end date,unit text,value numeric)
        `,[accession,JSON.stringify(metrics)]);
        await client.query(`INSERT INTO filing_validation(accession,checks) VALUES($1,$2)
          ON CONFLICT(accession) DO UPDATE SET checks=excluded.checks,checked_at=now()`,
          [accession,JSON.stringify(validateFinancials(metrics.map(row=>({...row,accession}))))]);
      });
      cursor = accession;
      updated++;
    }
  }
  console.log(`Rebuilt metrics for ${updated} filings.`);
} finally {
  await db.end();
}

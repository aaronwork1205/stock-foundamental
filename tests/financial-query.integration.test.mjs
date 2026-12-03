import assert from 'node:assert/strict';
import test from 'node:test';
import { execFile } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { promisify } from 'node:util';
import { financialQuery } from '../financial-query.mjs';

const database=process.env.FINANCIAL_TEST_DATABASE_URL;
const run=promisify(execFile);
test('PostgreSQL selects the facts known at each requested date', {skip:!database}, async()=>{
  const schema=await readFile(new URL('../schema.sql',import.meta.url),'utf8');
  const sql=`
    BEGIN;
    CREATE SCHEMA phase0_filing_test;
    SET LOCAL search_path TO phase0_filing_test;
    ${schema}
    INSERT INTO companies VALUES (10,'Test fixture');
    INSERT INTO filings(accession,cik,form,filed,accepted_at,url) VALUES
      ('release',10,'8-K','2025-04-20','2025-04-20T21:00:00Z','https://example.test/release'),
      ('formal',10,'10-Q','2025-05-01','2025-05-01T21:00:00Z','https://example.test/formal'),
      ('amendment',10,'10-Q/A','2025-06-01',NULL,'https://example.test/amendment');
    INSERT INTO financial_metrics(accession,metric,tag,period_start,period_end,unit,value) VALUES
      ('formal','Revenue','Revenues','2025-01-01','2025-03-31','USD',105),
      ('amendment','Revenue','Revenues','2025-01-01','2025-03-31','USD',103);
    INSERT INTO financial_metric_versions(accession,metric,tag,period_start,period_end,unit,value,captured_at) VALUES
      ('formal','Revenue','Revenues','2025-01-01','2025-03-31','USD',100,'2025-05-15T15:00:00Z');
    INSERT INTO reviewed_filing_facts(accession,metric,period_start,period_end,unit,value,source_url)
      VALUES('release','Revenue','2025-01-01','2025-03-31','USD',100,'https://example.test/exhibit');
    PREPARE facts(bigint,date) AS ${financialQuery};
    EXECUTE facts(10,'2025-04-19');
    EXECUTE facts(10,'2025-04-20');
    EXECUTE facts(10,'2025-05-10');
    EXECUTE facts(10,'2025-05-20');
    EXECUTE facts(10,'2025-06-01');
    EXECUTE facts(10,'2025-06-02');
    ROLLBACK;
  `;
  const {stdout}=await run('psql',['--dbname',database,'-X','-q','-A','-t','-v','ON_ERROR_STOP=1','-c',sql]);
  const rows=stdout.trim().split('\n').map(line=>line.split('|'));
  assert.deepEqual(rows.map(row=>[Number(row[5]),row[10]]),[[100,'Preliminary'],[100,'Reported'],[105,'Reported'],[105,'Reported'],[103,'Amended filing']]);
});

test('same-filing EPS alternatives respect disclosure cutoff while formal facts remain primary', {skip:!database}, async()=>{
  const schema=await readFile(new URL('../schema.sql',import.meta.url),'utf8');
  const query=date=>financialQuery.replaceAll('$1','10').replaceAll('$2',`'${date}'`);
  const sql=`
    BEGIN;
    CREATE SCHEMA phase0_eps_test;
    SET LOCAL search_path TO phase0_eps_test;
    ${schema}
    INSERT INTO companies VALUES (10,'Test fixture');
    INSERT INTO filings(accession,cik,form,filed,accepted_at,url) VALUES
      ('formal',10,'10-Q','2025-02-01','2025-02-01T21:00:00Z','https://example.test/formal'),
      ('release',10,'8-K','2025-04-20','2025-04-20T21:00:00Z','https://example.test/release');
    INSERT INTO financial_metrics(accession,metric,tag,period_start,period_end,unit,value)
      VALUES ('formal','Diluted EPS','EarningsPerShareDiluted','2024-10-01','2024-12-31','USD/shares',10);
    INSERT INTO reviewed_filing_facts(accession,metric,period_start,period_end,unit,value,source_url)
      VALUES ('release','Diluted EPS','2024-10-01','2024-12-31','USD/shares',1,'https://example.test/comparative');
    CREATE TEMP TABLE early AS ${query('2025-04-19')};
    CREATE TEMP TABLE late AS ${query('2025-04-20')};
    SELECT json_build_object('value',value,'comparables',comparables) FROM early WHERE metric='Diluted EPS';
    SELECT json_build_object('value',value,'comparables',comparables) FROM late WHERE metric='Diluted EPS';
    ROLLBACK;
  `;
  const {stdout}=await run('psql',['--dbname',database,'-X','-q','-A','-t','-v','ON_ERROR_STOP=1','-c',sql]);
  const [early,late]=stdout.trim().split('\n').map(JSON.parse);
  assert.equal(early.value,10);
  assert.deepEqual(early.comparables,[]);
  assert.equal(late.value,10);
  assert.equal(late.comparables[0].value,1);
  assert.equal(late.comparables[0].accession,'release');
});

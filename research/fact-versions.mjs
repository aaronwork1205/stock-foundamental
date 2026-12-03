export async function preserveRawVersion(client,accession,payload) {
  await client.query(`
    INSERT INTO xbrl_fact_versions(accession,payload)
    SELECT $1,$2::jsonb WHERE NOT EXISTS (
      SELECT 1 FROM (SELECT payload FROM xbrl_fact_versions WHERE accession=$1 ORDER BY id DESC LIMIT 1) latest
      WHERE latest.payload=$2::jsonb
    )
  `,[accession,JSON.stringify(payload)]);
}

export async function preserveCurrentMetrics(client,accession) {
  await client.query(`
    INSERT INTO financial_metric_versions(accession,metric,tag,period_start,period_end,unit,value)
    SELECT accession,metric,tag,period_start,period_end,unit,value FROM financial_metrics WHERE accession=$1
  `,[accession]);
}

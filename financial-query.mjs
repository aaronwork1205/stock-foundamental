export function asOfDate(value) {
  if (value==null) return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith('0000') ||
      !Number.isFinite(Date.parse(value)) || new Date(value).toISOString().slice(0,10)!==value) {
    throw new RangeError('Use a valid as_of_date in YYYY-MM-DD format.');
  }
  return value;
}

export const financialQuery = `
WITH normal_versions AS (
  SELECT m.accession,m.metric,m.tag,m.period_start,m.period_end,m.unit,m.value,
    NULL::timestamptz AS superseded_at,1 AS version_rank,m.id AS version_id
  FROM financial_metrics m JOIN filings f USING(accession) WHERE f.cik=$1
  UNION ALL
  SELECT v.accession,v.metric,v.tag,v.period_start,v.period_end,v.unit,v.value,
    v.captured_at AS superseded_at,0 AS version_rank,v.id AS version_id
  FROM financial_metric_versions v JOIN filings f USING(accession)
  WHERE f.cik=$1 AND $2::date IS NOT NULL AND v.captured_at >= (($2::date+1)::timestamp AT TIME ZONE 'America/New_York')
), normal_at_cutoff AS (
  SELECT DISTINCT ON (accession,metric,period_start,period_end,unit)
    accession,metric,tag,period_start,period_end,unit,value,superseded_at
  FROM normal_versions
  ORDER BY accession,metric,period_start,period_end,unit,version_rank,superseded_at ASC NULLS LAST,version_id
), candidates AS (
  SELECT m.metric,m.tag,m.period_start,m.period_end,m.unit,m.value,f.url,f.accession,f.form,f.filed,f.report_date,
    COALESCE(f.accepted_at,(f.filed+1)::timestamp AT TIME ZONE 'America/New_York') AS available_at,
    CASE WHEN f.form LIKE '%/A' THEN 'Amended filing' ELSE 'Reported' END AS data_status,
    0 AS priority,m.superseded_at
  FROM normal_at_cutoff m JOIN filings f USING(accession) WHERE f.cik=$1
  UNION ALL
  SELECT r.metric,CASE WHEN r.metric='Shares Outstanding' THEN 'dei:EntityCommonStockSharesOutstanding' ELSE 'reviewed-release' END,r.period_start,r.period_end,r.unit,r.value,r.source_url,f.accession,f.form,f.filed,f.report_date,
    COALESCE(f.accepted_at,(f.filed+1)::timestamp AT TIME ZONE 'America/New_York'),
    CASE WHEN f.form LIKE '8-K%' THEN 'Preliminary' ELSE 'Reported' END,1,NULL::timestamptz
  FROM reviewed_filing_facts r JOIN filings f USING(accession) WHERE f.cik=$1
), eligible AS (
SELECT * FROM candidates c WHERE c.period_end >= COALESCE($2::date,current_date)-interval '6 years'
  AND c.period_end <= COALESCE($2::date,current_date)
  AND ($2::date IS NULL OR available_at < (($2::date+1)::timestamp AT TIME ZONE 'America/New_York'))
)
SELECT DISTINCT ON (c.metric,c.period_start,c.period_end,c.unit)
  c.metric,c.tag,c.period_start::text,c.period_end::text,c.unit,c.value,c.url,c.accession,c.form,c.available_at,c.data_status,
  concat_ws('|',c.accession,c.metric,COALESCE(c.period_start::text,'instant'),c.period_end::text,c.unit,c.tag,COALESCE(c.superseded_at::text,'current')) AS fact_id,
  CASE WHEN c.metric IN ('Basic EPS','Diluted EPS') THEN (
    SELECT COALESCE(jsonb_agg(jsonb_build_object(
      'metric',a.metric,'tag',a.tag,'period_start',a.period_start::text,'period_end',a.period_end::text,
      'unit',a.unit,'value',a.value,'url',a.url,'accession',a.accession,'form',a.form,
      'available_at',a.available_at,'data_status',a.data_status,
      'fact_id',concat_ws('|',a.accession,a.metric,COALESCE(a.period_start::text,'instant'),a.period_end::text,a.unit,a.tag,COALESCE(a.superseded_at::text,'current'))
    ) ORDER BY a.priority,a.available_at DESC), '[]'::jsonb)
    FROM eligible a WHERE a.metric=c.metric AND a.period_start IS NOT DISTINCT FROM c.period_start
      AND a.period_end=c.period_end AND a.unit=c.unit AND a.accession<>c.accession
  ) ELSE '[]'::jsonb END AS comparables,c.filed::text AS filed,c.report_date::text AS report_date
FROM eligible c
ORDER BY c.metric,c.period_start,c.period_end,c.unit,c.priority,c.available_at DESC,c.filed DESC,c.accession DESC
`;

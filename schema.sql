CREATE TABLE IF NOT EXISTS companies (
  cik bigint PRIMARY KEY, legal_name text NOT NULL
);
ALTER TABLE companies ADD COLUMN IF NOT EXISTS sic text;
ALTER TABLE companies ADD COLUMN IF NOT EXISTS sic_description text;
ALTER TABLE companies ADD COLUMN IF NOT EXISTS fiscal_year_end text;
CREATE TABLE IF NOT EXISTS securities (
  exchange text NOT NULL, ticker text NOT NULL, cik bigint NOT NULL REFERENCES companies,
  active boolean NOT NULL DEFAULT true, PRIMARY KEY(exchange,ticker,cik)
);
CREATE TABLE IF NOT EXISTS filings (
  accession text PRIMARY KEY, cik bigint NOT NULL REFERENCES companies,
  form text NOT NULL, filed date NOT NULL, accepted_at timestamptz, report_date date,
  first_seen_at timestamptz NOT NULL DEFAULT now(), items text NOT NULL DEFAULT '',
  url text NOT NULL, documents jsonb NOT NULL DEFAULT '[]',
  status text NOT NULL DEFAULT 'pending', attempts integer NOT NULL DEFAULT 0,
  retry_at timestamptz NOT NULL DEFAULT now(), error text
);
CREATE INDEX IF NOT EXISTS filings_company_date ON filings(cik,filed DESC);
CREATE INDEX IF NOT EXISTS filings_pending ON filings(retry_at) WHERE status='pending';
CREATE TABLE IF NOT EXISTS xbrl_facts (
  accession text PRIMARY KEY REFERENCES filings, payload jsonb NOT NULL
);
CREATE TABLE IF NOT EXISTS xbrl_fact_versions (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  accession text NOT NULL REFERENCES filings,
  payload jsonb NOT NULL,
  captured_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS xbrl_fact_versions_accession ON xbrl_fact_versions(accession,id DESC);
CREATE TABLE IF NOT EXISTS financial_metrics (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  accession text REFERENCES filings NOT NULL, metric text NOT NULL, tag text NOT NULL,
  period_start date, period_end date NOT NULL, unit text NOT NULL, value numeric NOT NULL,
  UNIQUE NULLS NOT DISTINCT(accession,metric,period_start,period_end,unit)
);
CREATE TABLE IF NOT EXISTS financial_metric_versions (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  accession text NOT NULL REFERENCES filings,
  metric text NOT NULL,
  tag text NOT NULL,
  period_start date,
  period_end date NOT NULL,
  unit text NOT NULL,
  value numeric NOT NULL,
  captured_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS financial_metric_versions_accession ON financial_metric_versions(accession,captured_at DESC);
CREATE TABLE IF NOT EXISTS price_daily (
  exchange text NOT NULL, ticker text NOT NULL, cik bigint NOT NULL,
  traded_on date NOT NULL, close numeric NOT NULL CHECK(close>0), currency text NOT NULL,
  PRIMARY KEY(exchange,ticker,cik,traded_on),
  FOREIGN KEY(exchange,ticker,cik) REFERENCES securities(exchange,ticker,cik)
);
ALTER TABLE price_daily ADD COLUMN IF NOT EXISTS adjusted_close numeric;
ALTER TABLE price_daily ADD COLUMN IF NOT EXISTS adjusted_source text;
ALTER TABLE price_daily ADD COLUMN IF NOT EXISTS adjusted_at timestamptz;
CREATE TABLE IF NOT EXISTS corporate_actions (
  exchange text NOT NULL, ticker text NOT NULL, cik bigint NOT NULL,
  action_date date NOT NULL, action_type text NOT NULL, value numeric NOT NULL, source text NOT NULL,
  PRIMARY KEY(exchange,ticker,cik,action_date,action_type,source),
  FOREIGN KEY(exchange,ticker,cik) REFERENCES securities(exchange,ticker,cik)
);

CREATE TABLE IF NOT EXISTS filing_validation (
  accession text REFERENCES filings PRIMARY KEY,
  checked_at timestamptz NOT NULL DEFAULT now(),
  checks jsonb NOT NULL
);
CREATE TABLE IF NOT EXISTS normalization_versions (
  accession text PRIMARY KEY REFERENCES filings,
  version text NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS company_history_jobs (
  cik bigint PRIMARY KEY REFERENCES companies,
  status text NOT NULL DEFAULT 'pending',
  attempts integer NOT NULL DEFAULT 0,
  retry_at timestamptz NOT NULL DEFAULT now(),
  error text,
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS reviewed_filing_facts (
  accession text REFERENCES filings NOT NULL,
  metric text NOT NULL, period_start date, period_end date NOT NULL,
  unit text NOT NULL, value numeric NOT NULL, source_url text NOT NULL,
  reviewed_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE NULLS NOT DISTINCT (accession,metric,period_start,period_end,unit),
  CHECK(period_start <= period_end)
);

CREATE TABLE IF NOT EXISTS macro_series (
  series_id text PRIMARY KEY,
  last_fetched timestamptz
);
CREATE TABLE IF NOT EXISTS macro_observations (
  series_id text NOT NULL REFERENCES macro_series,
  observation_date date NOT NULL,
  value numeric NOT NULL,
  observed_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(series_id,observation_date,observed_at)
);
CREATE INDEX IF NOT EXISTS macro_observations_latest ON macro_observations(series_id,observation_date,observed_at DESC);

CREATE TABLE IF NOT EXISTS dimensional_jobs (
  accession text PRIMARY KEY REFERENCES filings,
  status text NOT NULL DEFAULT 'pending',
  attempts integer NOT NULL DEFAULT 0,
  retry_at timestamptz NOT NULL DEFAULT now(),
  error text,
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS dimensional_facts (
  accession text NOT NULL REFERENCES filings,
  concept text NOT NULL,
  context_id text NOT NULL,
  dimensions jsonb NOT NULL,
  period_start date,
  period_end date NOT NULL,
  unit text NOT NULL,
  value numeric NOT NULL,
  decimals text,
  source_url text NOT NULL,
  UNIQUE NULLS NOT DISTINCT(accession,concept,context_id,unit,period_start,period_end,value)
);
CREATE INDEX IF NOT EXISTS dimensional_facts_filing ON dimensional_facts(accession,period_end DESC);

CREATE TABLE IF NOT EXISTS excerpt_jobs (
  accession text PRIMARY KEY REFERENCES filings,
  status text NOT NULL DEFAULT 'pending',
  attempts integer NOT NULL DEFAULT 0,
  retry_at timestamptz NOT NULL DEFAULT now(),
  error text,
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS filing_excerpts (
  accession text NOT NULL REFERENCES filings,
  source_url text NOT NULL,
  kind text NOT NULL,
  content text NOT NULL,
  content_hash text NOT NULL,
  extracted_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(accession,source_url,kind,content_hash)
);
CREATE TABLE IF NOT EXISTS ownership_jobs (
  accession text PRIMARY KEY REFERENCES filings,
  status text NOT NULL DEFAULT 'pending',
  attempts integer NOT NULL DEFAULT 0,
  retry_at timestamptz NOT NULL DEFAULT now(),
  error text,
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS ownership_transactions (
  accession text NOT NULL REFERENCES filings,
  sequence integer NOT NULL,
  issuer_cik bigint NOT NULL,
  transaction_date date,
  security_title text,
  transaction_code text,
  direction text,
  shares numeric,
  price numeric,
  derivative boolean NOT NULL,
  owners jsonb NOT NULL,
  footnotes jsonb NOT NULL,
  source_url text NOT NULL,
  PRIMARY KEY(accession,sequence)
);
CREATE INDEX IF NOT EXISTS ownership_transactions_issuer ON ownership_transactions(issuer_cik,transaction_date DESC);
CREATE TABLE IF NOT EXISTS insider_bulk_jobs (
  cik bigint NOT NULL REFERENCES companies,
  quarter text NOT NULL,
  status text NOT NULL DEFAULT 'pending',
  attempts integer NOT NULL DEFAULT 0,
  retry_at timestamptz NOT NULL DEFAULT now(),
  error text,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(cik,quarter)
);
CREATE TABLE IF NOT EXISTS insider_bulk_transactions (
  accession text NOT NULL,
  transaction_kind text NOT NULL,
  transaction_id text NOT NULL,
  issuer_cik bigint NOT NULL REFERENCES companies,
  filed date NOT NULL,
  transaction_date date,
  security_title text,
  transaction_code text,
  direction text,
  shares numeric,
  price numeric,
  derivative boolean NOT NULL,
  owners jsonb NOT NULL,
  footnotes jsonb NOT NULL,
  source_url text NOT NULL,
  dataset_quarter text NOT NULL,
  PRIMARY KEY(accession,transaction_kind,transaction_id)
);
CREATE INDEX IF NOT EXISTS insider_bulk_issuer ON insider_bulk_transactions(issuer_cik,transaction_date DESC);

-- A quote alone cannot establish that corporate actions have been checked.
CREATE TABLE IF NOT EXISTS split_history_coverage (
  exchange text NOT NULL, ticker text NOT NULL, cik bigint NOT NULL, source text NOT NULL,
  covers_from date NOT NULL, covers_through date NOT NULL, checked_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (exchange,ticker,cik,source), CHECK (covers_from <= covers_through),
  FOREIGN KEY (exchange,ticker,cik) REFERENCES securities(exchange,ticker,cik)
);

# Stock Fundamentals

An English dashboard backed by PostgreSQL and SEC EDGAR. Search by company or ticker, view annual and quarterly financial statements, and open the SEC filing behind each metric.

## Run locally

Copy `.env.example` to `.env` and replace the example SEC contact email with your own. Start the services with:

```sh
docker compose up --build -d
docker compose logs -f worker
```

Open http://localhost:3000. The database persists across restarts. The worker runs independently of the web server.

## Published container

The GitHub Actions workflow tests the code and publishes a multi-platform image
for `linux/amd64` and `linux/arm64` on each push to `main`. Both the web server
and the worker use the same image; the worker is started with `node worker.mjs`.
The image reference is `ghcr.io/aaronwork1205/stock-foundamental:latest`, with a
commit-specific `sha-<commit>` tag for reproducible deployments. GitHub may
initially make a newly published package private, in which case sign in to GHCR
before pulling it. This repository's `.env.example` documents the required SEC
contact and database configuration.

## Coverage

Open the collapsed SEC filings section to query imported filings by form type,
filing date range, accession number, or item code. Results show ten filings
per page. Search uses filing metadata and does not index document contents.

- The worker refreshes the SEC company directory daily. It backfills five years of filings for `SEED_TICKERS` and watches the directory for new filings. Set that variable to a comma-separated list to add historical coverage.
- It polls SEC Latest Filings Atom feeds, reconciles the last seven calendar days using daily indexes, and retries delayed or failed filing requests. Keep one worker container per database. It runs the 8-K and financial report queues independently under one SEC request limit. Set `EIGHT_K_CONCURRENCY` to a value from 1 to 8 to change the number of concurrent 8-K jobs (default 4). To requeue a terminal failure, set the filing's status to `pending`, attempts to zero, and retry_at to now.
- 10-K and 10-Q data uses consolidated standard US GAAP facts in USD. Coverage varies by issuer. Amendments and comparative disclosures retain their original accession numbers. The dashboard selects the most recent disclosure per metric and period.
- 8-K Item 2.02 shows earnings release links and indexes possible guidance excerpts. Only separately reviewed exhibit facts are imported as financial numbers.
- Opening a company queues five years of its SEC filing history. Its insider view combines discovered Form 4 XML with the most recent four eligible quarterly SEC insider datasets. The bulk datasets are delayed and coverage can be incomplete.
- The quarterly cash flow view derives standalone quarters from comparable year-to-date disclosures where available. Missing periods and metrics display a dash. EPS is shown for directly reported periods.
- Market cap estimates require a USD close and an eligible reported common-share count for a company with a single active security. Yahoo prices and splits have explicit provider-basis limitations.

## Rebuild metrics from stored filings

After changing metric mappings, run `docker compose run --rm --build worker node rebuild-metrics.mjs`.
This reprocesses existing PostgreSQL facts without contacting EDGAR.

The market panel fetches up to five years of daily closes through yfinance on
demand and displays the latest year. The web service caches Yahoo Finance
responses for one hour and can fall back to previously imported closing prices.
Valuation estimates use Yahoo closes and dated financial disclosures.
The Docker build installs the Python dependency. To run Node outside Docker,
install yfinance in a Python environment and set `YFINANCE_PYTHON` to that
environment's interpreter.

## Research engine rollout

See [roadmap](docs/PRODUCT_ROADMAP.md), [architecture](docs/ARCHITECTURE.md),
[metric definitions](docs/FINANCIAL_METRICS.md), and [data sources and audit](docs/DATA_SOURCES.md).
Run the pure tests with `node --test tests/*.test.mjs`. To include PostgreSQL
coverage, set `FINANCIAL_TEST_DATABASE_URL` to an isolated PostgreSQL 16+
test database and ensure `psql` is installed. The test rolls back its fixture schema.

## Research tools and availability

The current interface includes financial analysis with source links, dated
multiples, a DCF and reverse DCF, peer comparison, a screener, weighted portfolio metrics, fixed-universe
historical returns, SEC dimensional disclosures, earnings excerpts, macro data
and filing comparison. The worker loads reviewed filing files and refreshes new
metric mappings from already stored XBRL data automatically. SEC contact
information is also required in the web service for on-demand filing comparison.

The implemented tools have not yet been verified end to end with the live
PostgreSQL, SEC, Yahoo and FRED services in this environment. See the roadmap for
remaining source, revision, split and historical-universe limitations.

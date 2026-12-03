# Technical and database architecture

The existing system uses Node HTTP, PostgreSQL, a polling SEC worker, vanilla browser modules and a Python yfinance subprocess. Keep the current company, filing and price routes. No external data provider is queried by the SEC search interface.

| Entity | Current semantics |
| --- | --- |
| companies / securities | SEC issuer CIK and active exchange listings. No historical security master or class-to-share mapping. |
| filings | One accession, form, filing date, SEC acceptance time, first observation time, document links and worker retry status. |
| xbrl_facts | JSON Company Facts subset by accession and namespace/tag/unit. This feed does not include all original XBRL contexts, dimensions or disclosure text. |
| financial_metrics | Facts normalized by accession and exact date range, unit and metric. Rebuild overwrites only that accession's derived database rows. Distinct amendment accessions retain separate facts. |
| reviewed_filing_facts | Explicitly reviewed exhibit or cover-page facts, separate from the extraction path. Retain source URL, accession, period, value and review timestamp. Import is insert-only and rejects contradictory repeats. |
| filing_validation | Latest reconciliation report per normalized accession, with evidence, actual, expected, tolerance and status. Empty checks indicate insufficient comparable observations. |
| price_daily | Local close and currency by security and date. No corporate action or instrument-vintage metadata yet. Yahoo chart uses a bounded on-demand cache. |

## Point-in-time reads

`GET /api/companies/:cik/financials?as_of_date=YYYY-MM-DD` returns disclosures available by the end of the given New York calendar date. It gates on SEC acceptance, with a conservative next-day New York fallback when only a filing date is known. This is a disclosure timestamp proxy. It does not prove the exact public dissemination or local ingestion time. Without a date the endpoint selects the latest stored facts. Eligibility is applied before ranking revisions. Formal disclosures take priority over reviewed 8-K facts with identical metric, period and unit. A current company response uses the same ranking.

The worker captures changed same-accession raw payloads and snapshots normalized rows before reprocessing. Historical queries can use captured normalized values when a later snapshot exists. Corrections preceding the first capture cannot be reconstructed, and capture time may differ from publication time. Formal filings with different period boundaries are not automatically matched to reviewed observations. Historical valuation skips dates before a subsequent known split and still requires external validation of vendor price basis, security identity and price timestamps.

## Rollout

Run `docker compose up -d --build web worker` to apply additive schema changes. Import reviewed data with `docker compose run --rm worker node import-reviewed.mjs data/reviewed-nvda.json`. Run `docker compose run --rm worker node rebuild-metrics.mjs` to generate checks for historical normalized accessions from local raw data. Restart is not required after the import. No data needs to be dropped.

## Service boundaries and planned storage

| Layer | Responsibility and identity |
| --- | --- |
| Ingestion | Fetch, throttle, retry, persist source and receipt time. Keep original payloads keyed by accession and observed revision. Separate jobs per provider and source. |
| Normalization | Interpret exact units, fiscal periods, namespace, concept and dimensions. Distinguish explicit zero from absent inputs and conflicting contexts. |
| Calculation | Resolve eligible observations for an as-of date, apply versioned formulas, and expose every input and a missing-data reason. |
| Presentation | Format and compare stable metrics, display timestamps and sources, and isolate failures in external price requests from SEC tables. |

- **Fiscal periods:** issuer, calendar version, fiscal year, fiscal period, start/end and interval type. Distinguish duration and instant facts.
- **Raw and normalized revisions:** append same-accession revisions with the observation time, source context and original inputs. Map to canonical concepts without dropping raw facts.
- **Metric registry and lineage:** metric key, formula version, input roles, unit, aggregation policy and supported sectors. Link calculated values to all source observations.
- **Events and expectations:** issuer, target fiscal period, published/observed time, estimate type and accounting basis. Keep revisions as separate snapshots.
- **Business classifications:** issuer, original disclosure label and dimension, validity interval and source. Map comparable periods only when supported by the disclosure.
- **Market and macro:** security identity, historical symbols, share classes, corporate actions and adjustment bases. For macro, keep observation dates, release timestamps, revision vintages and provider.
- **Validation and anomalies:** rule version, evidence, period, detection date, severity and review state. Data-quality review and business observations are distinct.

## API contracts

Keep existing company, prices, financials and filings routes. Add definitions and lineage first, then metrics, anomalies and later source-backed modules. Validate date ranges, units, frequency and calculation mode on the routes that support them. Separate latest data cache keys from historical cutoff keys.

A metric response carries value, unit, fiscal period, availability timestamp, reporting status and sources. A derived observation also carries its formula version and input references. Missing observations provide a reason where known. Avoid changing existing response shapes without a compatible rollout.

Migrations are additive. Verify schema and dated fixtures in disposable PostgreSQL before applying to the working database. Log row changes during historical rebuilds and keep the prior input evidence. Do not drop original source data during rollouts.

## Current research implementation

- The shared calculation registry returns period, value, unit, formula version and filing sources. It handles quarterly, annual and TTM observations and suppresses selected generic ratios for financial-sector SIC codes.
- Provider close, adjusted close and corporate-action records support benchmark comparison and a limited fixed-universe return simulation. Macro observations are persisted on demand with retrieval time; they do not constitute an ALFRED release-vintage archive.
- The worker discovers extracted XBRL instances, stores original axis/member dimensions and indexes source-linked earnings guidance candidates for review. Document comparison reports literal paragraph changes.
- Research routes expose definitions, issuer metrics, alerts, dimensional disclosures, guidance excerpts, peers, screening, weighted portfolio metrics, macro, valuation, DCF and fixed-universe historical returns. A portfolio result is a weighted average of issuer ratios using user-entered weights; it is withheld when any holding's input is missing.

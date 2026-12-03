# Data sources and data integrity

| Source | Use | Limits |
| --- | --- | --- |
| SEC issuer directory, EDGAR indexes and Submissions | Issuers, accession metadata, forms and disclosure dates | Maintain rate limiting and existing retries. Later work needs durable job tracking, historical issuer coverage and a historical securities master. |
| SEC Company Facts | Standard taxonomy and DEI facts by accession | Extensions, dimensions and many exhibit facts require original filings. Preserve the original period, units, tag and accession. |
| SEC exhibits and covers | Reviewed earnings-release figures, quarterly EPS and period-specific outstanding shares | Match the fiscal period explicitly; an 8-K report date may be the announcement date. Distinguish GAAP from non-GAAP and reviewed 8-K data from a formal report. |
| Yahoo via yfinance | Five years of provider closes, adjusted closes and corporate actions; one-year chart | The adjustment and security identity have not been independently verified. Check permitted use before broader distribution. |
| FRED | Macro observations fetched on demand and stored with first retrieval time | Latest revised data does not prove historical release availability. ALFRED vintages and consensus remain future sources. Check individual series terms. |

## NVIDIA source audit

| Item | Result |
| --- | --- |
| Dividends | The FY27 Q2 10-Q confirms approximately $6.0B in standalone Q2 and $6.3B for the first half. FY27 Q1 reported $243M. Quarterly dividend per share increased from $0.01 to $0.25 in May. |
| Long-term debt | The FY27 Q2 balance sheet confirms $7.469B at January 25 and $32.366B at July 26. The debt note describes $25B in senior unsecured notes issued in June. FY27 Q3 supplemental balance sheet lists $32.371B at October 25. |
| OCF and FCF | First-half OCF was $74.421B. Company Q2 results report $24.079B in Q2 vs $50.342B in Q1. NVIDIA reports $21.341B of Q2 FCF using both asset purchases and related principal payments. Dashboard FCF subtracts mapped cash CapEx and can differ. Review receivables, inventory, payables and cash taxes before attributing the sequential decline to any single factor. |
| FY26 Q4 EPS | The 8-K release directly reports GAAP diluted EPS of $1.76. The reviewed import keeps the quarterly period and its exhibit URL. |
| Outstanding shares | FY27 Q2 cover states 24.1B common shares as of August 21. This is the observation date, while the 10-Q was accepted August 26. Do not confuse it with the weighted diluted share count. |
| Latest quarter | The November 17 8-K and EX-99.3 cover the October 25 quarter, including $115.844B revenue, $65.287B GAAP net income and $2.70 diluted EPS. Reviewed observations are available as preliminary data. A matching formal fact supersedes them. The live database contents were not accessible for comparison. |

Primary records: [FY27 Q1 10-Q](https://www.sec.gov/Archives/edgar/data/1045810/000104581026000052/nvda-20260426.htm), [FY27 Q2 10-Q](https://www.sec.gov/Archives/edgar/data/1045810/000104581026000075/nvda-20260726.htm), [FY27 Q2 release](https://investor.nvidia.com/news/press-release-details/2026/NVIDIA-Announces-Financial-Results-for-Second-Quarter-Fiscal-2027/), [FY26 Q4 EX-99.1](https://www.sec.gov/Archives/edgar/data/1045810/000104581026000019/q4fy26pr.htm), [FY27 Q3 8-K index](https://www.sec.gov/Archives/edgar/data/1045810/000104581026000088/0001045810-26-000088-index.htm), [FY27 Q3 supplemental financial statements](https://www.sec.gov/Archives/edgar/data/1045810/000104581026000088/supplementalfinancialinfor.htm).

## Validation

Run after normalization and on rebuild. Reconcile assets against liabilities and parent equity, revenue less cost against gross profit, and annual flow against four independently available standalone observations where compatible. The balance check can flag legitimate non-controlling interests or temporary equity. A derived FCF reconciliation checks formula consistency only. Use a 0.1% relative tolerance with a floor of one unit. Missing prerequisites skip the check. A review flag is a data-quality signal, never a business verdict.

Open issues: live Postgres and browser verification, original XBRL precision, revisions to existing accessions, reliable same-quarter matching across documents, SEC unstructured exhibit automation, general Q4 EPS and share coverage, and adjustment verification for price histories.

## Provider acceptance and diagnostics

| Data | Intake checks | Failure handling |
| --- | --- | --- |
| SEC filings and Company Facts | Verify issuer, accession, concept, currency, period, taxonomy and duplicate contexts | Keep raw evidence; flag unresolved conflicts and avoid using them as business signals |
| Original filing, segment and exhibit values | Record accession, precise exhibit or section, dates, scale and GAAP basis. Distinguish issuer segments and market-platform categories | Preserve original categories and avoid extrapolating where disclosures are missing |
| Historical prices and actions | Verify symbol/class, date, timezone, currency, split and dividend convention before joining with fundamentals | Label the source and any fallback. Decline valuation or return comparisons where price and share bases differ |
| Guidance and consensus | Record target fiscal period, vintage, source, accounting basis and analyst count if supplied | Accept only permitted data and never reconstruct historical estimates from current snapshots |
| Macro and benchmarks | Verify series terms, units, observation/publication/revision dates and benchmark return convention | Preserve vintages and identify coverage gaps; use changes or returns for correlations |

When a quarter is missing, check filing discovery, worker state, accession, XBRL namespace, duration, exhibit coverage and the query cutoff. Confirm YTD comparisons share the same fiscal start and concept. Validate direct disclosures before interpreting any newly reported change. Compare FCF formulas before treating absolute differences as data errors. Compare GAAP EPS only against a compatible GAAP basis.

Review any correction against both filings and preserve their versions. Distinguish source restatement from mapping changes and ingestion lag. A business alert requires verified comparable inputs, a measurable baseline and a link back to evidence. For production acceptance, sample issuer histories, replay disclosure cutoff boundaries, test provider backoff, and reconcile price/stock split timing before releasing historical valuations.

## Implemented sources and remaining acceptance

The market panel requests up to five years of daily Yahoo closes, adjusted closes and actions. The company price chart displays one year. Return comparisons use the provider-adjusted close and label their fixed universe and adjustment limitations. Historical market-cap estimates skip dates before a later known split.

FRED series are stored when first requested. Each changed observation is recorded when this application sees it. An as-of request cannot reconstruct a value before the first retrieval. Consensus histories and ALFRED revisions remain unimplemented. The XBRL instance queue preserves numeric dimension facts and original axis labels. Earnings excerpts are keyword-selected candidates and must be reviewed against their original SEC documents.

Insider activity combines discovered Form 4 XML with the SEC's quarterly Insider Transactions Data Sets. The worker queues the most recent four eligible quarters for companies opened by the user. Quarterly datasets are delayed, contain amendments as filed, and may not capture the latest quarter. Form 4 codes include grants, exercises and other activity. The source document and footnotes must be reviewed before interpreting intent. Historical dataset corrections are not yet versioned.

Before relying on production outputs, run PostgreSQL integration, SEC ingestion, macro ingestion, quote retrieval and browser interaction against the actual environment. Check source basis across corporate actions and validate selected issuers against their filings. Historical results cannot prove changes to an accession that happened before the first stored version.

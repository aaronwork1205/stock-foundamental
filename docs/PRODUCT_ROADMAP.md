# Fundamental Research Engine roadmap

Research sequence: reported financials → growth and quality → expectations → valuation → market context. Keep unsupported views out of navigation. Financial institutions and REITs need sector-specific definitions before comparisons.

| Phase | Build | Exit criteria |
| --- | --- | --- |
| 0. Data integrity | Audit mappings and periods; verify NVDA against primary filings; reviewed release inputs; financial-only as-of query; reconciliation reports; existing daily closes | Compare imported NVDA to sources; prove an as-of lookup omits future releases and retains older values before amendments. Verify real Docker, worker and Yahoo behavior. |
| 1. Fundamental engine | Versioned metric registry; common fiscal periods; growth, quality, financial health and capital allocation; ROIC; overview and anomaly rules | Every displayed calculation traces to inputs and formula. Quarterly, annual and TTM views agree for complete periods. No unqualified growth rates across zero. |
| 2. Valuation and market | Timestamped prices and corporate actions; point-in-time valuation; percentile history; benchmark-relative return; EPS/multiple attribution; macro and peers | Use quote and share-class bases consistently through splits. Validate historical samples against dated disclosures and documented benchmark inputs. |
| 3. Advanced research | Dimensional segments and geography; issuer guidance; consensus snapshots where licensed; DCF, reverse DCF and scenarios | Segment changes retain original labels and restated comparables. Every valuation scenario exposes assumptions. |
| 4. Research intelligence | Filing diff; sourced summaries and risk extraction; screener and backtesting | No unsupported facts in summaries. Explicit vintage and universe controls in backtests. |

## Execution order for the next iteration

1. Run the Phase 0 migration, NVDA reviewed import, rebuild and PostgreSQL integration suite in the project runtime.
2. Compare annual/YTD/quarter facts and disclosure dates against the audit in [DATA_SOURCES.md](DATA_SOURCES.md). Investigate rows flagged for review before displaying a business anomaly.
3. Introduce fiscal-period identities and formula versions. Move growth, margins and valuation calculations out of presentation code one category at a time.
4. Add revenue and EPS growth, operating margin, cash conversion and financial health views using compatible periods. Add ROIC after explicit tax, debt, equity and eligible-cash mappings.
5. Add earnings-release ingestion with a review queue. Persist exhibit, location, unit, fiscal period and GAAP classification. Reconcile reviewed and formal values before retiring reviewed inputs.

## Product surfaces and release gates

| Surface | First useful release | Gate for expansion |
| --- | --- | --- |
| Overview and Financials | Latest comparable results, growth and cash charts, searchable source filings, three statements | Reconcile fiscal periods and attach sources before publishing claims about abnormalities |
| Fundamentals | Growth, profitability, earnings quality, leverage and capital allocation | Versioned formulas, sector applicability and clickable lineage |
| Business | Segment mix and growth contribution | Preserve original classifications, changing definitions, geography and recasts |
| Expectations | Dated issuer guidance and earnings timeline | Licensed vintage-specific consensus before revisions or surprise history |
| Valuation | Dated trailing multiples | Split and share-class validation before percentiles; visible assumptions for DCF and reverse DCF |
| Market and Peers | Historical closes, user-selected peers, dated metrics | Comparable calendars, currencies and return conventions before attribution, macro or peer percentiles |
| Filings | Search and pagination with accession links | Document-level provenance before filing diffs, risk extraction and ownership analytics |

## Phase 1 implementation tickets

1. **Fiscal periods.** Resolve issuer fiscal years, standalone quarters, cumulative durations and balance dates. Accept with coverage for 53-week years, changed calendars, missing quarters and amendments.
2. **Metric registry.** Define units, formulas, input dependencies, aggregation, applicability and formula versions. Accept when every returned derived value exposes its inputs and missing reasons.
3. **Growth and profitability.** Add revenue, EPS and FCF growth, gross and operating margins, and incremental margin. Cover sign changes and incompatible units in formula tests.
4. **Earnings quality and financial health.** Add OCF and FCF conversion, accruals, leverage, working capital and capital allocation. Reconcile sample issuers with SEC originals.
5. **Overview and comparisons.** Reuse line and bar charts, then add indexed views and shared range controls. Verify source navigation, keyboard interactions, mobile layout and empty states.
6. **Anomalies and ROIC.** Add reviewed-data business alerts after validation rules. Release ROIC only once tax and invested capital definitions are explicit by industry.

Every release checks changed formulas, missing data, normalization, API validation, and live browser behavior. Run database migrations and dated disclosure tests in an isolated database. Historical per-share features also require corporate-action and security-class tests. Release notes identify the data coverage actually validated.

## Current research implementation

The repository now includes a versioned definition registry, shared calculations, comparable-period charts, financial-quality alerts, an active-issuer screener, a fixed-universe return simulation, a user-weighted portfolio metric view, original XBRL dimensional facts, SEC exhibit excerpts, literal paragraph comparison, dated valuation estimates, an interactive DCF and reverse DCF, peer scatter, benchmark comparison and FRED context. The portfolio view reports a weighted average of issuer ratios, not a ratio computed from pooled statements, and suppresses the average when any holding lacks the selected metric.

These are initial implementations across the four phases. Full production acceptance remains open. PostgreSQL integration, live SEC/Yahoo/FRED ingestion, browser interaction and real-world split and revision handling require end-to-end verification.

| Phase | Implemented in this iteration | Remaining to complete acceptance |
| --- | --- | --- |
| 1 | Shared versioned financial metrics, period-aware charts, source lineage, cash-flow and balance-sheet ratios, alerts | Verify issuer samples, complete fiscal-calendar and special-sector handling, and verify all results in a live database and browser. |
| 2 | Provider prices and actions, limited dated multiples and percentiles, EPS/multiple decomposition, benchmarks, FRED series, peer comparison | Independently validate split and share-class bases, price timestamps and historical calculations; expand peer and macro coverage. |
| 3 | Original dimensional facts, source-linked candidate guidance passages, DCF, reverse DCF, scenarios and sensitivity | Interpret and reconcile segment changes, extract numeric guidance, and add licensed point-in-time consensus and earnings surprises when available. |
| 4 | Literal filing diff, rule-based alerts, a screener with up to four combined conditions, fixed-universe simulation, weighted portfolio metrics and SEC insider data | Add sourced semantic or AI analysis, competitive intelligence, complete institutional ownership, delisted-universe and vintage-aware backtesting. |

Not yet available: licensed analyst-consensus snapshots, numerical extraction and reconciliation of arbitrary earnings releases, full XBRL extension semantics, financial-sector models, intraday price/filing alignment, a delisted-company universe, complete institutional ownership analytics, semantic filing diff and grounded AI summaries. The screener covers active issuers with imported facts. The return simulation uses a fixed user-supplied universe without transaction costs or rebalancing.

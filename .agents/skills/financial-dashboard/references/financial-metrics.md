# Financial metric contracts

Define the entity or share class, consolidation scope, unit and currency, fiscal start and end, duration or instant, filing identifier, public timestamp, source and calculation version. Keep the original value and scale. Distinguish reported GAAP, reported non-GAAP, analyst estimate and calculated measure. Label adjustments and expose a reconciliation or its absence.

## Period and publication rules

- A fiscal quarter can end outside its calendar quarter and can include 13 or 14 weeks. Show fiscal labels and actual period-end dates. The filing or release timestamp answers a different question.
- Prefer a directly reported standalone duration. To derive a standalone flow from year-to-date values, subtract the previous cumulative duration with the same fiscal-year start, presentation and compatible vintage. Q4 can be full year less comparable nine months. Record both sources. Never difference EPS, margins, average shares or ending balances this way.
- TTM additive flows require four consecutive comparable fiscal quarters. An equivalent bridge is the latest full fiscal year plus current YTD less prior comparable YTD. Flag a missing period. Use the latest eligible snapshot for cash or debt. Recompute trailing ratios from the appropriate trailing inputs.
- Growth is change relative to a comparable base. Name QoQ or YoY and show the prior value. Use an explicit policy for zero or negative bases, commonly “not meaningful” plus the absolute change. A margin rising from 20% to 23% gained 3 percentage points.
- For a historical as-of time, select the latest eligible public version of each input, including amendments. The current restated series can be a separate labeled mode. If only a public date is known, disclose the timing convention and avoid intraday precision.

## What to show and what to check

| Measure | Presentation and validation |
|---|---|
| Revenue, earnings and growth | Show currency, fiscal period and consolidated scope. Label operating income, net income and net income attributable to common separately. Keep reported and constant-currency growth, where provided, distinct. |
| Gross, operating and net margin | Divide the matching profit measure by revenue for the same period and scope. Show change in percentage points. For trailing margins, sum the components before dividing. |
| EPS and dilution | Distinguish basic and diluted EPS and their weighted-average shares from point-in-time shares outstanding. Show split basis. Use reported trailing EPS or a defensible documented reconstruction. Quarter EPS subtraction and simple averaging can give wrong answers. |
| Operating cash flow, capex and FCF | Define the capex scope, commonly cash purchases of property and equipment. Under a positive outflow convention, FCF = operating cash flow minus capex. Normalize the reported sign once. If capex is absent, show “Capex unavailable” for FCF. |
| Dividends, buybacks and SBC | Distinguish cash dividends paid, declared dividends per share and buybacks. Show stock-based compensation expense separately. It is usually already added back in operating cash flow under the indirect method. Explain dilution with eligible share data. |
| Balance sheet, debt and liquidity | Use instant values on the same date. Define debt, restricted cash, leases and cash equivalents before computing net debt. Show near-term maturities or current ratio when relevant. Separate totals from their components. |
| ROIC and ROE | State how operating profit after tax and invested capital are defined. Pair the flow with average invested capital over that period. For ROE, match earnings attributable to common with average common equity. Flag negative or near-zero capital. Define WACC inputs, date and estimation method. |
| Market cap and multiples | Use as-of price × compatible point-in-time shares, respecting share classes, ADR ratios, currency and splits. Label stale share dates. P/E uses compatible price and EPS or equity value and corresponding common earnings. Mark a loss denominator “NM” with the reason. |
| Enterprise multiples | Define the bridge from equity value, adding interest-bearing debt, preferred equity and noncontrolling interests as applicable, then subtracting eligible cash. Match EV with a business-level denominator such as EBITDA. A missing material component is unknown unless explicitly reported as zero. |
| Forward expectations and DCF | Name provider, vintage, horizon, analyst count if known and estimate type. Use the last eligible pre-release consensus for surprise. Distinguish company guidance, consensus and user assumptions. State discount rate, cash-flow definition and terminal method for every scenario. |
| Segments, peers and financial quality | Check reporting definition changes and intersegment eliminations before stacking. Compare like fiscal periods, currency basis, accounting basis and sectors. Examine cash conversion, accruals, dilution and one-offs. Show component values and flag sector-specific limits, such as comparing bank debt to industrial debt. |

## Provenance

The [SEC EDGAR API documentation](https://www.sec.gov/search-filings/edgar-application-programming-interfaces) separates filing submissions from standardized company facts. Join dates, units and form context before comparing observations. Company extensions, segment disclosures and some earnings releases may require the original filing or exhibit. A missing standardized tag does not establish zero.

The [SEC non-GAAP interpretations](https://www.sec.gov/rules-regulations/staff-guidance/corporation-finance-interpretations/non-gaap-financial-measures) inform clear labels and reconciliations. Define a company's reported free cash flow or adjusted earnings when its method differs from the dashboard's.

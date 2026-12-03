# Metric definitions and calculation rules

| Metric | Definition | Data rule |
| --- | --- | --- |
| Standalone quarterly flow | Cumulative flow minus prior cumulative flow, or annual flow minus three contiguous standalone quarters | Same units, concept and fiscal start where applicable. Prefer direct quarterly facts. Preserve input filings. |
| Quarterly EPS | GAAP basic or diluted EPS for the standalone quarter | Directly reported only. Never subtract year-to-date EPS or substitute non-GAAP EPS. |
| Shares outstanding | Common shares at the stated observation date | Cover date may differ from quarter-end. Do not use basic or diluted weighted-average shares. |
| Free cash flow | Operating cash flow minus capital expenditure cash outflow | This is the dashboard convention. Company-defined FCF can differ. Missing CapEx produces missing FCF. |
| Growth | Current/prior minus one | Use exact comparable periods; show N/A if prior is zero or negative or current is negative. Preserve absolute change. |
| Growth acceleration | Current growth rate minus preceding growth rate | Percentage points. Absolute second difference is a separate calculation. |
| Operating/FCF margin | Operating income or FCF divided by revenue | Same period and unit, positive revenue. |
| TTM | Four contiguous standalone quarters | Return missing for gaps. Do not treat a missing quarter as zero. |
| Market cap estimate | Compatible close times the latest eligible common shares observation | Single active security only. Exclude observations unavailable before the price date. Split alignment still requires verification. |
| Trailing P/E | Close divided by TTM diluted EPS | Positive TTM EPS and available dated inputs. Missing if inputs cannot be selected. |

Quarter derivation and FCF use a shared browser/Node calculation module. FCF deducts purchases of property, equipment and intangibles; it does not deduct financing principal payments, which can make it different from an issuer's own definition. For NVIDIA's quarter ended October 25, 2026 this convention produces $43.831 billion; NVIDIA's reported $43.777 billion additionally deducts $54 million in principal payments. The research metric registry records a formula version and the available source observations. Its current definitions, frequency, and missing-input behavior are returned with each calculated value. ROIC uses operating income after the observed effective tax rate divided by average invested capital; the calculation is suppressed for financial-sector issuers and where its required debt components are absent. Current debt can be an explicitly reported current total or disjoint short-term borrowings plus the current portion of long-term debt; noncurrent long-term debt is added once. The system never assumes an unreported component is zero. Where a filing separately reports marketable debt and equity securities as current assets, their sum may serve as short-term investments; restrictions on selling the securities may apply. Investment and cash definitions remain disclosed approximations, so ROIC and EV must be reviewed in context. WACC is an explicit user assumption rather than an inferred default.

## Formula families and outstanding definitions

Some entries below remain specifications, including forward estimates and allocation yields. The metric registry and its source-backed results determine what is actually available for an issuer.

| Family | Definition | Constraints |
| --- | --- | --- |
| Growth | QoQ = current ÷ previous fiscal quarter − 1. YoY = current ÷ same fiscal quarter a year earlier − 1. CAGR = (end ÷ start) raised to 1/years − 1. | Compare same currency, unit, accounting basis and frequency. CAGR needs positive endpoints. |
| Growth changes | Second difference = current − 2 × prior + value two periods back. Incremental operating margin = change in operating income ÷ change in revenue. | Require comparable adjacent periods. Distinguish percentage points from absolute units. |
| Profitability | Gross, operating, net, EBITDA and FCF margins = respective numerator ÷ revenue. Effective tax rate = tax expense ÷ pre-tax income. | Positive comparable denominator. EBITDA requires compatible depreciation and amortization inputs. |
| Capital returns | ROE = TTM net income ÷ average equity. ROA = TTM net income ÷ average assets. ROIC = TTM NOPAT ÷ average invested capital. NOPAT = operating income × (1 − applicable tax rate). | Match opening and closing balances to the flow window. Define invested capital by industry; positive denominator. |
| Earnings quality | OCF and FCF conversion = cash flow ÷ net income. Accrual ratio = (net income − OCF) ÷ average assets. SBC and CapEx intensities = respective figure ÷ revenue. | Comparable periods. Preserve the component amounts when a ratio is unavailable. |
| Financial health | Working capital = current assets − current liabilities. Net debt = interest-bearing debt − cash − eligible liquid investments. Interest coverage = EBIT ÷ interest expense. | Avoid counting the current portion of debt twice. Clearly define eligible investments. |
| Cash conversion | DSO = average receivables ÷ revenue × period days. DIO = average inventory ÷ cost of revenue × days. DPO = average trade payables ÷ cost of revenue × days. CCC = DSO + DIO − DPO. | Use actual period length and average balances. Cost of revenue is a labeled proxy for purchases in DPO. |
| Allocation | Payout ratio = dividends paid ÷ net income. Net buyback yield = (repurchases − issuance proceeds) ÷ market cap. Shareholder yield = dividend cash yield + net buyback yield. | Match trailing flows to a dated market cap; inspect actual share-count change separately. |
| Valuation | Forward P/E = close ÷ forecast EPS. P/FCF = market cap ÷ TTM FCF. EV = market cap + debt + preferred equity + NCI − cash − eligible liquid investments. | Positive multiples require eligible denominators. Use forecast vintage and compatible price and shares. Do not assume absent EV inputs are zero. |
| Return attribution | Log price return = log EPS growth + log multiple change. Total return requires correct dividend reinvestment. | Positive, compatible inputs at both endpoints. Mathematical decomposition does not establish economic causation. |

Use Reported, Derived, Preliminary, Estimated and Amended status where applicable. Amended does not imply that a particular value changed. Record formula version and source observations for derived values. Use N/A for undefined rates and preserve absolute change. Display dollars, dollars per share, shares, percent and percentage points explicitly; normalize to a declared base only when comparing different units.

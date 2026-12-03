# Financial chart patterns

| Research question | Pattern | Guardrail |
|---|---|---|
| Is operating income keeping up with sales? | Grouped quarterly columns or two aligned column panels | Same currency and period. Use separate panels when one series dwarfs the other. |
| Where are margins changing? | Lines for gross, operating and net margin | Same percent scale, disclosed denominators, zero reference when meaningful. Label differences in percentage points. |
| Is revenue growth accelerating? | QoQ or YoY growth trend with a zero reference | Identify comparison frequency. A change between successive comparable growth rates is in percentage points per period. A missing base breaks the series. |
| What explains free cash flow? | Waterfall from operating cash flow through cash capex to FCF | Verify signed contributions reconcile. An earnings-to-cash bridge needs actual adjustment inputs. Omit a bridge whose components are unavailable. |
| What makes up the balance sheet? | Stacked bars for non-overlapping assets or funding categories | Never stack a subtotal with its children. A net measure can obscure offsetting balances. |
| How unusual is today's valuation? | Historical P/E curve with percentile bands | Label as-of method, lookback, sample size, sampling frequency and treatment of loss periods. Show gaps where the multiple is not meaningful. |
| Do returns exceed the cost of capital? | ROIC and estimated WACC on aligned percentage time series | Disclose WACC vintage. Show spread in percentage points. A current WACC projected into history must be labeled as a scenario. |
| What drives the business mix? | Stacked segment columns, or a Sankey for a reconciled flow between categories | Segments must be comparable and reconcile to the stated total after eliminations. Do not invent links from two unrelated marginal totals. |
| Which valuation assumptions matter? | Two-dimensional DCF sensitivity heatmap | Label both input units and the output, such as equity value per share. Print the base case. Mark invalid and missing cells explicitly. |
| Which peers have a premium? | Peer scatter and a sortable comparison table | Define both axes, cohort and price date. Show entity labels or accessible lookup, exclusions and a table for exact values. |
| What exactly did the issuer report? | Dense hierarchical statement with expandable rows | Group statements, freeze identifiers where space permits, distinguish totals and link values to filing periods and sources. |

## Two checks that catch plausible-looking mistakes

**Point-in-time valuation.** Suppose a filing becomes public Friday at 4:30 p.m. New York time after a 4:00 p.m. close. A Friday closing P/E cannot use that filing. With a daily closing-price convention it can first enter the next eligible trading close. Store the timestamp and timezone separately from the fiscal end date. A historical percentile at each date uses only eligible observations through that date. Suppress bands with inadequate history under the stated sampling policy.

**DCF sensitivity.** Discount free cash flow to the firm with WACC, then reconcile enterprise to common equity value. Discount free cash flow to equity with the cost of equity. For a perpetual-growth terminal value, a terminal growth rate at or above the discount rate is outside the model domain. Show the reason, along with the currency, valuation date and share count. [Damodaran's valuation questions](https://pages.stern.nyu.edu/~adamodar/New_Home_Page/valquestions/valquestions.htm) give background on matching cash flows and discount rates.

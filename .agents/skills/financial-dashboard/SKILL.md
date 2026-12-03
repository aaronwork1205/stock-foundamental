---
name: financial-dashboard
description: Define comparable financial fundamentals, peer growth and profitability, and point-in-time valuation. Use for historical valuation charts unless the series is already verified, and for fiscal periods, public source dates, or missing financial inputs.
---

# Financial dashboard

Make each financial comparison answerable from its definition, period and source. Apply this skill when those choices affect the meaning of the view. A purely cosmetic restyle can use frontend-design on its own.

## Workflow

1. Write the research question and name the entity, security or peer cohort. For a historical valuation series, check whether its point-in-time inputs have already been verified. A request only to plot an audited series can use data-visualization alone. Pick a primary measure, comparison period and benchmark using [dashboard architecture](references/dashboard-architecture.md).
2. Define a metric contract before selecting a chart. Specify numerator, denominator, currency, units, flow or balance, fiscal basis, accounting basis, source and public availability. Use [financial metrics](references/financial-metrics.md) for calculation and eligibility rules.
3. Trace a displayed value to its filing or market observation. For a derived value, trace each input. Test one normal period and one difficult case such as a missing quarter, loss, split, amendment or after-close release.
4. Select a pattern from [financial chart patterns](references/financial-chart-patterns.md). Expose the period, basis and comparison in the visible labels. Make assumptions, sources and missing-input reasons reachable from the value.
5. Reconcile one example independently. For point-in-time views, advance the clock across the release and check that the new observation first appears when eligible. Check that the same value has the same definition in the chart, statement and export.

## Acceptance

- A reader can identify the fiscal period, unit, currency, reported or calculated basis and applicable price or filing date for every primary metric.
- TTM flows use four consecutive standalone fiscal quarters or an equivalent documented bridge. A gap, invalid denominator or unavailable price produces a specific status.
- Historical views cannot use a later filing, restatement or future estimate vintage. Adjustments, estimates and scenarios have distinct labels.
- Record the source and expected result for each reconciliation fixture. Delegate chart encoding or interaction details to the corresponding skill when needed.

Avoid comparing a six-month cash-flow figure with a three-month quarter, presenting declared dividends as cash paid, or labeling management guidance as consensus.

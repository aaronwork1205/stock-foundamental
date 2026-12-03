---
name: data-visualization
description: Choose or implement charts for observed or precomputed series. Use for visual encodings, scales, benchmarks, chart tooltips, series highlighting, synchronized plots and chart accuracy.
---

# Data visualization

Write the comparison the reader needs to make, including the unit, observation grain, time range and comparison group. Inspect actual rows and their missing-value semantics before choosing a chart. If a valuation history has no verified point-in-time definition, pair with financial-dashboard to check the inputs.

1. Match the question to a mark and scale using [chart selection](references/chart-selection.md). Use the existing renderer when it can support the interaction and the accessible alternative.
2. Define each axis, ordering, denominator, baseline, series identity and reference line. For gaps, mixed units, percentile bands or normalization, use [visual encoding](references/visual-encoding.md). Keep raw values available through a labeled table or details view.
3. Add only interactions that answer a second question. Specify hover, focus, tap and reset outcomes using [chart interaction](references/chart-interaction.md). Synchronize panels only across compatible time domains.
4. Render with a typical series and an edge case. Trace displayed points, axis labels, tooltip values and the accessible alternative to the same source observations.

**Acceptance.** A reader can identify the question, series, unit, period and comparison without hovering. Compare at least one plotted value and one displayed change with a hand-calculated example. Test a real zero and a missing observation separately. Turning a series off and on preserves its identity. A keyboard or touch user can retrieve the same essential detail.

A cropped magnitude bar, a line across an unknown interval, unrelated scales disguised as one scale, or a hover target attached to the wrong observation requires correction before delivery.

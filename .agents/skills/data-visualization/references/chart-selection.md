# Select the mark by the question

| Analytical objective | Start with | Check before using it |
| --- | --- | --- |
| Trend over continuous time | Line | Preserve elapsed time and break unknown stretches. A step can represent a value known to hold until changed. |
| Compare magnitudes or rank categories | Horizontal bar | Use a common zero and enough room to read category names. |
| Compare results in distinct reporting periods | Column | Keep periods chronological. Group a few compatible measures, then switch to aligned panels when labels collide. |
| Composition over time | Stacked columns for discrete periods or stacked area for a continuous composition | Confirm disjoint components and a common whole. A 100% stack answers share, hiding absolute growth. |
| Distribution | Histogram or box plot | Disclose bin widths or quartile/whisker convention and sample size. For a handful of points show the observations. |
| Relationship between two measures | Scatter plot | Pair observations for the same entity and period. Label axes and outliers. Correlation alone cannot establish cause. |
| Reconcile an opening and closing balance | Waterfall | Tie signed steps to the closing total and label any known residual. |
| Trace resources or money between nodes | Sankey | Each link needs measured flow with a matching scope and unit. Check reconciliation at each node. |
| Sensitivity to two assumptions | Heatmap | Label both inputs and the output unit. Give cells exact values and distinguish invalid scenarios. |
| Place a valuation in its historical range | Line with percentile bands | Name the sample, observation cadence, lookback, coverage and percentile method. |
| Look up or compare exact values | Data table | Align units and precision and retain row identifiers when scrolling. |
| Add trend context alongside a value | Sparkline | Give endpoints or period, unit and latest value nearby. Shared scale matters when comparing row amplitudes. |

Use a benchmark only when the definition and dates match. A target or zero line usually communicates more than a second colored series. Small multiples with a shared scale can separate five overlapping lines without destroying the comparison.

**Renderer choice.** Inventory installed tools and existing chart interactions first. For a single comparison, existing SVG, HTML or canvas plus an accessible table may suffice. Evaluate [Apache ECharts](https://echarts.apache.org/handbook/en/concepts/event/) for coordinated series, zoom and selection, [Lightweight Charts](https://tradingview.github.io/lightweight-charts/docs/api/interfaces/IChartApi) for market time series and crosshairs, and [D3](https://d3js.org/d3-brush) for custom marks or brushing. Compare the needed behavior, accessibility work, bundle cost and representative series size before adding a dependency.

[Tufte's sparkline examples](https://www.edwardtufte.com/notebook/sparkline-theory-and-practice-edward-tufte/) place trend context next to a number. Keep the surrounding label and comparison period when adopting the pattern.

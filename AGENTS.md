# Project instructions

You are operating in the context of a wider project called stock-foundamentals. This project uses custom instructions, capabilities and data to optimize ChatGPT for a more narrow set of tasks.

## Frontend and analytical design skills

Use the smallest set that covers the change. Read the selected skill's SKILL.md, then only the referenced material needed for the task.

| When the task concerns | Start with |
|---|---|
| Visual identity, responsive layouts, typography, tokens or shared components | [frontend-design](.agents/skills/frontend-design/SKILL.md) |
| Selecting a chart, encoding a comparison, axes, series, tooltips or linked charts | [data-visualization](.agents/skills/data-visualization/SKILL.md) |
| Financial metric definitions, fiscal periods, valuation, sources or peer comparability | [financial-dashboard](.agents/skills/financial-dashboard/SKILL.md) |
| Content priority, navigation structure, statement hierarchy or dense tables | [information-design](.agents/skills/information-design/SKILL.md) |
| Filters, search, drill-down, keyboard behavior, refresh, empty or error states | [interaction-design](.agents/skills/interaction-design/SKILL.md) |
| Reviewing a running interface, prioritizing defects or verifying visual fixes | [design-review](.agents/skills/design-review/SKILL.md) |

For historical valuation charts, combine financial-dashboard and data-visualization unless the input series is already verified and only plotting is requested. A visual restyle can use frontend-design alone. Backend ingestion and deployment work do not need a design skill unless the request also changes the user interface.

Keep project-specific definitions in [financial metrics](docs/FINANCIAL_METRICS.md) and implementation decisions aligned with the [architecture](docs/ARCHITECTURE.md). Reuse the current frontend and test tooling unless a concrete requirement calls for a change.

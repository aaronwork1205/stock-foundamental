---
name: information-design
description: Organize dense content, navigation, and tables around user questions. Use when readers struggle to find a conclusion, scan a financial statement or results table, distinguish detail from summary, or move from evidence to sources.
---

# Information design

Decide what readers see first, what they compare and how they reach evidence. Apply to content priority and table structure across domains.

## Workflow

1. Identify a reader and write the page's primary question. Inventory existing sections, decisions, comparisons and source material before rearranging them.
2. Assign each item to a level in [information hierarchy](references/information-hierarchy.md). Write a question for every retained section. Merge repetitions and give the primary finding a single home.
3. Map the reader's path from conclusion to evidence to source. Keep the entity, units, time window and benchmark visible where readers need them. Choose navigation that preserves that context.
4. For repeated records or precise comparisons, use [data density](references/data-density.md). Specify row identity, grouping, headers, units, defaults and mobile overflow. Check the structure with sparse, long and extreme values.
5. Walk through one summary question and one detail lookup at wide and narrow widths. Verify that a keyboard user can find the same evidence and return to the originating context.

## Acceptance

- The first view identifies the primary question and its answer or the evidence still needed. Each section supports a distinct question or task.
- A reader can locate the comparison period and unit without opening a tooltip, then reach the source or method without losing the selected entity or period.
- Tables retain an identifiable row and column at the point of comparison, distinguish totals from components and support a predictable reading and focus order.

Avoid a wall of equal-weight KPI cards, hiding denominators in tooltips, nesting panels solely for separation, or removing context to fit more numbers. Use frontend-design for visual tokens and interaction-design for state transitions.

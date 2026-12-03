# Readable tables under real constraints

| Problem | Implementation and check |
|---|---|
| Dense numeric comparisons | Right-align quantities, use tabular numerals and consistent precision *within each measure*. Put units in headings or row labels. Keep percentage, percentage-point, currency and count columns distinguishable. |
| Loss of row or period identity | Use a caption, native row and column headers and scoped or explicitly associated grouped headers. Keep headers sticky and the identifier column pinned where useful. Verify the pinned intersection remains legible while scrolling or zooming. |
| Too many periods or attributes | Default to a useful period range or column subset. Offer a chooser and bounded table scrolling. At 320 CSS pixels, the page should reflow and the table can scroll locally when two-dimensional comparison is necessary. Unpin a column if it leaves no useful data width. |
| Row groups and subtotals | Use indentation plus text or disclosure controls. Show totals distinctly. Sort comparable siblings where meaningful. Preserve financial statement identities, period chronology and parent-child relationships. |
| Sort and comparison errors | Sort typed raw values, with a declared missing-value placement. Indicate the active heading and direction. Scope sorting to the entire advertised result, including server-paginated records. Provide a labeled period comparison with a known base. |
| Conditional highlighting | Emphasize exceptions to a named threshold or benchmark. Pair color with a word, symbol or shape. Use a quiet default so ordinary cells do not compete with exceptions. |
| Accessible operation | Prefer native tables, buttons in sortable headers, aria-sort on the active sorted header, and disclosure buttons with expanded state. Use conventional Tab navigation. Add a spreadsheet-style grid only when cell navigation or editing justifies a complete grid keyboard model. |

**Fixture.** Sort the values 900, 1,100, zero, a negative number and an unavailable observation. Verify the order numerically, expand a child group with the keyboard, scroll right to the last period and re-identify the row. Repeat with a long label and 200% text. Offer exact values when compact formatting would hide a meaningful difference.

Use the [W3C tables tutorial](https://www.w3.org/WAI/tutorials/tables/) for header association and captions and [WCAG reflow guidance](https://www.w3.org/WAI/WCAG22/Understanding/reflow.html) for bounded two-dimensional content. If TanStack Table is already present, consult its [column pinning](https://tanstack.com/table/v8/docs/guide/column-pinning) and [sorting](https://tanstack.com/table/v8/docs/guide/sorting) guides. A table library supplies state and helpers. The rendered markup still needs accessible semantics.

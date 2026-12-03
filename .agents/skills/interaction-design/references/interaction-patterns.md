# Control and state contracts

| Task | Behavior | Verify |
|---|---|---|
| Global and local filtering | Label scope, show active values, distinguish clearing a panel from clearing the workspace. Reset an invalid dependent choice with an explanation. | Two panels sharing a global filter update. The unlinked panel preserves its local settings. |
| Search and autocomplete | Give the input a visible label. For a listbox popup support arrows, Enter to accept and Escape to dismiss. Distinguish typing from selection and avoid submitting uncommitted suggestions. | Try no results, a long label, native text editing, keyboard-only selection and touch dismissal. |
| Range and synchronized charts | Store one domain range for linked views. Handle different calendars or sparse data explicitly. Offer presets and a non-drag way to set or reset a range. | Change a range from either chart, then reset it once. Linked views settle without feedback loops. |
| Compare mode | Keep entity, base period and benchmark visible. Permit removal of individual comparisons. Explain incompatible combinations. | Add and remove a comparison without losing the original entity, units or time window. |
| Drill-down and expansion | Use a link for a navigable record and a button for an inline disclosure. Retain the origin and expanded state where useful. Escape dismisses transient overlays. | Return to the initiating control or a logical neighbor if it was removed. |
| Sorting | Put a named button in the header, expose direction and define ties and missing placement. Preserve unrelated filters and expanded rows if possible. | Trigger with Enter or Space. Verify the advertised result scope and current direction. |
| URL and history | Persist non-sensitive shareable state such as entity, committed filter, period or sort when appropriate. Validate URL values, use stable defaults and respect Back and Forward. Keep drafts, focus and sensitive search data out of a public URL. | Open the link in a new view, change a committed filter, navigate back and compare the resulting view. |
| Export, when supported | State whether the export contains visible rows, selected rows or the full filtered set. Preserve units, time window and missing-value representation. Indicate progress and failure for large exports. | Compare row count, a filtered record and a formatted value with the displayed scope. |

Use a single owner for committed query state and derive each panel's query from it. Cancel superseded work or ignore responses with an obsolete request identity. Debouncing alone does not resolve out-of-order responses. Keep the order of focus meaningful when controls wrap on narrow screens.

The [WAI-ARIA combobox pattern](https://www.w3.org/WAI/ARIA/apg/patterns/combobox/) documents popup keyboard behavior and focus management. Native form elements are often sufficient for small, finite option sets.

# Choose a layout by the work

| User task | Arrangement | What changes on a narrow screen |
| --- | --- | --- |
| Monitor exceptions | Scope and freshness above a compact overview, exception list next, detail on demand | Keep the exception, its size and next action together. Defer secondary columns. |
| Inspect records | Stable sortable list with an adjacent inspector for the selected record | Move detail to a navigable view with a named Back action. Preserve filter, selection and list position. |
| Compare entities | Shared context above aligned plots or peer columns with a common row label | Stack comparable panels in the same order or contain a wide matrix in its own scroll region. |
| Complete a task | One work surface with a short form and a clear submit action | Put actions in document order. A sticky action bar must leave fields and focus visible. |

Sketch alignment lines before adding containers. Keep the page title, filters, plot edge and row labels related through a common grid. Use a larger spacing step between sections than between a label and its value. Keep a shallow toolbar close to what it changes. When content already forms a group, padding and a section heading usually suffice. A border or background earns its place when it clarifies grouping, selection or an overlay boundary.

Use the width where real labels begin to collide as the breakpoint. Allow controls to wrap without changing their reading order. Give flex/grid children a usable shrink path, e.g. `min-inline-size: 0`. Test a long translated label, increased text size, and a pinned column at the narrow width. If the pinned column consumes most of the viewport, switch to a period selector or drill-down.

[Stripe's app design guidance](https://docs.stripe.com/stripe-apps/design) places relevant information beside the user's current work. An internal tool can apply this by opening a record inspector beside filtered results and preserving the user's place when it closes.

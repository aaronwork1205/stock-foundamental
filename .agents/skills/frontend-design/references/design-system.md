# Building a small design system

Inventory one populated screen and one adjacent workflow. Group repeated values by purpose. A page background and a raised menu may happen to share a swatch today and need different values in another theme. Keep primitives private to the theme, expose semantic roles to components, and introduce component-specific tokens only when a shared role cannot express the difference.

| Token family | Roles to define or reuse | Decision to make |
| --- | --- | --- |
| Surfaces | canvas, content, raised, selected | Reserve raised surfaces for menus and overlays. Separate ordinary sections with spacing or a rule. |
| Text and lines | primary, secondary, subtle border, strong control border, focus | Hint text still needs legible contrast. Keep a visible boundary or another clear control affordance. |
| Semantic color | action, information, warning, error, success | Pair status with a word, symbol or pattern. Keep selected, focused and failed states distinguishable together. |
| Data color | stable categorical series, sequential scale, diverging midpoint, reference line | Assign identities by series key. Reserve semantic colors for a state that really has that meaning. |
| Typography | label, body, section heading, page heading, numeric value | Assign size, line height, weight and numeral style once per role. |
| Geometry | spacing steps, control height, radius, divider, elevation | A starting spacing scale is 4, 8, 12, 16 and 24 CSS pixels. Limit radii and shadow levels to visibly different roles. |
| Motion | feedback duration, panel duration, reduced-motion override | A short state transition can use 120–180 ms. Use immediate feedback for pointer tracking and for nonessential motion when reduced motion is requested. |

For a new system, start with one button, a field, a section header and a data row. Build a compact state sheet with normal, hover, focus-visible, active/selected, disabled and invalid variants as applicable. Reuse an existing sheet or inspect live instances. A new component is justified by materially different semantics, lifecycle or layout. Keep labels and native behavior when restyling controls.

[Linear's redesign](https://linear.app/now/how-we-redesigned-the-linear-ui) shows how changing surface and text roles can quiet navigation while preserving the identity of the product. [Vercel's Geist color roles](https://vercel.com/geist/colors) distinguish backgrounds, interactive states, borders and text. Borrow this separation of responsibilities, then test the application's own colors in context.

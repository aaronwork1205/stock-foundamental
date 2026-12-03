---
name: frontend-design
description: Design or redesign an application's visual system and implement responsive layouts, typography, color tokens, and shared components. Use for the appearance and composition of product screens or controls.
---

# Frontend design

Start from a working screen. Identify the audience, the task they repeat, and the piece of information or action that deserves first attention. Inspect the rendered view and the code that owns it. Note the existing stack, component variants, theme tokens and narrow-screen behavior.

1. Choose one visual hierarchy. On a research screen the result usually leads. On a form the next decision leads. Place supporting controls in a quieter band. For workspace, list/detail, and comparison arrangements, consult [layout patterns](references/layout-patterns.md).
2. Reuse the current system. Map repeated colors, spacing and states to roles using the [design system](references/design-system.md). Add a variant to the shared component when the same behavior appears twice. Retain the frontend stack unless a demonstrated requirement warrants a change.
3. Give the product a recognizable type and color hierarchy using [typography and color](references/typography-and-color.md). Apply the choices across repeated screens and both themes if the product supports them.
4. Render the changed screen with its longest realistic label, a large number, and the narrowest supported width. Inspect the primary task at normal scale and with text enlarged. Compare the same component in its common states.

Remove card nesting, decorative gradients and shadows that make peers appear stacked. Give an icon space only when it communicates an action, status, or wayfinding cue. Avoid hero-sized headings, excess padding and identical emphasis across every section of a working dashboard.

**Acceptance.** The primary result or action is identifiable at a glance. Repeated controls use the same roles and geometry. Text and focus indicators meet their applicable contrast targets. No essential label, value or action is clipped, and the document has no accidental horizontal scroll. Record the sizes and states actually rendered.

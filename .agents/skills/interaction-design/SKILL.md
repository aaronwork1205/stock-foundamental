---
name: interaction-design
description: Define and implement filter, search, drill-down, keyboard, and refresh behavior in analytical apps. Use for missing-data or error states, preserving selections during navigation, or making controls work across keyboard, pointer, and touch.
---

# Interaction design

Specify what an action changes, where its effects appear and how the user recovers. Apply when a control's behavior or an application state needs design.

## Workflow

1. Map a task from start to completion. Record the initiating control, affected scope, state owner, visible response and exit or undo path. Reuse the product's established control and keyboard conventions.
2. Choose from [interaction patterns](references/interaction-patterns.md). Separate shareable query state from transient focus and hover. Decide what a refresh, Back or a return from detail must preserve.
3. Define transitions for the relevant [application states](references/application-states.md), including overlapping requests and partial responses. Keep working regions interactive during local failures or refresh.
4. Implement with semantic controls and accessible names. Make essential actions available by keyboard and touch. Use motion only to communicate a change and honor reduced-motion preferences.
5. Exercise a full task by keyboard and by touch or pointer. Change filters quickly, resolve the responses out of order, navigate back, cause a failure and retry. Verify the result, focus and announcement at each step.

## Acceptance

- Every visible control has a discoverable scope and a working result or an explanation of why it is unavailable. An empty result has a relevant recovery when one exists.
- An older response cannot overwrite a newer selection. A background refresh retains the last successful result, selection and focus where still valid.
- Essential detail is reachable without hover. Dismissal and return place focus predictably. A local request does not block unrelated sections.

Avoid a full-page spinner for a panel refresh, resetting all filters after a retry, announcing every crosshair movement, or rewriting browser history on every keystroke. Use data-visualization for the numbers, series and coordinates in a chart readout.

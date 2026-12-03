---
name: design-review
description: Audit a running frontend with rendered evidence, classify visual, interaction, and data-presentation defects, and verify scoped fixes against before-and-after captures. Use for explicit interface reviews, visual QA, or acceptance decisions.
---

# Design review

Review the interface a user can actually operate. Source inspection can explain a defect. A visual acceptance decision requires rendered evidence.

## Workflow

1. Start or open the running application. Record the route, build, fixture, viewport, theme and user task.
2. Capture a baseline using browser tools or Playwright. Include relevant hover, focus, mobile and error states from the [visual QA checklist](references/visual-qa-checklist.md).
3. Evaluate the baseline before editing. Score applicable dimensions with the [evaluation rubric](references/evaluation-rubric.md). Tie material deductions to evidence.
4. Log defects with severity, expected and observed behavior, reproduction steps and evidence.
5. Classify the cause as layout, styling, data, interaction or information architecture. Trace to source where necessary. Mark an unconfirmed cause as a hypothesis.
6. If changes are in scope, fix the smallest coherent cause and its affected instances. For an audit-only request, deliver findings and verification steps without editing.
7. Rebuild or restart the relevant surface and render the same scenario with the same data and viewport.
8. Capture matching after evidence. Retest the affected input path and a neighboring state.
9. Compare before and after, including exact values and accessibility checks where screenshots cannot establish behavior.
10. Repeat scoped fixes until acceptance is supported or a concrete blocker remains. Report what was observed, what changed and which checks could not be executed.

## Acceptance and stop conditions

Provide evidence IDs for findings and material deductions, dimensions and weights used, a weighted score or explicitly incomplete result, and unresolved issues. Verify every claimed fix in the rebuilt running interface. An unresolved critical failure blocks a pass regardless of score. An untested essential path or unavailable render leaves the result unverified.

Avoid awarding a pass from source changes, recording only a polished happy path, or comparing different datasets or breakpoints as if they were equivalent. Use specialist skills only for defects that call for their expertise.

# Rendered verification

## Capture a comparable baseline

- Record route, revision or build, fixture identifier, data timestamp, user role if relevant, viewport in CSS pixels, browser, zoom, color theme and input method. Use public or sanitized data in shared captures.
- Open the actual route and wait for fonts, data and transitions to settle. Use browser screenshots or Playwright screenshots where available. Capture the whole task and a detail crop when the defect is hard to see. Keep baseline captures immutable.
- Cover a representative desktop width, a narrow supported width including 320 CSS pixels when applicable, and a layout boundary where controls wrap. Test supported themes. Check 200% text size and small-screen reflow using [WCAG 2.2](https://www.w3.org/TR/WCAG22/).
- Exercise a successful case, sparse or missing data, a long label, a genuine zero and an error or refresh if relevant. Include the exact input or fixture used to check data semantics.

## Check the task

| Inspect | How to verify |
|---|---|
| Legibility and containment | Look for clipped labels, overlay collisions, unreadable contrast and horizontal page overflow. A bounded data table can scroll horizontally while surrounding prose and controls reflow. |
| Data and charts | Independently calculate one displayed value. Check dates, units, missing values, reference lines, baseline and the value at an inspected mark. |
| Keyboard and touch | Start at the first relevant control. Reach the task, operate it, dismiss its overlays and return to a logical focus target. Verify the same essential outcome without hover. |
| Accessibility | Inspect names, headings, table headers, focus visibility, color-independent cues and alternatives to chart-only information. Use contrast measurements and accessibility-tree or assistive-technology evidence where appropriate. A screenshot alone cannot establish accessible behavior. |
| State and recovery | Change selections, navigate back, fail or refresh a request and verify retained context. Check runtime errors while operating the task. |

## Close the loop

Rebuild using the repository's procedure. Reopen the same route, fixture and viewport. Match the focus, pointer and disclosure state for paired captures. Record the original and new evidence IDs, the defect's disposition and the observed result. If tools or data prevent a check, identify the exact missing capability, last verified step and affected acceptance claim. Never invent a capture, a user test or a successful fix.

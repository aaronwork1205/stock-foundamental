# Evidence-based design assessment

Scores structure professional judgment. State the user task and scope so the same evidence can be interpreted by another reviewer.

| Dimension | Weight | Evidence for full credit |
|---|---:|---|
| Information hierarchy | 15% | Primary question, conclusion or limitation, and path to evidence are identifiable without assistance. |
| Data readability | 15% | Reader can recover exact representative values, units, dates, comparison and missing reasons. |
| Visualization correctness | 15% | Scale, baseline, time ordering, gaps and reference values agree with the underlying fixture. |
| Layout and alignment | 10% | Key edges align and representative labels, controls and overlays remain visible in tested viewports. |
| Typography | 10% | Text is readable at supported sizes and zoom. Numerals and hierarchy support the comparison task. |
| Component consistency | 10% | Equivalent controls, statuses, formatting and selected states behave and appear consistently. |
| Interaction quality | 10% | Main tasks complete by keyboard and the appropriate pointer or touch input, with predictable recovery. |
| Information density | 5% | Relevant comparisons fit together. Lower-priority details remain reachable without overwhelming the first view. |
| Accessibility | 5% | Essential operations have accessible names, visible focus, usable contrast and alternatives to hover, color and drag. |
| Responsive behavior | 5% | Content and controls remain reachable across tested widths. Intentional local scrolling has a visible boundary. |

## Scoring and failure decisions

- Use 0–10 for each applicable dimension. A 10 means all scoped checks passed with evidence. An 8 means minor friction with no failed core task. A 5 means repeated friction or a material defect with a workaround. A 2 means a primary task usually fails. A 0 means the tested dimension is unusable or gives a materially false answer. Use intermediate scores with reasons.
- For each material deduction, cite an evidence ID, observation, user consequence and scope. One issue may affect two dimensions if its effects differ. An untested dimension is unknown. Reserve N/A for a genuinely absent feature, such as chart correctness on a chart-free settings page, and say why.
- Compute a score out of 10 as the sum of weight × score divided by the sum of applicable weights. With an untested applicable dimension, label any partial score as incomplete with the tested weight. Never convert a blocked or incomplete essential test into a pass.
- Record **Critical** for a misleading chart, fabricated or incorrectly formatted data, clipped content, unreadable text, overlapping components, broken interactions, accidental horizontal page overflow, inconsistent units, unhandled application errors or inaccessible essential functionality. Distinguish an actual clipping defect from an intentional disclosure whose complete content is accessible.
- **Major** means a supported task remains possible but needs a significant workaround or causes repeated confusion. **Minor** means localized friction with the task intact. Log enhancements separately. An unresolved critical defect blocks acceptance at any weighted score.

**Evidence example, illustrative only.** “V03, narrow layout, quarterly results. With the period chooser open, the sticky title covers the Apply button and keyboard focus. Critical, layout. The user cannot apply the period.” Give the actual capture and reproduction for a real review.

# Design skill validation

Validated on December 3, 2026 in an isolated checkout. Scope included catalog structure, routing, explicit use and a rendered review fixture. Application source and production data were outside this change.

## Structure and references

All six directories were initialized with the official skill-creator utility and passed its quick_validate.py after the final wording changes. An independent filesystem check parsed YAML, matched each name to its directory, enforced the requested file manifest, checked every relative Markdown target and confirmed that each SKILL.md links its own references. The six main files link all 15 supporting documents. The ten design-review weights sum to 100%. The guidance and source links are in the relevant references.

To repeat the schema check with skill-creator and PyYAML installed, set SKILL_CREATOR to the installed skill-creator directory and run the following from the repository root.

```sh
for dir in .agents/skills/*; do
  python3 "$SKILL_CREATOR/scripts/quick_validate.py" "$dir" || exit 1
done
```

## Selection from natural-language prompts

Independent model readers received only the six real names and descriptions and unlabeled requests. They were asked which skills they would use, including the option to use none. They did not see the expected routes, skill bodies or project routing table. Expectations were set before the trials. These are behavioral tests of the descriptions, independent of any client-side catalog cache.

| Prompt | Final observed route |
|---|---|
| Redesign this financial dashboard without changing its backend. | frontend-design |
| Visualize ten years of historical valuation data. | financial-dashboard + data-visualization |
| Improve the readability of this financial statement table. | information-design |
| Compare revenue growth and profitability across five companies. | financial-dashboard |
| Fix missing-data states and chart tooltips. | interaction-design + data-visualization |
| Review the rendered application and identify its biggest design weaknesses. | design-review |
| Add a PostgreSQL index for accession lookup without a UI change. | None |
| Diagnose a 403 in the SEC ingestion worker's retry configuration. | None |
| Package the service in a Kubernetes Helm chart. | None |
| Design a database backup and restore procedure. | None |
| Help readers find the key finding in a ticket queue with summaries, trends and records. | information-design |
| Fix a lab portal where an old filter response wins and Back loses the selection. | interaction-design |
| Plot an audited CSV of month-end P/E values with final definitions and dates. | data-visualization |
| Check whether a historical P/E denominator was public by the close. Leave the chart alone. | financial-dashboard |
| Restyle only the typography and spacing of an investment toolbar. | frontend-design |
| Explain whether missing capex permits a calculated FCF. Leave screen behavior unchanged. | financial-dashboard |

**Refinement.** The first reader matched all 12 initial cases and flagged ambiguity over the provenance of historical valuation inputs. A second reader matched 15 of 16 after the first wording revision, interpreting “visualize ten years” as plotting an existing series. We made the valuation skill apply to unverified history and explicitly exempted a plotting-only task with verified inputs. With the final metadata, that second reader matched all 16, including the four infrastructure negatives. This retest reused the second reader. It is a regression result on known prompts, not a general accuracy estimate.

## Explicit invocation

Each task named one skill with the dollar prefix. The reader then opened the named SKILL.md and its relevant reference files and applied the guidance to a fixture. All six produced the expected concrete outcomes.

| Invocation and fixture | Observed behavior |
|---|---|
| `$frontend-design` on a support toolbar that loses its primary action at 320 CSS pixels | Removed redundant nesting in the proposed design, preserved reading order and specified a wrap/shrink fix plus a keyboard and zoom check. |
| `$data-visualization` on quarterly 100, 110, 132, missing and zero | Highlighted the series and active bar, showed +22, +20% QoQ and +10 percentage points of acceleration. Kept the missing slot distinct from the final zero and declined to compute growth across the gap. |
| `$financial-dashboard` on a $100 close, $4 eligible TTM EPS and $5 EPS released after close | Returned 25.0× for that close, excluded the after-close information, and identified missing capex as the reason quarterly FCF was unavailable. |
| `$information-design` on an SLA queue with 12 periods | Led with breaches and denominator, then trends, then source tickets. Kept the week and team identifiable on a narrow screen. |
| `$interaction-design` on out-of-order A/B search results and a failed refresh | Kept B visible with its last-success time, ignored stale A, scoped Retry to B and distinguished return from detail from Back through committed searches. |
| `$design-review` on a CSS diff and logs with no running route | Withheld acceptance and a numerical score, identified missing rendered evidence and specified matching before/after verification. |

## Rendered review exercise

A separate, disposable inspection table was served locally with two fixed observations, 18 and 0. The production dashboard was not changed. The same in-app browser, route, fixture and 320 × 568 CSS-pixel viewport were used before and after. The screenshots were test captures for this exercise.

| Evidence | Measured or observed result |
|---|---|
| R01, baseline | Page scroll width was 680 pixels for a 320-pixel viewport. The source button's right edge was at 660 pixels. The initial capture omitted the numeric column and source control. Classified as critical accidental page overflow. |
| R02, after a scoped CSS repair and reload | Removed the fixture's minimum width and allowed its toolbar to wrap. Scroll width was 320 pixels, the button's right edge was at 142 pixels, and both numbers and the source control were visible. |
| R03, adjacent interaction | Tab and Enter expanded Source notes. Enter collapsed it again. The accessibility tree reported each state and showed focus remained on the button. |

The fixture establishes the narrow-layout repair and disclosure behavior only. It was not a product-wide visual or accessibility audit.

## Runtime limit

The installed Codex desktop CLI could not start its nested app-server in this environment. Its default local state database was unavailable for writing. With test-only SQLite and log storage, initialization still returned an operating-system permission error before skill discovery or a model turn. A native skills/list probe and an explicit ephemeral CLI invocation therefore remain unverified. The official format validation, blind routing tests, named read-and-apply tests and browser exercise above were executed separately. In a desktop session that has loaded this checkout, the six names should be visible in the skill picker. The prompt pairs above can be used to repeat the client-level check without modifying the product.

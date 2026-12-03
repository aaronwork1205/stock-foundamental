# Application states and recovery

| State | Visible behavior | Recovery and accessible feedback |
|---|---|---|
| Initial loading | Reserve space locally and name what is loading. Keep navigation and already available content usable. | Announce a meaningful status once if needed. Provide a timeout or failure path. |
| Background refresh | Keep prior values and their timestamp. Show updating status near the affected region. | Replace the dataset atomically when ready. Retain compatible filters, focus and scroll. |
| Empty dataset | Say what has not been collected or configured. | Offer an available setup or source action. Do not suggest clearing filters if that cannot create records. |
| Empty search or filter results | Name the applied constraints and distinguish zero matches from missing source data. | Let the reader narrow, clear or revise the relevant filters in place. |
| Partial data | Render successful measures. Describe which periods, providers or panels failed or are pending. | Offer a scoped retry or source detail. Preserve successful results. |
| Missing metric | Show a stable missing marker with an accessible reason, such as “Capex unavailable for this quarter.” Keep genuine zero readable. | Explain the dependency if known. Leave unknown quantities absent from calculations and plots. |
| Stale data | Expose the last successful update and applicable timezone. Use the product's freshness policy and distinguish an expected market closure from an ingestion delay. | Refresh if supported. Describe the age of the displayed data if refresh fails. |
| Network failure | Identify the affected request or region. Keep cached data labeled when available. | Provide a retry and normal navigation. Never imply an empty result from a failed request. |
| Invalid input | Keep the user's entry, associate a correction with its field and describe valid bounds or formats. | Focus the first invalid field on failed submit when helpful. Allow editing without losing unrelated choices. |
| Successful operation | Show the concrete outcome, such as a selected comparison or exported file. | Use unobtrusive status feedback. Focus a new destination only if the task naturally continues there. |

**Race fixture.** Select period A, then B. Delay A. Return B first, then A. Only B may populate the active view or its announcements. Fail the next refresh while B is visible. B and its last-success time remain visible. Retry, return from detail, and confirm B and a logical focus target are preserved.

**Input fixture.** Try the same task with Tab, Shift+Tab, Escape and touch. Check that no essential action requires a transient hover or a precise drag. Test reduced motion and check announcements with a screen reader where available.

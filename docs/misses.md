# Misses

A miss is a bug found after Claude reported the work as done: by the owner in a preview, by a review, by GitHub's check after a local pass, or live. The pull request that fixes a miss adds a regression test and a row here. `/go-live` reports the rows since the last release. A miss that repeats in the same layer becomes a check, a hookify rule, or a rules change.

Layers: unit, property, e2e, review, check, preview walk-through, go-live, live monitoring.

| Date | What broke (owner's words) | Found by | Should have been caught by | What changed |
|---|---|---|---|---|
| 2026-12-21 | One slow step ended a phone's whole run, so every line showed "could not be tested" | Claude, in the first real run | e2e against Revyl (none existed; tests used a stand-in) | A timed-out step skips or falls through to the judgment of the screen; test "skips only the line whose step ran out of time" |
| 2026-12-21 | Line 1 was judged on the browser's start page or welcome screen, not the visitor's page | Claude, in the second real run | e2e against Revyl | A browser-ready step runs before the first line; the step order test covers it. Proven by the third real run |
| 2026-12-21 | The report printed the agent's whole thinking as the reason | Claude, in the third real run | preview walk-through | `conclusion()` keeps the last paragraph, at most 240 characters; unit test added |

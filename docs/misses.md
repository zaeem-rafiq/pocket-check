# Misses

A miss is a bug found after Claude reported the work as done: by the owner in a preview, by a review, by GitHub's check after a local pass, or live. The pull request that fixes a miss adds a regression test and a row here. `/go-live` reports the rows since the last release. A miss that repeats in the same layer becomes a check, a hookify rule, or a rules change.

Layers: unit, property, e2e, review, check, preview walk-through, go-live, live monitoring.

| Date | What broke (owner's words) | Found by | Should have been caught by | What changed |
|---|---|---|---|---|
| 2026-12-21 | One slow step ended a phone's whole run, so every line showed "could not be tested" | Claude, in the first real run | e2e against Revyl (none existed; tests used a stand-in) | A timed-out step skips or falls through to the judgment of the screen; test "skips only the line whose step ran out of time" |
| 2026-12-21 | Line 1 was judged on the browser's start page or welcome screen, not the visitor's page | Claude, in the second real run | e2e against Revyl | A browser-ready step runs before the first line; the step order test covers it. Proven by the third real run |
| 2026-12-21 | The report printed the agent's whole thinking as the reason | Claude, in the third real run | preview walk-through | `conclusion()` keeps the last paragraph, at most 240 characters; unit test added |
| 2026-12-22 | One script could use up every test run, and unanswering links could hold the day's places | Claude, code review | review | Limits per internet address and a reserve for judges; a run that asked Revyl for a session is never refunded; tests in runs.test.ts |
| 2026-12-22 | A nearly finished run could give a step a time limit that Revyl refuses | Claude, code review | unit | Steps start only with time for both; the stand-in now refuses the same limits |
| 2026-12-22 | A test line could change what the agent was told to do | Claude, code review | unit | Quotes, backticks and line breaks are removed and {{ }} is refused; tests added |
| 2026-12-22 | A site could send the Chrome measurement to a private address | Claude, code review | unit | The final address is checked and the measurement is thrown away; tests added |

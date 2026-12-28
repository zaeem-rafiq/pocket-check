# Hackathon log

- **Project:** Pocket Check
- **Event:** Build Break
- **What it does:** Your app works on your laptop, but does it work on a phone? Paste your link and watch a cloud iPhone and Android phone test the three things that matter. Each line gets pass or fail with a reason.
- **Live app:** https://avid-cheetah-280.convex.site
- **Repo:** https://github.com/zaeem-rafiq/pocket-check
- **Frontend:** Convex static hosting, https://avid-cheetah-280.convex.site
- **Convex deployment:** https://avid-cheetah-280.convex.cloud (development deployment)
- **Components:** @convex-dev/static-hosting
- **Partner stack:** convex, revyl, firecrawl, sentry
- **Convex features:** schema, tables, indexes, queries, mutations, actions, crons, scheduled functions, file storage, realtime queries
- **Auth:** none
- **AI models:** none called directly. Revyl's agent judges each line, and Firecrawl's JSON extraction writes the suggested lines
- **Started:** 2026-12-22T01:18:27Z
- **Last updated:** 2026-12-28T22:28:00Z

## Partner evidence

- **Convex:** runs, per-phone results and board tables; a one-at-a-time queue; the run action; a cron that ends stuck runs; screenshots in file storage; live queries in the client; hosting of the site through the static hosting component. Live on the public link since 2026-12-27, on a development deployment (`convex/schema.ts`, `convex/runs.ts`, `convex/runActions.ts`, `convex/crons.ts`, `convex/convex.config.ts`, `src/data/convexBackend.ts`)
- **Revyl:** the Verify SDK opens a cloud iOS simulator, a cloud Android emulator and a cloud Chrome session; Revyl's agent tries and judges each line; a screenshot is taken after each step. Real runs through the app on 2026-12-22 and 2026-12-27 (`convex/lib/revylRunner.ts`, `convex/lib/phoneRunner.ts`, `convex/lib/webLayout.ts`, `scripts/revyl-spike.mts`)
- **Firecrawl:** "Suggest three lines" reads the pasted page with one `scrape` call in JSON format and returns up to three test statements; limits per address and per day sit in front of it. Real calls through the app on 2026-12-27: five suggestions, answered in 1.4 to 7.3 seconds (`convex/lib/pageReader.ts`, `convex/suggestionActions.ts`, `convex/suggestions.ts`, `src/pages/Home.tsx`)
- **Sentry:** `@sentry/node` reports each "could not test" failure and each page Firecrawl could not read, with where it failed, a short code and the row id only. `SENTRY_DSN` is set on the deployment, and a report from the public link arrived in Sentry on 2026-12-28 (`convex/lib/failureReport.ts`, `convex/runActions.ts`, `convex/suggestionActions.ts`)

## Measured proof

| Claim | Measured |
|---|---|
| Small tap targets are common | 59 of 69 Build Break entries have one under 44 px, links inside text included. Each entry was measured twice, on two machines, and checked by hand before it was published ([board](https://avid-cheetah-280.convex.site/board)) |
| It finds faults that are known to be there | The demo shop has three faults put there on purpose: no pricing link in the menu, sideways scroll, and three small tap targets. The run of 2026-12-27 reported all three: the pricing line failed on both phones, and code measured 56 px of sideways scroll and 3 small tap targets ([report](https://avid-cheetah-280.convex.site/r/jh7bvrqjz66crt9r9zxskbkfa98mynyz)) |
| It works on a live site outside this project | On 2026-12-22, a run on a live site gave a verdict on all six lines, three on each phone, in 3 min 37 s. Each reason was read against the screenshots and found right. That report is not linked here |
| Every screen fits a phone | Each Pocket Check screen and state is tested at 375, 768 and 1440 px for sideways scroll and for tap targets under 44 px (`e2e/widths.spec.ts`) |
| The rules are tested | 209 unit tests and 15 browser tests. Five test files use generated inputs: the public-link rule, the line cleaner, the phone runner, the failure report and the suggestion limits |

Seven runs have finished through the app so far. That is a small amount of evidence. Nobody has measured how often the agent is right.

## Log

### 2026-12-22 - f98575e
Set up the project: a Vite and React start page, one `./check` command, and a
thin layer over Revyl with a stand-in for tests. Wrote a script that measures
Revyl directly: time to the first screenshot, one instruction, one judgment, and
a page-width reading in cloud Chrome (`scripts/revyl-spike.mts`,
`convex/lib/phoneRunner.ts`, `convex/lib/publicUrl.ts`).

### 2026-12-22 - ece133c
Built the product. A visitor pastes a link and up to three lines. Runs queue so
only one uses the two phones at a time, with a total cap and a daily cap. The
run action opens both phones and Chrome, stores a screenshot after each step,
and records pass, fail with the agent's reason, or "could not test". Code
measures sideways scroll and tap targets under 44 px in Chrome at 390 px. Four
screens: Home, live run, report with a share link, and a board. Convex features:
schema, indexes, queries, mutations, actions, crons, scheduled functions, file
storage, realtime queries (`convex/schema.ts`, `convex/runs.ts`,
`convex/runActions.ts`, `convex/lib/webLayout.ts`, `src/pages/`).

### 2026-12-22 - 1d90511
First runs against Revyl through the app found two faults. One slow step ended
a phone's whole run, and line 1 was judged on the browser's start page. A slow
step now costs one line at most, and each phone gets its browser ready and
loads the link before any line is tried (`convex/lib/phoneRunner.ts`,
`docs/misses.md`).

### 2026-12-22 - c605d0f
A slow step now falls through to a judgment of the screen. The report shows
only the agent's conclusion, at most 240 characters. The example lines on Home
became hints, so they are never sent as a visitor's own lines. A run on a live
site then judged all six lines on both phones (`convex/lib/phoneRunner.ts`,
`src/pages/Home.tsx`).

### 2026-12-22 - c522d06
The board's headline became tap targets under 44 px, because only one measured
entry scrolled sideways. Added a pretend shop at `/demo-shop` with three
deliberate faults, so a visitor has something safe to test (`src/pages/Board.tsx`,
`src/pages/DemoShop.tsx`).

### 2026-12-22 - 2dbbda8
A review found seven faults, and all were fixed. Runs are now limited per
visitor address, stored as a salted hash. Step timeouts never fall under the
1000 ms that Revyl accepts. Lines refuse template braces (`convex/runs.ts`,
`convex/lib/address.ts`, `convex/lib/phoneRunner.ts`, `convex/lib/lines.ts`).

### 2026-12-28 - 74b45df
Added "Suggest three lines". Firecrawl reads the pasted page and writes up to
three test statements. The first prompt returned bare button names, so the
prompt now gives good and bad examples (`convex/lib/pageReader.ts`,
`convex/suggestions.ts`, `src/pages/Home.tsx`).

### 2026-12-28 - ec23731
Failures that the app shows as "could not test" are now reported to Sentry,
without the link, the line text or the visitor's address. The built screens are
served from Convex with the static hosting component, so the app has one public
address (`convex/lib/failureReport.ts`, `convex/convex.config.ts`).

### 2026-12-28 - 68ef8f7
Submitted to Week 2. The one-minute demo video is served by the app at
`/demo.mp4` and is on YouTube (https://youtu.be/6fNwfxJNYIw). Its voice is the
open model Kokoro-82M and its music is computed (`public/demo.mp4`, `README.md`).

### 2026-12-28 - cf96a92
The start page now shows a real report in place of a drawing: the run on the
demo shop, with both phones' screenshots. The README was rebuilt around a
moving picture of that run, each partner's job with the date it ran against the
real service, and a table of what has been measured (`src/pages/Home.tsx`,
`src/view.ts`, `README.md`, `docs/readme/`).

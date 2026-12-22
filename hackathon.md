# Hackathon log

- **Project:** Pocket Check
- **Event:** Build Break
- **What it does:** Paste your app's link, write up to three things that must work, and a cloud iPhone and a cloud Android phone try each one and report pass or fail with a reason.
- **Live app:** not deployed
- **Repo:** none
- **Frontend:** not deployed
- **Convex deployment:** not deployed
- **Components:** none
- **Partner stack:** convex, revyl
- **Convex features:** schema, tables, indexes, queries, mutations, actions, crons, scheduled functions, file storage, realtime queries
- **Auth:** none
- **AI models:** none
- **Started:** 2026-12-22T01:18:27Z
- **Last updated:** 2026-12-22T12:57:11Z

## Partner evidence

- **Convex:** runs, per-phone results and board tables; a one-at-a-time queue; the run action; a cron that ends stuck runs; screenshots in file storage; live queries in the client (`convex/schema.ts`, `convex/runs.ts`, `convex/runActions.ts`, `convex/crons.ts`, `src/data/convexBackend.ts`)
- **Revyl:** the Verify SDK opens a cloud iOS simulator, a cloud Android emulator and a cloud Chrome session; Revyl's agent tries and judges each line; a screenshot is taken after each step (`convex/lib/revylRunner.ts`, `convex/lib/phoneRunner.ts`, `convex/lib/webLayout.ts`, `scripts/revyl-spike.mts`)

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

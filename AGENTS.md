# Pocket Check

Paste your app's link, write three things that must work, and watch a cloud iPhone and Android phone test them.

Status: the owner approved the brief and the screens on 2026-12-21, and the public repository and the public link on 2026-12-27. The app is served from Convex at https://avid-cheetah-280.convex.site, which is the project's development deployment. No production deployment exists yet. The owner submitted the app to Week 2 on 2026-12-28, with the demo video at https://youtu.be/6fNwfxJNYIw. An edit to the submission, or an entry in a later week, still needs the owner's approval.

## Hackathon

Read from https://buildbreak.sh, https://buildbreak.sh/llms-full.txt and https://buildbreak.sh/gallery on 2026-12-21.

- **Event:** Build Break, a five-week virtual event by Convex. Skill: `.claude/skills/buildbreak/`.
- **Deadline for Week 2:** Sunday, December 27, 2026 at 11:59 PM PT (Monday 1:59 AM Central). Weeks 3 and 4 close on the Sundays after it. Week 5 and the final deadline are Friday, January 15, 2027 at 5:00 PM PT. Recheck the event page at each midday check.
- **Contest opened:** December 14, 2026 at 9:00 AM PT. The app must be new. No commit may predate it.
- **Judging format:** from the submission (live URL, public GitHub repo, build log). No table judging.
- **Judging criteria, word for word:** "Judges and agents look at each repo and project to confirm the app uses the Build Break partner stack." The event publishes no weights and no other criteria.
- **Bonuses:** none listed.
- **Binding rules:** use Convex and at least one partner. Live URL and public GitHub repo. One submission per person or team per week. Teams of two at most. The same app may enter a later week. A weekly winner cannot win another weekly prize with the same app. Age 18 or older.
- **Recommended, not required:** a committed `hackathon.md` build log, kept by the buildbreak skill.
- **Winners announced:** Friday, January 22, 2027.
- **Midday check:** 12:00 PM Central each day.
- **Private planning notes:** `docs/private-notes.md`, `docs/brief.md` and `docs/demo-script.md` hold the build brief, the closest entries and the fallback idea. Git ignores them, and so it ignores the copied Revyl pages in `docs/sponsors/`.
- **Change cutoff:** Wednesday, December 23, 2026 at 9:00 PM Central. After it the idea is frozen and the work is polish. A big change after it needs the owner's yes.

## Next: Week 3

Week 3 closes Sunday, January 3, 2027 at 11:59 PM PT. Entering the same app needs the owner's yes.

- Record a demo take that shows the phones running live. The app allows 2 runs per network address per UTC day (`convex/lib/config.ts`), and each real Revyl run needs the owner's yes.
- The demo video is `public/demo.mp4`, also at https://youtu.be/6fNwfxJNYIw. Its voice is Kokoro-82M (voice `af_heart`, package kokoro-onnx 0.6.1) and its music is computed. The model files are not in the repository; download them again from the kokoro-onnx releases on GitHub and check their sha256. `docs/demo-script.md` holds the scenes.
- YouTube cannot replace a video file. A new cut gets a new link, and the submission must be edited with it.
- Create a production deployment, with the owner's approval. It starts with no data and no keys.
- `main` requires the `check` run to pass. Merge the open Dependabot pull request only after its check passes.
- HouseOS won Week 2 and Aloud won Week 1. Pocket Check won nothing in Week 2, so it may still win a weekly prize. `docs/private-notes.md` holds a study of both winners (section "Winners study"). Its leads, from two winners only: show a real result on the first screen with no input and no wait, open the README with a moving picture, publish a table of measured proof, and give each partner row the date it ran live. Partner count is not a lead: Aloud won with 4, the same as Pocket Check.

## Partner tools

- **Convex:** database, realtime queries, actions, file storage, crons, hosting.
- **Firecrawl:** reads the pasted page and writes the lines for "Suggest three lines" (`firecrawl` SDK, `scrape` with the JSON format). A suggestion costs 5 credits; the free plan has 1,000 a month. `FIRECRAWL_API_KEY` lives in Convex environment variables. The caps are 5 per address a day, 30 a day and 180 a UTC month in all, so a month stays inside the free plan. A PDF is read on its first page only. Real calls through the app worked on 2026-12-27. Docs saved in `docs/sponsors/firecrawl/`.
- **Sentry:** receives a report for each failure that the app shows as "could not test", and for each page that Firecrawl could not read (`@sentry/node`, `convex/lib/failureReport.ts`). A report holds where it failed, a short code and the row id. It never holds the pasted link, a line's text or a visitor's address. `SENTRY_DSN` lives in Convex environment variables; without it nothing is sent. Convex's built-in Sentry link needs the Pro plan, so it is not used.
- **Revyl:** cloud iOS simulators, Android emulators and browsers through the Verify SDK (`@revyl/verify`). Docs saved in `docs/sponsors/revyl/`.
- Revyl gives simulators and emulators, not physical phones. Never write "real phone" in the app or the submission.
- Revyl's `cdp()` works on web sessions only. Code measures layout faults in a Revyl web session at the Mobile 390x844 viewport. On iOS and Android, Revyl's agent judges each line with `instruction()` and `validation()`, and the app shows `screenshot()` after each step.
- Revyl embeds show registered app builds only, so the app has no live video of the phones.
- Convex Node actions run Node 22, 24 or 26 and stop after 10 minutes. `@revyl/verify` needs Node 22.18 or later.
- Revyl's MCP server and agent skills exist (`docs/sponsors/revyl/agents-mcp.md`, `agents-skills.md`). They are not installed. Installing either needs the owner's approval.

## Rules for every session

- Never commit a secret. `REVYL_API_KEY` and Convex keys live in Convex environment variables.
- Mark only faults that code can measure. Check each published fault by hand before it appears on the gallery board.
- The gallery board uses the Chrome measurement only, for the gallery's entries (72 on 2026-12-22). It uses no phone runs and no partner sites. The owner chose this on 2026-12-21. Its headline is tap targets under 44 px, which the owner chose on 2026-12-22 after only 1 of 72 entries scrolled sideways.
- Close every Revyl session after a failure or a timeout. Copy each screenshot into Convex storage.
- Accept public https links only, and block private addresses. Limit runs on the server, and hold back minutes for judges.
- Show a Revyl failure as "could not test", apart from pass and fail.
- The owner approves: a production deploy, any spending, and the submission.

## Building blocks

- Convex (backend, `convex/`), Vite, React and TypeScript (`src/`), plain CSS. Vitest, fast-check, Playwright, ESLint and Oxlint.
- `convex/lib/` holds the public-link rule and the thin layer over Revyl (`phoneRunner.ts`, `revylRunner.ts`, `fakeRunner.ts`). Code tested only with the fake is not verified against Revyl.
- Suggestions: `convex/suggestions.ts` (limits, rows), `suggestionActions.ts` (the read), `convex/lib/pageReader.ts` (the Firecrawl call).
- Screens: `src/`. Backend: `convex/` (`runs.ts` queue and caps, `runActions.ts` the run, `board.ts`). Limits: `convex/lib/config.ts`. Layout fault definitions: `convex/lib/layout.ts`.
- Browser tests run with a stand-in server (`npm run dev -- --mode e2e`, `src/testing/`). They prove the screens, not Convex or Revyl. `SHOTS=1 npx playwright test widths` saves `docs/screenshots/`.

## Commands

- `./check`: secret scan, feature-map checker, lint, types, unit tests, build, browser test. It must pass before any task is done.
- `npm run dev`: the start page on port 5173.
- `node scripts/revyl-spike.mts --dry-run`: prints the plan of the Revyl test. Without `--dry-run`, and with a key in `.env.revyl`, it opens cloud sessions that use up minutes.

## Verification

- `FEATURES.md` is the feature map. Change it in the same pull request as the feature.
- Every pull request fills `.github/pull_request_template.md`. `ce-code-review` runs before it is marked ready.
- `docs/misses.md` records every bug found after work was reported done.
- The full standard: `~/.claude/rules/verification.md`.

## Where it runs

- Public link: https://avid-cheetah-280.convex.site, the development deployment, served by the `@convex-dev/static-hosting` component (`convex/convex.config.ts`).
- To publish the screens again: `npx convex dev --once`, then `npx @convex-dev/static-hosting upload --build`.
- Production: no production deployment yet. `npx @convex-dev/static-hosting deploy` would create one; it starts with no data and no keys.
- Previews: none set up.

## Authorized workflow

- Work on a task branch and commit verified units.
- The public repository is `zaeem-rafiq/pocket-check`. Task branches may be pushed. A production deploy, any spending and the submission need the owner's approval.
- Secrets live in the Convex dashboard and in local files that git ignores. Never read, print, copy or edit them. List setting names in `.env.example`.
- Lint: a type cast needs a `// SAFETY:` comment, and `as unknown as` and `object` inputs are refused.

<!-- BEGIN:convex-agent-rules -->

## This is NOT the Convex you know

<!-- prettier-ignore -->
This version of Convex may differ from your training data: APIs, conventions and
recommended components may all have changed. Before writing any Convex code,
read `node_modules/convex/docs/what-to-use-when.md` first, then the relevant
guide in `node_modules/convex/docs/`. They match the installed version.

<!-- prettier-ignore -->
If your user has no Convex account, `npx convex dev` runs a backend on this
machine only. To put the app online without an account, follow
`node_modules/convex/docs/auth.md`.

`npx convex dev` adds this block back if it's removed, so commit it with your
work.

<!-- To turn this off, run npx convex ai-files disable. -->
<!-- END:convex-agent-rules -->

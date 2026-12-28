# Pocket Check

**Try it: https://avid-cheetah-280.convex.site** (no login)

**Watch the 1-minute demo:** [avid-cheetah-280.convex.site/demo.mp4](https://avid-cheetah-280.convex.site/demo.mp4). The voice is synthetic (the open model Kokoro-82M) and the music is computed. The report in it is from a real run.

Your app works on your laptop, but does it work on a phone? Paste your link and watch a cloud iPhone and Android phone test the three things that matter. You get pass or fail for every line, with the reason and a screenshot.

59 of the 69 Build Break entries on the [board](https://avid-cheetah-280.convex.site/board) have a tap target under 44 px, measured by code in Chrome at phone width. A run on a live site judged all six lines, three on each phone, in 3 minutes 37 seconds.

Built for [Build Break](https://buildbreak.sh). The build log is [hackathon.md](hackathon.md).

## What you can do

1. Paste a public https link. No link of your own? Use the demo shop at `/demo-shop`, which has three deliberate faults.
2. Press **Suggest three lines** and Firecrawl reads the page and writes three test statements. You can also type your own.
3. Press **Test on phones**. Two cloud phones open the link and try each line while you watch the steps.
4. Read the report: pass, fail or "could not test" for each line on each phone, plus two layout measurements. Share it with its link.

## How the partner tools are used

| Tool | What it does here | Where |
|---|---|---|
| Convex | Database, live queries, the run queue and its limits, the run action, crons, screenshot storage, and hosting of the screens | `convex/` |
| Revyl | Opens a cloud iOS simulator, a cloud Android emulator and a cloud Chrome session. Its agent tries and judges each line | `convex/lib/revylRunner.ts`, `convex/lib/phoneRunner.ts` |
| Firecrawl | Reads the pasted page and writes up to three test statements | `convex/lib/pageReader.ts`, `convex/suggestions.ts` |
| Sentry | Receives a report for each failure shown as "could not test". A report never holds the link, the line text or the visitor's address | `convex/lib/failureReport.ts` |

## Scope

- The phones are Revyl's cloud simulator and emulator, not physical devices.
- On the phones, Revyl's agent judges each line. Code measures only the two layout numbers, in Chrome at 390 px: sideways scroll, and tap targets under 44 px.
- Runs are limited per visitor and per day, because each one uses cloud phone minutes. One run at a time; others queue.
- Public https links only. Pages behind a login are out of scope.

## Run it yourself

You need Node 22.18 or later, a Convex account, a Revyl API key and a Firecrawl API key. `SENTRY_DSN` is optional.

```bash
npm install
npx convex dev
```

Set the names listed in `.env.example` in the Convex dashboard, under Settings, Environment Variables. Then, in a second terminal:

```bash
npm run dev
```

`./check` runs the secret scan, lint, types, unit tests, build and browser tests. The tests use stand-ins for Revyl, Firecrawl and Sentry, so they need no keys.

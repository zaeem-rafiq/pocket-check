# Pocket Check

**Your app works on your laptop, but does it work on a phone?**

Paste your link and watch a cloud iPhone (an iOS simulator) and a cloud Android phone (an emulator) test the three things that matter. Each line gets pass, fail or "could not test" on each phone, and every fail comes with the agent's reason and a screenshot.

**[Try it](https://avid-cheetah-280.convex.site)** (no login) · **[Open a real report](https://avid-cheetah-280.convex.site/r/jh7bvrqjz66crt9r9zxskbkfa98mynyz)** · [Watch the 1-minute demo](https://youtu.be/6fNwfxJNYIw) · [The board](https://avid-cheetah-280.convex.site/board) · [Build log](hackathon.md)

![Twenty seconds from the demo video. A link to the demo shop is pasted on the start page. Firecrawl fills in three lines to test, and one is rewritten by hand: the pricing page opens from the menu. Test on phones is pressed. The report then says Fails on both phones: each phone passes 2 of 3 lines, and both fail the pricing line, with the agent's reason under it. Code also measured 56 px of sideways scroll.](docs/readme/run.gif)

*A real run on our demo shop, which has three faults put there on purpose. Both phones fail the pricing line, because the shop's menu has no pricing link. The clip is sped up, and the real run took 3 min 5 s.*

Built for [Build Break](https://buildbreak.sh) on four of its partners:

- **[Revyl](https://www.revyl.com)** runs the two cloud phones and judges each line.
- **[Convex](https://www.convex.dev)** queues the runs, shows each step live, stores the screenshots and hosts the site.
- **[Firecrawl](https://firecrawl.dev)** reads your page and writes three lines to test.
- **[Sentry](https://sentry.io)** gets a report whenever a line could not be tested.

## Review it in two minutes

1. Open [a real report](https://avid-cheetah-280.convex.site/r/jh7bvrqjz66crt9r9zxskbkfa98mynyz). It is a run on our demo shop, which has three faults put there on purpose. Both phones fail one line, and each fail has the agent's reason.
2. Open [the board](https://avid-cheetah-280.convex.site/board). It lists 69 Build Break entries with each one's count of small tap targets, as code measured it.
3. Open [the start page](https://avid-cheetah-280.convex.site), paste `https://avid-cheetah-280.convex.site/demo-shop` and press **Suggest three lines**. Firecrawl reads the page and fills the lines.

With about three more minutes, run the phones yourself. Change one line to `The pricing page opens from the menu`, press **Test on phones**, and watch each phone's screen change after every step. One internet address gets 2 runs a day, and one run happens at a time, so you may wait in line. If the day's runs are used up, the report in step 1 shows the same result.

Short on time? Read [`convex/runActions.ts`](convex/runActions.ts), [`convex/lib/phoneRunner.ts`](convex/lib/phoneRunner.ts) and [`convex/runs.ts`](convex/runs.ts).

## What each partner does

| Partner | Its job here | State | Where to look |
|---|---|---|---|
| Convex | The database, the live updates on the run page, the one-at-a-time queue and its limits, the action that runs the phones, a cron that ends stuck runs, screenshot storage, and hosting of the site through the static hosting component | Live on the public link since 27 December 2026, on a development deployment | [`convex/schema.ts`](convex/schema.ts), [`convex/runs.ts`](convex/runs.ts), [`convex/runActions.ts`](convex/runActions.ts), [`convex/crons.ts`](convex/crons.ts), [`convex/convex.config.ts`](convex/convex.config.ts) |
| Revyl | The Verify SDK opens a cloud iOS simulator, a cloud Android emulator and a cloud Chrome session. Its agent tries and judges each line, and a screenshot is taken after each step | Real runs through the app on 22 and 27 December 2026 | [`convex/lib/revylRunner.ts`](convex/lib/revylRunner.ts), [`convex/lib/phoneRunner.ts`](convex/lib/phoneRunner.ts), [`convex/lib/webLayout.ts`](convex/lib/webLayout.ts) |
| Firecrawl | **Suggest three lines** reads the pasted page with one scrape and returns up to three test statements | Real calls through the app on 27 December 2026: five suggestions, answered in 1.4 to 7.3 seconds | [`convex/lib/pageReader.ts`](convex/lib/pageReader.ts), [`convex/suggestionActions.ts`](convex/suggestionActions.ts), [`convex/suggestions.ts`](convex/suggestions.ts) |
| Sentry | Gets a report for each "could not test" failure and each page Firecrawl could not read. A report holds where it failed, a short code and the row's id. It never holds the link, the line's text or the visitor's address | A report from the public link arrived in Sentry on 28 December 2026 | [`convex/lib/failureReport.ts`](convex/lib/failureReport.ts) |

## Why it exists

We built our own apps on a laptop and looked at them there. So we measured the Build Break gallery itself. **59 of the 69 entries on the [board](https://avid-cheetah-280.convex.site/board) have a link, button or field under 44 px**, which is hard to hit with a thumb. Links inside text count. Code measured each one in Chrome at a phone's width of 390 px, twice, on two machines.

A layout number does not say whether the app works. So Pocket Check also has two cloud phones try the three things you say must work.

![The board. The headline says 59 of 69 measured Build Break apps have a tap target under 44 px. Under it, a row of 69 small squares, most of them red, and the first entries of the list with their numbers.](docs/readme/board.png)

## What you do

**1. Paste a link, and say what must work.** Type up to three plain sentences, or press **Suggest three lines** and Firecrawl writes them from your page. No link of your own? Use the demo shop at `/demo-shop`.

![The start page. On the left, the question Does your app work on a phone?, a box for a link and three lines. On the right, two phone screens from a real report on the demo shop, each marked 2 of 3 pass.](docs/readme/home.png)

**2. Watch two phones try it.** A cloud iPhone and a cloud Android phone open your link. Revyl's agent tries each line on each phone. The page shows each phone's newest screenshot and the step it is on, and each verdict as it arrives. Nothing needs a refresh, and anyone with the link sees the same run.

**3. Read the report, and send it on.** Each line gets pass, fail or "could not test" on each phone. A fail comes with the agent's reason. Two layout numbers come from code, not from an AI. The report has its own link.

![A report. The headline says Fails on both phones. Two phone screenshots show the demo shop with its menu open. A table lists three lines: the Sign up button passes on both phones, the pricing page line fails on both with the agent's reason, and adding an item passes on both. Under it, code measured 56 px of sideways scroll and 3 tap targets under 44 px.](docs/readme/report.png)

## An AI judges the lines. Code measures the layout.

The two kinds of result are kept apart, and the report labels each one.

- **Judged by Revyl's agent:** whether each of your lines is true on each phone. An agent can be wrong, so every fail shows its reason and the screenshot it was looking at.
- **Measured by code:** how far the page scrolls sideways, and how many tap targets are under 44 px. Code reads these from the page in Chrome at 390 px.
- **"Could not test" is its own answer.** When a cloud phone is slow or fails, the line is not marked pass or fail. That failure is reported to Sentry.

## What has been measured

| Claim | Measured |
|---|---|
| Small tap targets are common | 59 of 69 Build Break entries have one under 44 px, links inside text included. Each entry was measured twice, on two machines, and checked by hand before it was published ([board](https://avid-cheetah-280.convex.site/board)) |
| It finds faults that are known to be there | The demo shop has three faults put there on purpose: no pricing link in the menu, sideways scroll, and three small tap targets. The run of 27 December 2026 reported all three: the pricing line failed on both phones, and code measured 56 px of sideways scroll and 3 small tap targets ([report](https://avid-cheetah-280.convex.site/r/jh7bvrqjz66crt9r9zxskbkfa98mynyz)) |
| It works on a live site outside this project | On 22 December 2026, a run on a live site gave a verdict on all six lines, three on each phone, in 3 min 37 s. We read each reason against the screenshots and found them right. That report is not linked here |
| Every screen fits a phone | Each Pocket Check screen and state is tested at 375, 768 and 1440 px for sideways scroll and for tap targets under 44 px ([`e2e/widths.spec.ts`](e2e/widths.spec.ts)) |
| The rules are tested | 209 unit tests and 15 browser tests. Five test files use generated inputs: the public-link rule, the line cleaner, the phone runner, the failure report and the suggestion limits |

Seven runs have finished through the app so far. That is a small amount of evidence.

The first real runs found faults in Pocket Check itself. One slow step ended a phone's whole run, and one line was judged on the browser's start page. Both are fixed, and [`docs/misses.md`](docs/misses.md) lists each one with the test that now catches it.

## What it can't do yet

- **The phones are simulated.** They are Revyl's cloud iOS simulator and Android emulator, not physical devices.
- **Nobody has measured how often the agent is right.** Its verdicts were checked by hand on the two runs named above, and on no others.
- **Suggested lines are not checked.** Firecrawl writes them from the page's text. Nobody has measured how often a suggested line is a good test.
- **There is no live video of the phones.** The run page shows a new screenshot after each step.
- **Runs are few.** One internet address gets 2 runs a day. The whole site stops at 15 a day and 60 in all, because each run uses cloud phone minutes. One run happens at a time, and others wait in line.
- **Public https links only.** A page behind a login cannot be tested.
- **Two things are made for the demo.** The demo shop is a pretend shop with faults put there on purpose, and its page says so. The demo video's voice is synthetic (the open model Kokoro-82M) and its music is computed.
- **It runs on a Convex development deployment.** There is no production deployment yet.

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

`./check` runs the secret scan, the feature-map checker, lint, types, unit tests, build and browser tests. The tests use stand-ins for Revyl, Firecrawl and Sentry, so they need no keys. [`FEATURES.md`](FEATURES.md) lists each feature with the test that proves it.

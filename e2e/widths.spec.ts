// Every screen and state at true browser widths. SHOTS=1 also saves the pictures to docs/screenshots.
import { expect, test, type Page } from '@playwright/test'
import { MIN_TARGET_PX, measureLayoutInPage } from '../convex/lib/layout.ts'
import { submit, urlBox } from './fixtures.ts'

const WIDTHS = [375, 768, 1440]

const send = (link: string) => async (page: Page) => {
  await urlBox(page).fill(link)
  await submit(page).click()
}

const suggest = (link: string) => async (page: Page) => {
  await urlBox(page).fill(link)
  await page.getByRole('button', { name: /Suggest/ }).click()
}

const SCREENS: { name: string; path: string; ready: string | RegExp; act?: (page: Page) => Promise<void> }[] = [
  { name: 'home-empty', path: '/', ready: 'Paste a link to start.' },
  { name: 'home-filled-report-and-strip', path: '/?featured=1&board=data', ready: 'A real report' },
  { name: 'home-queue', path: '/', ready: 'You are number 2 in line', act: send('https://busy.example') },
  { name: 'home-error-https', path: '/', ready: 'Did you mean', act: send('latchbox.example') },
  { name: 'home-error-no-answer', path: '/', ready: 'did not answer', act: send('https://noanswer.example') },
  { name: 'home-suggest-ready', path: '/', ready: 'Suggest three lines', act: (page) => urlBox(page).fill('https://my-app.example') },
  { name: 'home-suggest-reading', path: '/', ready: 'About 10 seconds', act: suggest('https://slowread.example') },
  { name: 'home-suggested', path: '/', ready: 'Suggest again', act: suggest('https://my-app.example') },
  { name: 'home-suggest-could-not-read', path: '/', ready: 'We could not read that page.', act: suggest('https://unreadable.example') },
  { name: 'home-suggest-nothing', path: '/', ready: 'We found nothing to suggest', act: suggest('https://bare.example') },
  { name: 'home-suggest-limit', path: '/', ready: 'No more suggestions today.', act: suggest('https://spent.example') },
  { name: 'run-queued', path: '/r/queued', ready: 'You are number 2' },
  { name: 'run-starting', path: '/r/starting', ready: 'Starting phones' },
  { name: 'run-live', path: '/r/live', ready: 'Step 3 · trying' },
  { name: 'run-layout-only', path: '/r/layout-only', ready: 'only measures the layout' },
  { name: 'run-phone-did-not-start', path: '/r/phone-failed', ready: 'did not start' },
  { name: 'report', path: '/r/done', ready: '1 of 3 fails on Android' },
  { name: 'report-loading', path: '/r/loading', ready: 'Loading the report' },
  { name: 'report-does-not-exist', path: '/r/nothing', ready: 'This report does not exist' },
  { name: 'report-did-not-finish', path: '/r/did-not-finish', ready: 'This run did not finish' },
  { name: 'board', path: '/board?board=data', ready: 'Test entry 1' },
  { name: 'board-loading', path: '/board?board=loading', ready: 'Loading the board' },
  { name: 'board-empty', path: '/board', ready: 'has not run yet' },
  { name: 'board-error', path: '/board?board=error', ready: 'The board did not load.' },
]

test('every screen and state fits phone, tablet and desktop widths', async ({ page }) => {
  test.setTimeout(180_000)
  for (const width of WIDTHS) {
    await page.setViewportSize({ width, height: width === 375 ? 812 : 900 })
    for (const screen of SCREENS) {
      await test.step(`${screen.name} at ${width}`, async () => {
        await page.goto(screen.path)
        await screen.act?.(page)
        await expect(page.getByText(screen.ready).first()).toBeAttached()
        const where = `${screen.name} at ${width}`
        const size = await page.evaluate(() => ({ content: document.documentElement.scrollWidth, window: window.innerWidth }))
        expect(size.content, `${where} scrolls sideways`).toBeLessThanOrEqual(size.window)
        // Text is cut off when an element hides what overflows it.
        const cut = await page.evaluate(() =>
          [...document.querySelectorAll<HTMLElement>('main *, header *')]
            .filter((el) => {
              const style = getComputedStyle(el)
              const hides = style.overflowX !== 'visible' || style.overflowY !== 'visible'
              const text = el.textContent?.trim() || el instanceof HTMLTextAreaElement
              // The drawn phones and the screen-reader-only text are hidden on purpose.
              if (!hides || !text || el.closest('.sr, .dev')) return false
              return el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 1
            })
            .map((el) => `${el.tagName}.${el.className}`),
        )
        expect(cut, `${where} cuts text off`).toEqual([])
        // The app passes its own layout check.
        expect(await page.evaluate(measureLayoutInPage, MIN_TARGET_PX), where).toEqual({ sidewaysPx: 0, smallTargets: 0 })
        const main = page.locator('main button.btn').first()
        if (await main.count()) await expect(main, `${where}: main button`).toBeVisible()
        if (process.env.SHOTS) {
          await page.screenshot({ path: `docs/screenshots/${screen.name}-${width}.png`, fullPage: true, animations: 'disabled' })
        }
      })
    }
  }
})

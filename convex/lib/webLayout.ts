"use node";
// Opens a cloud Chrome session at 390 px, connects to it, and runs the layout measurement.
// The connection address is a single-use credential: it is never logged, stored or put in an error.
// The connect and evaluate calls are those of scripts/revyl-spike.mts, which ran on 2026-12-21.
// Ran against Revyl's cloud Chrome through the app from 2026-12-22. Its unit tests use a fake session.
import { chromium } from 'playwright-core'
import { MIN_TARGET_PX, measureLayoutInPage, type LayoutMetrics } from './layout.ts'
import { within } from './phoneRunner.ts'
import { checkAddress, type Lookup } from './preflight.ts'

const ADDRESS_LIMIT_MS = 10_000
export const MOVED_AWAY = 'The page moved to an address that is not public, so it could not be measured.'

export interface WebSession {
  cdp(): Promise<{ url: string }>
  close(): Promise<void>
}

export type LayoutResult = ({ ok: true } & LayoutMetrics) | { ok: false; reason: string }

export async function measureSite(openWeb: () => Promise<WebSession>, lookup: Lookup): Promise<LayoutResult> {
  const failed = (reason: string): LayoutResult => ({ ok: false, reason })
  let session: WebSession
  try {
    session = await openWeb()
  } catch {
    return failed('The Chrome browser did not start.')
  }
  try {
    const endpoint = await within(session.cdp())
    const browser = await chromium.connectOverCDP(endpoint.url, { timeout: 30_000 })
    try {
      const page = browser.contexts()[0]?.pages()[0]
      if (!page) return failed('The Chrome browser had no page.')
      // A page that never finishes loading is still measured as it stands.
      await page.waitForLoadState('load', { timeout: 20_000 }).catch(() => undefined)
      await page.waitForTimeout(1_500)
      // Chrome's own error page is not the visitor's page.
      if (!page.url().startsWith('https://')) return failed('The page did not open in Chrome.')
      let timer: ReturnType<typeof setTimeout> | undefined
      const limit = new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error('timeout')), 20_000)
      })
      try {
        const metrics = await Promise.race([page.evaluate(measureLayoutInPage, MIN_TARGET_PX), limit])
        // The site chooses where its page ends up. Read the final address after measuring, so that a
        // late redirect is caught too, and keep nothing measured on a private address.
        const final = await within(checkAddress(page.url(), lookup), ADDRESS_LIMIT_MS)
        return final.ok ? { ok: true, ...metrics } : failed(MOVED_AWAY)
      } finally {
        clearTimeout(timer)
      }
    } finally {
      // Disconnects only; session.close() ends the session. A failure here must not lose the result.
      await within(browser.close()).catch(() => undefined)
    }
  } catch {
    return failed('The page could not be measured.')
  } finally {
    await within(session.close()).catch(() => undefined)
  }
}

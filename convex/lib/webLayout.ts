"use node";
// Opens a cloud Chrome session at 390 px, connects to it, and runs the layout measurement.
// The connection address is a single-use credential: it is never logged, stored or put in an error.
// The connect and evaluate calls are those of scripts/revyl-spike.mts, which ran on 2026-12-21.
// NOT VERIFIED AGAINST REVYL: this file itself has not run against Revyl.
import { chromium } from 'playwright-core'
import { MIN_TARGET_PX, measureLayoutInPage, type LayoutMetrics } from './layout.ts'

export interface WebSession {
  cdp(): Promise<{ url: string }>
  close(): Promise<void>
}

export type LayoutResult = ({ ok: true } & LayoutMetrics) | { ok: false; reason: string }

export async function measureSite(openWeb: () => Promise<WebSession>): Promise<LayoutResult> {
  const failed = (reason: string): LayoutResult => ({ ok: false, reason })
  let session: WebSession
  try {
    session = await openWeb()
  } catch {
    return failed('The Chrome browser did not start.')
  }
  try {
    const endpoint = await session.cdp()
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
        return { ok: true, ...(await Promise.race([page.evaluate(measureLayoutInPage, MIN_TARGET_PX), limit])) }
      } finally {
        clearTimeout(timer)
      }
    } finally {
      await browser.close() // Disconnects only; session.close() ends the session.
    }
  } catch {
    return failed('The page could not be measured.')
  } finally {
    await session.close().catch(() => undefined)
  }
}

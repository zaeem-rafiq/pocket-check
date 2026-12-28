// Day-1 measurements of Revyl, for the decision in docs/brief.md.
//
//   node scripts/revyl-spike.mts [https-link]        opens paid cloud sessions
//   node scripts/revyl-spike.mts --dry-run           prints the plan and makes no Revyl call
//
// The key is read from .env.revyl (a line REVYL_API_KEY=...) and is never printed.
// Each new web origin makes Revyl create one web app ("Verify web <hash>"), so the key must belong
// to a role that may create apps. Without that right, the web part fails with AUTH_REJECTED.
// Ran against Revyl with a key on 2026-12-21: iOS, Android and web sessions opened together.
import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import type { OpenedSession, TargetConfig } from '@revyl/verify'
import { checkPublicUrl } from '../convex/lib/publicUrl.ts'

const KEY_FILE = new URL('../.env.revyl', import.meta.url)
const RESULTS_FILE = fileURLToPath(new URL('../docs/spike-results.md', import.meta.url))
const USAGE_URL = 'https://backend.revyl.ai/api/v1/execution/billing/usage/current-period'
const HARD_CAP_MS = 8 * 60_000
const CLEANUP_MS = 30_000
const USAGE_LAG_MS = 60_000
const STEP_TIMEOUT_MS = 90_000

const args = process.argv.slice(2)
const dryRun = args.includes('--dry-run')
const checked = checkPublicUrl(args.find((arg) => !arg.startsWith('--')) ?? 'https://example.com')
if (!checked.ok) {
  console.error(checked.reason)
  process.exit(1)
}
const url = checked.url

if (dryRun) {
  console.log(`Dry run. No Revyl call is made and no key is read.
Link: ${url}
Would measure:
  1. open() and openUrl() time on an iOS simulator and an Android emulator
  2. time to the first screenshot
  3. one instruction() and one validation() on each
  4. whether iOS, Android and a web session stay open at the same time
  5. a 390x844 web session: scrollWidth and innerWidth through cdp()
  6. what screenshot() returns
  7. a false validation, which should throw VALIDATION_FAILED
  8. usage before and after
Results would go to docs/spike-results.md. Hard cap: ${HARD_CAP_MS / 60_000} minutes.`)
  process.exit(0)
}

function readKey(): string {
  try {
    const line = readFileSync(KEY_FILE, 'utf8')
      .split('\n')
      .find((text) => /^\s*(export\s+)?REVYL_API_KEY\s*=/.test(text))
    return (line ?? '').replace(/^[^=]*=/, '').trim().replace(/^(["'])(.*)\1$/, '$2')
  } catch {
    return ''
  }
}

const key = readKey()
if (key === '') {
  console.log('No key in .env.revyl yet')
  process.exit(2)
}
process.env.REVYL_API_KEY = key

/** Removes the key, websocket addresses (single-use credentials) and link query strings. */
function scrub(text: string): string {
  return text
    .replaceAll(key, '[key]')
    .replace(/\bwss?:\/\/[^\s"']+/g, '[websocket address removed]')
    .replace(/(https?:\/\/[^\s"'?]+)\?[^\s"']+/g, '$1?[removed]')
}

const results: string[] = []
function record(line: string): void {
  const safe = scrub(line)
  results.push(safe)
  console.log(safe)
}

function describeError(error: unknown): string {
  if (!(error instanceof Error)) return String(error)
  const details: string[] = [error.name]
  for (const field of ['code', 'reason', 'httpStatus'] as const) {
    if (field in error) details.push(`${field}=${String(Reflect.get(error, field))}`)
  }
  return `${details.join(' ')}: ${error.message}`
}

const seconds = (start: number) => `${((performance.now() - start) / 1000).toFixed(1)} s`

/** Times one measurement. A failure is recorded and does not stop the others. */
async function measure<T>(name: string, work: () => Promise<T>): Promise<T | undefined> {
  if (stopping) return undefined
  const start = performance.now()
  try {
    const value = await work()
    record(`- ${name}: ok, ${seconds(start)}`)
    return value
  } catch (error) {
    record(`- ${name}: FAILED after ${seconds(start)}. ${describeError(error)}`)
    return undefined
  }
}

// Every open() is tracked from the moment it starts, so a session that is still starting when the
// run is stopped is closed as soon as it arrives.
const pending = new Set<Promise<OpenedSession | undefined>>()
let stopping = false

async function openTracked(name: string, target: TargetConfig): Promise<OpenedSession | undefined> {
  const { open } = await import('@revyl/verify')
  if (stopping) return undefined
  const session = measure(`${name}: open() to ready`, () => open(target, { log: false }))
  pending.add(session)
  return session
}

async function closeAll(): Promise<void> {
  const waiting = [...pending]
  pending.clear()
  await Promise.allSettled(
    waiting.map(async (opening) => {
      const session = await opening
      if (!session) return
      try {
        await session.close()
        record(`- ${session.platform}: closed`)
      } catch (error) {
        record(`- ${session.platform}: CLOSE FAILED, check the Revyl dashboard. ${describeError(error)}`)
      }
    }),
  )
}

function writeResults(): void {
  const header = `# Revyl spike results\n\nRun at ${new Date().toISOString()}. Link: ${url}\n\n`
  writeFileSync(RESULTS_FILE, `${header}${results.join('\n')}\n`)
}

let finishing: Promise<never> | undefined
function stopNow(why: string, code: number): Promise<never> {
  finishing ??= (async () => {
    stopping = true
    record(`- ${why}. Closing sessions.`)
    await Promise.race([closeAll(), new Promise((resolve) => setTimeout(resolve, CLEANUP_MS))])
    writeResults()
    process.exit(code)
  })()
  return finishing
}

process.on('SIGINT', () => void stopNow('Interrupted', 130))
process.on('SIGTERM', () => void stopNow('Terminated', 143))
const deadline = performance.now() + HARD_CAP_MS - CLEANUP_MS
const hardCap = setTimeout(() => void stopNow('Hard time cap reached', 1), HARD_CAP_MS - CLEANUP_MS)

async function usage(label: string): Promise<void> {
  await measure(`usage ${label}`, async () => {
    const response = await fetch(USAGE_URL, {
      headers: { Authorization: `Bearer ${key}` },
      signal: AbortSignal.timeout(20_000),
    })
    if (!response.ok) throw new Error(`HTTP ${response.status}. Check the Revyl dashboard by hand.`)
    const body: unknown = await response.json()
    if (typeof body !== 'object' || body === null) throw new Error('Unexpected reply.')
    const meters: unknown = Reflect.get(body, 'meters')
    record(
      `  usage ${label}: ${JSON.stringify({
        total_credits: Reflect.get(body, 'total_credits'),
        compute_credits: Reflect.get(body, 'compute_credits'),
        meters: Array.isArray(meters)
          ? meters.map((meter: Record<string, unknown>) => ({ meter: meter.meter, quantity: meter.quantity, credits: meter.credits }))
          : 'none reported',
      })}`,
    )
  })
}

/** What screenshot() gave back: its type, size and PNG dimensions. */
async function screenshot(name: string, session: OpenedSession): Promise<void> {
  const bytes = await measure(`${name}: screenshot()`, () => session.screenshot())
  if (!bytes) return
  const isPng = bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const size = isPng ? `${view.getUint32(16)}x${view.getUint32(20)} PNG` : 'not a PNG'
  record(`  returns ${bytes.constructor.name}, ${bytes.byteLength} bytes, ${size}. It is the picture itself, not a link, so nothing expires.`)
}

async function phone(platform: 'ios' | 'android'): Promise<OpenedSession | undefined> {
  const bundleId = platform === 'ios' ? 'com.apple.Preferences' : 'com.android.settings'
  const start = performance.now()
  const session = await openTracked(platform, { platform, app: { bundleId }, startTimeout: 240_000, idleTimeoutSeconds: 120 })
  if (!session || stopping) return session
  await measure(`${platform}: openUrl() accepted`, () => session.openUrl(url))
  await screenshot(platform, session)
  record(`  ${platform}: from the start of open() to the first screenshot: ${seconds(start)}`)
  await measure(`${platform}: instruction()`, () =>
    session.instruction('Wait until the web page has loaded, then scroll down once.', { timeout: STEP_TIMEOUT_MS }),
  )
  const verdict = await measure(`${platform}: validation()`, () =>
    session.validation('A web page is open in a browser, not the Settings app.', { soft: true, timeout: STEP_TIMEOUT_MS }),
  )
  if (verdict) record(`  verdict: passed=${verdict.passed}. ${verdict.reason ?? ''}`)
  await screenshot(`${platform} after the steps`, session)
  return session
}

const webTarget: TargetConfig = {
  platform: 'web',
  app: { url },
  viewport: { width: 390, height: 844 },
  startTimeout: 120_000,
  idleTimeoutSeconds: 120,
}

async function measurePage(session: OpenedSession): Promise<void> {
  await screenshot('web', session)
  await measure('web: cdp() page width', async () => {
    const { chromium } = await import('playwright-core')
    const endpoint = await session.cdp()
    const browser = await chromium.connectOverCDP(endpoint.url, { timeout: 30_000 })
    try {
      const page = browser.contexts()[0]?.pages()[0]
      if (!page) throw new Error('The session has no page.')
      const widths = await page.evaluate(() => ({
        scrollWidth: document.documentElement.scrollWidth,
        innerWidth: window.innerWidth,
      }))
      record(`  scrollWidth=${widths.scrollWidth} innerWidth=${widths.innerWidth} sideways scroll=${widths.scrollWidth > widths.innerWidth}`)
    } finally {
      await browser.close() // Disconnects only; the session stays open.
    }
  })
}

async function falseValidation(session: OpenedSession): Promise<void> {
  const start = performance.now()
  try {
    await session.validation('The page shows a purple elephant riding a bicycle.', { timeout: STEP_TIMEOUT_MS })
    record(`- false validation: UNEXPECTED, it passed after ${seconds(start)}`)
  } catch (error) {
    record(`- false validation: threw after ${seconds(start)}. ${describeError(error)}`)
    if (typeof error === 'object' && error !== null) {
      record(`  error fields: ${Object.keys(error).join(', ')}`)
      record(`  result: ${JSON.stringify(Reflect.get(error, 'result'))}`)
    }
  }
}

try {
  record(`Default device models. Phone sessions start from the Settings app, then openUrl().`)
  await usage('before')
  const [ios, android] = await Promise.all([phone('ios'), phone('android')])

  // Both phones are still open here, so this shows whether a browser counts against the limit.
  let web = await openTracked('web while both phones are open', webTarget)
  record(`- all three open at once: ${ios && android && web ? 'yes' : 'no, see the errors above'}`)
  let falseChecked = false
  if (!web && !stopping) {
    // Run the false check on a phone while one is still open, in case web never opens.
    const phoneSession = ios ?? android
    if (phoneSession) {
      await falseValidation(phoneSession)
      falseChecked = true
    }
    await closeAll()
    web = await openTracked('web on its own', webTarget)
  }
  if (web && !stopping) {
    await measurePage(web)
    if (!falseChecked && !stopping) {
      await falseValidation(web)
      falseChecked = true
    }
  }
  if (!falseChecked) record('- false validation: NOT RUN, no session was available.')
} finally {
  await closeAll()
  if (!stopping) {
    // Revyl's figures can be a minute old.
    if (deadline - performance.now() > USAGE_LAG_MS + 25_000) {
      await new Promise((resolve) => setTimeout(resolve, USAGE_LAG_MS))
      await usage('after')
    } else {
      record('- usage after: not enough time left. Check the Revyl dashboard by hand.')
    }
    clearTimeout(hardCap)
    writeResults()
  }
}
if (finishing) await finishing
// Exit even if the SDK leaves a connection open: the hard cap timer is already cleared.
process.exit(0)

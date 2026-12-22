// The thin layer between Pocket Check and Revyl: "run these plain-English lines against this link
// on this platform". It has no SDK import, so the real runner (revylRunner.ts) and the fake
// (fakeRunner.ts) share the same step sequence.
// NOT VERIFIED AGAINST REVYL: the sequence is shaped after docs/sponsors/revyl/verify.md and has
// only been exercised with the fake.
import { checkPublicUrl } from './publicUrl.ts'

export type Platform = 'ios' | 'android' | 'web'

/** 'could_not_test' is a problem on the testing side. It is never a fail of the visitor's app. */
export type Outcome = 'passed' | 'failed' | 'could_not_test'

export interface LineResult {
  index: number
  line: string
  outcome: Outcome
  reasoning: string
  errorCode: string | null
  /** PNG bytes of the screen after the line, or null when none could be taken. */
  screenshot: Uint8Array | null
}

export interface RunRequest {
  platform: Platform
  url: string
  lines: readonly string[]
}

export interface RunReport {
  platform: Platform
  lines: LineResult[]
  /** Set when the session could not be closed, so it may still be using minutes. */
  closeError: string | null
}

export interface PhoneRunner {
  run(request: RunRequest, onLine?: (result: LineResult) => void | Promise<void>): Promise<RunReport>
}

/** The part of a Verify session that the runner uses. */
export interface DeviceSession {
  openUrl(url: string): Promise<void>
  instruction(text: string): Promise<unknown>
  validation(text: string, options: { soft: true }): Promise<{ passed: boolean; reason?: string }>
  screenshot(): Promise<Uint8Array>
  close(): Promise<void>
}

export type OpenDevice = (platform: Platform, url: string) => Promise<DeviceSession>

// The only Verify error codes that judge the visitor's app. Every other error, including
// STEP_FAILED (no verdict) and TIMEOUT, means the line could not be tested.
const APP_FAILURE_CODES = new Set(['INSTRUCTION_FAILED', 'VALIDATION_FAILED'])

function errorCode(error: unknown): string {
  if (typeof error === 'object' && error !== null && 'code' in error && typeof error.code === 'string') {
    return error.code
  }
  return 'UNKNOWN'
}

/** Error text without websocket addresses or links, which can carry session credentials. */
export function safeMessage(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error)
  return message.replace(/\b(?:wss?|https?):\/\/\S+/g, '[link removed]')
}

export function createRunner(openDevice: OpenDevice): PhoneRunner {
  return {
    async run({ platform, url, lines }, onLine) {
      const checked = checkPublicUrl(url)
      if (!checked.ok) throw new Error(checked.reason)
      const wanted = lines.map((line) => line.trim())
      if (wanted.length === 0 || wanted.includes('')) throw new Error('Every line needs some text.')

      const report: RunReport = { platform, lines: [], closeError: null }
      const record = async (result: LineResult) => {
        report.lines.push(result)
        await onLine?.(result)
      }
      const untested = (index: number, reasoning: string, code: string): LineResult => ({
        index,
        line: wanted[index] ?? '',
        outcome: 'could_not_test',
        reasoning,
        errorCode: code,
        screenshot: null,
      })

      let session: DeviceSession
      try {
        session = await openDevice(platform, checked.url)
      } catch (error) {
        for (const index of wanted.keys()) await record(untested(index, safeMessage(error), errorCode(error)))
        return report
      }

      try {
        // After one testing-side error the session's state is unknown, so no later verdict is trusted.
        let broken = false
        for (const [index, line] of wanted.entries()) {
          if (broken) {
            await record(untested(index, 'Not tried, because an earlier line could not be tested.', 'NOT_TRIED'))
            continue
          }
          const result = untested(index, '', 'UNKNOWN')
          try {
            // Each line starts from the submitted page. openUrl returns when Revyl accepts it,
            // not when the page has loaded.
            await session.openUrl(checked.url)
            await session.instruction(`On the open web page, do what is needed to check this: ${line}`)
            const verdict = await session.validation(`This is true of the web page now: ${line}`, { soft: true })
            result.outcome = verdict.passed ? 'passed' : 'failed'
            result.reasoning = safeMessage(verdict.reason ?? '')
            result.errorCode = null
          } catch (error) {
            result.errorCode = errorCode(error)
            result.reasoning = safeMessage(error)
            if (APP_FAILURE_CODES.has(result.errorCode)) result.outcome = 'failed'
            else broken = true
          }
          try {
            result.screenshot = await session.screenshot()
          } catch {
            result.screenshot = null // A missing picture never changes a verdict.
          }
          await record(result)
        }
      } finally {
        try {
          await session.close()
        } catch (error) {
          report.closeError = safeMessage(error)
        }
      }
      return report
    },
  }
}

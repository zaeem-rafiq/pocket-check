// The thin layer between Pocket Check and Revyl: "run these plain-English lines against this link
// on this platform". It has no SDK import, so the real runner (revylRunner.ts) and the fake
// (fakeRunner.ts) share the same step sequence.
// NOT VERIFIED AGAINST REVYL: the sequence is shaped after docs/sponsors/revyl/verify.md and has
// only been exercised with the fake.
import {
  CALL_LIMIT_MS,
  INSTRUCTION_TIMEOUT_MS,
  MIN_STEP_MS,
  STEP_MARGIN_MS,
  VALIDATION_TIMEOUT_MS,
} from './config.ts'
import { forAgent } from './lines.ts'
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

export type Phase = 'opening' | 'trying' | 'checking'

export interface RunOptions {
  /** Told when the session is ready, or why it never started. */
  onOpen?: (errorCode: string | null) => void | Promise<void>
  /** Told what the runner is about to do on a line. */
  onPhase?: (line: number, phase: Phase) => void | Promise<void>
  /** When given, gets a picture after every step of a line. */
  onScreen?: (png: Uint8Array) => void | Promise<void>
  /** Time (as now() counts it) after which no new step starts. */
  deadline?: number
  now?: () => number
  /** Waited after the link is opened, because openUrl returns before the page has loaded. */
  settle?: () => Promise<void>
}

export interface PhoneRunner {
  run(request: RunRequest, onLine?: (result: LineResult) => void | Promise<void>, options?: RunOptions): Promise<RunReport>
  /** For a run with no lines: opens the link and takes one picture. */
  look(request: Omit<RunRequest, 'lines'>, options?: RunOptions): Promise<{ opened: boolean; closeError: string | null }>
}

/** The part of a Verify session that the runner uses. */
export interface DeviceSession {
  openUrl(url: string): Promise<void>
  instruction(text: string, options?: { timeout?: number }): Promise<unknown>
  validation(text: string, options: { soft: true; timeout?: number }): Promise<{ passed: boolean; reason?: string }>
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

/** Revyl's written reason for a failed step. Its error message also carries a session link. */
function failureReason(error: unknown): string {
  if (typeof error === 'object' && error !== null && 'result' in error) {
    const result = error.result
    if (typeof result === 'object' && result !== null && 'reason' in result && typeof result.reason === 'string') {
      return safeMessage(result.reason)
    }
  }
  return safeMessage(error)
}

/**
 * The agent writes its thinking first and its conclusion last. The report shows the conclusion:
 * the last paragraph, cut to its last sentences when it is still long.
 */
export function conclusion(reason: string, limit = 240): string {
  const paragraphs = reason.split(/\n+/).map((part) => part.trim()).filter(Boolean)
  let text = paragraphs.at(-1) ?? ''
  if (text.length <= limit) return text
  const sentences = text.match(/[^.!?]+[.!?]+(?:\s|$)|[^.!?]+$/g) ?? [text]
  text = ''
  for (const sentence of sentences.reverse()) {
    if (text && (sentence + text).length > limit) break
    text = sentence + text
  }
  return text.trim().length <= limit ? text.trim() : `${text.trim().slice(0, limit - 1)}…`
}

/** What the agent is asked to do before a line is judged. Lines that only describe the screen need no action. */
export function instructionFor(line: string): string {
  return [
    'A web page is open in the browser. Someone wants to check this statement about it:',
    `"${forAgent(line)}"`,
    'If the statement is about something that is already on the screen, do nothing and finish now.',
    'Otherwise do only the taps, typing or scrolling the statement itself describes, in at most 4 actions, then finish.',
    'Stay on this website. Do not judge whether the statement is true.',
  ].join(' ')
}

export const PREPARE_BROWSER =
  'Get the browser ready. If a welcome, sign-in, notification or set-up screen covers the browser, dismiss it without signing in. Close any tip, tooltip or pop-up that the browser itself shows over the page. ' +
  'If the browser then shows its start page and not a website, type the address given below into the address bar and go to it. ' +
  'Finish as soon as that website is showing. Do not tap anything on the website itself. Address: '

/** A step is started only when there is time for its instruction and for the judgment after it. */
const LINE_MIN_MS = VALIDATION_TIMEOUT_MS + STEP_MARGIN_MS + MIN_STEP_MS
const NO_TIME = 'Not tried, because the run ran out of time.'
/** Revyl refuses a step timeout under this, or one that is not a whole number. */
const SDK_MIN_TIMEOUT_MS = 1_000

const outOfTime = () => Object.assign(new Error(NO_TIME), { code: 'OUT_OF_TIME' })

/** Bounds calls that have no timeout of their own, so one that hangs cannot eat the run. */
export async function within<T>(work: Promise<T>, ms = CALL_LIMIT_MS): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined
  const limit = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(Object.assign(new Error('The step took too long.'), { code: 'TIMEOUT' })), ms)
  })
  try {
    return await Promise.race([work, limit])
  } finally {
    clearTimeout(timer)
  }
}

export function createRunner(openDevice: OpenDevice): PhoneRunner {
  const close = async (session: DeviceSession): Promise<string | null> => {
    try {
      await within(session.close())
      return null
    } catch (error) {
      return safeMessage(error)
    }
  }
  const picture = async (session: DeviceSession): Promise<Uint8Array | null> => {
    try {
      return await within(session.screenshot())
    } catch {
      return null // A missing picture never changes a verdict.
    }
  }

  return {
    async look({ platform, url }, options = {}) {
      const checked = checkPublicUrl(url)
      if (!checked.ok) throw new Error(checked.reason)
      let session: DeviceSession
      try {
        session = await openDevice(platform, checked.url)
      } catch (error) {
        await options.onOpen?.(errorCode(error))
        return { opened: false, closeError: null }
      }
      let closeError: string | null
      try {
        await options.onOpen?.(null)
        try {
          await within(session.openUrl(checked.url))
          await options.settle?.()
          const png = await picture(session)
          if (png) await options.onScreen?.(png)
        } catch {
          // Nothing is judged in this kind of run, so a missing picture is all that is lost.
        }
      } finally {
        closeError = await close(session)
      }
      return { opened: true, closeError }
    },

    async run({ platform, url, lines }, onLine, options = {}) {
      const { onPhase, onScreen, deadline = Infinity, now = Date.now, settle } = options
      const left = () => deadline - now()
      // Keeps the judgment's time free. Below MIN_STEP_MS, no instruction is started.
      const instructionTime = () =>
        Math.floor(Math.min(INSTRUCTION_TIMEOUT_MS, left() - VALIDATION_TIMEOUT_MS - STEP_MARGIN_MS))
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
        await options.onOpen?.(errorCode(error))
        for (const index of wanted.keys()) await record(untested(index, safeMessage(error), errorCode(error)))
        return report
      }

      try {
        await options.onOpen?.(null)
        // After one testing-side error the session's state is unknown, so no later verdict is trusted.
        let broken = false
        // A fresh cloud phone opens its browser on a welcome screen or a start page. The first real
        // run judged those screens instead of the visitor's page, so the browser is made ready first.
        if (wanted.length > 0 && left() >= LINE_MIN_MS) {
          try {
            await within(session.openUrl(checked.url))
            await settle?.()
            const timeout = instructionTime()
            if (timeout >= MIN_STEP_MS) await session.instruction(PREPARE_BROWSER + checked.url, { timeout })
            if (onScreen) {
              const png = await picture(session)
              if (png) await onScreen(png)
            }
          } catch (error) {
            if (errorCode(error) !== 'TIMEOUT' && !APP_FAILURE_CODES.has(errorCode(error))) broken = true
          }
        }
        for (const [index, line] of wanted.entries()) {
          if (broken) {
            await record(untested(index, 'Not tried, because an earlier line could not be tested.', 'NOT_TRIED'))
            continue
          }
          if (left() < LINE_MIN_MS) {
            await record(untested(index, NO_TIME, 'OUT_OF_TIME'))
            continue
          }
          const result = untested(index, '', 'UNKNOWN')
          const show = async () => {
            if (!onScreen) return
            const png = await picture(session)
            if (png) await onScreen(png)
          }
          try {
            // Each line starts from the submitted page. openUrl returns when Revyl accepts it,
            // not when the page has loaded.
            await onPhase?.(index, 'opening')
            await within(session.openUrl(checked.url))
            await settle?.()
            await show()
            // Opening can take long enough that there is no longer time for both steps.
            const timeout = instructionTime()
            if (timeout < MIN_STEP_MS) throw outOfTime()
            await onPhase?.(index, 'trying')
            // A step that runs out of time does not end the line: the screen is still judged.
            let slow = false
            try {
              await session.instruction(instructionFor(line), { timeout })
            } catch (error) {
              if (errorCode(error) !== 'TIMEOUT') throw error
              slow = true
            }
            await show()
            await onPhase?.(index, 'checking')
            const judgeTime = Math.floor(Math.min(VALIDATION_TIMEOUT_MS, left()))
            if (judgeTime < SDK_MIN_TIMEOUT_MS) throw outOfTime()
            const verdict = await session.validation(`This is true of the web page now: ${forAgent(line)}`, {
              soft: true,
              timeout: judgeTime,
            })
            if (slow && !verdict.passed) {
              // The agent never finished its actions, so a "not true" here would blame the visitor's app unfairly.
              result.errorCode = 'TIMEOUT'
              result.reasoning = 'The step took too long.'
            } else {
              result.outcome = verdict.passed ? 'passed' : 'failed'
              result.reasoning = conclusion(safeMessage(verdict.reason ?? ''))
              result.errorCode = null
            }
          } catch (error) {
            result.errorCode = errorCode(error)
            if (APP_FAILURE_CODES.has(result.errorCode)) {
              result.outcome = 'failed'
              result.reasoning = conclusion(failureReason(error))
            } else {
              result.reasoning = safeMessage(error)
              // A step that ran out of time says nothing about the session. Each line reopens the
              // link, so the next line still gets a fair try. Any other error ends the phone's run.
              if (result.errorCode !== 'TIMEOUT' && result.errorCode !== 'OUT_OF_TIME') broken = true
            }
          }
          // Out of time means no further call to Revyl for this line.
          if (result.errorCode !== 'OUT_OF_TIME') result.screenshot = await picture(session)
          await record(result)
        }
      } finally {
        report.closeError = await close(session)
      }
      return report
    },
  }
}

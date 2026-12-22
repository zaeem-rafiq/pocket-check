// A deterministic stand-in for Revyl, for tests. It records every call in order.
// It proves only our own step sequence. NOT VERIFIED AGAINST REVYL.
import { createRunner, PREPARE_BROWSER, type OpenDevice } from './phoneRunner.ts'

export type FakeLine = 'pass' | 'false' | 'cannot_do' | 'no_verdict' | 'session_lost' | 'too_slow' | 'too_slow_but_true'

export interface FakeScript {
  openErrorCode?: string
  /** What happens to each line. A line that is not listed passes. */
  lines?: Record<string, FakeLine>
  screenshotFails?: boolean
  closeFails?: boolean
}

class FakeVerifyError extends Error {
  readonly code: string
  constructor(code: string) {
    super(`fake ${code} See https://app.revyl.ai/sessions/fake`)
    this.code = code
  }
}

export function createFakeRunner(script: FakeScript = {}) {
  const calls: string[] = []
  let current: FakeLine = 'pass'
  const timeouts: { step: 'prepare' | 'instruction' | 'validation'; ms: number }[] = []
  /** Refuses what the SDK refuses: a step timeout under 1000 ms, or one that is not a whole number. */
  const limit = (step: (typeof timeouts)[number]['step'], ms: number | undefined) => {
    if (ms === undefined) return
    if (!Number.isInteger(ms) || ms < 1_000) throw new FakeVerifyError('INVALID_ARGUMENT')
    timeouts.push({ step, ms })
  }
  const openDevice: OpenDevice = async (platform, url) => {
    calls.push(`open ${platform} ${url}`)
    if (script.openErrorCode) throw new FakeVerifyError(script.openErrorCode)
    return {
      async openUrl(link) {
        calls.push(`openUrl ${link}`)
      },
      async instruction(text, options) {
        limit(text.startsWith(PREPARE_BROWSER) ? 'prepare' : 'instruction', options?.timeout)
        if (text.startsWith(PREPARE_BROWSER)) {
          calls.push('prepare')
          return
        }
        const line = Object.keys(script.lines ?? {}).find((key) => text.includes(`"${key}"`))
        current = (line && script.lines?.[line]) || 'pass'
        calls.push('instruction')
        if (current === 'cannot_do') throw new FakeVerifyError('INSTRUCTION_FAILED')
        if (current === 'session_lost') throw new FakeVerifyError('SESSION_ENDED')
        if (current === 'too_slow' || current === 'too_slow_but_true') throw new FakeVerifyError('TIMEOUT')
      },
      async validation(_text, options) {
        limit('validation', options.timeout)
        calls.push('validation')
        if (current === 'no_verdict') throw new FakeVerifyError('STEP_FAILED')
        return { passed: current === 'pass' || current === 'too_slow_but_true', reason: `fake verdict: ${current}` }
      },
      async screenshot() {
        calls.push('screenshot')
        if (script.screenshotFails) throw new FakeVerifyError('API_ERROR')
        return new Uint8Array([0x89, 0x50, 0x4e, 0x47])
      },
      async close() {
        calls.push('close')
        if (script.closeFails) throw new FakeVerifyError('API_ERROR')
      },
    }
  }
  return { runner: createRunner(openDevice), calls, timeouts }
}

// What a failure report holds, and when one is sent. The Sentry SDK is replaced by a stand-in
// sender, so this does NOT prove that an event reaches Sentry.
import * as fc from 'fast-check'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { errorCode, failureEvent, failureReporter, safeCode, type Sender } from './failureReport.ts'

function recorder(): Sender & { sent: { title: string; tags: Record<string, string> }[]; flushed: number } {
  const state = {
    sent: [] as { title: string; tags: Record<string, string> }[],
    flushed: 0,
    send(title: string, tags: Record<string, string>) {
      state.sent.push({ title, tags })
    },
    async flush() {
      state.flushed += 1
      return true
    },
  }
  return state
}

afterEach(() => vi.unstubAllEnvs())

describe('a failure report', () => {
  it('holds where it failed, the code and the row id, and nothing else', () => {
    expect(failureEvent({ where: 'ios', code: 'TIMEOUT', rowId: 'abc123' })).toEqual({
      title: 'ios could not finish: TIMEOUT',
      tags: { where: 'ios', code: 'TIMEOUT', rowId: 'abc123' },
    })
  })

  it('never lets a link, a space or a quote through in a code', () => {
    fc.assert(
      fc.property(fc.string(), (text) => {
        const code = safeCode(text)
        expect(code).toMatch(/^[A-Za-z0-9_.-]{1,60}$/)
        expect(code).not.toContain('/')
      }),
    )
    expect(safeCode('https://example.com/a?b=c')).toBe('https___example.com_a_b_c')
  })

  it('uses the class name of an error, never its message', () => {
    expect(errorCode(new TypeError('secret text'))).toBe('TypeError')
    expect(errorCode('secret text')).toBe('unknown error')
  })
})

describe('the failure reporter', () => {
  it('sends every collected failure once, then waits for delivery', async () => {
    const sender = recorder()
    const failures = failureReporter(sender)
    failures.add({ where: 'ios', code: 'TIMEOUT', rowId: 'r1' })
    failures.add({ where: 'layout', code: 'COULD_NOT_MEASURE', rowId: 'r1' })
    expect(await failures.send()).toBe(2)
    expect(sender.sent.map((event) => event.title)).toEqual([
      'ios could not finish: TIMEOUT',
      'layout could not finish: COULD_NOT_MEASURE',
    ])
    expect(sender.flushed).toBe(1)
    expect(await failures.send()).toBe(0)
  })

  it('sends nothing when there is no failure', async () => {
    const sender = recorder()
    expect(await failureReporter(sender).send()).toBe(0)
    expect(sender.flushed).toBe(0)
  })

  it('sends nothing when SENTRY_DSN is not set', async () => {
    vi.stubEnv('SENTRY_DSN', '')
    const failures = failureReporter()
    failures.add({ where: 'run', code: 'X', rowId: 'r1' })
    expect(await failures.send()).toBe(0)
  })

  it('does not throw when the sender fails', async () => {
    const failures = failureReporter({
      send() {
        throw new Error('down')
      },
      flush: async () => true,
    })
    failures.add({ where: 'run', code: 'X', rowId: 'r1' })
    expect(await failures.send()).toBe(0)
  })
})

// Everything here runs on the fake. NOT VERIFIED AGAINST REVYL.
import { describe, expect, it } from 'vitest'
import { createFakeRunner } from './fakeRunner.ts'

const request = { platform: 'ios', url: 'https://example.com', lines: ['one', 'two', 'three'] } as const
const URL_OPENED = 'openUrl https://example.com/'
const LINE_STEPS = [URL_OPENED, 'instruction', 'validation', 'screenshot']

describe('phone runner sequence (fake only)', () => {
  it('opens once, runs each line from the link, then closes', async () => {
    const { runner, calls } = createFakeRunner()
    const seen: number[] = []
    const report = await runner.run(request, (line) => void seen.push(line.index))
    expect(calls).toEqual(['open ios https://example.com/', ...LINE_STEPS, ...LINE_STEPS, ...LINE_STEPS, 'close'])
    expect(report.lines.map((line) => line.outcome)).toEqual(['passed', 'passed', 'passed'])
    expect(report.lines[0]?.screenshot).toBeInstanceOf(Uint8Array)
    expect(seen).toEqual([0, 1, 2])
  })

  it('marks a false check and an impossible instruction as failed, and keeps going', async () => {
    const { runner } = createFakeRunner({ lines: { one: 'false', two: 'cannot_do' } })
    const report = await runner.run(request)
    expect(report.lines.map((line) => line.outcome)).toEqual(['failed', 'failed', 'passed'])
    expect(report.lines[1]?.errorCode).toBe('INSTRUCTION_FAILED')
  })

  it.each(['no_verdict', 'session_lost'] as const)('reports %s as could not test, not as failed', async (kind) => {
    const { runner, calls } = createFakeRunner({ lines: { two: kind } })
    const report = await runner.run(request)
    expect(report.lines.map((line) => line.outcome)).toEqual(['passed', 'could_not_test', 'could_not_test'])
    expect(report.lines[2]?.errorCode).toBe('NOT_TRIED')
    expect(calls.at(-1)).toBe('close')
  })

  it('reports every line as could not test when no session opens', async () => {
    const { runner, calls } = createFakeRunner({ openErrorCode: 'SESSION_START_FAILED' })
    const report = await runner.run(request)
    expect(report.lines.map((line) => line.outcome)).toEqual(['could_not_test', 'could_not_test', 'could_not_test'])
    expect(report.lines[0]?.reasoning).not.toContain('https://')
    expect(calls).toEqual(['open ios https://example.com/'])
  })

  it('closes the session when saving a result throws', async () => {
    const { runner, calls } = createFakeRunner()
    await expect(
      runner.run(request, () => {
        throw new Error('database down')
      }),
    ).rejects.toThrow('database down')
    expect(calls.at(-1)).toBe('close')
  })

  it('keeps verdicts when the picture or the close fails', async () => {
    const { runner } = createFakeRunner({ screenshotFails: true, closeFails: true })
    const report = await runner.run(request)
    expect(report.lines.every((line) => line.outcome === 'passed' && line.screenshot === null)).toBe(true)
    expect(report.closeError).toContain('fake API_ERROR')
  })

  it.each([
    { ...request, url: 'https://127.0.0.1' },
    { ...request, lines: [] },
    { ...request, lines: ['one', '  '] },
  ])('refuses a bad request before opening anything', async (bad) => {
    const { runner, calls } = createFakeRunner()
    await expect(runner.run(bad)).rejects.toThrow()
    expect(calls).toEqual([])
  })
})

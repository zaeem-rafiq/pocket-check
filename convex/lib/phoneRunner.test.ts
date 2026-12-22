// Everything here runs on the fake. NOT VERIFIED AGAINST REVYL.
import { describe, expect, it } from 'vitest'
import { createFakeRunner } from './fakeRunner.ts'
import { conclusion } from './phoneRunner.ts'

const request = { platform: 'ios', url: 'https://example.com', lines: ['one', 'two', 'three'] } as const
const URL_OPENED = 'openUrl https://example.com/'
const LINE_STEPS = [URL_OPENED, 'instruction', 'validation', 'screenshot']

describe('phone runner sequence (fake only)', () => {
  it('opens once, runs each line from the link, then closes', async () => {
    const { runner, calls } = createFakeRunner()
    const seen: number[] = []
    const report = await runner.run(request, (line) => void seen.push(line.index))
    expect(calls).toEqual(['open ios https://example.com/', URL_OPENED, 'prepare', ...LINE_STEPS, ...LINE_STEPS, ...LINE_STEPS, 'close'])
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

  it('skips only the line whose step ran out of time, and still tries the next line', async () => {
    const { runner, calls } = createFakeRunner({ lines: { one: 'too_slow' } })
    const report = await runner.run(request)
    expect(report.lines.map((line) => line.outcome)).toEqual(['could_not_test', 'passed', 'passed'])
    expect(report.lines[0]?.errorCode).toBe('TIMEOUT')
    expect(calls.at(-1)).toBe('close')
  })

  it('judges the screen after a slow step, and passes the line when the screen shows it', async () => {
    const { runner } = createFakeRunner({ lines: { one: 'too_slow_but_true' } })
    const report = await runner.run(request)
    expect(report.lines.map((line) => line.outcome)).toEqual(['passed', 'passed', 'passed'])
  })

  it('keeps only the conclusion of a long reason', () => {
    expect(conclusion('Thinking about it.\n\nThe page has no Pricing link.')).toBe('The page has no Pricing link.')
    const long = `${'Filler sentence here. '.repeat(20)}The heading is missing.`
    expect(conclusion(long).endsWith('The heading is missing.')).toBe(true)
    expect(conclusion(long).length).toBeLessThanOrEqual(240)
    expect(conclusion('x'.repeat(500)).length).toBeLessThanOrEqual(240)
    expect(conclusion('')).toBe('')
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

describe('phone runner progress and time budget (fake only)', () => {
  it('reports each step and takes a picture after it', async () => {
    const { runner } = createFakeRunner()
    const seen: string[] = []
    await runner.run({ ...request, lines: ['one'] }, undefined, {
      onOpen: (code) => void seen.push(`opened ${code}`),
      onPhase: (line, phase) => void seen.push(`${phase} ${line}`),
      onScreen: () => void seen.push('picture'),
    })
    expect(seen).toEqual(['opened null', 'picture', 'opening 0', 'picture', 'trying 0', 'picture', 'checking 0'])
  })

  it('starts no line once the time is up, and still closes', async () => {
    const { runner, calls } = createFakeRunner()
    const report = await runner.run(request, undefined, { deadline: 1_000, now: () => 0 })
    expect(report.lines.map((line) => line.errorCode)).toEqual(['OUT_OF_TIME', 'OUT_OF_TIME', 'OUT_OF_TIME'])
    expect(calls).toEqual(['open ios https://example.com/', 'close'])
  })

  it('looks without judging, and closes', async () => {
    const { runner, calls } = createFakeRunner()
    expect(await runner.look(request, { onScreen: () => undefined })).toEqual({ opened: true, closeError: null })
    expect(calls).toEqual(['open ios https://example.com/', URL_OPENED, 'screenshot', 'close'])
  })
})

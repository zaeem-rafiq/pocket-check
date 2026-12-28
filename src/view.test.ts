import { describe, expect, it } from 'vitest'
import { sampleRun } from './testing/samples.ts'
import { clock, duration, faultCount, headline, reportShot, siteName } from './view.ts'

describe('report headline', () => {
  it('names the phone with the failure and counts layout faults by check', () => {
    expect(headline(sampleRun('done'))).toEqual({
      ring: 'bad',
      title: '1 of 3 fails on Android',
      summary: 'All 3 pass on iPhone. Code measured 2 layout faults.',
    })
  })

  it('says all pass only when every line passed on both phones', () => {
    expect(headline(sampleRun('passed')).title).toBe('All 3 pass on both phones')
    const run = sampleRun('passed')
    run.results[0] = { ...run.results[0]!, outcome: 'could_not_test' }
    expect(headline(run)).toMatchObject({ ring: 'idle', title: 'Some lines could not be tested' })
  })

  it('never calls an untested run a fail', () => {
    const run = sampleRun('passed')
    run.results = run.results.map((result) => ({ ...result, outcome: 'could_not_test' }))
    run.layout = { state: 'could_not_test' }
    expect(headline(run)).toMatchObject({ ring: 'idle', title: 'The lines could not be tested' })
  })

  it('reports a layout-only run by what code measured', () => {
    const run = sampleRun('passed')
    run.lines = []
    run.results = []
    expect(headline(run).title).toBe('No layout faults measured')
    run.layout = { state: 'measured', sidewaysPx: 3, smallTargets: 0 }
    expect(headline(run).title).toBe('Code measured 1 layout fault')
  })

  it('formats times and picks the picture of the failed step', () => {
    expect([duration(72_000), duration(9_400), clock(48_900)]).toEqual(['1 min 12 s', '9 s', '0:48'])
    expect(faultCount({ sidewaysPx: 0, smallTargets: 5 })).toBe(1)
    expect(reportShot(sampleRun('done'), 'android').kind).toBe('failed')
    expect(reportShot(sampleRun('done'), 'ios').kind).toBe('last')
  })
})

describe('siteName', () => {
  it("calls this site's demo shop by name and any other site by its host", () => {
    expect(siteName('https://pocket.example/demo-shop', 'pocket.example')).toBe('our demo shop')
    expect(siteName('https://pocket.example/demo-shop/', 'pocket.example')).toBe('our demo shop')
    expect(siteName('https://pocket.example/board', 'pocket.example')).toBe('pocket.example')
    expect(siteName('https://other.example/demo-shop', 'pocket.example')).toBe('other.example')
  })
})

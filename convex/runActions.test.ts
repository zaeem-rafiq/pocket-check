// The run action on the fake runner, a stubbed layout measurement and convex-test's backend.
// Proves our own wiring: verdicts, pictures, ending and caps. NOT VERIFIED AGAINST REVYL.
import { convexTest } from 'convex-test'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { api } from './_generated/api'
import { createFakeRunner, type FakeScript } from './lib/fakeRunner.ts'
import type { LayoutResult } from './lib/webLayout.ts'
import { NO_KEY_MESSAGE } from './runActions.ts'
import schema from './schema.ts'
import { modules } from './test.setup.ts'

const fake = vi.hoisted(() => ({
  script: {} as import('./lib/fakeRunner.ts').FakeScript,
  calls: [] as string[],
  layout: { ok: true, sidewaysPx: 34, smallTargets: 2 } as import('./lib/webLayout.ts').LayoutResult,
}))

vi.mock('./lib/revylRunner.ts', () => {
  const make = () => {
    const made = createFakeRunner(fake.script)
    fake.calls = made.calls
    return made.runner
  }
  return {
    revylRunner: {
      run: (...args: Parameters<ReturnType<typeof make>['run']>) => make().run(...args),
      look: (...args: Parameters<ReturnType<typeof make>['look']>) => make().look(...args),
    },
    openWebSession: async () => {
      throw new Error('not used')
    },
  }
})
vi.mock('./lib/webLayout.ts', () => ({ measureSite: async () => fake.layout }))
vi.mock('node:dns/promises', () => ({ lookup: async () => [{ address: '93.184.215.14', family: 4 }] }))

beforeEach(() => {
  vi.useFakeTimers()
  vi.stubEnv('REVYL_API_KEY', 'test-value-not-a-key')
  vi.stubGlobal('fetch', async () => new Response('ok', { status: 200 }))
  fake.script = {}
  fake.layout = { ok: true, sidewaysPx: 34, smallTargets: 2 } satisfies LayoutResult
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})

/** Submits a run and lets the scheduled link check and run action happen by themselves. */
async function execute(lines: string[], script: FakeScript = {}) {
  fake.script = script
  const t = convexTest(schema, modules)
  const started = await t.mutation(api.runs.start, { url: 'https://example.com', lines, visitorId: 'visitor-one' })
  if (!started.ok) throw new Error(started.reason)
  const read = () => t.query(api.runs.get, { id: started.runId })
  let run = await read()
  // Each link opened is followed by a pause, so move the clock until the run is over.
  for (let step = 0; step < 500 && (run?.status !== 'done' && run?.status !== 'did_not_finish'); step++) {
    await vi.advanceTimersByTimeAsync(500)
    run = await read()
  }
  if (!run) throw new Error('no run')
  const total = await t.run(async (ctx) => (await ctx.db.query('counters').first())?.count)
  return { run, total }
}

const verdicts = (run: Awaited<ReturnType<typeof execute>>['run'], platform: 'ios' | 'android') =>
  run.results.filter((result) => result.platform === platform).map((result) => result.outcome)

describe('the run action (fake runner)', () => {
  it('stores pass, fail with the reason, pictures and the layout measurement', async () => {
    const { run, total } = await execute(['one', 'two'], { lines: { two: 'false' } })
    expect(run.status).toBe('done')
    expect(verdicts(run, 'ios')).toEqual(['passed', 'failed'])
    expect(verdicts(run, 'android')).toEqual(['passed', 'failed'])
    expect(run.results.find((result) => result.outcome === 'failed')?.reason).toBe('fake verdict: false')
    expect(run.results.every((result) => result.shotUrl !== null)).toBe(true)
    expect(run.phones.ios).toMatchObject({ state: 'done' })
    expect(run.phones.ios.shotUrl).not.toBeNull()
    expect(run.layout).toEqual({ state: 'measured', sidewaysPx: 34, smallTargets: 2 })
    expect(total).toBe(1)
  })

  it('shows a service error as could not test, in plain words', async () => {
    const { run } = await execute(['one'], { lines: { one: 'no_verdict' } })
    expect(verdicts(run, 'ios')).toEqual(['could_not_test'])
    expect(run.results[0]?.reason).toBe('The testing service had a problem, so this line could not be tested.')
  })

  it('keeps the layout measurement when no phone starts', async () => {
    const { run } = await execute(['one'], { openErrorCode: 'SESSION_START_FAILED' })
    expect(run.phones.android.state).toBe('did_not_start')
    expect(verdicts(run, 'android')).toEqual(['could_not_test'])
    expect(run.status).toBe('done')
  })

  it('with no lines, takes a picture on each phone and judges nothing', async () => {
    const { run } = await execute([])
    expect(run.status).toBe('done')
    expect(run.results).toEqual([])
    expect(run.phones.ios.shotUrl).not.toBeNull()
    expect(fake.calls).not.toContain('instruction')
  })

  it('counts a run whose sessions were asked for and never started', async () => {
    fake.layout = { ok: false, reason: 'The Chrome browser did not start.' }
    const { run, total } = await execute(['one'], { openErrorCode: 'SESSION_START_FAILED' })
    expect(run.status).toBe('did_not_finish')
    expect(total).toBe(1)
  })

  it('ends as could not test when the key is not set, opens nothing and counts no run', async () => {
    vi.stubEnv('REVYL_API_KEY', '')
    fake.calls = []
    const { run, total } = await execute(['one'])
    expect(run).toMatchObject({ status: 'did_not_finish', message: NO_KEY_MESSAGE })
    expect(verdicts(run, 'ios')).toEqual(['could_not_test'])
    expect(run.layout.state).toBe('could_not_test')
    expect(fake.calls).toEqual([])
    expect(total).toBe(0)
  })
})

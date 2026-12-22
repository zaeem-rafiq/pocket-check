// The real functions and schema, on convex-test's in-memory backend. Scheduled actions are held by
// fake timers, so these tests drive the mutations by hand. Not proved here: the real Convex backend.
import { convexTest } from 'convex-test'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { api, internal } from './_generated/api'
import type { Id } from './_generated/dataModel'
import { ADDRESS_LIMITS, CAPS, STUCK_CHECK_MS, STUCK_RUN_MS } from './lib/config.ts'
import {
  ADDRESS_DAY_MESSAGE,
  ADDRESS_HOUR_MESSAGE,
  CAP_DAY_MESSAGE,
  CAP_TOTAL_MESSAGE,
  NOTHING_MESSAGE,
  STUCK_MESSAGE,
} from './runs.ts'
import schema from './schema.ts'
import { modules } from './test.setup.ts'

beforeEach(() => {
  vi.useFakeTimers()
  vi.setSystemTime(new Date('2026-12-22T10:00:00Z'))
})
afterEach(() => vi.useRealTimers())

const lines = ['The pricing page opens', 'Adding an item works']
const setup = () => convexTest(schema, modules)
type T = ReturnType<typeof setup>

/** Each visitor name has its own internet address, unless a test gives one. */
const from = (t: T, ip: string) => t.withRequestMetadata({ ip })
async function submit(t: T, visitor: string, url = 'https://example.com', ip = `address of ${visitor}`) {
  return await from(t, ip).mutation(api.runs.start, { url, lines, visitorId: `visitor-${visitor}` })
}

/** Submits and passes the link check, so the run joins the queue. */
async function accepted(t: T, visitor: string, ip?: string): Promise<Id<'runs'>> {
  const started = await submit(t, visitor, undefined, ip)
  if (!started.ok) throw new Error(started.reason)
  vi.advanceTimersByTime(0)
  await t.mutation(internal.runs.precheckDone, { runId: started.runId, reason: null })
  return started.runId
}

const get = (t: T, id: string) => t.query(api.runs.get, { id })
/** Ends a run. With `asked`, a Revyl session was requested first, as the run action does. */
const end = async (t: T, runId: Id<'runs'>, asked = true, message: string | null = null) => {
  if (asked) await t.mutation(internal.runs.requestSessions, { runId })
  await t.mutation(internal.runs.finalize, { runId, message })
}
const count = (t: T, key: string) =>
  t.run(async (ctx) => (await ctx.db.query('counters').withIndex('by_key', (q) => q.eq('key', key)).unique())?.count ?? 0)
const attempts = (t: T) => t.run((ctx) => ctx.db.query('attempts').take(100))
const counts = (t: T) => t.run(async (ctx) => (await ctx.db.query('counters').take(10)).map((row) => row.count))

describe('accepting a run', () => {
  it.each([
    ['http://example.com', 'The link must start with https://'],
    ['https://127.0.0.1', 'This address is not public.'],
  ])('refuses %s', async (url, reason) => {
    expect(await submit(setup(), 'a', url)).toMatchObject({ ok: false, reason })
  })

  it('refuses a line over 140 characters and a fourth line', async () => {
    const t = setup()
    const send = (given: string[]) =>
      t.mutation(api.runs.start, { url: 'https://example.com', lines: given, visitorId: 'visitor-a' })
    expect((await send(['x'.repeat(141)])).ok).toBe(false)
    expect((await send(['1', '2', '3', '4'])).ok).toBe(false)
  })

  it('trims lines, drops blank ones, and accepts none', async () => {
    const t = setup()
    const first = await t.mutation(api.runs.start, {
      url: 'https://example.com',
      lines: ['  spaced  ', '   ', ''],
      visitorId: 'visitor-a',
    })
    const second = await t.mutation(api.runs.start, { url: 'https://example.com', lines: [], visitorId: 'visitor-b' })
    expect((await get(t, first.runId ?? ''))?.lines).toEqual(['spaced'])
    expect((await get(t, second.runId ?? ''))?.lines).toEqual([])
  })

  it('allows one active run per visitor, and another after it ends', async () => {
    const t = setup()
    const runId = await accepted(t, 'a')
    expect(await submit(t, 'a')).toMatchObject({ ok: false, runId })
    await end(t, runId)
    expect((await submit(t, 'a')).ok).toBe(true)
  })

  it('does not count or queue a run whose link check fails', async () => {
    const t = setup()
    const started = await submit(t, 'a')
    await t.mutation(internal.runs.precheckDone, { runId: started.runId as Id<'runs'>, reason: 'no answer' })
    expect(await get(t, started.runId ?? '')).toMatchObject({ status: 'refused', message: 'no answer' })
    expect(await counts(t)).toEqual([0, 0])
  })
})

describe('the queue', () => {
  it('runs one at a time, in the order runs joined, and shows each position', async () => {
    const t = setup()
    const ids: Id<'runs'>[] = []
    for (const visitor of ['a', 'b', 'c']) {
      ids.push(await accepted(t, visitor))
      vi.advanceTimersByTime(1000)
    }
    const statuses = async () => Promise.all(ids.map(async (id) => (await get(t, id))?.status))
    expect(await statuses()).toEqual(['running', 'queued', 'queued'])
    expect((await get(t, ids[1]!))?.position).toBe(1)
    expect((await get(t, ids[2]!))?.position).toBe(2)
    await end(t, ids[0]!)
    expect(await statuses()).toEqual(['done', 'running', 'queued'].map((s, i) => (i === 0 ? 'did_not_finish' : s)))
    expect((await get(t, ids[2]!))?.position).toBe(1)
    await end(t, ids[1]!)
    expect((await statuses())[2]).toBe('running')
  })

  it('takes no second run when an old finalize arrives again', async () => {
    const t = setup()
    const first = await accepted(t, 'a')
    const second = await accepted(t, 'b')
    const third = await accepted(t, 'c')
    await end(t, first)
    await end(t, first)
    expect((await get(t, second))?.status).toBe('running')
    expect((await get(t, third))?.status).toBe('queued')
  })
})

describe('caps', () => {
  it('refuses the run after the daily cap, and accepts again the next day', async () => {
    const t = setup()
    for (let i = 0; i < CAPS.perDay; i++) await end(t, await accepted(t, `v${i}`))
    expect(await submit(t, 'late')).toMatchObject({ ok: false, reason: CAP_DAY_MESSAGE })
    vi.setSystemTime(new Date('2026-12-23T10:00:00Z'))
    expect((await submit(t, 'late')).ok).toBe(true)
  })

  it('refuses every run once the total cap is reached', async () => {
    const t = setup()
    await t.run((ctx) => ctx.db.insert('counters', { key: 'total', count: CAPS.total }))
    expect(await submit(t, 'a')).toMatchObject({ ok: false, reason: CAP_TOTAL_MESSAGE })
  })

  it('gives the place back when a run asked Revyl for nothing', async () => {
    const t = setup()
    await end(t, await accepted(t, 'a'), false, 'no key')
    expect(await counts(t)).toEqual([0, 0])
  })
})

describe('limits per internet address', () => {
  it('counts at most 2 runs an address a day, whatever the visitor id says', async () => {
    const t = setup()
    for (const visitor of ['a', 'b']) await end(t, await accepted(t, visitor, '203.0.113.7'))
    expect(await submit(t, 'c', undefined, '203.0.113.7')).toMatchObject({ ok: false, reason: ADDRESS_DAY_MESSAGE })
    expect((await submit(t, 'd', undefined, '203.0.113.8')).ok).toBe(true)
    vi.setSystemTime(new Date('2026-12-23T10:00:00Z'))
    expect((await submit(t, 'c', undefined, '203.0.113.7')).ok).toBe(true)
  })

  it('does not hold a refunded run against the day', async () => {
    const t = setup()
    for (const visitor of ['a', 'b']) await end(t, await accepted(t, visitor, '203.0.113.7'), false, 'no key')
    expect((await submit(t, 'c', undefined, '203.0.113.7')).ok).toBe(true)
  })

  it('allows 6 attempts an hour, counting refused and refunded ones, and records none after that', async () => {
    const t = setup()
    const ip = '203.0.113.7'
    expect((await submit(t, 'a', 'http://example.com', ip)).ok).toBe(false)
    for (let i = 1; i < ADDRESS_LIMITS.attemptsPerHour; i++) {
      const started = await submit(t, `v${i}`, undefined, ip)
      await t.mutation(internal.runs.precheckDone, { runId: started.runId as Id<'runs'>, reason: 'no answer' })
    }
    for (let i = 0; i < 3; i++) {
      expect(await submit(t, 'late', undefined, ip)).toMatchObject({ ok: false, reason: ADDRESS_HOUR_MESSAGE })
    }
    expect(await attempts(t)).toHaveLength(ADDRESS_LIMITS.attemptsPerHour)
    expect(await count(t, 'total')).toBe(0)
    vi.advanceTimersByTime(60 * 60_000 + 1)
    expect((await submit(t, 'late', undefined, ip)).ok).toBe(true)
  })

  it('limits calls that carry no address as one shared visitor', async () => {
    const t = setup()
    const send = (visitor: string) =>
      t.mutation(api.runs.start, { url: 'https://example.com', lines, visitorId: `visitor-${visitor}` })
    for (const visitor of ['a', 'b']) expect((await send(visitor)).ok).toBe(true)
    expect(await send('c')).toMatchObject({ ok: false, reason: ADDRESS_DAY_MESSAGE })
  })

  it('stores a hash and never the address, and forgets it after 2 days', async () => {
    const t = setup()
    await submit(t, 'a', undefined, '203.0.113.7')
    const rows = await attempts(t)
    expect(rows[0]?.address).toMatch(/^[0-9a-f]{64}$/)
    expect(JSON.stringify(rows)).not.toContain('203.0.113.7')
    vi.advanceTimersByTime(ADDRESS_LIMITS.keepMs - 1000)
    await t.mutation(internal.runs.forgetAddresses, {})
    expect(await attempts(t)).toHaveLength(1)
    vi.advanceTimersByTime(2000)
    await t.mutation(internal.runs.forgetAddresses, {})
    expect(await attempts(t)).toEqual([])
  })
})

describe('the reserve for judges', () => {
  const used = (t: T, total: number) => t.run((ctx) => ctx.db.insert('counters', { key: 'total', count: total }))

  it('gives out the last 20 runs at 5 a day', async () => {
    const t = setup()
    await used(t, CAPS.total - CAPS.reserve - 2)
    // Two ordinary places are left, then five from the reserve.
    for (let i = 0; i < 2 + CAPS.reservePerDay; i++) await end(t, await accepted(t, `v${i}`))
    expect(await submit(t, 'late')).toMatchObject({ ok: false, reason: CAP_DAY_MESSAGE })
    vi.setSystemTime(new Date('2026-12-23T10:00:00Z'))
    expect((await submit(t, 'late')).ok).toBe(true)
  })

  it('gives a reserve place back when the run is refused before any Revyl call', async () => {
    const t = setup()
    await used(t, CAPS.total - CAPS.reserve)
    const started = await submit(t, 'a')
    expect(await count(t, 'reserve:2026-12-22')).toBe(1)
    await t.mutation(internal.runs.precheckDone, { runId: started.runId as Id<'runs'>, reason: 'no answer' })
    expect(await count(t, 'reserve:2026-12-22')).toBe(0)
    expect(await count(t, 'total')).toBe(CAPS.total - CAPS.reserve)
  })
})

describe('refunds', () => {
  it('never refunds a run once a Revyl session was asked for, even when the reaper ends it', async () => {
    const t = setup()
    const runId = await accepted(t, 'a')
    await t.mutation(internal.runs.requestSessions, { runId })
    vi.advanceTimersByTime(STUCK_RUN_MS + 1000)
    await t.mutation(internal.runs.reap, {})
    expect(await count(t, 'total')).toBe(1)
  })

  it('starts no session for a run that already ended', async () => {
    const t = setup()
    const runId = await accepted(t, 'a')
    await end(t, runId, false)
    expect(await t.mutation(internal.runs.requestSessions, { runId })).toBe(false)
  })
})

describe('pictures and removal', () => {
  const picture = (t: T) => t.run((ctx) => ctx.storage.store(new Blob(['png'])))
  const kept = async (t: T, id: Id<'_storage'>) => (await t.run((ctx) => ctx.storage.getUrl(id))) !== null

  it('deletes a replaced picture, but keeps one that a verdict shows', async () => {
    const t = setup()
    const runId = await accepted(t, 'a')
    const [first, second, third] = [await picture(t), await picture(t), await picture(t)]
    await t.mutation(internal.runs.phoneUpdate, { runId, platform: 'ios', shot: first })
    await t.mutation(internal.runs.phoneUpdate, { runId, platform: 'ios', shot: second })
    expect(await kept(t, first)).toBe(false)
    await t.mutation(internal.runs.lineResult, { runId, platform: 'ios', line: 0, outcome: 'passed', reason: 'ok', shot: third })
    expect(await kept(t, second)).toBe(false)
    const fourth = await picture(t)
    await t.mutation(internal.runs.phoneUpdate, { runId, platform: 'ios', shot: fourth })
    expect(await kept(t, third)).toBe(true)
  })

  it('removes a finished report with its verdicts and pictures, and leaves the others', async () => {
    const t = setup()
    const runId = await accepted(t, 'a')
    const [shown, latest] = [await picture(t), await picture(t)]
    await t.mutation(internal.runs.lineResult, { runId, platform: 'ios', line: 0, outcome: 'failed', reason: 'x', shot: shown })
    await t.mutation(internal.runs.phoneUpdate, { runId, platform: 'android', shot: latest })
    await expect(t.mutation(internal.runs.remove, { runId })).rejects.toThrow('still going')
    await end(t, runId)
    const other = await accepted(t, 'b')
    await t.mutation(internal.runs.remove, { runId })
    expect(await get(t, runId)).toBeNull()
    expect(await kept(t, shown)).toBe(false)
    expect(await kept(t, latest)).toBe(false)
    expect((await get(t, other))?.status).toBe('running')
    const left = await t.run((ctx) => ctx.db.query('results').take(20))
    expect(left.filter((result) => result.runId === runId)).toEqual([])
  })
})

describe('ending a run', () => {
  it('marks every missing verdict as could not test, never as failed', async () => {
    const t = setup()
    const runId = await accepted(t, 'a')
    await end(t, runId)
    const run = await get(t, runId)
    expect(run).toMatchObject({ status: 'did_not_finish', message: NOTHING_MESSAGE })
    expect(run?.results).toHaveLength(4)
    expect(run?.results.every((result) => result.outcome === 'could_not_test')).toBe(true)
    expect(run?.phones.ios.state).toBe('did_not_start')
  })

  it('keeps real verdicts and is done when at least one line was judged', async () => {
    const t = setup()
    const runId = await accepted(t, 'a')
    await t.mutation(internal.runs.lineResult, { runId, platform: 'ios', line: 0, outcome: 'failed', reason: 'No link.' })
    await end(t, runId)
    const run = await get(t, runId)
    expect(run?.status).toBe('done')
    expect(run?.results.filter((result) => result.outcome === 'failed')).toMatchObject([{ reason: 'No link.' }])
    expect(run?.results.filter((result) => result.outcome === 'could_not_test')).toHaveLength(3)
  })
})

describe('the reaper', () => {
  it('leaves a young run alone, then ends a stuck one and starts the next', async () => {
    const t = setup()
    const first = await accepted(t, 'a')
    const second = await accepted(t, 'b')
    vi.advanceTimersByTime(STUCK_RUN_MS - 1000)
    await t.mutation(internal.runs.reap, {})
    expect((await get(t, first))?.status).toBe('running')
    vi.advanceTimersByTime(2000)
    await t.mutation(internal.runs.reap, {})
    expect(await get(t, first)).toMatchObject({ status: 'did_not_finish', message: STUCK_MESSAGE })
    expect((await get(t, second))?.status).toBe('running')
  })

  it('ignores writes that arrive after a run was ended', async () => {
    const t = setup()
    const runId = await accepted(t, 'a')
    await end(t, runId)
    await t.mutation(internal.runs.lineResult, { runId, platform: 'ios', line: 0, outcome: 'passed', reason: 'late' })
    await t.mutation(internal.runs.layoutResult, { runId, layout: { state: 'measured', sidewaysPx: 1, smallTargets: 1 } })
    const run = await get(t, runId)
    expect(run?.results.some((result) => result.outcome === 'passed')).toBe(false)
    expect(run?.layout.state).toBe('could_not_test')
  })

  it('ends a link check that never came back', async () => {
    const t = setup()
    const started = await submit(t, 'a')
    vi.setSystemTime(Date.now() + STUCK_CHECK_MS + 1000)
    await t.mutation(internal.runs.reap, {})
    expect((await get(t, started.runId ?? ''))?.status).toBe('refused')
    expect(await counts(t)).toEqual([0, 0])
  })
})

describe('what a page can read', () => {
  it('answers null for a report that does not exist and never returns the visitor id', async () => {
    const t = setup()
    expect(await get(t, 'nonsense')).toBeNull()
    expect(await get(t, await accepted(t, 'a'))).not.toHaveProperty('visitorId')
  })

  it('shows only published board entries, and unpublishes a new measurement', async () => {
    const t = setup()
    const entry = { name: 'One', url: 'https://one.example', sidewaysPx: 12, smallTargets: 0 }
    await t.mutation(internal.board.save, entry)
    expect(await t.query(api.board.list, {})).toEqual([])
    await t.mutation(internal.board.setPublished, { url: entry.url, published: true })
    expect(await t.query(api.board.list, {})).toMatchObject([{ name: 'One', sidewaysPx: 12 }])
    await t.mutation(internal.board.save, entry)
    expect(await t.query(api.board.list, {})).toEqual([])
  })
})

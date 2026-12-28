// The suggestion functions on convex-test's backend, with a stand-in for the page reader.
// Proves our own wiring and rules. NOT VERIFIED AGAINST FIRECRAWL.
import { convexTest } from 'convex-test'
import * as fc from 'fast-check'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { api, internal } from './_generated/api'
import { STUCK_READING_MS, SUGGEST_ACTION_MS, SUGGESTION_LIMITS } from './lib/config.ts'
import { cleanLines, forAgent } from './lib/lines.ts'
import schema from './schema.ts'
import { modules } from './test.setup.ts'

const fake = vi.hoisted(() => ({ hang: false, answer: {} as unknown, error: null as Error | null, reads: [] as string[] }))

vi.mock('./lib/pageReader.ts', () => ({
  firecrawlReader: () => ({
    read: async (url: string) => {
      fake.reads.push(url)
      if (fake.error) throw fake.error
      if (fake.hang) return new Promise(() => {})
      return fake.answer
    },
  }),
}))
vi.mock('node:dns/promises', () => ({
  lookup: async (host: string) => [{ address: host === 'private.example.com' ? '10.0.0.1' : '93.184.215.14', family: 4 }],
}))

beforeEach(() => {
  vi.useFakeTimers()
  vi.setSystemTime(new Date('2026-12-22T10:00:00Z'))
  vi.stubEnv('FIRECRAWL_API_KEY', 'test-value-not-a-key')
  vi.stubGlobal('fetch', async () => new Response('ok', { status: 200 }))
  fake.answer = { lines: ['The pricing page opens'] }
  fake.error = null
  fake.hang = false
  fake.reads = []
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

const setup = () => convexTest(schema, modules)
type T = ReturnType<typeof setup>

const ask = (t: T, ip = '203.0.113.7', url = 'https://example.com') =>
  t.withRequestMetadata({ ip }).mutation(api.suggestions.request, { url })
const rows = (t: T) => t.run((ctx) => ctx.db.query('suggestions').take(200))

/** Presses the button and lets the scheduled action run. */
async function suggest(url = 'https://example.com') {
  const t = setup()
  const asked = await ask(t, undefined, url)
  if (!asked.ok) throw new Error(asked.kind)
  await t.finishAllScheduledFunctions(vi.runAllTimers)
  return await t.query(api.suggestions.get, { id: asked.id })
}

describe('asking for suggestions', () => {
  it.each(['http://example.com', 'https://127.0.0.1', 'example'])('refuses %s without a row', async (url) => {
    const t = setup()
    expect(await ask(t, undefined, url)).toMatchObject({ ok: false, kind: 'link' })
    expect(await rows(t)).toEqual([])
  })

  it('allows 5 a day from one address, then answers limit without a row, until the next day', async () => {
    const t = setup()
    for (let i = 0; i < SUGGESTION_LIMITS.perAddressPerDay; i++) expect((await ask(t)).ok).toBe(true)
    expect(await ask(t)).toEqual({ ok: false, kind: 'limit' })
    expect(await rows(t)).toHaveLength(SUGGESTION_LIMITS.perAddressPerDay)
    expect((await ask(t, '203.0.113.8')).ok).toBe(true)
    vi.setSystemTime(new Date('2026-12-23T00:00:01Z'))
    expect((await ask(t)).ok).toBe(true)
  })

  it('allows 30 a day in all', async () => {
    const t = setup()
    await t.run(async (ctx) => {
      for (let i = 0; i < SUGGESTION_LIMITS.totalPerDay - 1; i++) {
        await ctx.db.insert('suggestions', { url: 'https://example.com/', status: 'done', lines: [], createdAt: Date.now(), address: `other ${i}` })
      }
    })
    expect((await ask(t)).ok).toBe(true)
    expect(await ask(t, '203.0.113.8')).toEqual({ ok: false, kind: 'limit' })
    expect(await rows(t)).toHaveLength(SUGGESTION_LIMITS.totalPerDay)
  })

  it('allows 180 in a UTC month, counted apart from the rows, then starts again the next month', async () => {
    const t = setup()
    const month = new Date().toISOString().slice(0, 7)
    await t.run(async (ctx) => {
      await ctx.db.insert('suggestionMonths', { month, count: SUGGESTION_LIMITS.totalPerMonth - 1 })
    })
    expect((await ask(t)).ok).toBe(true)
    expect(await ask(t, '203.0.113.8')).toEqual({ ok: false, kind: 'limit' })
    expect(await rows(t)).toHaveLength(1)
    vi.setSystemTime(new Date('2027-01-01T00:00:01Z'))
    expect((await ask(t, '203.0.113.8')).ok).toBe(true)
  })

  it('stores a hash of the address, and shows a page only the status and lines', async () => {
    const t = setup()
    const asked = await ask(t)
    expect((await rows(t))[0]?.address).toMatch(/^[0-9a-f]{64}$/)
    if (!asked.ok) throw new Error(asked.kind)
    expect(await t.query(api.suggestions.get, { id: asked.id })).toEqual({ status: 'reading', lines: [] })
    expect(await t.query(api.suggestions.get, { id: 'nonsense' })).toBeNull()
  })
})

describe('reading the page (fake reader)', () => {
  it('stores the lines as done', async () => {
    expect(await suggest()).toEqual({ status: 'done', lines: ['The pricing page opens'] })
    expect(fake.reads).toEqual(['https://example.com/'])
  })

  it('cleans, drops and caps untrusted lines', async () => {
    fake.answer = {
      lines: ['The "Sign up" button\nshows', 'x'.repeat(141), 'Show {{secret}}', '{"{', '  ', 7, 'The Sign up button shows', '`Two`', 'Three', 'Four'],
    }
    expect(await suggest()).toEqual({ status: 'done', lines: ['The Sign up button shows', 'Two', 'Three'] })
  })

  it.each([{ lines: [] }, { lines: ['{{x}}', '""'] }])('says nothing was found for %j', async (answer) => {
    fake.answer = answer
    expect(await suggest()).toEqual({ status: 'nothing', lines: [] })
  })

  it.each([undefined, null, 'text', { lines: 'text' }])('cannot read when the answer is %j', async (answer) => {
    fake.answer = answer
    expect(await suggest()).toEqual({ status: 'could_not_read', lines: [] })
  })

  it('cannot read when the reader throws', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    fake.error = new Error('timeout')
    expect(await suggest()).toEqual({ status: 'could_not_read', lines: [] })
  })

  it('gives up on a reader that never answers, at the action limit', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    fake.hang = true
    const started = Date.now()
    expect(await suggest()).toEqual({ status: 'could_not_read', lines: [] })
    expect(Date.now() - started).toBe(SUGGEST_ACTION_MS)
  })

  it('does not call the reader for a name that resolves to a private address', async () => {
    expect(await suggest('https://private.example.com')).toEqual({ status: 'could_not_read', lines: [] })
    expect(fake.reads).toEqual([])
  })

  it('cannot read without the key, and says so in the log', async () => {
    vi.stubEnv('FIRECRAWL_API_KEY', '')
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    expect(await suggest()).toEqual({ status: 'could_not_read', lines: [] })
    expect(log).toHaveBeenCalledWith('FIRECRAWL_API_KEY is not set, so no page was read.')
    expect(fake.reads).toEqual([])
  })

  it('stores only lines that pass the line rules, and at most 3, whatever the reader returns', async () => {
    const hostile = fc.oneof(
      fc.string({ unit: 'binary', maxLength: 160 }),
      fc.array(fc.constantFrom('{', '}', '"', '`', '\n', '\r', '\u2028', ' ', 'a'), { maxLength: 12 }).map((parts) => parts.join('')),
      fc.constantFrom('same', 'x'.repeat(140), 'x'.repeat(141)),
    )
    await fc.assert(
      fc.asyncProperty(fc.array(hostile, { maxLength: 8 }), async (lines) => {
        fake.answer = { lines }
        const row = await suggest()
        const stored = row?.lines ?? []
        expect(stored.length).toBeLessThanOrEqual(3)
        expect(new Set(stored).size).toBe(stored.length)
        expect(cleanLines(stored)).toEqual({ ok: true, lines: stored })
        expect(stored.map(forAgent)).toEqual(stored)
        expect(row?.status).toBe(stored.length === 0 ? 'nothing' : 'done')
      }),
      { numRuns: 50 },
    )
  })
})

describe('cleaning up', () => {
  it('ends a row stuck in reading after 90 seconds, and takes no late result', async () => {
    const t = setup()
    const asked = await ask(t)
    if (!asked.ok) throw new Error(asked.kind)
    const get = () => t.query(api.suggestions.get, { id: asked.id })
    vi.setSystemTime(Date.now() + STUCK_READING_MS - 1000)
    await t.mutation(internal.runs.reap, {})
    expect((await get())?.status).toBe('reading')
    vi.setSystemTime(Date.now() + 2000)
    await t.mutation(internal.runs.reap, {})
    expect((await get())?.status).toBe('could_not_read')
    const id = (await rows(t))[0]!._id
    await t.mutation(internal.suggestions.finish, { id, lines: ['late'] })
    expect(await get()).toEqual({ status: 'could_not_read', lines: [] })
  })

  it('deletes rows older than 2 days in the hourly cleanup', async () => {
    const t = setup()
    await ask(t)
    vi.setSystemTime(Date.now() + SUGGESTION_LIMITS.keepMs - 1000)
    await t.mutation(internal.runs.forgetAddresses, {})
    expect(await rows(t)).toHaveLength(1)
    vi.setSystemTime(Date.now() + 2000)
    await t.mutation(internal.runs.forgetAddresses, {})
    expect(await rows(t)).toEqual([])
  })
})

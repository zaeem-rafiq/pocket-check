// Runs: accepting them, the one-at-a-time queue, progress, and what the pages read.
import { v } from 'convex/values'
import { internal } from './_generated/api'
import type { Doc, Id } from './_generated/dataModel'
import { internalMutation, internalQuery, mutation, query, type MutationCtx, type QueryCtx } from './_generated/server'
import { hashAddress } from './lib/address.ts'
import { ADDRESS_LIMITS, CAPS, STUCK_CHECK_MS, STUCK_RUN_MS } from './lib/config.ts'
import { cleanLines } from './lib/lines.ts'
import { checkPublicUrl } from './lib/publicUrl.ts'
import { layout, outcome, phase, platform } from './schema.ts'
import { forgetSuggestions, reapSuggestions } from './suggestions.ts'

const PLATFORMS = ['ios', 'android'] as const
const NEW_PHONES = { ios: { state: 'waiting' }, android: { state: 'waiting' } } as const

export const CAP_TOTAL_MESSAGE = 'All the test runs for this app are used up. Saved reports stay visible.'
export const CAP_DAY_MESSAGE = "Today's test runs are used up. Try again tomorrow. Saved reports stay visible."
export const ADDRESS_DAY_MESSAGE =
  'You have used your test runs for today. Try again tomorrow. Saved reports stay visible.'
export const ADDRESS_HOUR_MESSAGE = 'Too many tries from your connection. Wait an hour, then try again.'
export const STUCK_MESSAGE = 'The run stopped before it finished, so what is missing could not be tested.'
export const NOTHING_MESSAGE = 'Neither phone could open the link. No result was recorded, and nothing here counts as a pass or a fail.'

const HOUR_MS = 60 * 60_000
const date = (now: number) => new Date(now).toISOString().slice(0, 10)
const dayKey = (now: number) => `day:${date(now)}`
const reserveKey = (now: number) => `reserve:${date(now)}`

async function counter(ctx: MutationCtx, key: string) {
  return await ctx.db
    .query('counters')
    .withIndex('by_key', (q) => q.eq('key', key))
    .unique()
}

async function bump(ctx: MutationCtx, key: string, by: number) {
  const row = await counter(ctx, key)
  if (row) await ctx.db.patch('counters', row._id, { count: Math.max(0, row.count + by) })
  else await ctx.db.insert('counters', { key, count: Math.max(0, by) })
}

async function uncount(ctx: MutationCtx, run: Doc<'runs'>) {
  if (!run.countedDay || run.revylRequested) return
  await bump(ctx, 'total', -1)
  await bump(ctx, run.countedDay, -1)
  if (run.reserveDay) await bump(ctx, run.reserveDay, -1)
  if (run.attemptId && (await ctx.db.get('attempts', run.attemptId))) {
    await ctx.db.patch('attempts', run.attemptId, { countedDay: undefined })
  }
  await ctx.db.patch('runs', run._id, { countedDay: undefined, reserveDay: undefined })
}

/**
 * Records one press of the button. Returns null, and records nothing, when the address has used up its
 * tries for the hour, so hammering cannot grow the table.
 */
async function attempt(ctx: MutationCtx, now: number) {
  const { ip } = await ctx.meta.getRequestMetadata()
  const address = await hashAddress(ip)
  const recent = await ctx.db
    .query('attempts')
    .withIndex('by_address_and_at', (q) => q.eq('address', address).gt('at', now - HOUR_MS))
    .take(ADDRESS_LIMITS.attemptsPerHour)
  if (recent.length >= ADDRESS_LIMITS.attemptsPerHour) return null
  return { address, id: await ctx.db.insert('attempts', { address, at: now }) }
}

/** How many of this address's runs are counted in the day. */
async function countedToday(ctx: MutationCtx, address: string, now: number) {
  const today = await ctx.db
    .query('attempts')
    .withIndex('by_address_and_at', (q) => q.eq('address', address).gte('at', Date.parse(date(now))))
    .take(24 * ADDRESS_LIMITS.attemptsPerHour)
  return today.filter((row) => row.countedDay === dayKey(now)).length
}

/** Starts the oldest queued run when nothing is running. Mutations are transactions, so this is the lock. */
async function advanceQueue(ctx: MutationCtx) {
  const running = await ctx.db
    .query('runs')
    .withIndex('by_status_and_queuedAt', (q) => q.eq('status', 'running'))
    .first()
  if (running) return
  const next = await ctx.db
    .query('runs')
    .withIndex('by_status_and_queuedAt', (q) => q.eq('status', 'queued'))
    .first()
  if (!next) return
  await ctx.db.patch('runs', next._id, {
    status: 'running',
    startedAt: Date.now(),
    phones: { ios: { state: 'starting' }, android: { state: 'starting' } },
  })
  await ctx.scheduler.runAfter(0, internal.runActions.execute, { runId: next._id })
}

export const start = mutation({
  args: { url: v.string(), lines: v.array(v.string()), visitorId: v.string() },
  handler: async (ctx, args) => {
    const refuse = (reason: string) => ({ ok: false as const, reason, runId: null })
    const now = Date.now()
    // Every refusal below returns and never throws: a throw would undo the record of the attempt.
    const tried = await attempt(ctx, now)
    if (!tried) return refuse(ADDRESS_HOUR_MESSAGE)
    if (args.visitorId.length < 8 || args.visitorId.length > 64) return refuse('Reload the page and try again.')
    const url = checkPublicUrl(args.url)
    if (!url.ok) return refuse(url.reason)
    const lines = cleanLines(args.lines)
    if (!lines.ok) return refuse(lines.reason)

    const mine = await ctx.db
      .query('runs')
      .withIndex('by_visitorId_and_active', (q) => q.eq('visitorId', args.visitorId).eq('active', true))
      .first()
    if (mine) return { ok: false as const, reason: 'You already have a run in progress.', runId: mine._id }

    const day = dayKey(now)
    if ((await countedToday(ctx, tried.address, now)) >= ADDRESS_LIMITS.countedPerDay) {
      return refuse(ADDRESS_DAY_MESSAGE)
    }
    const total = (await counter(ctx, 'total'))?.count ?? 0
    if (total >= CAPS.total) return refuse(CAP_TOTAL_MESSAGE)
    if (((await counter(ctx, day))?.count ?? 0) >= CAPS.perDay) return refuse(CAP_DAY_MESSAGE)
    const reserveDay = total >= CAPS.total - CAPS.reserve ? reserveKey(now) : undefined
    if (reserveDay && ((await counter(ctx, reserveDay))?.count ?? 0) >= CAPS.reservePerDay) {
      return refuse(CAP_DAY_MESSAGE)
    }
    await bump(ctx, 'total', 1)
    await bump(ctx, day, 1)
    if (reserveDay) await bump(ctx, reserveDay, 1)
    await ctx.db.patch('attempts', tried.id, { countedDay: day })

    const runId = await ctx.db.insert('runs', {
      visitorId: args.visitorId,
      url: url.url,
      lines: lines.lines,
      status: 'checking',
      active: true,
      countedDay: day,
      reserveDay,
      attemptId: tried.id,
      phones: NEW_PHONES,
      layout: { state: 'pending' },
    })
    await ctx.scheduler.runAfter(0, internal.runActions.precheck, { runId })
    return { ok: true as const, runId }
  },
})

export const forAction = internalQuery({
  args: { runId: v.id('runs') },
  handler: async (ctx, { runId }) => await ctx.db.get('runs', runId),
})

export const precheckDone = internalMutation({
  args: { runId: v.id('runs'), reason: v.union(v.string(), v.null()) },
  handler: async (ctx, { runId, reason }) => {
    const run = await ctx.db.get('runs', runId)
    if (run?.status !== 'checking') return
    if (reason !== null) {
      await uncount(ctx, run)
      await ctx.db.patch('runs', runId, { status: 'refused', active: false, message: reason, finishedAt: Date.now() })
      return
    }
    await ctx.db.patch('runs', runId, { status: 'queued', queuedAt: Date.now() })
    await advanceQueue(ctx)
  },
})

/** Deletes a picture unless one of the run's results shows it. */
async function dropShot(ctx: MutationCtx, runId: Id<'runs'>, shot: Id<'_storage'> | undefined) {
  if (!shot) return
  const results = await ctx.db
    .query('results')
    .withIndex('by_runId', (q) => q.eq('runId', runId))
    .take(12)
  if (!results.some((result) => result.shot === shot)) await ctx.storage.delete(shot)
}

/** The run, only while its action may still write to it. A reaped run takes no late writes. */
async function running(ctx: MutationCtx, runId: Id<'runs'>) {
  const run = await ctx.db.get('runs', runId)
  return run?.status === 'running' ? run : null
}

export const phoneUpdate = internalMutation({
  args: {
    runId: v.id('runs'),
    platform,
    state: v.optional(v.union(v.literal('running'), v.literal('done'), v.literal('did_not_start'))),
    step: v.optional(v.object({ line: v.number(), phase })),
    shot: v.optional(v.id('_storage')),
  },
  handler: async (ctx, args) => {
    const run = await running(ctx, args.runId)
    if (!run) {
      if (args.shot) await ctx.storage.delete(args.shot)
      return
    }
    const before = run.phones[args.platform]
    const after = {
      state: args.state ?? before.state,
      step: args.step ?? before.step,
      shot: args.shot ?? before.shot,
    }
    await ctx.db.patch('runs', run._id, { phones: { ...run.phones, [args.platform]: after } })
    if (args.shot) await dropShot(ctx, run._id, before.shot)
  },
})

export const lineResult = internalMutation({
  args: {
    runId: v.id('runs'),
    platform,
    line: v.number(),
    outcome,
    reason: v.string(),
    shot: v.optional(v.id('_storage')),
  },
  handler: async (ctx, args) => {
    const run = await running(ctx, args.runId)
    if (!run) {
      if (args.shot) await ctx.storage.delete(args.shot)
      return
    }
    const { shot, ...result } = args
    const before = run.phones[args.platform]
    await ctx.db.insert('results', { ...result, shot })
    if (shot) {
      await ctx.db.patch('runs', run._id, { phones: { ...run.phones, [args.platform]: { ...before, shot } } })
      await dropShot(ctx, run._id, before.shot)
    }
  },
})

export const layoutResult = internalMutation({
  args: { runId: v.id('runs'), layout },
  handler: async (ctx, args) => {
    if (await running(ctx, args.runId)) await ctx.db.patch('runs', args.runId, { layout: args.layout })
  },
})

/** Called before the first Revyl call. False when the run is over, so no session may be started. */
export const requestSessions = internalMutation({
  args: { runId: v.id('runs') },
  handler: async (ctx, { runId }) => {
    if (!(await running(ctx, runId))) return false
    await ctx.db.patch('runs', runId, { revylRequested: true })
    return true
  },
})

/** Ends a running run, fills every missing verdict with "could not test", and starts the next one. */
async function finish(ctx: MutationCtx, runId: Id<'runs'>, message: string | null) {
  const run = await running(ctx, runId)
  if (!run) return
  const results = await ctx.db
    .query('results')
    .withIndex('by_runId', (q) => q.eq('runId', runId))
    .take(12)
  const phones = { ...run.phones }
  for (const name of PLATFORMS) {
    for (const line of run.lines.keys()) {
      if (results.some((result) => result.platform === name && result.line === line)) continue
      await ctx.db.insert('results', {
        runId,
        platform: name,
        line,
        outcome: 'could_not_test',
        reason: message ?? STUCK_MESSAGE,
      })
    }
    const one = phones[name]
    if (one.state === 'starting' || one.state === 'waiting') phones[name] = { ...one, state: 'did_not_start' }
    else if (one.state === 'running') phones[name] = { ...one, state: 'done' }
  }
  const layoutAfter =
    run.layout.state === 'pending'
      ? { state: 'could_not_test' as const, reason: message ?? STUCK_MESSAGE }
      : run.layout
  // A run is worth a report when something was judged or measured, or a layout-only run shows a phone.
  const judged = results.some((result) => result.outcome !== 'could_not_test')
  const looked = run.lines.length === 0 && PLATFORMS.some((name) => phones[name].shot !== undefined)
  const useful = judged || looked || layoutAfter.state === 'measured'
  await ctx.db.patch('runs', runId, {
    status: useful ? 'done' : 'did_not_finish',
    active: false,
    finishedAt: Date.now(),
    message: useful ? (message ?? undefined) : (message ?? NOTHING_MESSAGE),
    phones,
    layout: layoutAfter,
  })
  await uncount(ctx, run) // Does nothing once a Revyl session was asked for.
  await advanceQueue(ctx)
}

export const finalize = internalMutation({
  args: { runId: v.id('runs'), message: v.union(v.string(), v.null()) },
  handler: async (ctx, args) => await finish(ctx, args.runId, args.message),
})

/** Ends runs whose action or link check has died, so the queue never stays blocked. */
export const reap = internalMutation({
  args: {},
  handler: async (ctx) => {
    const now = Date.now()
    const stuck = await ctx.db
      .query('runs')
      .withIndex('by_status_and_queuedAt', (q) => q.eq('status', 'running'))
      .take(5)
    for (const run of stuck) {
      if (now - (run.startedAt ?? 0) > STUCK_RUN_MS) await finish(ctx, run._id, STUCK_MESSAGE)
    }
    const checking = await ctx.db
      .query('runs')
      .withIndex('by_status_and_queuedAt', (q) => q.eq('status', 'checking'))
      .take(100)
    for (const run of checking) {
      if (now - run._creationTime <= STUCK_CHECK_MS) continue
      await uncount(ctx, run)
      await ctx.db.patch('runs', run._id, {
        status: 'refused',
        active: false,
        finishedAt: now,
        message: 'The link could not be checked. Try again.',
      })
    }
    await advanceQueue(ctx)
    await reapSuggestions(ctx, now)
  },
})

/** What a page may see of a run. The visitor id stays on the server. */
async function view(ctx: QueryCtx, run: Doc<'runs'>) {
  const link = async (shot: Id<'_storage'> | undefined) => (shot ? await ctx.storage.getUrl(shot) : null)
  const results = await ctx.db
    .query('results')
    .withIndex('by_runId', (q) => q.eq('runId', run._id))
    .take(12)
  const phoneView = async (one: Doc<'runs'>['phones']['ios']) => ({
    state: one.state,
    step: one.step ?? null,
    shotUrl: await link(one.shot),
  })
  let position: number | null = null
  if (run.status === 'queued') {
    const ahead = await ctx.db
      .query('runs')
      .withIndex('by_status_and_queuedAt', (q) => q.eq('status', 'queued').lt('queuedAt', run.queuedAt ?? 0))
      .take(CAPS.total)
    position = ahead.length + 1
  }
  return {
    id: String(run._id),
    url: run.url,
    lines: run.lines,
    status: run.status,
    message: run.message ?? null,
    position,
    createdAt: run._creationTime,
    startedAt: run.startedAt ?? null,
    finishedAt: run.finishedAt ?? null,
    phones: { ios: await phoneView(run.phones.ios), android: await phoneView(run.phones.android) },
    layout: run.layout,
    results: await Promise.all(
      results.map(async (result) => ({
        platform: result.platform,
        line: result.line,
        outcome: result.outcome,
        reason: result.reason,
        shotUrl: await link(result.shot),
      })),
    ),
  }
}

export const get = query({
  args: { id: v.string() },
  handler: async (ctx, args) => {
    const id = ctx.db.normalizeId('runs', args.id)
    const run = id ? await ctx.db.get('runs', id) : null
    return run ? await view(ctx, run) : null
  },
})

/** The newest report a person has marked for the home page. */
export const featured = query({
  args: {},
  handler: async (ctx) => {
    const run = await ctx.db
      .query('runs')
      .withIndex('by_featured_and_finishedAt', (q) => q.eq('featured', true))
      .order('desc')
      .first()
    return run?.status === 'done' ? await view(ctx, run) : null
  },
})

export const setFeatured = internalMutation({
  args: { runId: v.id('runs'), featured: v.boolean() },
  handler: async (ctx, args) => await ctx.db.patch('runs', args.runId, { featured: args.featured }),
})

/** Deletes address records and suggestions older than two days. */
export const forgetAddresses = internalMutation({
  args: {},
  handler: async (ctx) => {
    const old = await ctx.db
      .query('attempts')
      .withIndex('by_at', (q) => q.lt('at', Date.now() - ADDRESS_LIMITS.keepMs))
      .take(500)
    for (const row of old) await ctx.db.delete('attempts', row._id)
    const moreSuggestions = await forgetSuggestions(ctx, Date.now())
    if (old.length === 500 || moreSuggestions) await ctx.scheduler.runAfter(0, internal.runs.forgetAddresses, {})
  },
})

/**
 * Removes one finished report with its verdicts and pictures. For the owner, by hand:
 *   npx convex run runs:remove '{"runId":"..."}'
 * The run stays counted against the caps.
 */
export const remove = internalMutation({
  args: { runId: v.id('runs') },
  handler: async (ctx, { runId }) => {
    const run = await ctx.db.get('runs', runId)
    if (!run) throw new Error('No report has this id.')
    if (run.active) throw new Error('This run is still going. Remove it after it ends.')
    const results = await ctx.db
      .query('results')
      .withIndex('by_runId', (q) => q.eq('runId', runId))
      .take(12)
    const shots = new Set([...results.map((result) => result.shot), run.phones.ios.shot, run.phones.android.shot])
    for (const shot of shots) if (shot) await ctx.storage.delete(shot)
    for (const result of results) await ctx.db.delete('results', result._id)
    await ctx.db.delete('runs', runId)
  },
})

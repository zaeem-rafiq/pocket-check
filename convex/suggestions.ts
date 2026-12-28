// "Suggest three lines": accepting a press, its limits, and what the page reads.
// The page is read by suggestionActions.ts.
import { v } from 'convex/values'
import { internal } from './_generated/api'
import { internalMutation, internalQuery, mutation, query, type MutationCtx } from './_generated/server'
import { hashAddress } from './lib/address.ts'
import { STUCK_READING_MS, SUGGESTION_LIMITS } from './lib/config.ts'
import { suggestedLines } from './lib/lines.ts'
import { checkPublicUrl } from './lib/publicUrl.ts'

const BATCH = 500

export const request = mutation({
  args: { url: v.string() },
  handler: async (ctx, args) => {
    const url = checkPublicUrl(args.url)
    if (!url.ok) return { ok: false as const, kind: 'link' as const, reason: url.reason }
    const now = Date.now()
    const dayStart = Date.parse(new Date(now).toISOString().slice(0, 10))
    const { ip } = await ctx.meta.getRequestMetadata()
    const address = await hashAddress(ip)
    const mine = await ctx.db
      .query('suggestions')
      .withIndex('by_address_and_createdAt', (q) => q.eq('address', address).gte('createdAt', dayStart))
      .take(SUGGESTION_LIMITS.perAddressPerDay)
    if (mine.length >= SUGGESTION_LIMITS.perAddressPerDay) return { ok: false as const, kind: 'limit' as const }
    const all = await ctx.db
      .query('suggestions')
      .withIndex('by_createdAt', (q) => q.gte('createdAt', dayStart))
      .take(SUGGESTION_LIMITS.totalPerDay)
    if (all.length >= SUGGESTION_LIMITS.totalPerDay) return { ok: false as const, kind: 'limit' as const }
    const month = new Date(now).toISOString().slice(0, 7)
    const counter = await ctx.db
      .query('suggestionMonths')
      .withIndex('by_month', (q) => q.eq('month', month))
      .unique()
    if ((counter?.count ?? 0) >= SUGGESTION_LIMITS.totalPerMonth) return { ok: false as const, kind: 'limit' as const }
    if (counter) await ctx.db.patch('suggestionMonths', counter._id, { count: counter.count + 1 })
    else await ctx.db.insert('suggestionMonths', { month, count: 1 })

    const id = await ctx.db.insert('suggestions', { url: url.url, status: 'reading', lines: [], createdAt: now, address })
    await ctx.scheduler.runAfter(0, internal.suggestionActions.read, { id })
    return { ok: true as const, id: String(id) }
  },
})

export const get = query({
  args: { id: v.string() },
  handler: async (ctx, args) => {
    const id = ctx.db.normalizeId('suggestions', args.id)
    const row = id ? await ctx.db.get('suggestions', id) : null
    return row ? { status: row.status, lines: row.lines } : null
  },
})

export const forAction = internalQuery({
  args: { id: v.id('suggestions') },
  handler: async (ctx, { id }) => await ctx.db.get('suggestions', id),
})

/** Records what was read, or null when the page could not be read. A reaped row takes no late result. */
export const finish = internalMutation({
  args: { id: v.id('suggestions'), lines: v.union(v.array(v.string()), v.null()) },
  handler: async (ctx, args) => {
    const row = await ctx.db.get('suggestions', args.id)
    if (row?.status !== 'reading') return
    const lines = suggestedLines(args.lines ?? [])
    const status = args.lines === null ? 'could_not_read' : lines.length === 0 ? 'nothing' : 'done'
    await ctx.db.patch('suggestions', row._id, { status, lines })
  },
})

/** Ends suggestions whose action has died. Called by the reaper cron. */
export async function reapSuggestions(ctx: MutationCtx, now: number) {
  const stuck = await ctx.db
    .query('suggestions')
    .withIndex('by_status_and_createdAt', (q) => q.eq('status', 'reading').lt('createdAt', now - STUCK_READING_MS))
    .take(BATCH)
  for (const row of stuck) await ctx.db.patch('suggestions', row._id, { status: 'could_not_read' })
}

/** Deletes one batch of old suggestions. True when more may be left. Called by the hourly cleanup. */
export async function forgetSuggestions(ctx: MutationCtx, now: number) {
  const old = await ctx.db
    .query('suggestions')
    .withIndex('by_createdAt', (q) => q.lt('createdAt', now - SUGGESTION_LIMITS.keepMs))
    .take(BATCH)
  for (const row of old) await ctx.db.delete('suggestions', row._id)
  return old.length === BATCH
}

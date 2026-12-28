import { defineSchema, defineTable } from 'convex/server'
import { v } from 'convex/values'

export const platform = v.union(v.literal('ios'), v.literal('android'))
export const outcome = v.union(v.literal('passed'), v.literal('failed'), v.literal('could_not_test'))
export const phase = v.union(v.literal('opening'), v.literal('trying'), v.literal('checking'))

export const phone = v.object({
  state: v.union(
    v.literal('waiting'),
    v.literal('starting'),
    v.literal('running'),
    v.literal('done'),
    v.literal('did_not_start'),
  ),
  step: v.optional(v.object({ line: v.number(), phase })),
  /** The newest picture of this phone. */
  shot: v.optional(v.id('_storage')),
})

export const layout = v.object({
  state: v.union(v.literal('pending'), v.literal('measured'), v.literal('could_not_test')),
  sidewaysPx: v.optional(v.number()),
  smallTargets: v.optional(v.number()),
  reason: v.optional(v.string()),
})

export default defineSchema({
  runs: defineTable({
    visitorId: v.string(),
    url: v.string(),
    lines: v.array(v.string()),
    status: v.union(
      v.literal('checking'),
      v.literal('refused'),
      v.literal('queued'),
      v.literal('running'),
      v.literal('done'),
      v.literal('did_not_finish'),
    ),
    /** True until the run is over. One active run per visitor. */
    active: v.boolean(),
    /** The day whose cap this run was counted in, or absent when it no longer counts. */
    countedDay: v.optional(v.string()),
    /** Set when the run also used one of that day's reserve places. */
    reserveDay: v.optional(v.string()),
    /** The visitor's attempt that this run came from. */
    attemptId: v.optional(v.id('attempts')),
    /** True once a Revyl session was asked for. Such a run is never refunded. */
    revylRequested: v.optional(v.boolean()),
    message: v.optional(v.string()),
    queuedAt: v.optional(v.number()),
    startedAt: v.optional(v.number()),
    finishedAt: v.optional(v.number()),
    phones: v.object({ ios: phone, android: phone }),
    layout,
    /** Set by hand: this report may be shown on the home page. */
    featured: v.optional(v.boolean()),
  })
    .index('by_status_and_queuedAt', ['status', 'queuedAt'])
    .index('by_visitorId_and_active', ['visitorId', 'active'])
    .index('by_featured_and_finishedAt', ['featured', 'finishedAt']),

  results: defineTable({
    runId: v.id('runs'),
    platform,
    line: v.number(),
    outcome,
    reason: v.string(),
    shot: v.optional(v.id('_storage')),
  }).index('by_runId', ['runId']),

  /** One press of the button, for the limits per internet address. Deleted after two days. */
  attempts: defineTable({
    /** A salted hash of the address. The address itself is never stored. */
    address: v.string(),
    at: v.number(),
    /** The day this attempt's run was counted in, or absent when it was not counted. */
    countedDay: v.optional(v.string()),
  })
    .index('by_address_and_at', ['address', 'at'])
    .index('by_at', ['at']),

  /** How many suggestions were accepted in one UTC month, such as 2026-12. Kept, because the rows are deleted. */
  suggestionMonths: defineTable({ month: v.string(), count: v.number() }).index('by_month', ['month']),

  /** One press of "Suggest three lines". Deleted after two days. */
  suggestions: defineTable({
    url: v.string(),
    status: v.union(v.literal('reading'), v.literal('done'), v.literal('could_not_read'), v.literal('nothing')),
    lines: v.array(v.string()),
    createdAt: v.number(),
    /** The same salted hash as in attempts, for the daily limit per address. Never sent to a page. */
    address: v.string(),
  })
    .index('by_address_and_createdAt', ['address', 'createdAt'])
    .index('by_status_and_createdAt', ['status', 'createdAt'])
    .index('by_createdAt', ['createdAt']),

  /** Run counters for the caps: key is "total", "day:YYYY-MM-DD" or "reserve:YYYY-MM-DD". */
  counters: defineTable({ key: v.string(), count: v.number() }).index('by_key', ['key']),

  boardEntries: defineTable({
    name: v.string(),
    url: v.string(),
    sidewaysPx: v.number(),
    smallTargets: v.number(),
    measuredAt: v.number(),
    /** False until a person has checked the faults by hand. Only published entries are shown. */
    published: v.boolean(),
  })
    .index('by_url', ['url'])
    .index('by_published', ['published']),
})

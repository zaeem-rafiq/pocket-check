// The board: what code measured in Chrome for Build Break entries. Only published entries are shown.
import { v } from 'convex/values'
import { internalMutation, query } from './_generated/server'

export const list = query({
  args: {},
  handler: async (ctx) => {
    const entries = await ctx.db
      .query('boardEntries')
      .withIndex('by_published', (q) => q.eq('published', true))
      .take(200)
    return entries
      .map(({ name, url, sidewaysPx, smallTargets, measuredAt }) => ({ name, url, sidewaysPx, smallTargets, measuredAt }))
      .sort((a, b) => a.name.localeCompare(b.name))
  },
})

/** A new measurement is unpublished again, until someone has checked it by hand. */
export const save = internalMutation({
  args: { name: v.string(), url: v.string(), sidewaysPx: v.number(), smallTargets: v.number() },
  handler: async (ctx, args) => {
    const known = await ctx.db
      .query('boardEntries')
      .withIndex('by_url', (q) => q.eq('url', args.url))
      .unique()
    const entry = { ...args, measuredAt: Date.now(), published: false }
    if (known) await ctx.db.replace('boardEntries', known._id, entry)
    else await ctx.db.insert('boardEntries', entry)
  },
})

export const setPublished = internalMutation({
  args: { url: v.string(), published: v.boolean() },
  handler: async (ctx, args) => {
    const known = await ctx.db
      .query('boardEntries')
      .withIndex('by_url', (q) => q.eq('url', args.url))
      .unique()
    if (!known) throw new Error('No entry has this link.')
    await ctx.db.patch('boardEntries', known._id, { published: args.published })
  },
})

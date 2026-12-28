"use node";
// Measures a list of links in Chrome only, one per action so that no action nears its time limit.
// Run by hand:  npx convex run boardActions:measureLinks '{"entries":[{"name":"...","url":"https://..."}]}'
// Ran by hand against Revyl's cloud Chrome on 2026-12-22, for the board's first measurement.
import { lookup as dnsLookup } from 'node:dns/promises'
import { v } from 'convex/values'
import { internal } from './_generated/api'
import { internalAction } from './_generated/server'
import { checkAddress } from './lib/preflight.ts'
import { openWebSession } from './lib/revylRunner.ts'
import { measureSite } from './lib/webLayout.ts'

export const measureLinks = internalAction({
  args: { entries: v.array(v.object({ name: v.string(), url: v.string() })) },
  handler: async (ctx, { entries }) => {
    const [entry, ...rest] = entries
    if (!entry) return
    if (!process.env.REVYL_API_KEY) throw new Error('REVYL_API_KEY is not set, so nothing was measured.')
    const lookup = async (host: string) => (await dnsLookup(host, { all: true })).map((found) => found.address)
    const address = await checkAddress(entry.url, lookup)
    const result = address.ok ? await measureSite(() => openWebSession(entry.url), lookup) : address
    // A link that could not be measured gets no entry, so the board never shows a guess.
    if (result.ok && 'sidewaysPx' in result) {
      const { sidewaysPx, smallTargets } = result
      await ctx.runMutation(internal.board.save, { name: entry.name, url: entry.url, sidewaysPx, smallTargets })
    } else if (!result.ok) console.warn(`Not measured: ${entry.name}. ${result.reason}`)
    if (rest.length > 0) await ctx.scheduler.runAfter(0, internal.boardActions.measureLinks, { entries: rest })
  },
})

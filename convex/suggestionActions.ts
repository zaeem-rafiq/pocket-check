"use node";
// The Node action behind "Suggest three lines": the link check, then one Firecrawl read.
import { v } from 'convex/values'
import { internal } from './_generated/api'
import { internalAction } from './_generated/server'
import { SCRAPE_TIMEOUT_MS, SUGGEST_ACTION_MS } from './lib/config.ts'
import { errorCode, failureReporter } from './lib/failureReport.ts'
import { firecrawlReader } from './lib/pageReader.ts'
import { within } from './lib/phoneRunner.ts'
import { checkSite } from './lib/preflight.ts'
import { fetchHead, lookup } from './runActions.ts'

/** Kept back from the action's time, for the SDK's own margin over the timeout it is given. */
const MARGIN_MS = 6_000

class MissingKey extends Error {
  override name = 'MissingKey'
}

/** The lines as the reader wrote them, or null when the page could not be read. */
async function readLines(url: string): Promise<string[] | null> {
  const deadline = Date.now() + SUGGEST_ACTION_MS
  const site = await checkSite(url, lookup, fetchHead)
  if (!site.ok) return null
  const key = process.env.FIRECRAWL_API_KEY
  if (!key) {
    console.error('FIRECRAWL_API_KEY is not set, so no page was read.')
    throw new MissingKey()
  }
  const timeout = Math.min(SCRAPE_TIMEOUT_MS, deadline - Date.now() - MARGIN_MS)
  const answer = await firecrawlReader(key).read(url, timeout)
  if (typeof answer !== 'object' || answer === null || !('lines' in answer) || !Array.isArray(answer.lines)) return null
  return answer.lines.slice(0, 10).filter((line): line is string => typeof line === 'string')
}

export const read = internalAction({
  args: { id: v.id('suggestions') },
  handler: async (ctx, { id }) => {
    const row = await ctx.runQuery(internal.suggestions.forAction, { id })
    if (row?.status !== 'reading') return
    let lines: string[] | null = null
    const failures = failureReporter()
    try {
      lines = await within(readLines(row.url), SUGGEST_ACTION_MS)
    } catch (error) {
      console.error(`The page was not read: ${errorCode(error)}`)
      failures.add({ where: 'suggestion', code: `NOT_READ_${errorCode(error)}`, rowId: id })
    }
    try {
      await ctx.runMutation(internal.suggestions.finish, { id, lines })
    } finally {
      await failures.send()
    }
  },
})

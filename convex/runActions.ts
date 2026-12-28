"use node";
// The two Node actions of a run: the link check, and the run on Revyl.
// The key is read by the Revyl SDK from REVYL_API_KEY. It is never read into a value here.
import { lookup as dnsLookup } from 'node:dns/promises'
import { v } from 'convex/values'
import { internal } from './_generated/api'
import type { Id } from './_generated/dataModel'
import { internalAction, type ActionCtx } from './_generated/server'
import { RUN_BUDGET_MS } from './lib/config.ts'
import { errorCode, failureReporter, type FailureReporter } from './lib/failureReport.ts'
import { within, type LineResult, type RunOptions } from './lib/phoneRunner.ts'
import { checkAddress, checkSite, type FetchHead, type Lookup } from './lib/preflight.ts'
import { openWebSession, revylRunner } from './lib/revylRunner.ts'
import { measureSite } from './lib/webLayout.ts'

export const NO_KEY_MESSAGE =
  'Could not test: the phone service is not connected yet (the Revyl key is not set). Nothing was run.'
const SERVICE_MESSAGE = 'The testing service had a problem, so this line could not be tested.'

export const lookup: Lookup = async (host) => (await dnsLookup(host, { all: true })).map((entry) => entry.address)

export const fetchHead: FetchHead = async (url, signal) => {
  const response = await fetch(url, { redirect: 'manual', signal })
  await response.body?.cancel()
  return { status: response.status, location: response.headers.get('location') }
}

export const precheck = internalAction({
  args: { runId: v.id('runs') },
  handler: async (ctx, { runId }) => {
    const run = await ctx.runQuery(internal.runs.forAction, { runId })
    if (run?.status !== 'checking') return
    const site = await checkSite(run.url, lookup, fetchHead)
    await ctx.runMutation(internal.runs.precheckDone, { runId, reason: site.ok ? null : site.reason })
  },
})

/** Visitor-facing text for a line that could not be tested. The service's own words stay in the log. */
function untestedReason(result: LineResult): string {
  if (result.errorCode === 'TIMEOUT') return 'The step took too long, so this line could not be tested.'
  if (result.errorCode === 'NOT_TRIED' || result.errorCode === 'OUT_OF_TIME') return result.reasoning
  return SERVICE_MESSAGE
}

async function store(ctx: ActionCtx, png: Uint8Array): Promise<Id<'_storage'>> {
  return await ctx.storage.store(new Blob([new Uint8Array(png)], { type: 'image/png' }))
}

/** Runs one phone. */
async function runPhone(
  ctx: ActionCtx,
  runId: Id<'runs'>,
  platform: 'ios' | 'android',
  url: string,
  lines: string[],
  deadline: number,
  failures: FailureReporter,
): Promise<void> {
  let opened = false
  const update = async (patch: {
    state?: 'running' | 'done' | 'did_not_start'
    step?: { line: number; phase: 'opening' | 'trying' | 'checking' }
    shot?: Id<'_storage'>
  }) => {
    await ctx.runMutation(internal.runs.phoneUpdate, { runId, platform, ...patch })
  }
  const options: RunOptions = {
    deadline,
    settle: () => new Promise((resolve) => setTimeout(resolve, 3_000)),
    onOpen: async (code) => {
      opened = code === null
      if (code !== null) {
        console.warn(`${platform} did not start: ${code}`)
        failures.add({ where: platform, code: `DID_NOT_START_${code}`, rowId: runId })
      }
      await update({ state: code === null ? 'running' : 'did_not_start' })
    },
    onPhase: (line, phase) => update({ step: { line, phase } }),
    onScreen: async (png) => update({ shot: await store(ctx, png) }),
  }
  const save = async (result: LineResult) => {
    if (result.outcome === 'could_not_test') {
      console.warn(`${platform} line ${result.index}: ${result.errorCode}`)
      // Lines skipped after an earlier failure are not failures of their own.
      if (result.errorCode !== 'NOT_TRIED') failures.add({ where: platform, code: result.errorCode ?? 'UNKNOWN', rowId: runId })
    }
    await ctx.runMutation(internal.runs.lineResult, {
      runId,
      platform,
      line: result.index,
      outcome: result.outcome,
      reason: result.outcome === 'could_not_test' ? untestedReason(result) : result.reasoning,
      shot: result.screenshot ? await store(ctx, result.screenshot) : undefined,
    })
  }
  try {
    const request = { platform, url }
    const report =
      lines.length === 0
        ? await revylRunner.look(request, options)
        : await revylRunner.run({ ...request, lines }, save, options)
    if (report.closeError) {
      console.error(`${platform} session did not close; check the Revyl dashboard.`)
      failures.add({ where: platform, code: 'SESSION_NOT_CLOSED', rowId: runId })
    }
    if (opened) await update({ state: 'done' })
  } catch (error) {
    console.error(`${platform} run stopped: ${errorCode(error)}`)
    failures.add({ where: platform, code: `STOPPED_${errorCode(error)}`, rowId: runId })
  }
}

export const execute = internalAction({
  args: { runId: v.id('runs') },
  handler: async (ctx, { runId }) => {
    const run = await ctx.runQuery(internal.runs.forAction, { runId })
    if (run?.status !== 'running') return
    let message: string | null = null
    const deadline = Date.now() + RUN_BUDGET_MS
    const failures = failureReporter()
    try {
      const address = await within(checkAddress(run.url, lookup))
      if (!process.env.REVYL_API_KEY) message = NO_KEY_MESSAGE
      else if (!address.ok) message = address.reason
      // From here the run is counted for good: a session may have started even if it then failed.
      else if (await ctx.runMutation(internal.runs.requestSessions, { runId })) {
        const measure = async () => {
          const result = await measureSite(() => openWebSession(run.url), lookup)
          if (!result.ok) failures.add({ where: 'layout', code: 'COULD_NOT_MEASURE', rowId: runId })
          await ctx.runMutation(internal.runs.layoutResult, {
            runId,
            layout: result.ok
              ? { state: 'measured', sidewaysPx: result.sidewaysPx, smallTargets: result.smallTargets }
              : { state: 'could_not_test', reason: result.reason },
          })
        }
        const parts = await Promise.allSettled([
          runPhone(ctx, runId, 'ios', run.url, run.lines, deadline, failures),
          runPhone(ctx, runId, 'android', run.url, run.lines, deadline, failures),
          measure(),
        ])
        for (const [index, part] of parts.entries()) {
          if (part.status === 'rejected') {
            const where = (['ios', 'android', 'layout'] as const)[index] ?? 'run'
            failures.add({ where, code: `REJECTED_${errorCode(part.reason)}`, rowId: runId })
          }
        }
      }
    } catch (error) {
      failures.add({ where: 'run', code: `STOPPED_${errorCode(error)}`, rowId: runId })
      throw error
    } finally {
      try {
        await ctx.runMutation(internal.runs.finalize, { runId, message })
      } finally {
        await failures.send()
      }
    }
  },
})

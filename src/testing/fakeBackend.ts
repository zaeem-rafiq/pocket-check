// The stand-in server for the browser tests. It proves what the pages show for a given server state,
// and nothing about Convex or Revyl. A report's id picks its state; ?board= and ?featured= pick the rest.
import { useSyncExternalStore } from 'react'
import { cleanLines } from '../../convex/lib/lines.ts'
import type { Backend, RunView } from '../data/backend.ts'
import { SAMPLE_BOARD, sampleRun, type SampleName } from './samples.ts'

const NAMES: SampleName[] = [
  'checking',
  'queued',
  'refused',
  'starting',
  'live',
  'layout-only',
  'phone-failed',
  'done',
  'passed',
  'did-not-finish',
]
const fixed = new Map<string, RunView>(NAMES.map((name) => [name, sampleRun(name)]))
const listeners = new Set<() => void>()
const subscribe = (changed: () => void) => {
  listeners.add(changed)
  return () => void listeners.delete(changed)
}

/** The run a test started, which moves through its states on timers. */
let flow: RunView | null = null

function move(states: [number, SampleName][], given: { url: string; lines: string[] }) {
  for (const [after, name] of states) {
    setTimeout(() => {
      flow = { ...sampleRun(name), id: 'flow', url: given.url, ...(name === 'done' ? {} : { lines: given.lines }) }
      for (const changed of listeners) changed()
    }, after)
  }
}

const query = (name: string) => new URLSearchParams(window.location.search).get(name)

export const fakeBackend: Backend = {
  useRun: (id) =>
    useSyncExternalStore(subscribe, () => {
      if (id === null || id === 'loading') return undefined
      if (id === 'flow') return flow
      return fixed.get(id) ?? null
    }),
  useFeatured: () => (query('featured') ? fixed.get('done') : null),
  useBoard: () => {
    const state = query('board')
    if (state === 'loading' || state === 'error') return undefined
    return state === 'data' ? SAMPLE_BOARD : []
  },
  useOffline: () => query('board') === 'error',
  start: async (args) => {
    const given = { url: args.url, lines: args.lines }
    // The same line rule as the server, with the server's own message.
    const checked = cleanLines(args.lines)
    if (!checked.ok) return { ok: false, reason: checked.reason, runId: null }
    if (args.url.includes('already')) return { ok: false, reason: 'You already have a run in progress.', runId: 'live' }
    if (args.url.includes('capped')) {
      return { ok: false, reason: "Today's test runs are used up. Try again tomorrow. Saved reports stay visible.", runId: null }
    }
    if (args.url.includes('noanswer')) move([[0, 'refused']], given)
    else if (args.url.includes('busy')) {
      move(
        [
          [0, 'queued'],
          [2500, 'starting'],
        ],
        given,
      )
    } else {
      move(
        [
          [0, 'checking'],
          [800, 'starting'],
          [1600, 'live'],
          [3000, 'done'],
        ],
        given,
      )
    }
    return { ok: true, runId: 'flow' }
  },
}

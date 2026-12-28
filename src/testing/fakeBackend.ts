// The stand-in server for the browser tests. It proves what the pages show for a given server state,
// and nothing about Convex or Revyl. A report's id picks its state; ?board= and ?featured= pick the rest.
import { useSyncExternalStore } from 'react'
import { cleanLines } from '../../convex/lib/lines.ts'
import type { Backend, RunView, SuggestionView } from '../data/backend.ts'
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

// Suggestions: the link picks the ending. "slowread" never answers.
const suggestions = new Map<string, SuggestionView>()
const SUGGESTED = [
  'The Sign up button is visible without scrolling',
  'The menu opens and shows a Products link',
  'Adding the Cedar camp mug shows it in Your list',
]

function suggestionFor(url: string): SuggestionView {
  if (url.includes('unreadable')) return { status: 'could_not_read', lines: [] }
  if (url.includes('bare')) return { status: 'nothing', lines: [] }
  return { status: 'done', lines: SUGGESTED }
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
  useSuggestion: (id) => useSyncExternalStore(subscribe, () => (id === null ? undefined : suggestions.get(id))),
  suggest: async ({ url }) => {
    if (url.includes('spent')) return { ok: false, kind: 'limit' }
    const id = `suggestion ${suggestions.size + 1}`
    suggestions.set(id, { status: 'reading', lines: [] })
    if (!url.includes('slowread')) {
      setTimeout(() => {
        suggestions.set(id, suggestionFor(url))
        for (const changed of listeners) changed()
      }, 600)
    }
    return { ok: true, id }
  },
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
